import path from 'node:path';

import { config, workspaceUrl } from '../config';

export type Role = 'admin' | 'member';

export interface TestUser {
  role: Role;
  email: string;
  firstName: string;
  lastName: string;
}

/** One user per built-in role. The admin creates and owns the workspace. */
export const USERS: Record<Role, TestUser> = {
  admin: { role: 'admin', email: 'admin@example.com', firstName: 'Мария', lastName: 'Иванова' },
  member: { role: 'member', email: 'member@example.com', firstName: 'Георги', lastName: 'Петров' },
};

export const WORKSPACE_NAME = 'QA Workspace';
export const WORKSPACE_SUBDOMAIN = 'qa';

/** Where the workspace's app lives, e.g. http://qa.localhost:3000; the API answers on any host. */
export const WORKSPACE_URL = workspaceUrl(config.TWENTY_URL, WORKSPACE_SUBDOMAIN);

const authDir = path.join(__dirname, '..', '..', 'playwright', '.auth');

/** Signed-in browser state of a role, saved by the setup project. */
export const storageStateOf = (role: Role): string => path.join(authDir, `${role}.json`);

/** Workspace id and API key, saved by the setup project. */
export const workspaceFile = path.join(authDir, 'workspace.json');

/** A customer's workspace on its own subdomain, with the admin who owns it. */
export interface Tenant {
  name: string;
  subdomain: string;
  /** Where its app lives, e.g. http://qa.localhost:3000 */
  url: string;
  admin: TestUser;
  /** Where the setup project saves its id and API key. */
  file: string;
}

/** The workspace the suite tests. */
export const SUITE_WORKSPACE: Tenant = {
  name: WORKSPACE_NAME,
  subdomain: WORKSPACE_SUBDOMAIN,
  url: WORKSPACE_URL,
  admin: USERS.admin,
  file: workspaceFile,
};

/** Another customer's workspace, which nothing of the suite's workspace may reach. */
export const OTHER_WORKSPACE: Tenant = {
  name: 'Other Workspace',
  subdomain: 'other',
  url: workspaceUrl(config.TWENTY_URL, 'other'),
  admin: {
    role: 'admin',
    email: 'other-admin@example.com',
    firstName: 'Петя',
    lastName: 'Стоянова',
  },
  file: path.join(authDir, 'other-workspace.json'),
};

/**
 * A workspace of their own for the tests that change the data model. A change to an
 * object locks its table and holds back the next change to the workspace's model, and
 * two at once may end in a deadlock: here they disturb no other test, and take turns
 * (`MODEL_LOCK`).
 */
export const MODEL_WORKSPACE: Tenant = {
  name: 'Data Model Workspace',
  subdomain: 'model',
  url: workspaceUrl(config.TWENTY_URL, 'model'),
  admin: {
    role: 'admin',
    email: 'model-admin@example.com',
    firstName: 'Радост',
    lastName: 'Тодорова',
  },
  file: path.join(authDir, 'model-workspace.json'),
};

/**
 * The lock a test holds while it changes that workspace's data model, so that only one
 * does at a time, whatever file, project or browser it runs in (src/fixtures/lock.ts).
 */
export const MODEL_LOCK = path.join(authDir, 'data-model.lock');

/** A member of that workspace, for the tests of what a role sees of a new object. */
export const MODEL_MEMBER: TestUser = {
  role: 'member',
  email: 'model-member@example.com',
  firstName: 'Стоян',
  lastName: 'Николов',
};

/** Signed-in browser state of that workspace's admin, saved by the setup project. */
export const MODEL_ADMIN_STATE = path.join(authDir, 'model-admin.json');
