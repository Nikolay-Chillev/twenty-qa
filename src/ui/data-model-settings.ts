import { expect, type Page } from '@playwright/test';

import { PAGE_LOAD } from './record-table';

/** Settings → Data model: where an admin adds objects and their fields. */
export class DataModelSettings {
  constructor(private readonly page: Page) {}

  /**
   * Adds an object with these labels. The app makes its API names from the labels, and
   * opens the new object's settings; returns the name in their address, which is also the
   * address of its records, e.g. `yahtiAbc` for "Яхти abc".
   */
  async addObject(singular: string, plural: string): Promise<string> {
    await this.page.goto('/settings/objects/new');
    const name = this.page.getByRole('textbox', { name: 'Singular' });
    // The first render loads the front end: a page load, not an assertion.
    await expect(name).toBeVisible({ timeout: PAGE_LOAD });
    await name.fill(singular);
    await this.page.getByRole('textbox', { name: 'Plural' }).fill(plural);
    await this.page.getByRole('button', { name: 'Save' }).click();
    await expect(this.page.getByRole('link', { name: 'See records' })).toBeVisible();
    return new URL(this.page.url()).pathname.split('/').at(-1) ?? '';
  }

  /** Adds a text field with this label to the object whose records are at `objectPlural`. */
  async addTextField(objectPlural: string, label: string): Promise<void> {
    await this.page.goto(`/settings/objects/${objectPlural}/new-field/configure`);
    // The name has no label of its own; its placeholder is an example, "Employees".
    const name = this.page.getByRole('textbox', { name: 'Employees' });
    await expect(name).toBeVisible({ timeout: PAGE_LOAD });
    await name.fill(label);
    await this.page.getByRole('button', { name: 'Save' }).click();
    // The app goes back to the object's settings, which list its fields.
    await expect(this.page.getByRole('link', { name: label, exact: true })).toBeVisible();
  }

  async close(): Promise<void> {
    await this.page.getByRole('button', { name: 'Close settings' }).click();
  }
}
