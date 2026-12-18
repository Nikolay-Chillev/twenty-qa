# Findings

Defects and risks found while testing Twenty and its environment. Each finding is a GitHub issue labelled [`finding`](https://github.com/Nikolay-Chillev/twenty-qa/issues?q=label%3Afinding) with steps to reproduce; this page is the summary. Findings record the Twenty version they were seen on.

**Source** separates what Twenty itself does (*product*) from how this environment is set up (*environment*).

| # | Finding | Severity | Source | Status |
|---|---|---|---|---|
| [#17](https://github.com/Nikolay-Chillev/twenty-qa/issues/17) | A request without a token gets 403, an invalid token 401 | Minor | Product | Open, covered by the API smoke tests |
| [#30](https://github.com/Nikolay-Chillev/twenty-qa/issues/30) | An amount with a currency code that does not exist is saved, and the app hides it | Major | Product | Fixed in 2.54.0 by [twentyhq/twenty#29126](https://github.com/twentyhq/twenty/pull/29126), after the report [twentyhq/twenty#28761](https://github.com/twentyhq/twenty/issues/28761); a test checks the refusal |
| [#31](https://github.com/Nikolay-Chillev/twenty-qa/issues/31) | Database errors reach API clients with table, constraint and index names | Minor | Product | Open, covered by expected failures |
| [#32](https://github.com/Nikolay-Chillev/twenty-qa/issues/32) | Phone numbers of any length are saved, and letters after the digits are cut off | Minor | Product | Fixed in 2.54.0 by [twentyhq/twenty#28770](https://github.com/twentyhq/twenty/pull/28770), after the report [twentyhq/twenty#28764](https://github.com/twentyhq/twenty/issues/28764); tests check the refusals |
| [#34](https://github.com/Nikolay-Chillev/twenty-qa/issues/34) | Deleting by filter over REST has no limit and is permanent by default | Major | Product | Open here, closed upstream: [twentyhq/twenty#28762](https://github.com/twentyhq/twenty/issues/28762) was closed after a maintainer called the behaviour intentional; covered by an expected failure |
| [#54](https://github.com/Nikolay-Chillev/twenty-qa/issues/54) | A removed invitation still lets the person join while the invite link is on | Major | Product | Fixed in 2.64.1 by [twentyhq/twenty#31372](https://github.com/twentyhq/twenty/pull/31372): the email now gives a personal invite token, and a test checks that a removed invitation's link no longer lets the person join |
| [#57](https://github.com/Nikolay-Chillev/twenty-qa/issues/57) | The sign-in page sometimes stays on its loader for good | Major | Product | Fixed in 2.57.0 by [twentyhq/twenty#29316](https://github.com/twentyhq/twenty/pull/29316), after the report [twentyhq/twenty#29254](https://github.com/twentyhq/twenty/issues/29254); no reload was needed in 10 nightly runs in a row, so the suite no longer reloads |
| [#65](https://github.com/Nikolay-Chillev/twenty-qa/issues/65) | A refusal for lack of permission is 400 over REST, not 403 | Minor | Product | Fixed: records in 2.56.0 by [twentyhq/twenty#29537](https://github.com/twentyhq/twenty/pull/29537), settings such as webhooks in 2.59.0 by [twentyhq/twenty#30381](https://github.com/twentyhq/twenty/pull/30381), after the reports [twentyhq/twenty#29396](https://github.com/twentyhq/twenty/issues/29396) and [twentyhq/twenty#29889](https://github.com/twentyhq/twenty/issues/29889); every permission test now checks 403 |
| [#68](https://github.com/Nikolay-Chillev/twenty-qa/issues/68) | A field a role may not see is listed on the record page as an empty field | Minor | Product | Fixed in 2.57.0 by [twentyhq/twenty#29402](https://github.com/twentyhq/twenty/pull/29402), after the report [twentyhq/twenty#29397](https://github.com/twentyhq/twenty/issues/29397); a test checks that the field is not listed |
| [#74](https://github.com/Nikolay-Chillev/twenty-qa/issues/74) | A two-factor code can be used to sign in more than once | Minor | Product | Fixed in 2.55.0 by [twentyhq/twenty#29404](https://github.com/twentyhq/twenty/pull/29404), after the report [twentyhq/twenty#29400](https://github.com/twentyhq/twenty/issues/29400); a test checks that a used code is refused |
| [#88](https://github.com/Nikolay-Chillev/twenty-qa/issues/88) | The board lets a read-only role drag a deal, and may leave the refused move on screen | Minor | Product | Fixed in 2.63.0 by [twentyhq/twenty#31009](https://github.com/twentyhq/twenty/pull/31009), after the report [twentyhq/twenty#29622](https://github.com/twentyhq/twenty/issues/29622); tests check that such a role is offered no drag and cannot move a deal |
| [#131](https://github.com/Nikolay-Chillev/twenty-qa/issues/131) | Export View downloads nothing in WebKit: the file is refused with 403 | Major | Product | Open; the export tests are expected failures in WebKit |

## Details

### #17 A request without a token gets 403, an invalid token 401

Seen on 2.48.0, 2.50.0, 2.52.0, 2.56.1, 2.57.1, 2.60.1, 2.65.0 and 2.74.0. `GET /rest/companies` without an `Authorization` header answers `403 FORBIDDEN_EXCEPTION "Missing authentication token"`; the same request with `Bearer not-a-token` answers `401 UNAUTHENTICATED "Token invalid."`. Both requests lack valid credentials, so both should be 401; 403 is for a caller who is known but not allowed. A client that asks for credentials or refreshes its token on 401 does nothing when the token is missing. The smoke tests check both statuses as they are today.

### #30 An amount with a currency code that does not exist is saved, and the app hides it

Seen on 2.48.0, 2.50.0 and 2.52.0. Creating an opportunity with `amount: {amountMicros: 12500000000, currencyCode: "XYZ"}` answers 201 over REST and GraphQL, and the code is stored as sent. The record page then shows the Amount field empty, as if the deal had no value, while the same deal in EUR shows "12.5k". The API refuses other values that are not on a list, such as a stage ("Valid values are: NEW, SCREENING, …"), so a currency code outside ISO 4217 should be refused too; as it is, an integration or an import with a typo in the currency loses the deal's value in the app. Reported upstream as [twentyhq/twenty#28761](https://github.com/twentyhq/twenty/issues/28761).

**Fixed in 2.54.0** by [twentyhq/twenty#29126](https://github.com/twentyhq/twenty/pull/29126). On 2.56.1 `XYZ` is refused with `400 ["Invalid currency code \"XYZ\" for currency field \"amount\""]` over REST, and with the same message over GraphQL; `EUR` and `BGN` are accepted. The test that expected the failure now checks the refusal.

| Currency `XYZ` | Currency `EUR` |
|---|---|
| ![The deal in XYZ: its Amount field looks empty](images/finding-30-xyz.png) | ![The same deal in EUR shows € 12.5k](images/finding-30-eur.png) |

### #31 Database errors reach API clients with table, constraint and index names

Seen on 2.48.0, 2.50.0, 2.52.0, 2.56.1, 2.57.1, 2.60.1, 2.65.0 and 2.74.0. A person linked to a company that does not exist gets `400 ["insert or update on table \"person\" violates foreign key constraint \"FK_ee066ddacfce46c9a7cb90edd1a\""]`; a second person with the same email gets `400 ["A duplicate entry was detected: unique constraint person.IDX_UNIQUE_87914cd3ce963115f8cb943e2ac was violated"]`. GraphQL returns the same text as `message` next to a friendly `userFriendlyMessage`; REST has only the raw text. The refusals are right, but they expose the database schema and do not name the field at fault.

### #32 Phone numbers of any length are saved, and letters after the digits are cut off

Seen on 2.48.0, 2.50.0 and 2.52.0. A phone number is refused only when it has no digit at all (`abc`, `телефон`). With the Bulgarian calling code, `12` and `888` are saved, `08812345678901234` is saved with 16 digits (E.164 allows 15), and `088-ABC` is saved as `088` with the rest dropped and no warning. `+359 88 123 4567` is parsed correctly into `881234567`. Reported upstream as [twentyhq/twenty#28764](https://github.com/twentyhq/twenty/issues/28764).

**Fixed in 2.54.0** by [twentyhq/twenty#28770](https://github.com/twentyhq/twenty/pull/28770). On 2.56.1 `088-ABC`, `12` and `08812345678901234` are refused with `400 INVALID_PHONE_NUMBER "Provided phone number is invalid …"`, and `0881234567` and `+359 88 123 4567` are still saved as `881234567`. The tests that expected the failures now check the refusals.

### #34 Deleting by filter over REST has no limit and is permanent by default

Seen on 2.48.0, 2.50.0, 2.52.0, 2.56.1, 2.57.1, 2.60.1, 2.65.0 and 2.74.0. Updating companies by filter (`PATCH /rest/companies?filter=…`) refuses more than 200 matches ("Cannot update more than 200 records at once"), and a batch create refuses more than 200 records. Deleting by filter has no such limit: a filter that matched 311 companies deleted all of them in one request. REST deletes are also permanent unless `soft_delete=true` is sent; the OpenAPI document says so, but the app and GraphQL's `deleteCompany` move records to the trash, so the same word does two different things. The records deleted that way are not in the trash and cannot be restored. This suite's REST client sends `soft_delete=true` for a delete and leaves permanent deletes to `destroy()`. Reported upstream as [twentyhq/twenty#28762](https://github.com/twentyhq/twenty/issues/28762), with steps that delete 300 companies in one request.

Twenty closed the report on 2 December, after a maintainer wrote that "this seems to be an intentional behavior". On 2.74.0 a delete by filter still has no limit and REST still deletes for good by default. It stays here as a risk for anyone who integrates over REST: the suite's own client always sends `soft_delete=true`.

### #54 A removed invitation still lets the person join while the invite link is on

Seen on 2.50.1, 2.52.0, 2.56.1, 2.57.1 and 2.60.1. Every invitation email links to `…/invite/<workspace invite hash>?inviteToken=…&email=…`.

What happens with "Invite by link" left on, as a new workspace has it:
- An admin removes the invitation, and it leaves the list of pending ones.
- The person can still open the link, sign up and become a Member.
- The same link lets anyone else join too, since the hash alone is the workspace's public invite link.

With "Invite by link" turned off:
- The removed invitation is refused ("Public invite link is disabled for this workspace").
- A valid invitation still works.

So removing an invitation only takes effect once the public link is turned off as well, and nothing on the members page says so. An admin who removes an invitation sent to the wrong person, or to someone who has left, leaves the door open.

**Twenty's view of the public link.** Twenty's team puts convenience first for the public invite link.
- In [twentyhq/twenty#22857](https://github.com/twentyhq/twenty/issues/22857) a maintainer called invite links inherently not very secure, and advised turning the link off when that matters.
- The link is one permanent hash per workspace ([twentyhq/twenty#26658](https://github.com/twentyhq/twenty/issues/26658)).

Seen that way, the behaviour is intended. What this finding adds:
- "Remove invitation" gives no sign that it revokes nothing while the link is on.
- A personal invitation email hands out the public link.

So it stays here as a risk. If it is reported, it would be as a suggestion for the members page (for example a warning next to "Remove invitation"), not as a defect.

**Fixed in 2.64.1** by [twentyhq/twenty#31372](https://github.com/twentyhq/twenty/pull/31372), which links invitation emails to the sign-in page with a personal invite token (`/welcome?inviteToken=…`) instead of the workspace's public link. On 2.65.0 the link of a removed invitation still opens the form, but signing up is refused with "User does not have access to this workspace" and no member is made. The test that expected the failure now checks the refusal.

### #57 The sign-in page sometimes stays on its loader for good

Seen on 2.50.1.
- **What happens:** the sign-in page, or the page an invitation link opens, shows the workspace's name and a loader, and stays like that. 60 seconds more change nothing; a reload shows the form.
- **How often:**
  - In Firefox, about once in 80 to 160 loads with four browsers loading at once.
  - In Chromium, once in CI and never in 120 local loads.
  - In the suite it showed up as one-off failures of the sign-in and invitation tests, and of a nightly run.
- **What the hangs have in common:** all 5 hangs sent `GetPublicWorkspaceDataByDomain` twice, and all 79 good loads sent it once. Nothing is pending and the console has no error.

The likely cause is in the front end. `useGetPublicWorkspaceDataByDomain` is used by both `SignInUp.tsx` and `WorkspaceProviderEffect.tsx`, and skips its query once the workspace's public data is in the app's state. When both copies start the query at once, the first answer fills the state and the other copy is skipped while its request is in flight. The page shows its loader while the hook reports loading, and in the hangs that never ends. The code is the same in 2.52.0 and on main.

**Fixed in 2.57.0** by [twentyhq/twenty#29316](https://github.com/twentyhq/twenty/pull/29316). On 2.57.1 none of the 10 nightly runs in a row from 11 to 20 November needed the reload, in any of the three browsers. The suite no longer reloads, so a hang would now fail a test.

A similar hang, right after signing out in the same browser, was fixed in [twentyhq/twenty#24254](https://github.com/twentyhq/twenty/issues/24254). Until then the suite reloaded a page that had not shown its form after 20 seconds, once, and annotated the test with #57, so the reports kept count. Reported upstream as [twentyhq/twenty#29254](https://github.com/twentyhq/twenty/issues/29254).

### #65 A refusal for lack of permission is 400 over REST, not 403

Seen on 2.52.0; partly on 2.56.1 and 2.57.1 (see below). When a role does not allow a request, REST answers `400 {"error":"Error","messages":["Entity performing the request does not have permission"],"code":"PERMISSION_DENIED"}`: for creating, changing or deleting a record, reading an object the role may not read, filtering on a hidden field or changing a field the role may not change, and a member adding a webhook. GraphQL refuses the same requests as `FORBIDDEN`, and REST itself answers 403 for a revoked API key. 400 tells a client its request is malformed, so an integration logs a bug of its own instead of telling the user they lack a permission.

Twenty maps `PERMISSION_DENIED` to 403 in a filter of its own, but the filter is not reached. The records controller does not use it, and its general REST filter answers 400 for any error that is not an HTTP exception, with a comment that the default should be 500. The webhooks controller lists the permissions filter first, but NestJS tries filters in reverse order, so the general one, which catches everything, answers first. The permission tests check the body's `PERMISSION_DENIED` code; one test expects 403 and is marked as an expected failure. Reported upstream as [twentyhq/twenty#29396](https://github.com/twentyhq/twenty/issues/29396).

**Partly fixed in 2.56.0** by [twentyhq/twenty#29537](https://github.com/twentyhq/twenty/pull/29537), and the upstream report is closed. The records controller now uses the permissions filter and lists it last, so record requests are refused with `403 PERMISSION_DENIED`. The webhooks and API keys controllers still list it first, on main too, so on 2.56.1 a member who adds or lists webhooks, or adds an API key, over REST still gets 400. The test of a record refusal now expects 403; the test of a webhook refusal expects 403 and is marked as an expected failure. The rest is reported upstream as [twentyhq/twenty#29889](https://github.com/twentyhq/twenty/issues/29889).

**Fully fixed in 2.59.0** by [twentyhq/twenty#30381](https://github.com/twentyhq/twenty/pull/30381), after the report [twentyhq/twenty#29889](https://github.com/twentyhq/twenty/issues/29889): the webhooks and API keys controllers now list the permissions filter last. On 2.60.1 a member adding a webhook is refused with 403, and the suite's check of a refusal over REST expects 403 everywhere.

### #68 A field a role may not see is listed on the record page as an empty field

Seen on 2.52.0 and 2.56.1. A role with no access to a company's Domain Name does not get that column in the table, nor the field among the filters and columns it can add. The record page still lists Domain Name, with its empty placeholder, exactly like a company without a domain. The value is not shown and the field cannot be edited, so nothing leaks, but the member reads the company as having no domain and may add a duplicate or report the data as missing. Twenty's permissions guide says a field with "No Access" is "completely hidden". The front end has a "Not shared" display with a lock for values hidden by record sharing, but the record page's field list does not use the field permissions, so the value is not fetched and the field shows as empty.

Checked further: the same happens for six fields of four types (relation, currency, address and links on a company; phones and text on a person), each with a value. The role editor shows such a field with See and Edit unchecked, which is what unchecking See there sets. The files that draw a record's fields are the same in 2.54.0 and on main, apart from one unrelated relation dropdown, and no issue in twentyhq/twenty reported it before. Reported upstream as [twentyhq/twenty#29397](https://github.com/twentyhq/twenty/issues/29397).

**Fixed in 2.57.0** by [twentyhq/twenty#29402](https://github.com/twentyhq/twenty/pull/29402). On 2.57.1 a role with no access to Domain Name, Address, Linkedin and Account Owner on a company, and Phones and Job Title on a person, gets none of them on the record pages, while the admin sees all six on the same records. The test that expected the failure now checks that Domain Name is not listed.

### #74 A two-factor code can be used to sign in more than once

Seen on 2.52.0. A code from the authenticator app that was already used to sign in is accepted again: two sign-ins with the same password and the same code both get working tokens. Twenty accepts a code one 30-second step either side of its own, so a code that someone has seen stays usable until the end of the step after it: 30 to 60 seconds from when it was shown. RFC 6238 says the verifier "MUST NOT accept the second attempt of the OTP after the successful validation has been issued for the first OTP". The TOTP strategy checks a code against the secret only and keeps no record of the last step it accepted, on main too. Someone who sees a code being typed, or reads it with the password from a log or a keylogger, can use it again while it is valid. The other two-factor tests sign in with a code the setup did not use, so they do not rely on this. Reported upstream as [twentyhq/twenty#29400](https://github.com/twentyhq/twenty/issues/29400).

**Fixed in 2.55.0** by [twentyhq/twenty#29404](https://github.com/twentyhq/twenty/pull/29404). On 2.56.1 the second sign-in with the same code is refused with "Invalid OTP". The test that expected the failure now checks the refusal.

### #88 The board lets a read-only role drag a deal, and may leave the refused move on screen

Seen on 2.52.0, 2.56.1, 2.57.1 and 2.60.1. A role that may only read opportunities gets no "+ New" in the columns of the "By Stage" board, but can still pick up a deal and drop it in another column. The server refuses the move with "User does not have permission." and the stage stays as it was. Often the card then stays in the column it was dropped in, while the column totals and the API keep the old stage, until a reload. That depends on timing: the card stayed in 3 of 3 runs and then 2 of 3 in Chromium and 3 of 3 in Firefox, and went back each time in WebKit. The same happens with a role that may change deals but not their Stage field. Nothing changes in the data, but a member who misses the notice believes the deal moved. The card knows that it is read-only (`isRecordReadOnly`, which includes the role's permissions), but its drag is disabled only for `isRecordBoardCellsNonEditable`; the same on main. The tests check that the move is refused and the stage kept; one expects the card not to be draggable and is marked as an expected failure. Reported upstream as [twentyhq/twenty#29622](https://github.com/twentyhq/twenty/issues/29622).

**Fixed in 2.63.0** by [twentyhq/twenty#31009](https://github.com/twentyhq/twenty/pull/31009): a card cannot be dragged when the role may not change the field the board is grouped by. On 2.65.0 a role that may only read deals gets no drag handle, and a card it tries to drag stays in its column with its stage. The tests check both.

### #131 Export View downloads nothing in WebKit: the file is refused with 403

Seen on 2.74.0, in WebKit as Playwright runs it; not checked in Safari itself. "Export View" in the command menu has the server make the file, and the app then downloads it from `/file/record-export/<id>`. In WebKit that download fails with "Forbidden" and nothing is saved; in Chromium and Firefox the file arrives. On 2.65.0, when the file was made in the browser, the export worked in all three.

The cause is how the download is started and what the server asks of it:

- The server takes the session cookie only on a request with `Sec-Fetch-Mode: navigate`, or with the app's own `x-twenty-session-cookie` header. On 2.74.0 the export's address with the cookie alone answers `403 {"message":"Forbidden resource"}`; with `Sec-Fetch-Mode: navigate` added it passes the check.
- The app starts the download by clicking a link it makes with the `download` attribute.
- For such a click Chromium and Firefox send `Sec-Fetch-Mode: navigate`. WebKit sends the cookie and the referer, but no `Sec-Fetch` header at all; for a link without the attribute it sends the header too. This was recorded with a small server that prints what each browser sends.

The rule and the link are the same on main. The three export tests are expected failures in WebKit.

## To investigate

- **After a sort, the page keeps the old reading order.** Since 2.50 a sort moves the table's rows on screen, but not in the page, until the view is saved or the page is reloaded. A screen reader follows the page, so it may read a sorted table in its old order (WCAG 1.3.2, meaningful sequence). To be checked with a screen reader and the accessibility scans (Quality milestone); see the item on #52 below.

- **A sort shown but not applied, twice.** In the first nightly on 2.56.1, in WebKit, Sort → Name → Descending showed "↓ Name" in the view bar, but the rows stayed in their old order for more than 10 seconds; the retry passed, and so did 45 local runs in the three browsers. The trace shows the app asking for the companies sorted by name and getting them in the right order, then 34 ms later asking again for the same filter without the sort (with a limit of 10), and the table showing that order. The test did not fail this way in 20 nightly runs on 2.52.0. It happened again on 15 December, on 2.65.0 in Chromium, with the same two requests 166 ms apart. Twenty 2.73.0 fixed a bug that fits it ([twentyhq/twenty#33314](https://github.com/twentyhq/twenty/pull/33314)): on load several effects wrote the view's sorts and filters, and the last one put the view's own back over a sort that had just been set. To be watched in the nightly runs on 2.74.0; if it does not come back, this item goes to "Checked, not a finding".
- **The record table has no table semantics.** Rows and cells are plain elements without `table`, `row` or `cell` roles, and column headers are buttons, so a screen reader cannot tell which column a value belongs to. To be checked with the accessibility scans (Quality milestone).
- **Negative deal amounts.** An opportunity of −5 EUR is accepted over REST. A credit or a refund could be a reason, but nothing in the app suggests deals are meant to be negative; to be checked with how the pipeline sums amounts.
- **A new view goes first for everyone.** A view saved with "Save as new view" gets position 0, comes before "All Companies" in every member's list of views, and is what `/objects/companies` opens without a view id, for example in a new browser. The sidebar link keeps each browser's last view, so members who opened the table before are not affected. To be checked whether that order is intended.
- **Deleting a shared view takes one click.** "Delete" in a view's menu removes the view for the whole workspace at once, without a confirmation and without a trash to restore it from. Any member may do it to a view someone else saved: the Member role has the Views permission, through its access to all tools. A role without it is refused, and its menu of a shared view offers neither Edit nor Delete, so an admin can limit this; the API and UI tests check both.
- **The schema and the server disagree on the workspace name.** `SignUpInNewWorkspaceInput.displayName` is optional in the GraphQL schema, but `signUpInNewWorkspace` without it fails with "Workspace name is required". Minor: the app always sends a name.
- **Signing out leaves the refresh token renewable for a minute.** No longer applies from 2.65.0, which stopped issuing refresh tokens to a sign-in ([twentyhq/twenty#31664](https://github.com/twentyhq/twenty/pull/31664)); kept here for the versions before. Seen on 2.52.0. `signOut` with a refresh token marks it revoked but records no reason. A revoked refresh token without a reason is taken for a race between two tabs and still renews within `REFRESH_TOKEN_REUSE_GRACE_PERIOD` (1 minute). The pair it then gives keeps working after that minute, and its refresh token for 60 days. What this adds is limited: whoever holds the token could also renew it before the user signs out, and signing out revokes only the token it is given. To be weighed together with the next item before it becomes a finding.
- **Logging out a device does not revoke the tokens issued with it.** Sessions are tied to the browser's session cookie. Logging out other devices, by `revokeAllOtherUserSessions` or "Log out" in the profile's Devices, signs those browsers out, as the UI tests check. The access and refresh tokens that the same sign-ins returned keep working, for 30 minutes and 60 days. The web app keeps only the cookie, so it is to be checked whether any client keeps the tokens. From 2.65.0 a sign-in returns no refresh token, so only the access token's 30 minutes remain.
- **A board column's total adds amounts in different currencies.** On the "By Stage" board a column with 10,000 EUR and 10,000 USD shows a total of "20k", without a currency. Twenty has no conversion between currencies, so such a total means nothing when a column mixes them. To be checked how the table's sum of amounts shows the same deals, and whether Twenty expects one currency per workspace, before it becomes a finding.
- **The limit on backup codes reads as a bad input.** After five tries in 15 minutes, right or wrong, a sign-in with a backup code answers `BAD_USER_INPUT` with "Limit reached (5 tokens per 900000 ms)", on 2.60.1. The limit itself is sound; the code and the wording are not what a client or a person can act on. To be checked what the sign-in page shows before it becomes a finding.
- **A domain with Cyrillic letters is stored in punycode.** On 2.60.1 a domain such as `alfa-Имп….bg` in an imported file is stored as `xn--alfa-…`. That is the ASCII form of such a domain; to be checked how the table and the record page show it to a Bulgarian user.
- **A member is refused right after a two-factor sign-in, now and then.** On 2.65.0, in the CI runs of 28 and 29 November, the first `GET /rest/companies` with the access token of a member who had just turned on two-factor sign-in and signed in with a code answered `403 PERMISSION_DENIED`, "Entity performing the request does not have permission". The member had the Member role, which may read companies, and the test passed when run again. It never happened on 2.60.1, and not in 160 local runs on 2.65.0. The likely place is the permissions reworked in 2.61 to 2.64, not knowing a new member's role for a moment under load, but that is a guess. The test now tries the call again for up to 5 s and annotates each run that meets the refusal; to be checked with a probe in CI whether it comes for any new member or only after two-factor sign-in, and for how long, before it becomes a finding.
- **An API key can be created already expired.** `createApiKey` accepts an `expiresAt` in the past. Generating its token then fails with "This API Key has expired" and the code `INTERNAL_SERVER_ERROR`, rather than as a refused input.

## Checked, not a finding

- **A search of every object is refused for a role that may not read one of them.** Seen on 2.52.0. `search` without a list of objects, for a role without access to companies, answers "Entity performing the request does not have permission". The same search limited to the objects the role may read finds their records, and that is what the app asks for: in the command menu such a member finds people and never companies. An integration with such a key has to name the objects it searches. Strict, but not wrong: the API tests check both.
- **The sign-in form tells whether an address has an account.**
  - An unknown address is offered to sign up instead of sign in, and a wrong password gets "Wrong password.".
  - Twenty chose clear feedback over generic messages, with rate limits as the protection ([twentyhq/twenty#3564](https://github.com/twentyhq/twenty/issues/3564)). Throttling sign-in is a feature request for now, and a captcha can be turned on instead ([twentyhq/twenty#26524](https://github.com/twentyhq/twenty/issues/26524)).
  - "Forgot your password?" gives the same answer for any address.
- **Signing up at a workspace's address needs an invitation.** Someone without one gets "User does not have access to this workspace" and is not let in.
- **A used password reset link.** It sends the user back to sign in, with a vague "You do not have permission to perform this action." rather than a word about the link.
- **One rate limit for all API keys of a workspace.** A new API key gets 429 as soon as another key of the same workspace has used up the 100 requests per minute, and the message says "Rate limit exceeded for apiKey". This is by design: the default limit is one pool per workspace, as a comment in Twenty's source explains, and other workspaces are not affected.
- **A session cookie from API sign-in.** `signIn` over GraphQL also sets the web app's `twenty-session` cookie, and later cookie-authenticated calls without a matching `Origin` header are refused with `CSRF_ORIGIN_MISMATCH`. That is the expected CSRF protection; the suite authenticates with tokens and drops the cookie.
- **Records without a name.** A company or an opportunity created without a name is saved with an empty one, the way the app creates an untitled record before the user types; covered by a test.
- **Page size.** `limit` above 200 returns 200 records without an error, as the OpenAPI document gives 200 as the maximum; a negative limit is refused.
- **Trash and links.** A person keeps their link to a company while the company is in the trash and after it is restored; destroying the company keeps the person and clears the link.
- **Sample data in every new workspace.** A new workspace comes with companies and people such as Airbnb and Stripe. Intended as a demo; tests do not rely on it.
- **Empty names on the user.** After onboarding through the API, `currentUser.firstName` is empty while the workspace member has the name. The app shows the member's name, which is where Twenty keeps it per workspace.
- **A filter through a relation the role may not read.** On 2.52.0, `GET /rest/people?filter=company.name[eq]:"…"` for a role without access to companies was refused. On 2.56.1 it answers 200 and finds nobody, with the right name and with a wrong one, and with `not(…)` too: for that role the person has no company. The admin finds the person with the same filter, and reading the person's company over GraphQL is still refused. Nothing about the company can be learnt that way; the API tests check it.
- **Notes, tasks and files follow their own permissions, not the record's.** On 2.60.1 a role without access to companies is refused a company, but still reads its notes, tasks and attachments, and gets the files' download links: each is an object with permissions of its own, as Twenty's permissions guide describes object permissions. An admin who hides companies from a role has to limit Notes, Tasks and Attachments too, which hides them on every record; per-record rules are on the paid plan. A risk to keep in mind when setting up roles rather than a defect; the API tests check both sides. Since 2.74.0 a role without access to attachments is no longer refused with 403: one attachment answers 404 and a list comes back empty, as if there were none.
- **Files of any type are accepted, and served so that they cannot run.** On 2.60.1 an `.exe` is stored like a text file. An HTML file is served as `text/html` but with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`, so the browser saves it instead of opening it in the app's origin, and an SVG loses its `<script>` on upload. Files up to 1 GiB are accepted. A download link carries a signed token that lasts 24 hours and works without signing in, so a link that is shared gives the file to anyone who has it until then.
- **Markup in notes, tasks and file names.** On 2.60.1 `<img onerror>` in a note's title and text, a task's title and a file's name, `<script>` in a note and a `javascript:` link are all shown as text on the record page and in the note editor; the link loses its address, nothing runs and no dialog opens. Links typed in a note get `rel="noopener noreferrer nofollow"`. The UI tests check it in three browsers.
- **A known email in an import updates the person.** On 2.60.1 a row whose email belongs to an existing person updates that person: the import changed a person's first name from "Стар" to "Нов", and the Validate Data step gives no sign of it. Twenty's guide on fixing import errors used to say such a value is highlighted before the import; since December it says that a value that already exists in Twenty is not flagged and the import updates the existing record, as the guide on updating records by import always did. An empty cell keeps the record's value ([twentyhq/twenty#32019](https://github.com/twentyhq/twenty/pull/32019)). Intended, and documented; the import test checks the update.
- **Formulas in an export.** On 2.60.1 an exported value that starts with `=`, `+`, `-`, `@`, a tab or a carriage return gets an invisible zero-width joiner in front, as OWASP's advice on CSV injection suggests, so a spreadsheet reads it as text; a phone's calling code `+359` gets it too. The import takes it off again: a person exported and imported back keeps `-Минус`, `=Директор` and `+359` as they were. The file starts with a byte order mark, so a spreadsheet opens the Cyrillic as UTF-8.
- **Tenant isolation.** An API key of one workspace gets 404 for another workspace's records on read, update and delete, and a browser session is bound to its workspace's subdomain ([ADR 0001](adr/0001-run-twenty-with-multiple-workspaces.md)). Checked again on 2.52.0 and 2.56.1 by `tests/api/isolation.spec.ts` and `tests/ui/isolation.spec.ts`, which also cover finding and changing records through a filter, and signing in at the other workspace's address.
- **`/healthz` answers OK while the database is down** (logged as [#12](https://github.com/Nikolay-Chillev/twenty-qa/issues/12) and reported as [twentyhq/twenty#28763](https://github.com/twentyhq/twenty/issues/28763)).
  - Seen on 2.48.0 and 2.50.0: with the database stopped, the endpoint answers `200 {"status":"ok"}`, and on a fresh start it turns green before the API can serve requests.
  - Twenty's team explained it is a liveness check by design: it says whether the server process is up. A check tied to Postgres would restart every server at once during a short database outage and slow the recovery. The health of the database, Redis and the worker is shown in the admin panel.
  - A test run still has to know when the API can serve requests, so this environment checks readiness with a GraphQL query that needs the database ([ADR 0005](adr/0005-adjust-the-environment-for-automated-runs.md)).
- **A sort that seemed not to reorder the table** (logged as [#52](https://github.com/Nikolay-Chillev/twenty-qa/issues/52)).
  - On 2.50 the sorting test failed: the rows stayed in their old order after Sort → Name, in all three browsers, and the same steps passed on 2.49.
  - On screen the table was sorted. Since 2.50 a sort moves the rows on screen without moving them in the page, and the test read the page's order.
  - The test now reads the rows top to bottom as they appear on screen. What this means for screen readers is under "To investigate".
