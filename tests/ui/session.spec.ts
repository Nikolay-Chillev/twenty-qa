import { expect, test } from '@playwright/test';

import { type Role, storageStateOf, USERS } from '../../src/auth/users';

for (const role of ['admin', 'member'] satisfies Role[]) {
  test.describe(`${role} session`, () => {
    test.use({ storageState: storageStateOf(role) });

    test(`the ${role} opens the app already signed in`, { tag: '@smoke' }, async ({ page }) => {
      const user = USERS[role];
      await page.goto('/settings/profile');

      await expect(page).toHaveURL(/\/settings\/profile$/);
      // The settings a signed-in user gets; since 2.72 their sidebar has no workspace menu.
      await expect(page.getByRole('button', { name: 'Logout' })).toBeVisible();
      await expect(page.getByRole('textbox', { name: 'First Name' })).toHaveValue(user.firstName);
      await expect(page.getByRole('textbox', { name: 'Last Name' })).toHaveValue(user.lastName);
    });
  });
}
