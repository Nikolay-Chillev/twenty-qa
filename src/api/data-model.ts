import { randomUUID } from 'node:crypto';

import type { APIRequestContext } from '@playwright/test';
import { z } from 'zod';

import { RecordBase } from '../schemas/records';
import { graphql, GraphQLError } from './graphql';
import { graphqlRecordsApi } from './graphql-records';
import { type CrudApi, recordsApi, type RecordsApi } from './records';
import type { RestClient } from './rest';

// The data model on /metadata: the objects an admin adds next to Twenty's own, and the
// fields of both. Twenty makes the table and the API of an object as part of the call.

/** The field types the suite adds; Twenty has more. */
export type FieldType =
  | 'TEXT'
  | 'NUMBER'
  | 'CURRENCY'
  | 'DATE'
  | 'DATE_TIME'
  | 'SELECT'
  | 'MULTI_SELECT'
  | 'BOOLEAN'
  | 'RELATION';

const Option = z.object({
  id: z.uuid(),
  /** What the API reads and writes: capitals, digits and underscores, e.g. `SMALL` */
  value: z.string(),
  label: z.string(),
  color: z.string(),
  position: z.number(),
});
export type Option = z.infer<typeof Option>;
/** An option of a new select field; Twenty gives it an id. */
export type NewOption = Omit<Option, 'id'>;

const ModelField = z.object({
  id: z.uuid(),
  name: z.string(),
  label: z.string(),
  type: z.string(),
  isActive: z.boolean(),
  options: z.array(Option).nullable(),
});
export type ModelField = z.infer<typeof ModelField>;

const ModelObject = z.object({
  id: z.uuid(),
  /** `qaShipAbcdefgh`: one record over GraphQL, and the base of the mutation names */
  nameSingular: z.string(),
  /** `qaShipsAbcdefgh`: the REST path and the list over GraphQL */
  namePlural: z.string(),
  labelSingular: z.string(),
  labelPlural: z.string(),
  isActive: z.boolean(),
});
export type ModelObject = z.infer<typeof ModelObject>;

export interface ObjectNames {
  nameSingular: string;
  namePlural: string;
  labelSingular: string;
  labelPlural: string;
}

export interface NewField {
  type: FieldType;
  /** The API name, in camelCase: `crew` */
  name: string;
  label: string;
  /** For SELECT and MULTI_SELECT */
  options?: NewOption[];
  defaultValue?: unknown;
  /** For RELATION: the other object, and the label of the field it gets in return. */
  relationCreationPayload?: {
    type: 'MANY_TO_ONE' | 'ONE_TO_MANY';
    targetObjectMetadataId: string;
    targetFieldLabel: string;
    targetFieldIcon: string;
  };
}

/**
 * A record of a custom object: what every record has, the name Twenty gives each new
 * object, and the fields a test added, which are kept as they come.
 */
export const CustomRecord = RecordBase.extend({ name: z.string().nullable() }).loose();
export type CustomRecord = z.infer<typeof CustomRecord>;

const OBJECT = 'id nameSingular namePlural labelSingular labelPlural isActive';
const FIELD = 'id name label type isActive options';

// API names take Latin letters only at the start, and the suite keeps to letters.
const LETTERS = 'abcdefghijklmnop';

/** Eight letters that no other object or field of the run has. */
export function uniqueLetters(): string {
  return randomUUID()
    .replaceAll('-', '')
    .slice(0, 8)
    .split('')
    .map((digit) => LETTERS[parseInt(digit, 16)] ?? '')
    .join('');
}

/** Names for a new object that no other has, with labels in Cyrillic: "Кораб abcdefgh". */
export function objectNames(base = 'qaShip', label = ['Кораб', 'Кораби']): ObjectNames {
  const letters = uniqueLetters();
  const tail = `${letters[0]?.toUpperCase() ?? ''}${letters.slice(1)}`;
  return {
    nameSingular: `${base}${tail}`,
    namePlural: `${base}s${tail}`,
    labelSingular: `${label[0] ?? ''} ${letters}`,
    labelPlural: `${label[1] ?? ''} ${letters}`,
  };
}

/** The REST API of a custom object's records, e.g. `/rest/qaShipsAbcdefgh`. */
export function customRecords(
  rest: RestClient,
  object: Pick<ModelObject, 'namePlural'>,
): RecordsApi<CustomRecord, Record<string, unknown>> {
  return recordsApi(rest, object.namePlural, CustomRecord);
}

/**
 * The GraphQL API of a custom object's records. `fields` adds the test's own fields to
 * what the queries ask for, each with the schema of its value.
 */
export function customRecordsOverGraphql(
  request: APIRequestContext,
  token: string,
  object: Pick<ModelObject, 'nameSingular'>,
  fields: z.ZodRawShape = {},
): CrudApi<CustomRecord, Record<string, unknown>> {
  const singular = object.nameSingular;
  return graphqlRecordsApi(
    request,
    token,
    { singular, type: `${singular[0]?.toUpperCase() ?? ''}${singular.slice(1)}` },
    // The fields are asked for and checked; to the caller they are a record's extra keys.
    CustomRecord.extend(fields) as unknown as typeof CustomRecord,
  );
}

/** Objects and fields of a workspace's data model; what a test adds is removed after it. */
export class DataModelApi {
  private readonly objects: string[] = [];
  private readonly fields: string[] = [];

  constructor(
    private readonly request: APIRequestContext,
    private readonly token: string,
  ) {}

  /** Adds an object; without names it gets ones no other object has. */
  async createObject(names: ObjectNames = objectNames()): Promise<ModelObject> {
    const { createOneObject } = await this.call(
      `mutation($input: CreateOneObjectInput!) { createOneObject(input: $input) { ${OBJECT} } }`,
      { input: { object: { ...names, icon: 'IconSailboat' } } },
      z.object({ createOneObject: ModelObject }),
    );
    this.objects.push(createOneObject.id);
    return createOneObject;
  }

  /** Renames an object, or turns it off and on with `isActive`. */
  async updateObject(
    id: string,
    update: Partial<ObjectNames> & { isActive?: boolean },
  ): Promise<ModelObject> {
    const { updateOneObject } = await this.call(
      `mutation($input: UpdateOneObjectInput!) { updateOneObject(input: $input) { ${OBJECT} } }`,
      { input: { id, update } },
      z.object({ updateOneObject: ModelObject }),
    );
    return updateOneObject;
  }

  /** Deletes an object with its records, for good. */
  async deleteObject(id: string): Promise<void> {
    await this.call(
      'mutation($input: DeleteOneObjectInput!) { deleteOneObject(input: $input) { id } }',
      { input: { id } },
      z.object({ deleteOneObject: z.object({ id: z.uuid() }) }),
    );
  }

  /** The object with this API name, e.g. `company`; undefined when there is none. */
  async object(nameSingular: string): Promise<ModelObject | undefined> {
    return (await this.all()).find((object) => object.nameSingular === nameSingular);
  }

  private async all(): Promise<ModelObject[]> {
    const { objects } = await this.call(
      `{ objects(paging: { first: 500 }, filter: {}) { edges { node { ${OBJECT} } } } }`,
      {},
      z.object({ objects: z.object({ edges: z.array(z.object({ node: ModelObject })) }) }),
    );
    return objects.edges.map(({ node }) => node);
  }

  /**
   * Takes an object made elsewhere, e.g. in the app, as this test's, by the address of its
   * records such as `yahtiAbc`: it is deleted after the test like the others.
   */
  async adopt(namePlural: string): Promise<ModelObject> {
    const object = (await this.all()).find((one) => one.namePlural === namePlural);
    if (!object) throw new Error(`No object with records at ${namePlural}`);
    this.objects.push(object.id);
    return object;
  }

  /** The fields of an object, the ones every record has included. */
  async fieldsOf(objectId: string): Promise<ModelField[]> {
    const { object } = await this.call(
      `query($id: UUID!) { object(id: $id) { fieldsList { ${FIELD} } } }`,
      { id: objectId },
      z.object({ object: z.object({ fieldsList: z.array(ModelField) }) }),
    );
    return object.fieldsList;
  }

  async createField(objectMetadataId: string, field: NewField): Promise<ModelField> {
    const { createOneField } = await this.call(
      `mutation($input: CreateOneFieldMetadataInput!) { createOneField(input: $input) { ${FIELD} } }`,
      { input: { field: { objectMetadataId, ...field } } },
      z.object({ createOneField: ModelField }),
    );
    this.fields.push(createOneField.id);
    return createOneField;
  }

  /** Renames a field, changes its options, or turns it off and on with `isActive`. */
  async updateField(
    id: string,
    update: { name?: string; label?: string; isActive?: boolean; options?: Option[] },
  ): Promise<ModelField> {
    const { updateOneField } = await this.call(
      `mutation($input: UpdateOneFieldMetadataInput!) { updateOneField(input: $input) { ${FIELD} } }`,
      { input: { id, update } },
      z.object({ updateOneField: ModelField }),
    );
    return updateOneField;
  }

  /** Deletes a field with its values, for good. */
  async deleteField(id: string): Promise<void> {
    await this.call(
      'mutation($input: DeleteOneFieldInput!) { deleteOneField(input: $input) { id } }',
      { input: { id } },
      z.object({ deleteOneField: z.object({ id: z.uuid() }) }),
    );
  }

  /**
   * Deletes the objects and fields this test added; the fixture calls it at the end.
   * An object takes its fields with it, and a test may have deleted either itself.
   */
  async removeAll(): Promise<void> {
    const gone = (error: unknown) => {
      if (error instanceof GraphQLError && /not found|Could not find/.test(error.message)) return;
      throw error;
    };
    for (const id of this.objects.reverse()) await this.deleteObject(id).catch(gone);
    for (const id of this.fields.reverse()) await this.deleteField(id).catch(gone);
    this.objects.length = 0;
    this.fields.length = 0;
  }

  /**
   * After a change Twenty finishes parts of it in the background, and until then refuses
   * the next change to the workspace's model with "N deferred schema operation(s) are
   * still running". That took up to 3 seconds, so a refused call is tried again.
   */
  private async call<Data extends z.ZodType>(
    query: string,
    variables: Record<string, unknown>,
    data: Data,
  ): Promise<z.output<Data>> {
    const giveUpAt = Date.now() + 30_000;
    for (;;) {
      try {
        return await graphql(this.request, '/metadata', {
          query,
          variables,
          token: this.token,
          data,
        });
      } catch (error) {
        const busy =
          error instanceof GraphQLError && error.message.includes('deferred schema operation');
        if (!busy || Date.now() > giveUpAt) throw error;
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }
  }
}
