# Test strategy

How this project decides what to test, at which level, and when a change is good enough to merge.

## System under test

[Twenty](https://github.com/twentyhq/twenty) 2.74, an open-source CRM, running in Docker with several workspaces, each on its own subdomain, as on Twenty's cloud ([ADR 0001](adr/0001-run-twenty-with-multiple-workspaces.md)). The scenarios follow a sales team using a B2B SaaS product: companies, people and opportunities, a team with different roles, and an administrator who manages access and the data model.

**In scope**
- Records (companies, people, opportunities, tasks, notes) through the REST and GraphQL APIs and the UI
- Accounts and access: sign-in, password reset, invitations, roles, permissions per object and field, API keys
- Isolation between workspaces (tenants)
- The UI where the risk is in the browser: the data grid, views with filters and sorts, the kanban board, the record page, search, the text editor, CSV import
- The data model: custom objects and fields
- Webhooks and real-time updates between users
- Transactional emails (password reset, invitations)
- Accessibility of key pages, visual regressions of key screens, basic performance

**Out of scope**
- Enterprise features: SSO, custom domains, row-level permissions, record sharing, audit logs, validation rules
- Billing, and features that need a paid model provider (AI agents and chat)
- Email and calendar sync with Google or Microsoft accounts
- Twenty's own unit and integration tests
- Load testing: one container on a CI runner says nothing about production capacity

## Risks and priorities

Each risk gets a priority from its business impact. Priority decides the order of work and the depth of coverage.

| Risk | Impact if it happens | Priority | Covered by |
|---|---|---|---|
| One workspace reads or changes another workspace's data | Data breach across customers, the worst failure for a SaaS product | **P1** | A second workspace with its own admin and API key ([ADR 0001](adr/0001-run-twenty-with-multiple-workspaces.md)) · API: its key works on its own records, but cannot read, change or delete the suite's records by id, nor find, change or delete them through a filter, over REST and GraphQL; the suite's admin gets no token for its address ✅ · UI in three browsers: the suite's session does not open its records, and the suite's admin cannot sign in at its address ✅ |
| Roles and permissions are not enforced | Users see or change data they should not; admins lose control of the workspace | **P1** | API: a member works with records but may not see or change roles and API keys, give themselves the Admin role or add a webhook; the Views permission decides who changes shared views ✅ · roles that may only read an object, may not delete from it or have no access to it, over REST and GraphQL and through a related record ✅ · a hidden field is left out of reads and refused in filters and writes, a read-only field is refused in writes ✅ · a revoked API key stops at once, a key cannot get a role that is not for keys, nor make keys ✅ · UI in three browsers: a member has only their own settings and is sent back from the workspace's settings opened by address; a role that may only read companies sees them but is offered no way to add, change or delete one; a hidden field is not in the table, its columns or filters, and its value is not on the record page; a member may delete a shared view, a role without the Views permission is not offered to ✅ |
| Access goes on after it should end: a forged or expired token, a logged-out device, a removed member | A stolen or old credential keeps reading customer data; an admin cannot cut someone off | **P1** | API: an access token with a changed signature, or changed to name another workspace, is refused over REST and GraphQL; an API key stops working once it expires; since 2.65.0 a sign-in returns no refresh token, and renewal refuses an access token or a changed one in its place ✅ · UI: logging out the other devices signs that browser out; a member taken out of the workspace loses access at once, in the browser and over the API ✅ · two-factor sign-in: a member turns it on from the profile with a code from their app and then signs in with one, a wrong code keeps them out; over the API a password alone, a wrong code or a code already used gives no tokens ✅ · backup codes: ten come with the setup, each signs in once, also in lower case and without dashes, never for another member, and only one of two sent at once; new ones take a code from the app and replace the old ones; the member gets an email for each use; five tries in 15 minutes; in the UI a member who lost their app signs in with one ✅ |
| Records are lost or saved wrongly (create, update, delete, restore) | Lost customer data and sales history | **P1** | API: create, read, update and delete companies, people and opportunities over REST and GraphQL; relations; validation; Cyrillic, markup and long values ✅ ([#31](https://github.com/Nikolay-Chillev/twenty-qa/issues/31) open) · filters, sorting with Cyrillic, cursor paging, bulk create, update and delete, trash, restore and permanent delete ✅ ([#34](https://github.com/Nikolay-Chillev/twenty-qa/issues/34) open) |
| A user cannot get in: sign-in, password reset, invitations | Team cannot work; support load | **P1** | Every role signs in in the setup project ✅ · UI: sign-in with a password, a wrong password refused, sign-up without an invitation refused, signing out ends the session and its copies, password reset from the email back into the app with only the new password working, a reset link used once ✅ · invitations: an invited person joins from the email as a Member, an invitation is resent and removed, a member may not invite ✅ · email: password reset and invitation links ✅ |
| API contracts change under integrations | Integrations and automations break silently | **P2** | Zod contracts for companies, people and opportunities, checked on every REST and GraphQL response ✅ |
| The data grid, kanban or record page misbehave | Users cannot manage their pipeline | **P2** | UI in three browsers: records from the API show in the table, a cell edited in the table reaches the API, a record added with Create is saved, a record opens in the side panel, a person's page links to their company, the sidebar opens each object ✅ · views: a Cyrillic filter and a sort show what the API returns, a saved view keeps its filter and sort after a reload and is listed for the member, a view's filter is changed, a view is renamed and deleted ✅ ([#132](https://github.com/Nikolay-Chillev/twenty-qa/issues/132) open: a change not saved yet is lost when anyone adds a view) · the opportunities board: each deal in the column of its stage with its amount; a deal dragged to another column changes its stage and one dragged within a column keeps its place, after a reload too; a deal added in a column gets its stage; the column totals follow the deals; a read-only role is offered no drag and cannot move a deal ✅ · search, over the API and with Ctrl+K: companies, people and opportunities by name; Cyrillic by the start of a word in any case, and not Latin letters that look the same; a rename followed and a deleted record left out; nothing of another workspace; a role finds only the objects it may read ✅ |
| Notes, tasks and files are lost, leak or run code | The team loses what it knows about a customer; a note or a file runs code in a colleague's browser | **P2** | API: a note keeps its headings, lists, links and Cyrillic as Markdown and as rich text; a note on a company and a person is listed for each; a task with a due date and an assignee is on the record and the assignee's list; a task marked done stays done ✅ · files: a file attached to a company downloads unchanged under its Cyrillic name; over 1 GiB is refused, naming the limit; an upload larger than declared is cut off; HTML is served as a download with `nosniff`; an SVG loses its script; the download link lasts a day and signs nobody in; notes, tasks and files follow their own permissions, and attachments are left out for a role without them ✅ · UI in three browsers: a note written on a company's page keeps its heading, list, link and Cyrillic over the API and after a reload; a task with a due date and an assignee is on the company and in the assignee's "Assigned to Me" view; a task ticked done stays done; a file added on the page is listed and downloads unchanged; markup in a note, a task title and a file name is shown as text and never runs ✅ |
| Import of contacts corrupts or drops data, or an export runs formulas | Bad data from the first day; a spreadsheet that runs what a record holds | **P2** | UI: a file of companies with Cyrillic, quotes, commas and empty cells reads as in the file; a row with an error is flagged by field, and only the valid rows are imported; an email twice in the file is flagged, and a known email updates that person; columns go to the fields the user chooses, and a column left unmatched is not imported · export: the records and columns of the view, in UTF-8 with a BOM; values starting with `=`, `+`, `-` or `@` exported as text; a file exported and imported back leaves the record as it was ✅ ([#131](https://github.com/Nikolay-Chillev/twenty-qa/issues/131) open: in WebKit the export downloads nothing) |
| Changes to the data model break records, the API or the UI | Admin changes take the workspace down | **P2** | API, in a workspace of its own, one test at a time: a custom object is served over REST and GraphQL as soon as it is made, with create, update, trash, restore and destroy; renamed, it keeps its records at the new address only; deleted, it leaves the API and frees its names; deactivated, it keeps its records and the API still serves them; names that are taken, reserved or not in camelCase are refused; a role may be kept from it, and a role without the data model permission may not change the model; fields of type text, number, currency, date, date and time, select, multi-select and boolean hold a value written over REST or GraphQL, and refuse a value of the wrong type by the field's name; a relation links both ways and is cleared when the other record is destroyed; a field renamed keeps its values, deactivated stays in the API, deleted leaves it; a select's renamed option is followed by its records, and one taken away empties them; a field on a standard object ✅ · UI in three browsers, in the same workspace: an object added in the settings with labels in Cyrillic gets Latin API names, is in the sidebar and takes a record made in the app; a record's page shows a field of each type, a relation too; a field added in the settings is on the record with the value the API gives it; a deactivated field leaves the record's page while the API keeps its value; a deactivated or deleted object leaves the sidebar; a member whose role is kept from an object does not have it in the sidebar ✅ |
| Webhooks miss events or send data to the wrong place | Integrations go out of sync or leak data | **P2** | Planned (Workspace) |
| A new Twenty version breaks what worked | Regressions reach users of a fast-moving product | **P2** | Pinned image, weekly bumps proven by CI · canary run on the latest version planned ([ADR 0004](adr/0004-pin-twenty-and-watch-new-versions.md)) |
| Updates by one user do not reach another in real time | Users work on stale data | **P3** | Planned (Workspace) |
| Accessibility barriers | Excluded users; non-compliance with the European Accessibility Act | **P3** | Planned (Quality) |
| Visual regressions in key screens | A broken layout reaches users | **P3** | Planned (Quality) |
| Slow pages or API | Lower productivity | **P3** | Planned (Quality) |

## Test levels

```
            UI journeys (Playwright)          few, slow, only what needs a browser
        Email checks (Mailpit)                each journey that sends mail
    API tests (REST + GraphQL)                most rules: records, access, isolation
 Smoke tests                                  "is the environment usable?"
Unit tests of the framework                   fast, no environment
```

- **Unit**: the framework's own logic (settings, addresses, mail queries). No environment, run in milliseconds.
- **Setup**: the workspace, a user per role and an API key, created through Twenty's API before anything else; it fails first when the environment is broken.
- **Smoke**: REST and GraphQL answer with a valid key and refuse requests without one; a password reset email arrives.
- **API**: the bulk of the business rules. Fast, stable and precise about what failed.
- **Email**: the emails Twenty sends, read from Mailpit by a unique recipient.
- **UI**: only what needs a browser. Preconditions come from the API, and every role opens the app already signed in.
- **Non-functional**: accessibility scans with a baseline, screenshot comparisons, a performance smoke test that watches for regressions, not absolute numbers.

## Design principles

1. **Set up through the API, verify through the interface under test.** A UI test never clicks through steps it does not verify.
2. **Every test owns its data.** Records with unique names, unique email addresses, so tests run in any order and in parallel. Changes to the data model run serially.
3. **No fixed waits.** No `waitForTimeout`, `networkidle` or `force`; web-first assertions and polling with a timeout.
4. **Responses are contracts.** Every API response is checked against a Zod schema, so a changed shape fails clearly.
5. **Fixtures, not inheritance.** Clients, users and mailboxes come from Playwright fixtures; no wrappers around Playwright's own API.
6. **Failures explain themselves.** Traces, screenshots and videos are kept on failure, and all HTTP traffic goes through Playwright's request context, so it is in the trace.
7. **Types are checked.** Playwright strips TypeScript types without checking them, so CI runs `tsc` and type-aware lint rules, including one against a missing `await`.

## Test data

- The setup project creates `QA Workspace`, an admin and a member, and an API key with the Admin role, the way the app does it ([README](../README.md#test-data)). Twenty has no seed command in production mode.
- A new workspace comes with sample companies and people; tests may read them but never rely on them.
- Names and addresses are Bulgarian, in Cyrillic, to exercise encoding, search and sorting beyond ASCII.
- No real personal data; every email goes to `example.com` and is caught by Mailpit.

## Environments

One environment definition for local runs and CI: Twenty's server and worker, Postgres, Redis and Mailpit in Docker Compose, every image pinned by digest ([ADR 0002](adr/0002-test-twenty-in-docker-pinned-by-digest.md)). A few settings deviate from Twenty's defaults so a test suite can run against it ([ADR 0005](adr/0005-adjust-the-environment-for-automated-runs.md)); they are listed in the [README](../README.md#test-environment).

Known limitations:
- `/healthz` is a liveness check and reports OK while the database is down, by design ([twentyhq/twenty#28763](https://github.com/twentyhq/twenty/issues/28763)), so readiness is checked with a real API call.
- Raised rate limits and throttles mean their defaults are not exercised by ordinary tests; a test that needs a limit sets one on its own workspace.

## Execution

| When | What runs | Where |
|---|---|---|
| Every pull request and push to `main` | Lint, type and format checks, then unit, setup, API and UI tests in Chromium against a fresh environment, summed up in the `CI passed` check (tests are skipped for documentation-only changes) | GitHub Actions |
| Every night at 02:30 UTC, and by hand | Everything against a fresh environment: unit, setup and API tests, and the UI in Chromium, Firefox and WebKit, one job and environment per browser; the Allure report is published with its history | GitHub Actions |
| On the latest Twenty (planned) | API and UI smoke tests against the newest image, not blocking | GitHub Actions |
| Locally | `./scripts/start.sh`, then `npm test` | Developer machine |

## Merge and release criteria

Every change reaches `main` through a pull request whose `CI passed` check is green; a branch ruleset will enforce it once the repository is public.

A pull request is merged when:
- CI is green: lint, types and all tests
- new tests are independent and have no fixed waits
- documentation is updated where behaviour or setup changed

In CI a failed test is retried once so the report can tell a flaky test from a broken one, but a flaky test still fails the run.

v1.0 is released when the P1 and P2 risks above have API coverage, P1 journeys have UI coverage, the nightly run covers three browsers, and ten consecutive nightly runs pass.

## Reporting

- **[Allure report](https://nikolay-chillev.github.io/twenty-qa/)** published after every run on `main`, with trends across runs; every CI run also keeps the Playwright HTML report and the raw Allure results for 14 days
- **Findings** in Twenty or the environment: GitHub issues labelled `finding`, summarised in [findings.md](findings.md)
- **Decisions**: [architecture decision records](adr/)
