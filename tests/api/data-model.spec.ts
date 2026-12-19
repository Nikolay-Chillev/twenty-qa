import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import {
  customRecords,
  customRecordsOverGraphql,
  DataModelApi,
  type NewField,
  type NewOption,
  type ObjectNames,
  objectNames,
  uniqueLetters,
} from '../../src/api/data-model';
import { graphql, GraphQLError } from '../../src/api/graphql';
import { expectDenied, expectForbidden } from '../../src/api/refusals';
import { RestErrorBody } from '../../src/api/rest';
import type { ObjectRights } from '../../src/auth/roles';
import { companyInput } from '../../src/data/factories';
import { apiFor, expect, test } from '../../src/fixtures';

const ISSUES = 'https://github.com/Nikolay-Chillev/twenty-qa/issues';

// These tests change the data model, in a workspace kept for them (MODEL_WORKSPACE).
// Twenty holds back a change while the one before it is finishing, and two changes at
// once may end in a deadlock, so they take turns: the `dataModel` fixture holds a lock
// for the length of a test, here and in the UI's file, in every browser. Within a file
// they also keep to one worker, which saves the waiting.
test.describe.configure({ mode: 'default' });

const SIZES: NewOption[] = [
  { label: 'Малък', value: 'SMALL', color: 'green', position: 0 },
  { label: 'Голям', value: 'LARGE', color: 'blue', position: 1 },
];

/** Two options with one value, which a select may not have. */
const TWINS: NewOption[] = [
  { label: 'Малък', value: 'SMALL', color: 'green', position: 0 },
  { label: 'Същият', value: 'SMALL', color: 'blue', position: 1 },
];

const CAPTAIN: NewField = { type: 'TEXT', name: 'captain', label: 'Капитан' };
const CREW: NewField = { type: 'NUMBER', name: 'crew', label: 'Екипаж' };
const PRICE: NewField = { type: 'CURRENCY', name: 'price', label: 'Цена' };
const LAUNCHED: NewField = { type: 'DATE', name: 'launchedOn', label: 'Пуснат на вода' };
const INSPECTED: NewField = { type: 'DATE_TIME', name: 'inspectedAt', label: 'Преглед' };
const SIZE: NewField = { type: 'SELECT', name: 'size', label: 'Размер', options: SIZES };
const TAGS: NewField = { type: 'MULTI_SELECT', name: 'tags', label: 'Етикети', options: SIZES };
const SEAWORTHY: NewField = { type: 'BOOLEAN', name: 'seaworthy', label: 'Годен за плаване' };

const NO_ACCESS: ObjectRights = {
  canReadObjectRecords: false,
  canUpdateObjectRecords: false,
  canSoftDeleteObjectRecords: false,
  canDestroyObjectRecords: false,
};

const capitalised = (text: string): string => `${text[0]?.toUpperCase() ?? ''}${text.slice(1)}`;

/** Checks that a change to the data model was refused with this code, and returns its message. */
async function expectRefused(
  change: Promise<unknown>,
  what: string,
  code = 'METADATA_VALIDATION_FAILED',
): Promise<string> {
  const error = await change.then(
    () => undefined,
    (refusal: unknown) => refusal,
  );
  expect(error, `${what}: the change is refused`).toBeInstanceOf(GraphQLError);
  const { codes, messages } = error as GraphQLError;
  expect(codes, what).toContain(code);
  return messages.join(' ');
}

test.describe('a custom object', () => {
  test('is served over REST and GraphQL at once, and its records can be created, changed, trashed and restored', async ({
    request,
    dataModel,
    modelApi,
    modelWorkspace,
  }) => {
    const ship = await dataModel.createObject();
    const ships = customRecords(modelApi.rest, ship);
    const shipsOverGraphql = customRecordsOverGraphql(request, modelWorkspace.apiKey, ship);

    const first = await ships.create({ name: 'Първи кораб' });
    expect(first.name).toBe('Първи кораб');
    expect((await shipsOverGraphql.get(first.id)).name).toBe('Първи кораб');

    const second = await shipsOverGraphql.create({ name: 'Втори кораб' });
    await ships.update(second.id, { name: 'Преименуван' });
    const found = await ships.list({ filter: 'name[eq]:"Преименуван"' });
    expect(found.records.map(({ id }) => id)).toEqual([second.id]);

    await ships.delete(first.id);
    expect((await ships.list()).records.map(({ id }) => id)).toEqual([second.id]);
    expect((await ships.restore(first.id)).deletedAt).toBeNull();
    await shipsOverGraphql.destroy(second.id);
    expect((await ships.list()).records.map(({ id }) => id)).toEqual([first.id]);
  });

  test('keeps its records when renamed, and answers only at its new address', async ({
    dataModel,
    modelApi,
  }) => {
    const ship = await dataModel.createObject();
    const record = await customRecords(modelApi.rest, ship).create({ name: 'Преди' });
    const names = objectNames('qaBoat', ['Лодка', 'Лодки']);

    const boat = await dataModel.updateObject(ship.id, names);

    expect(boat).toMatchObject({ id: ship.id, ...names });
    expect((await customRecords(modelApi.rest, boat).get(record.id)).name).toBe('Преди');
    // Twenty answers 400, not 404, for an object it does not have.
    const old = await modelApi.rest.send('GET', `/rest/${ship.namePlural}`);
    expect(old.status()).toBe(400);
    expect(RestErrorBody.parse(await old.json()).messages.join(' ')).toContain(
      `object '${ship.namePlural}' not found`,
    );
  });

  test('is gone from the API with its records once deleted, and its names are free again', async ({
    request,
    dataModel,
    modelApi,
    modelWorkspace,
  }) => {
    const names = objectNames();
    const ship = await dataModel.createObject(names);
    await customRecords(modelApi.rest, ship).create({ name: 'Потъва' });

    await dataModel.deleteObject(ship.id);

    expect(await dataModel.object(names.nameSingular)).toBeUndefined();
    const gone = await modelApi.rest.send('GET', `/rest/${names.namePlural}`);
    expect(gone.status()).toBe(400);
    await expect(
      graphql(request, '/graphql', {
        query: `{ ${names.namePlural}(first: 1) { totalCount } }`,
        token: modelWorkspace.apiKey,
        data: z.unknown(),
      }),
    ).rejects.toThrow(/Cannot query field/);

    const again = await dataModel.createObject(names);
    expect((await customRecords(modelApi.rest, again).list()).totalCount).toBe(0);
  });

  // Twenty's guide: a deactivated object "will be hidden from your workspace but data is
  // preserved". Hidden means the app; the API keeps serving it, as the guide says of fields.
  test('keeps its records while deactivated, and the API still serves them', async ({
    dataModel,
    modelApi,
  }) => {
    const ship = await dataModel.createObject();
    const ships = customRecords(modelApi.rest, ship);
    const record = await ships.create({ name: 'На сух док' });

    expect((await dataModel.updateObject(ship.id, { isActive: false })).isActive).toBe(false);
    expect((await ships.get(record.id)).name).toBe('На сух док');

    expect((await dataModel.updateObject(ship.id, { isActive: true })).isActive).toBe(true);
    expect((await ships.list()).records.map(({ id }) => id)).toEqual([record.id]);
  });

  test('may not take the names of an object that exists', async ({ dataModel }) => {
    const names = objectNames();
    await dataModel.createObject(names);

    await expectRefused(dataModel.createObject(names), 'the same names again');
  });

  test('needs a label', async ({ dataModel }) => {
    const names = { ...objectNames(), labelSingular: '', labelPlural: '' };

    const message = await expectRefused(
      dataModel.createObject(names),
      'empty labels',
      'BAD_USER_INPUT',
    );

    expect(message).toContain('labelSingular should not be empty');
  });

  const REFUSED_NAMES: [string, (names: ObjectNames) => ObjectNames][] = [
    ["a standard object's", (n) => ({ ...n, nameSingular: 'company', namePlural: 'companies' })],
    ['words Twenty keeps for itself', (n) => ({ ...n, nameSingular: 'user', namePlural: 'users' })],
    [
      'a space in them',
      (n) => ({ ...n, nameSingular: `qa ${n.nameSingular}`, namePlural: `qa ${n.namePlural}` }),
    ],
    [
      'a dash in them',
      (n) => ({ ...n, nameSingular: `qa-${n.nameSingular}`, namePlural: `qa-${n.namePlural}` }),
    ],
    [
      'a capital first letter',
      (n) => ({
        ...n,
        nameSingular: capitalised(n.nameSingular),
        namePlural: capitalised(n.namePlural),
      }),
    ],
    [
      'Cyrillic letters',
      (n) => ({
        ...n,
        nameSingular: `кораб${n.nameSingular}`,
        namePlural: `кораби${n.namePlural}`,
      }),
    ],
    [
      'a digit first',
      (n) => ({ ...n, nameSingular: `1${n.nameSingular}`, namePlural: `1${n.namePlural}` }),
    ],
    ['the same singular and plural', (n) => ({ ...n, namePlural: n.nameSingular })],
    [
      '70 characters',
      (n) => ({
        ...n,
        nameSingular: n.nameSingular.padEnd(70, 'a'),
        namePlural: n.namePlural.padEnd(70, 'a'),
      }),
    ],
  ];
  for (const [what, change] of REFUSED_NAMES) {
    test(`may not have names with ${what}`, async ({ dataModel }) => {
      await expectRefused(dataModel.createObject(change(objectNames())), what);
    });
  }

  test('is open to a role with all records, and closed to a role kept from it, which keeps the others', async ({
    request,
    dataModel,
    modelApi,
    modelRoles,
  }) => {
    const ship = await dataModel.createObject();
    const record = await customRecords(modelApi.rest, ship).create({ name: 'Видим' });
    const open = await modelRoles.create();
    const closed = await modelRoles.create();
    await modelRoles.limitObject(closed, ship.nameSingular, NO_ACCESS);
    const allowed = apiFor(request, (await modelRoles.apiKey(open)).token);
    const closedKey = (await modelRoles.apiKey(closed)).token;
    const refused = apiFor(request, closedKey);
    const path = `/rest/${ship.namePlural}`;

    expect((await customRecords(allowed.rest, ship).get(record.id)).name).toBe('Видим');
    await customRecords(allowed.rest, ship).create({ name: 'От ролята' });

    await expectDenied(await refused.rest.send('GET', path));
    await expectDenied(await refused.rest.send('POST', path, { data: { name: 'Отказан' } }));
    await expectForbidden(customRecordsOverGraphql(request, closedKey, ship).get(record.id));
    await refused.companies.list({ limit: 1 });
  });

  test('cannot be added, changed or deleted by a role without the data model permission', async ({
    request,
    dataModel,
    modelRoles,
  }) => {
    const ship = await dataModel.createObject();
    const role = await modelRoles.create();
    const asRole = new DataModelApi(request, (await modelRoles.apiKey(role)).token);

    await expectForbidden(asRole.createObject());
    await expectForbidden(asRole.createField(ship.id, CAPTAIN));
    await expectForbidden(asRole.updateObject(ship.id, { isActive: false }));
    await expectForbidden(asRole.deleteObject(ship.id));

    expect(await dataModel.object(ship.nameSingular)).toMatchObject({ isActive: true });
  });
});

test.describe('a field of a custom object', () => {
  const HOLDS: { field: NewField; value: unknown; schema: z.ZodType }[] = [
    { field: CAPTAIN, value: 'Иван Петров', schema: z.string() },
    { field: CREW, value: 12, schema: z.number() },
    {
      field: PRICE,
      value: { amountMicros: 1_500_000_000, currencyCode: 'EUR' },
      schema: z.object({ amountMicros: z.number(), currencyCode: z.string() }),
    },
    { field: LAUNCHED, value: '2026-05-01', schema: z.string() },
    { field: INSPECTED, value: '2026-12-01T10:00:00.000Z', schema: z.string() },
    { field: SIZE, value: 'LARGE', schema: z.string() },
    { field: TAGS, value: ['SMALL', 'LARGE'], schema: z.array(z.string()) },
    { field: SEAWORTHY, value: true, schema: z.boolean() },
  ];
  for (const { field, value, schema } of HOLDS) {
    test(`of type ${field.type} holds a value written over REST or GraphQL`, async ({
      request,
      dataModel,
      modelApi,
      modelWorkspace,
    }) => {
      const ship = await dataModel.createObject();
      const added = await dataModel.createField(ship.id, field);
      expect(added).toMatchObject({ name: field.name, label: field.label, type: field.type });
      const ships = customRecords(modelApi.rest, ship);
      const shipsOverGraphql = customRecordsOverGraphql(request, modelWorkspace.apiKey, ship, {
        [field.name]: schema,
      });

      const overRest = await ships.create({ name: 'По REST', [field.name]: value });
      const overGraphql = await shipsOverGraphql.create({
        name: 'По GraphQL',
        [field.name]: value,
      });

      expect(overRest[field.name]).toEqual(value);
      expect((await shipsOverGraphql.get(overRest.id))[field.name]).toEqual(value);
      expect((await ships.get(overGraphql.id))[field.name]).toEqual(value);
    });
  }

  const INVALID: { what: string; field: NewField; value: unknown; says: RegExp }[] = [
    { what: 'text for a number', field: CREW, value: 'дванайсет', says: /crew/ },
    { what: 'a word for a date', field: LAUNCHED, value: 'утре', says: /launchedOn/ },
    { what: '31 February for a date', field: LAUNCHED, value: '2026-02-31', says: /launchedOn/ },
    {
      what: 'an option a select does not have',
      field: SIZE,
      value: 'HUGE',
      says: /Valid values are: SMALL, LARGE/,
    },
    {
      what: 'an option a multi-select does not have',
      field: TAGS,
      value: ['SMALL', 'HUGE'],
      says: /tags/,
    },
    { what: 'a word for a boolean', field: SEAWORTHY, value: 'да', says: /seaworthy/ },
    {
      what: 'text for the amount of a currency',
      field: PRICE,
      value: { amountMicros: 'много', currencyCode: 'EUR' },
      says: /price/,
    },
    {
      what: 'a currency code that does not exist',
      field: PRICE,
      value: { amountMicros: 1_000_000, currencyCode: 'XYZ' },
      says: /price|currency/i,
    },
  ];
  for (const { what, field, value, says } of INVALID) {
    test(`refuses ${what}, and says which field`, async ({ dataModel, modelApi }) => {
      const ship = await dataModel.createObject();
      await dataModel.createField(ship.id, field);

      const response = await modelApi.rest.send('POST', `/rest/${ship.namePlural}`, {
        data: { name: what, [field.name]: value },
      });

      expect(response.status()).toBe(400);
      expect(RestErrorBody.parse(await response.json()).messages.join(' ')).toMatch(says);
      expect((await customRecords(modelApi.rest, ship).list()).totalCount).toBe(0);
    });
  }

  test('that the object does not have is refused by name', async ({ dataModel, modelApi }) => {
    const ship = await dataModel.createObject();

    const response = await modelApi.rest.send('POST', `/rest/${ship.namePlural}`, {
      data: { name: 'С цвят', colour: 'червен' },
    });

    expect(response.status()).toBe(400);
    expect(RestErrorBody.parse(await response.json()).messages.join(' ')).toContain(
      `doesn't have any "colour" field`,
    );
  });

  test('keeps its values under the new name when renamed', async ({ dataModel, modelApi }) => {
    const ship = await dataModel.createObject();
    const captain = await dataModel.createField(ship.id, CAPTAIN);
    const ships = customRecords(modelApi.rest, ship);
    const record = await ships.create({ name: 'Със шкипер', captain: 'Иван Петров' });

    const renamed = await dataModel.updateField(captain.id, { name: 'skipper', label: 'Шкипер' });

    expect(renamed).toMatchObject({ id: captain.id, name: 'skipper', label: 'Шкипер' });
    const after = await ships.get(record.id);
    expect(after.skipper).toBe('Иван Петров');
    expect(after).not.toHaveProperty('captain');
  });

  // Twenty's guide on deactivating a field: "You can still access the field and its data
  // through the API."
  test('keeps its values while deactivated, and stays in the API', async ({
    dataModel,
    modelApi,
  }) => {
    const ship = await dataModel.createObject();
    const crew = await dataModel.createField(ship.id, CREW);
    const ships = customRecords(modelApi.rest, ship);
    const record = await ships.create({ name: 'С екипаж', crew: 12 });

    expect((await dataModel.updateField(crew.id, { isActive: false })).isActive).toBe(false);
    expect((await ships.get(record.id)).crew).toBe(12);
    expect((await ships.update(record.id, { crew: 13 })).crew).toBe(13);

    expect((await dataModel.updateField(crew.id, { isActive: true })).isActive).toBe(true);
    expect((await ships.get(record.id)).crew).toBe(13);
  });

  test('leaves the API with its values once deleted, and the records stay', async ({
    dataModel,
    modelApi,
  }) => {
    const ship = await dataModel.createObject();
    const crew = await dataModel.createField(ship.id, CREW);
    const ships = customRecords(modelApi.rest, ship);
    const record = await ships.create({ name: 'Без екипаж', crew: 12 });

    await dataModel.deleteField(crew.id);

    const after = await ships.get(record.id);
    expect(after.name).toBe('Без екипаж');
    expect(after).not.toHaveProperty('crew');
    const write = await modelApi.rest.send('PATCH', `/rest/${ship.namePlural}/${record.id}`, {
      data: { crew: 3 },
    });
    expect(write.status()).toBe(400);
  });

  test('of type SELECT: a renamed option is followed by the records that had it', async ({
    dataModel,
    modelApi,
  }) => {
    const ship = await dataModel.createObject();
    const size = await dataModel.createField(ship.id, SIZE);
    const ships = customRecords(modelApi.rest, ship);
    const record = await ships.create({ name: 'Малък', size: 'SMALL' });

    await dataModel.updateField(size.id, {
      options: (size.options ?? []).map((option) =>
        option.value === 'SMALL' ? { ...option, value: 'TINY', label: 'Мъничък' } : option,
      ),
    });

    expect((await ships.get(record.id)).size).toBe('TINY');
  });

  // No warning and no refusal over the API: the value is simply gone.
  test('of type SELECT: an option taken away leaves the records that had it without a value', async ({
    dataModel,
    modelApi,
  }) => {
    const ship = await dataModel.createObject();
    const size = await dataModel.createField(ship.id, SIZE);
    const ships = customRecords(modelApi.rest, ship);
    const large = await ships.create({ name: 'Голям', size: 'LARGE' });
    const small = await ships.create({ name: 'Малък', size: 'SMALL' });

    const updated = await dataModel.updateField(size.id, {
      options: (size.options ?? []).filter((option) => option.value !== 'LARGE'),
    });

    expect(updated.options?.map((option) => option.value)).toEqual(['SMALL']);
    expect((await ships.get(large.id)).size).toBeNull();
    expect((await ships.get(small.id)).size).toBe('SMALL');
  });

  test('of type RELATION links a record to a company both ways, and is cleared when the company is destroyed', async ({
    dataModel,
    modelApi,
  }) => {
    const ship = await dataModel.createObject();
    const company = await dataModel.object('company');
    const letters = uniqueLetters();
    await dataModel.createField(ship.id, {
      type: 'RELATION',
      name: 'owner',
      label: 'Собственик',
      relationCreationPayload: {
        type: 'MANY_TO_ONE',
        targetObjectMetadataId: company?.id ?? '',
        targetFieldLabel: `Ships ${letters}`,
        targetFieldIcon: 'IconSailboat',
      },
    });
    const ships = customRecords(modelApi.rest, ship);
    const owner = await modelApi.companies.create(companyInput());
    const record = await ships.create({ name: 'Нечий', ownerId: owner.id });

    // The company's side is a field named after its label: "Ships abc" is `shipsAbc`.
    const theirs = `ships${capitalised(letters)}`;
    const response = await modelApi.rest.send('GET', `/rest/companies/${owner.id}`, {
      params: { depth: 1 },
    });
    const body = z
      .object({ data: z.object({ company: z.record(z.string(), z.unknown()) }) })
      .parse(await response.json());
    expect(body.data.company[theirs]).toEqual([expect.objectContaining({ id: record.id })]);

    await modelApi.companies.destroy(owner.id);
    expect((await ships.get(record.id)).ownerId).toBeNull();
  });

  test.fail(
    "of type RELATION refuses a record that does not exist without the database's own words",
    { annotation: { type: 'issue', description: `${ISSUES}/31` } },
    async ({ dataModel, modelApi }) => {
      const ship = await dataModel.createObject();
      const company = await dataModel.object('company');
      await dataModel.createField(ship.id, {
        type: 'RELATION',
        name: 'owner',
        label: 'Собственик',
        relationCreationPayload: {
          type: 'MANY_TO_ONE',
          targetObjectMetadataId: company?.id ?? '',
          targetFieldLabel: `Ships ${uniqueLetters()}`,
          targetFieldIcon: 'IconSailboat',
        },
      });

      const response = await modelApi.rest.send('POST', `/rest/${ship.namePlural}`, {
        data: { name: 'Ничий', ownerId: randomUUID() },
      });

      expect(response.status()).toBe(400);
      expect(await response.text()).not.toMatch(/constraint|table "|IDX_|FK_/);
    },
  );

  test('may not break the rules for names and options', async ({ dataModel }) => {
    const ship = await dataModel.createObject();
    await dataModel.createField(ship.id, CREW);
    const refused: [string, NewField][] = [
      ['the name of a field the object has', { ...CREW, label: 'Втори екипаж' }],
      ['a name Twenty keeps for itself', { type: 'TEXT', name: 'id', label: 'Номер' }],
      ['the name of a field every record has', { type: 'TEXT', name: 'createdAt', label: 'Кога' }],
      ['a name with a space', { type: 'TEXT', name: 'my field', label: 'С интервал' }],
      ['a name in Cyrillic', { type: 'TEXT', name: 'поле', label: 'Поле' }],
      ['a select without options', { type: 'SELECT', name: 'bare', label: 'Без опции' }],
      [
        'two options with one value',
        {
          type: 'SELECT',
          name: 'twins',
          label: 'Близнаци',
          options: TWINS,
        },
      ],
      [
        'an option value in small letters',
        {
          type: 'SELECT',
          name: 'lower',
          label: 'Малки букви',
          options: [{ label: 'малък', value: 'small', color: 'green', position: 0 }],
        },
      ],
    ];

    for (const [what, field] of refused) {
      await expectRefused(dataModel.createField(ship.id, field), what);
    }
  });
});

test.describe('a field added to a standard object', () => {
  test('holds values on companies, and leaves them once deleted', async ({
    dataModel,
    modelApi,
  }) => {
    const company = await dataModel.object('company');
    const letters = uniqueLetters();
    const name = `qaNote${capitalised(letters)}`;
    const note = await dataModel.createField(company?.id ?? '', {
      type: 'TEXT',
      name,
      label: `Бележка ${letters}`,
    });
    const companies = customRecords(modelApi.rest, { namePlural: 'companies' });
    const record = await companies.create({ name: 'С бележка', [name]: 'Важен клиент' });
    expect((await companies.get(record.id))[name]).toBe('Важен клиент');

    await dataModel.deleteField(note.id);

    const after = await companies.get(record.id);
    expect(after.name).toBe('С бележка');
    expect(after).not.toHaveProperty(name);
    await companies.destroy(record.id);
  });
});
