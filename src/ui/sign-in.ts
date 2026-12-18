import { expect, type Locator, type Page } from '@playwright/test';

import { PAGE_LOAD } from './record-table';

/**
 * Waits for the sign-in form, which shows once the page has loaded the whole app. Before
 * 2.57.0 the page now and then stayed on its loader for good (finding #57), and the suite
 * reloaded it; a hang now fails the test.
 */
async function waitForForm(field: Locator): Promise<void> {
  await expect(field).toBeVisible({ timeout: PAGE_LOAD });
}

/**
 * The workspace's welcome page, at its own address: one form that asks for the email
 * first, then for a password to sign in, or to sign up when the email has no account.
 */
export class SignInPage {
  readonly email: Locator;
  readonly password: Locator;
  readonly signInButton: Locator;
  readonly signUpButton: Locator;

  /** `home` is where the page lives, relative to the test's base URL or absolute. */
  constructor(
    readonly page: Page,
    private readonly home = '/',
  ) {
    this.email = page.getByRole('textbox', { name: 'Email', exact: true });
    // Signing in asks for "Password"; signing up, since 2.72, for "Create a password".
    this.password = page.getByRole('textbox', { name: /^(Password|Create a password)$/ });
    this.signInButton = page.getByRole('button', { name: 'Sign in', exact: true });
    this.signUpButton = page.getByRole('button', { name: 'Sign up', exact: true });
  }

  /** A message the app shows in its notifications, e.g. "Wrong password." */
  notice(text: string): Locator {
    return this.page.getByRole('status').filter({ hasText: text });
  }

  async open(): Promise<this> {
    // Right after a sign-out the app is still on its way to this page, and Firefox then
    // aborts a navigation to it (NS_BINDING_ABORTED); what counts is that the form shows.
    await this.page.goto(this.home).catch((error: unknown) => {
      if (!/interrupted|NS_BINDING_ABORTED/.test(String(error))) throw error;
    });
    await waitForForm(this.email);
    return this;
  }

  async enterEmail(email: string): Promise<void> {
    await this.email.fill(email);
    await this.page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(this.password).toBeVisible();
  }

  async signIn(email: string, password: string): Promise<void> {
    await this.open();
    await this.enterEmail(email);
    await this.password.fill(password);
    await this.signInButton.click();
  }

  /** The step after the password for a user with two-factor sign-in. */
  get codeStep(): Locator {
    return this.page.getByText('Verify code from the app', { exact: true });
  }

  /** Types the code from the authenticator app and submits it. */
  async enterCode(code: string): Promise<void> {
    await expect(this.codeStep).toBeVisible();
    await this.page.getByRole('textbox').first().click();
    await this.page.keyboard.type(code);
    await this.page.getByRole('button', { name: 'Submit' }).click();
  }

  /** Signs in with a backup code instead, as someone who has lost their authenticator app. */
  async enterBackupCode(code: string): Promise<void> {
    await expect(this.codeStep).toBeVisible();
    await this.page.getByText('Lost your authenticator?', { exact: true }).click();
    await this.page.getByPlaceholder('XXXXX-XXXXX-XXXXX-XXXXX').fill(code);
    await this.page.getByRole('button', { name: 'Continue', exact: true }).click();
  }

  /** Asks for the reset email from the password step, as a user who forgot it does. */
  async forgotPassword(email: string): Promise<void> {
    await this.open();
    await this.enterEmail(email);
    await this.page.getByRole('button', { name: 'Forgot your password?' }).click();
    // The same answer whether or not the address has an account.
    await expect(
      this.notice('If this email is registered, a password reset link has been sent'),
    ).toBeVisible();
  }
}

/**
 * The page an invitation link opens: the welcome page's form under "Join <workspace>
 * team", with the invited address filled in. Signing up leads on to the profile form.
 */
export class InvitationPage {
  readonly form: SignInPage;
  readonly firstName: Locator;

  constructor(readonly page: Page) {
    this.form = new SignInPage(page);
    this.firstName = page.getByRole('textbox', { name: 'First Name' });
  }

  heading(workspace: string): Locator {
    return this.page.getByText(`Join ${workspace} team`, { exact: true });
  }

  async open(link: string): Promise<this> {
    await this.page.goto(link);
    await waitForForm(this.form.email);
    await expect(this.form.email).toHaveValue(/@/);
    return this;
  }

  /** Signs up with the invited address and a password. */
  async signUp(password: string): Promise<void> {
    await this.page.getByRole('button', { name: 'Continue', exact: true }).click();
    await this.form.password.fill(password);
    await this.form.signUpButton.click();
  }

  /**
   * Tries a link that may no longer be valid, as its invitee would: signs up if the page
   * offers the form for the invited address, then waits for the app's answer, a notice
   * or the profile form. A link refused outright, with a notice or by sending the user
   * to the sign-in page, ends at the first step.
   */
  async tryToJoin(link: string, password: string): Promise<void> {
    await this.page.goto(link);
    const answer = this.page.getByRole('status').or(this.firstName).first();
    const offered = async () => (await this.form.email.inputValue().catch(() => '')).includes('@');
    // A refused link sends the person to the plain sign-in page. Since 2.64.1 the link
    // itself opens /welcome, with the invite token, so only /welcome without it is a refusal.
    const sentAway = () => {
      const url = new URL(this.page.url());
      return url.pathname === '/welcome' && !url.searchParams.has('inviteToken');
    };
    await expect
      .poll(async () => (await offered()) || (await answer.isVisible()) || sentAway(), {
        message: 'the invitation form or a refusal',
        timeout: PAGE_LOAD,
      })
      .toBe(true);
    if ((await offered()) && !(await answer.isVisible())) {
      await this.signUp(password);
      await expect(answer).toBeVisible({ timeout: PAGE_LOAD });
    }
  }

  /** Signs up, then fills in the name Twenty asks a new member for. */
  async join(password: string, name: { firstName: string; lastName: string }): Promise<void> {
    await this.signUp(password);
    await expect(this.firstName).toBeVisible({ timeout: PAGE_LOAD });
    await this.firstName.fill(name.firstName);
    await this.page.getByRole('textbox', { name: 'Last name' }).fill(name.lastName);
    await this.page.getByRole('button', { name: 'Continue', exact: true }).click();
  }
}

/** The page a password reset link opens: the account's email and a new password. */
export class PasswordResetPage {
  readonly email: Locator;
  readonly newPassword: Locator;

  constructor(readonly page: Page) {
    this.email = page.getByRole('textbox', { name: 'Email', exact: true });
    this.newPassword = page.getByRole('textbox', { name: 'New Password', exact: true });
  }

  async open(link: string): Promise<this> {
    await this.page.goto(link);
    return this;
  }

  /** Sets the new password; the form takes it once the link checked out and showed the email. */
  async changePassword(password: string): Promise<void> {
    await expect(this.email).toHaveValue(/@/, { timeout: PAGE_LOAD });
    await this.newPassword.fill(password);
    await this.page.getByRole('button', { name: 'Change Password' }).click();
    await expect(this.page).not.toHaveURL(/\/reset-password\//);
  }
}
