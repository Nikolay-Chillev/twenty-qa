# Twenty QA

[![CI](https://github.com/Nikolay-Chillev/twenty-qa/actions/workflows/ci.yml/badge.svg)](https://github.com/Nikolay-Chillev/twenty-qa/actions/workflows/ci.yml)
[![Nightly](https://github.com/Nikolay-Chillev/twenty-qa/actions/workflows/nightly.yml/badge.svg)](https://github.com/Nikolay-Chillev/twenty-qa/actions/workflows/nightly.yml)
[![Allure report](https://img.shields.io/badge/Allure-report-orange)](https://nikolay-chillev.github.io/twenty-qa/)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

Test automation for [Twenty](https://github.com/twentyhq/twenty), an open-source CRM, written in TypeScript with Playwright. The suite covers what a QA team at a B2B SaaS company would care about: the REST and GraphQL APIs and their contracts, roles and permissions, the data grid, kanban and editor in the UI, transactional emails, accessibility and performance. Everything runs against a disposable Docker environment and in CI.

> Work in progress. The plan is tracked in the [milestones](https://github.com/Nikolay-Chillev/twenty-qa/milestones).

## Environment

| Service | Image | URL |
|---|---|---|
| Twenty 2.74.0 (server and worker) | [twentycrm/twenty](https://hub.docker.com/r/twentycrm/twenty) | API: http://localhost:3000<br>Test workspace: http://qa.localhost:3000 |
| Postgres 16 and Redis 8 | official images | internal only |
| Mailpit (catches all outgoing email) | [axllent/mailpit](https://github.com/axllent/mailpit) | http://localhost:8026 |

All images are pinned by digest, so a run always tests the same build.

### Test environment

The environment differs from a default Twenty installation in a few places, all set in [`docker-compose.yml`](docker-compose.yml) ([ADR 0005](docs/adr/0005-adjust-the-environment-for-automated-runs.md)):

| Setting | Twenty default | Here | Why |
|---|---|---|---|
| `EMAIL_DRIVER` and SMTP | emails are only logged | sent to Mailpit | Tests open password reset and invitation emails |
| `API_RATE_LIMITING_LONG_LIMIT` | 100 requests per minute, shared by all API keys of a workspace | 100,000 | The suite seeds its data through the API of one workspace |
| `API_RATE_LIMITING_SHORT_LIMIT` | 100 requests per second | 1,000 | Same |
| `INVITATION_SENDING_BY_EMAIL_THROTTLE_LIMIT` | 10 invitations per address per week | 1,000 | Invitation tests resend to the same addresses |
| `INVITATION_SENDING_BY_WORKSPACE_THROTTLE_LIMIT` | 500 invitations per workspace per week | 100,000 | Every run invites users |
| `EMAIL_SEND_WORKSPACE_DAILY_LIMIT` | 1,000 emails per workspace per day | 100,000 | A local environment is reused across many runs |
| `IS_MULTIWORKSPACE_ENABLED` | one workspace on `localhost` | several, each on its own subdomain | As on Twenty's cloud; needed to test tenant isolation ([ADR 0001](docs/adr/0001-run-twenty-with-multiple-workspaces.md)) |
| `IS_WORKSPACE_CREATION_LIMITED_TO_SERVER_ADMINS` | only server admins create workspaces | anyone may | Tests create a second workspace when they need one |

Other limits (email send rate, webhook calls, workflow runs) keep their defaults. One cannot be raised by a setting: a sender may invite 50 addresses of their own email domain and 20 others a day. The admin invites addresses at `example.com`, its own domain, and a run in CI sends about ten invitations per job; a local environment reused for many runs on one day can reach the 50, and invitations are then refused with "Too many workspace invitations sent" until the next day.

**Readiness.** `/healthz` is a liveness check: it reports OK as soon as the server process is up, before the API can serve requests and with the database down ([by design](https://github.com/twentyhq/twenty/issues/28763)). So the server's health check asks the GraphQL API a question that needs the database. The worker sends emails and calls webhooks; it counts as ready once its email queue consumer is connected to Redis. `scripts/start.sh` returns only when both are healthy.

## Getting started

Requirements: Docker with Compose v2.

```bash
./scripts/start.sh
```

The first start runs the database migrations and takes about 90 seconds. Stop the environment with `docker compose down`, or add `-v` to also drop its data.

## Running the tests

Requirements: Node.js 24 and the environment above.

```bash
npm ci
npx playwright install --with-deps chromium firefox webkit
npm test
```

| Command | What it does |
|---|---|
| `npm test` | Runs all Playwright projects: unit, setup, API and the UI in Chromium, Firefox and WebKit |
| `npm test -- --project=api --project=chromium` | Only some projects; the setup project runs first whenever a project needs it, and a browser's tests that add views run last, as `chromium-views` |
| `npm test -- --project=chromium --no-deps tests/ui/board.spec.ts` | One file in one browser, with the state the setup project saved earlier. Without `--no-deps`, the setup and the tests that add views run as well, whatever file is named |
| `npm run report` | Builds the Allure report from `allure-results` and opens it; local results add up across runs until the folder is deleted |
| `npm run lint` | ESLint with type-aware rules, including Playwright's |
| `npm run typecheck` | `tsc`; Playwright strips types without checking them |
| `npm run format:check` | Prettier |

Staged files are linted and formatted before each commit (husky and lint-staged).

Settings come from environment variables and are validated on start: `TWENTY_URL` (default `http://localhost:3000`), `MAILPIT_URL` (default `http://localhost:8026`) and `TWENTY_PASSWORD`. Variables in `.env` are read too; the process environment wins.

### Test data

Twenty has no seed command in production mode, so the `setup` project creates everything through the API, the way the app does, before any other test runs:

| What | Value |
|---|---|
| Workspace | `QA Workspace` on `http://qa.localhost:3000`, activated |
| Admin (owns the workspace) | `admin@example.com`, Мария Иванова |
| Member (joined through the invite link) | `member@example.com`, Георги Петров |
| Password of both | `TWENTY_PASSWORD`, generated into `.env` by `scripts/start.sh` |
| API key with the Admin role | saved with the workspace id in `playwright/.auth/workspace.json` |
| Another customer's workspace, for the isolation tests | `Other Workspace` on `http://other.localhost:3000`, owned by `other-admin@example.com`, Петя Стоянова; its id and an API key with its Admin role in `playwright/.auth/other-workspace.json` |
| A workspace for the tests that change the data model | `Data Model Workspace` on `http://model.localhost:3000`, owned by `model-admin@example.com`, Радост Тодорова; its id and an API key with its Admin role in `playwright/.auth/model-workspace.json`, and the admin's signed-in state in `model-admin.json`. A member, `model-member@example.com`, Стоян Николов, joins it in the first test that needs one |

Both users are taken through onboarding and signed in once in the browser; their state is saved in `playwright/.auth/`, so UI tests open the app already signed in (as the admin, unless a test picks another role). Runs against an existing environment reuse the users, the workspace and a working API key.

### Writing tests

Tests import `test` and `expect` from [`src/fixtures`](src/fixtures/index.ts), which adds:

| Fixture | What it gives a test |
|---|---|
| `otherWorkspace` | The id and API key of another customer's workspace, for the isolation tests; `apiFor()` gives its records API |
| `dataModel`, `modelApi`, `modelRoles` | Objects and fields, records and roles in the workspace kept for the data model tests; what a test adds is removed after it. `customRecords()` in [`src/api/data-model.ts`](src/api/data-model.ts) gives the records API of a custom object |
| `api` | REST clients for companies, people and opportunities with the suite's API key: CRUD, trash and restore, lists with filters and paging, bulk operations; every response is checked against a Zod schema in [`src/schemas`](src/schemas/records.ts) |
| `gql` | The same records through GraphQL; each query asks for exactly the fields its schema checks |
| `anonymous` | The REST API without credentials |
| `mailbox` | A unique email address and `waitForEmail()`, read from Mailpit |
| `adminToken`, `password` | For `/metadata` calls an API key cannot make, such as invitations |
| `memberToken` | The member's access token, for calls made with the built-in Member role |
| `roles` | Custom roles with object, field and other permissions, and API keys with a role; the roles and keys a test makes are removed after it. `apiFor()` and `graphqlFor()` give the records API with any token |
| `views` | Saved views of the tables over `/metadata`: finds an object's own view, creates a view with filters, reads what a view saved; the views a test creates are removed after it |
| `memberPage` | A second browser signed in as the member, next to the admin's `page` |
| `newMember` | A member made for one test, with the test's mailbox address, so it can sign out or change its password without touching the suite's users; removed from the workspace afterwards |
| `guestPage` | A second browser with no session, for someone who has no account yet |
| `signInWithRole` | Gives `newMember` a role, e.g. one from `roles`, and returns a second browser signed in as them through the sign-in page |
| `invitee` | Someone to invite: the test's mailbox; their pending invitations, and the member they became if they joined, are removed afterwards |

UI tests use the components in [`src/ui`](src/ui): the sign-in, invitation and password reset pages, the settings with their members section, the devices on the profile and the setup of two-factor sign-in, the sidebar, the command menu and its search, the board (a card by its record id, its column by the header above it, and dragging a card with the mouse), the record table (a row by its record id, a cell by the column header above it, since Twenty's table has no table roles), the bar above it with filters, sorts and saved views, and the record page. Records open in Twenty's side panel. Tests that work with views open the table on the object's own view by its id: Twenty opens `/objects/companies` on the first view in the list, and a newly saved view goes first. Pages get 30 seconds to load and UI tests 60, as every fresh browser loads the whole front end; locally the suite runs on four workers for the same reason.

Test data comes from the factories in [`src/data/factories.ts`](src/data/factories.ts): Bulgarian people and companies in Cyrillic, unique per test. A bug found in Twenty is covered by a test marked `test.fail` with a link to its finding, so the suite stays green while the bug exists and reports an unexpected pass once it is fixed.

GraphQL calls go through [`graphql()`](src/api/graphql.ts), which fails on GraphQL errors even when the HTTP status is 200. All HTTP traffic, Mailpit included, goes through Playwright's request context, so it shows up in traces.

## Continuous integration

Every pull request and every push to `main` runs [`ci.yml`](.github/workflows/ci.yml):

1. Lint, type check and format check
2. A fresh Twenty and Mailpit started with `scripts/start.sh`
3. The unit, API and UI tests, the UI in Chromium, the setup project first

Every night, [`nightly.yml`](.github/workflows/nightly.yml) runs the whole suite with the UI tests in Chromium, Firefox and WebKit, each browser in its own job against its own fresh environment. It can also be started by hand from the Actions tab.

The HTML report and the Allure results are kept as artifacts of the run, and the container logs too when something fails. After every run on `main` and every nightly run, the [Allure report](https://nikolay-chillev.github.io/twenty-qa/) is published to GitHub Pages with the history of earlier runs ([`report.yml`](.github/workflows/report.yml)), so trends and flaky tests show across runs. In CI a failed test is retried once so the report can tell a flaky test from a broken one, but the run still fails. Changes to documentation only skip the tests. A single `CI passed` check sums up the run.

## Documentation

- [Test strategy](docs/test-strategy.md): scope, risks and priorities, test levels, environments, merge and release criteria
- [Findings](docs/findings.md): what the suite found in Twenty and its environment
- [Architecture decision records](docs/adr/): why Twenty, TypeScript and Playwright, multiple workspaces, pinning and the environment's deviations

## License

[MIT](LICENSE)
