import {
  customRecords,
  type DataModelApi,
  type ModelObject,
  type NewOption,
  objectNames,
  uniqueLetters,
} from '../../src/api/data-model';
import type { ObjectRights } from '../../src/auth/roles';
import { MODEL_ADMIN_STATE, MODEL_MEMBER, MODEL_WORKSPACE } from '../../src/auth/users';
import { memberIdOf, signInMember } from '../../src/auth/workspace';
import { companyInput } from '../../src/data/factories';
import { expect, test } from '../../src/fixtures';
import { DataModelSettings } from '../../src/ui/data-model-settings';
import { Navigation } from '../../src/ui/navigation';
import { RecordPage } from '../../src/ui/record-page';
import { PAGE_LOAD, RecordIndexPage } from '../../src/ui/record-table';
import { SignInPage } from '../../src/ui/sign-in';

// These tests change the data model, as its admin, in the workspace kept for that
// (MODEL_WORKSPACE), and take turns with every other test that does, through the lock
// of the `dataModel` fixture: see tests/api/data-model.spec.ts. Times are shown in the
// browser's time zone, so it is set.
test.use({ storageState: MODEL_ADMIN_STATE, baseURL: MODEL_WORKSPACE.url, timezoneId: 'UTC' });
test.describe.configure({ mode: 'default' });

const SIZES: NewOption[] = [
  { label: 'Малък', value: 'SMALL', color: 'green', position: 0 },
  { label: 'Голям', value: 'LARGE', color: 'blue', position: 1 },
];

const NO_ACCESS: ObjectRights = {
  canReadObjectRecords: false,
  canUpdateObjectRecords: false,
  canSoftDeleteObjectRecords: false,
  canDestroyObjectRecords: false,
};

const capitalised = (text: string): string => `${text[0]?.toUpperCase() ?? ''}${text.slice(1)}`;

/** Opens the app and waits for its sidebar. */
async function openApp(page: import('@playwright/test').Page): Promise<Navigation> {
  await page.goto('/');
  // The first render loads the front end and the data model: a page load, not an assertion.
  await expect(page.getByRole('button', { name: MODEL_WORKSPACE.name })).toBeVisible({
    timeout: PAGE_LOAD,
  });
  return new Navigation(page);
}

/** An object with a field of each type the suite covers, but a relation. */
async function shipWithFields(dataModel: DataModelApi): Promise<ModelObject> {
  const ship = await dataModel.createObject();
  await dataModel.createField(ship.id, { type: 'TEXT', name: 'captain', label: 'Капитан' });
  await dataModel.createField(ship.id, { type: 'NUMBER', name: 'crew', label: 'Екипаж' });
  await dataModel.createField(ship.id, { type: 'CURRENCY', name: 'price', label: 'Цена' });
  await dataModel.createField(ship.id, { type: 'DATE', name: 'launchedOn', label: 'Пуснат' });
  await dataModel.createField(ship.id, {
    type: 'DATE_TIME',
    name: 'inspectedAt',
    label: 'Преглед',
  });
  await dataModel.createField(ship.id, {
    type: 'SELECT',
    name: 'size',
    label: 'Размер',
    options: SIZES,
  });
  await dataModel.createField(ship.id, {
    type: 'MULTI_SELECT',
    name: 'tags',
    label: 'Етикети',
    options: SIZES,
  });
  await dataModel.createField(ship.id, { type: 'BOOLEAN', name: 'seaworthy', label: 'Годен' });
  return ship;
}

test.describe('a custom object in the app', () => {
  test('added in the settings with labels in Cyrillic, is in the sidebar and takes records', async ({
    page,
    dataModel,
    modelApi,
  }) => {
    const letters = uniqueLetters();
    const labels = { singular: `Яхта ${letters}`, plural: `Яхти ${letters}` };
    const settings = new DataModelSettings(page);

    const plural = await settings.addObject(labels.singular, labels.plural);

    // The API names are the labels in Latin letters.
    expect(plural).toBe(`yahti${capitalised(letters)}`);
    const yacht = await dataModel.adopt(plural);
    expect(yacht).toMatchObject({ labelSingular: labels.singular, labelPlural: labels.plural });

    await settings.close();
    await expect(new Navigation(page).link(labels.plural)).toBeVisible();

    const yachts = await new RecordIndexPage(page, { plural, label: labels.singular }).open();
    const id = await yachts.create('Калиакра');
    await expect(yachts.table.row(id)).toBeVisible();
    expect((await customRecords(modelApi.rest, { namePlural: plural }).get(id)).name).toBe(
      'Калиакра',
    );
  });

  test('shows a field of each type on a record', async ({ page, dataModel, modelApi }) => {
    const ship = await shipWithFields(dataModel);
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
    const owner = await modelApi.companies.create(companyInput());
    const record = await customRecords(modelApi.rest, ship).create({
      name: 'Калиакра',
      captain: 'Иван Петров',
      crew: 12,
      price: { amountMicros: 1_500_000_000, currencyCode: 'EUR' },
      launchedOn: '2026-05-01',
      inspectedAt: '2026-12-01T10:00:00.000Z',
      size: 'LARGE',
      tags: ['SMALL', 'LARGE'],
      seaworthy: true,
      ownerId: owner.id,
    });

    const shown = await new RecordPage(page).open(ship.nameSingular, record.id);

    await expect(shown.heading).toHaveText('Калиакра');
    for (const [label, value] of [
      ['Капитан', 'Иван Петров'],
      ['Екипаж', '12'],
      ['Цена', '€1.5k'],
      ['Пуснат', 'May 1, 2026'],
      ['Преглед', 'Dec 1, 2026 10:00 AM'],
      ['Размер', 'Голям'],
      ['Етикети', 'Малък'],
      ['Годен', 'True'],
      ['Собственик', owner.name],
    ] as const) {
      await expect(page.getByText(label, { exact: true }), label).toBeVisible();
      await expect(
        page.getByText(value, { exact: true }).first(),
        `${label}: ${value}`,
      ).toBeVisible();
    }
    await modelApi.companies.destroy(owner.id);
  });

  test('gets a field added in the settings on its records, with the values the API gives it', async ({
    page,
    dataModel,
    modelApi,
  }) => {
    const ship = await dataModel.createObject();
    const ships = customRecords(modelApi.rest, ship);
    const record = await ships.create({ name: 'Калиакра' });
    const label = `Пристанище ${uniqueLetters()}`;

    await new DataModelSettings(page).addTextField(ship.namePlural, label);

    const field = (await dataModel.fieldsOf(ship.id)).find((one) => one.label === label);
    expect(field, 'the field is in the data model').toMatchObject({ type: 'TEXT', isActive: true });
    await ships.update(record.id, { [field?.name ?? '']: 'Варна' });
    await new RecordPage(page).open(ship.nameSingular, record.id);
    // The first of each is the field; the timeline names the change after it.
    await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Варна', { exact: true }).first()).toBeVisible();
  });

  // Twenty's guide: a deactivated field "disappears" in the app, and its data is kept.
  // Turned on again, it stays off the page until an admin shows it in the page's layout,
  // whose "visible" setting covers new fields only, so this goes no further than turning
  // it off.
  test('hides a deactivated field on a record, while the API keeps its value', async ({
    page,
    dataModel,
    modelApi,
  }) => {
    const ship = await dataModel.createObject();
    const captain = await dataModel.createField(ship.id, {
      type: 'TEXT',
      name: 'captain',
      label: 'Капитан',
    });
    const ships = customRecords(modelApi.rest, ship);
    const record = await ships.create({ name: 'Калиакра', captain: 'Иван Петров' });
    const shown = await new RecordPage(page).open(ship.nameSingular, record.id);
    await expect(page.getByText('Иван Петров', { exact: true })).toBeVisible();

    await dataModel.updateField(captain.id, { isActive: false });
    await page.reload();

    await expect(shown.heading).toHaveText('Калиакра', { timeout: PAGE_LOAD });
    await expect(page.getByText('Капитан', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Иван Петров', { exact: true })).toHaveCount(0);
    expect((await ships.get(record.id)).captain).toBe('Иван Петров');
  });

  test('leaves the sidebar while deactivated, comes back, and is gone once deleted', async ({
    page,
    dataModel,
  }) => {
    const ship = await dataModel.createObject();
    const link = (await openApp(page)).link(ship.labelPlural);
    await expect(link).toBeVisible();

    await dataModel.updateObject(ship.id, { isActive: false });
    await openApp(page);
    await expect(link).toHaveCount(0);

    await dataModel.updateObject(ship.id, { isActive: true });
    await openApp(page);
    await expect(link).toBeVisible();

    await dataModel.deleteObject(ship.id);
    await openApp(page);
    await expect(link).toHaveCount(0);
  });

  test('is not in the sidebar of a member whose role is kept from it, while another object is', async ({
    browser,
    request,
    dataModel,
    modelRoles,
    modelAdminToken,
    password,
  }) => {
    const ship = await dataModel.createObject();
    const boat = await dataModel.createObject(objectNames('qaBoat', ['Лодка', 'Лодки']));
    const role = await modelRoles.create();
    await modelRoles.limitObject(role, ship.nameSingular, NO_ACCESS);
    const token = await signInMember(
      request,
      password,
      modelAdminToken,
      MODEL_MEMBER,
      MODEL_WORKSPACE,
    );
    const memberId = await memberIdOf(request, token);
    await modelRoles.assign(role, memberId);
    const context = await browser.newContext({
      baseURL: MODEL_WORKSPACE.url,
      storageState: { cookies: [], origins: [] },
    });
    const theirs = await context.newPage();

    await new SignInPage(theirs, MODEL_WORKSPACE.url).signIn(MODEL_MEMBER.email, password);
    await expect(theirs.getByRole('button', { name: MODEL_WORKSPACE.name })).toBeVisible({
      timeout: PAGE_LOAD,
    });

    const sidebar = new Navigation(theirs);
    await expect(sidebar.link(boat.labelPlural)).toBeVisible();
    await expect(sidebar.link(ship.labelPlural)).toHaveCount(0);

    // The member stays in the workspace for the next run, with the role every member starts with.
    await modelRoles.assign(await modelRoles.idOf('Member'), memberId);
    await context.close();
  });
});
