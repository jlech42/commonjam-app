# Operating CommonJam

The builds in this repository use test bindings. See [running the Worker](running.md) before configuring an independent instance.

The website runs on the repository’s Vinext Worker and Cloudflare D1. It stores account and publishing state across sessions. One same-origin endpoint, `/api/jam`, serves personal snapshots and accepts explicit actions. The server-rendered shell only includes the public projection. Each action rechecks identity and permissions on the server.

## Check the directory locally

Use the address printed by the development server. The first request creates the local tables. Try a topic filter and a contribution link, then share a project. In a second browser profile use a local reviewer account to check the repository, maker and license and approve or request changes. Confirm the listing appears only after review.

**Local privacy.** The test accounts are shared within this local database, including the reviewer who can inspect the whole queue. Do not enter real private material. Email codes are returned to the requesting browser only on local HTTP loopback. The local branch never sends email and cannot grant a real reviewer session. Avoid tunneling it to a public host.

## Hosted trial

The hosted trial adds `JAM_TRIAL=1` to the isolated reviewed directory. It uses browser-only roles and disables server writes. The email-verified staging setup below applies when the trial flag is absent.

## Configure a separate environment

Use an independent D1 database for each environment. Supply credentials in Worker secrets. The code expects these bindings at runtime.

| Binding | Purpose |
| --- | --- |
| `DB` | Required Cloudflare D1 database. Its schema is initialized idempotently. |
| `JAM_LIVE=1` | Open the public site with real accounts. An empty database starts with the editorial finds. The simulated Worker build uses this flag too. It can't be combined with the trial, beta or preview flags. |
| `JAM_PREVIEW=1` | Opt in to the reviewed directory for a private HTTPS staging environment. Staging uses a separate scope, requires normal email verification and disables role shortcuts and inline codes. With this unset, non-loopback hosts read an initially empty live catalogue. |
| `RESEND_API_KEY` and `JAM_FROM` | Provider key and an authorized sender for [Resend](https://resend.com/docs/api-reference/emails/send-email). Outside local mode, missing settings leave email sign-in unavailable. Requesting a code after configuration sends one transactional message to the requested address. |
| `JAM_REVIEWERS` | Comma-separated list of approved reviewer addresses. The person must verify the email address. New grants require a new sign-in. Revoked addresses lose reviewer access on their next request. |
| `JAM_PAUSE_SUBMISSIONS=1` | Pause new proposals while leaving reports, decisions and ordinary member actions available. |
| `JAM_READ_ONLY=1` | Stop new publishing, identity and participation writes and skip event collection. Existing readers can still open safe public pages. Sign-out still invalidates the current session. |
| `JAM_ANALYTICS=1` | Enable measurement outside local mode only where permitted. Set to `0` to disable in all modes. Do Not Track and Global Privacy Control requests skip measurement. |

Use HTTPS for hosted environments. Keep the public request origin intact through the proxy. The email code is bound to a temporary browser challenge, expires in ten minutes, allows three failed attempts and is consumed once. Attempts count only in the browser that requested the code, and a fresh request there replaces its earlier code. Hosted sites send at most three codes per address to one network and eight per address overall in ten minutes. Someone using several networks can still reach the overall limit, which delays new codes for that address until the window ends. Session cookies are HTTP-only and use Secure outside local HTTP. New live member sessions last up to 90 days. Reviewer and beta sessions last up to 14 days. Signing out revokes the current session immediately. For design background see [OWASP session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).

## Review and recovery

**Alerts.** Everyone in `JAM_REVIEWERS` gets an email when the first item reaches an empty queue. While items wait, a reminder follows at most every six hours. Alerts link to the queue and never include submitted text. Reviewers’ own submissions don’t send one. Each recipient counts toward the email provider’s limits.

**Curated collection.** Reviewers select up to 25 published projects in display order for `/collection/try`. Verify each destination on a phone and desktop before sharing. Saving a shorter selection publishes that selection. Save an empty list to withdraw the collection. With JAM_OPEN enabled the reviewed seed is loaded once. Preview databases start with the sample projects. A merge keeps the earlier selected position, a quarantine hides the affected project, and reversing either decision restores the original order unless an editor has replaced the selection. Curation changes neither a listing date nor a vote. Each edit records the reviewer, time and ordered project IDs.

**Sources.** Check the repository, license file, attribution and any guidance for contributors. Public links open on the original site.

**Moderation.** Start with harmful links and impersonation, then the oldest pending items. Quarantine hides all destinations and removes a project from discovery. Removing just one URL suppresses matching links and can switch to a reviewed alternative. If no suitable original, demo, video, repository or article remains, the page becomes unavailable. Verify a link before restoring it. A freeze hides the owner and requests and stops owner edits during a dispute. Revoke a contested claim to close its requests, then accept a replacement claim only after checking control of the work. Use a report for appeals. Reviewer notes go to the submitting account. Keep private evidence out of them.

**Account deletion.** Members can delete their account from the account menu. This removes their email address, sessions, activity, comments, maker updates, requests, measurement events and submissions. Published listings and sources stay without their handle. Remove reviewer access before a reviewer deletes an account.

**Merges.** The earlier listing is canonical. Redirects combine records at read time and retain the original project IDs internally. The earliest active vote per member counts once. A conflicting owner, invitation or license goes back for review. Use the original merge in the queue history to restore both projects. Existing comments, votes and personal lists recover their original associations. New actions on the merged record stay with the canonical project. Replies remain with their parent. An explicit undo-vote, unsave or unfollow while merged removes that intent across the pair.

**Beta measurement.** The reviewer panel counts deliberate primary opens on two different UTC days in the last seven, including today. It separates anonymous browsers from accounts. Switching between them can represent one human twice. A different-project return means at least one project was first opened on a later day of that window. A click shows intent. The service cannot observe an external load. Browser events use allowlisted fields and pseudonymous reader and visit identifiers. Staff browsing, recognizably automated user agents and opt-out requests are excluded. Review decisions count as publishing outcomes. Raw URLs, submitted text, emails and moderation evidence stay out of `jam_events`. Measurement is directional. It depends on honest client events and cannot detect every automated visitor.

## Verification and limits

Run `node --test tests/jam-server.mjs`. The tests exercise the actual endpoint against transactional, in-memory SQLite. They do not send email or touch a hosted database.

The private beta uses a versioned catalogue divided into pages and [transactional D1 batches](https://developers.cloudflare.com/d1/worker-api/d1-database/). A compare-and-swap guard prevents racing requests from dropping an earlier write. The server retries against the new revision. Accounts, sessions, temporary login proofs, throttles and events live in separate tables. Public responses exclude other accounts’ private state. Protect D1 access because it includes restricted submissions, evidence, email addresses and audit records.

The beta reads and projects the full catalogue per request, then rewrites its pages on a content change. It stops catalogue writes at six million serialized UTF-16 code units. Monitor growth, particularly comments and reviewer history. Normalize and paginate the state before a large public rollout. Check [D1 service limits](https://developers.cloudflare.com/d1/platform/limits/) against expected load. Use a maintained backup and test restoration into an isolated database before inviting real users. Confirm retention and deletion policies, abuse handling, accessibility, email delivery, reviewed inventory and staffing separately. Local sample counts and automated tests do not establish launch readiness.

## Directory read budget

Run `node scripts/check-d1.mjs` to measure the directory in temporary local D1. This is also part of `npm run check`. The fixture uses 30 fictional projects, 16 days of hourly readings, staggered document checks, pending drafts and one decision. It warms up for an hour of simulated time, measures the next hour and tests two public reads. Its daily estimate assumes 2,000 directory loads and 24 similar hours. Run `node scripts/check-d1.mjs --day` for all 1,440 scheduled ticks including UTC rollover. The longer check simulates quiet repositories with unchanged star counts and no new candidates, so old drafts eventually expire. Both variants estimate public traffic from the final snapshot. The budgets for this fixture are fewer than 100,000 reads and 35,000 writes per day. Account, catalog, authentication and unrelated database traffic are outside that estimate.

The scheduler updates each repository’s summary on its five-minute star check. The first scheduled run builds summaries from existing observations, even during a GitHub outage. Until then, a new installation can show bundled baseline data. Existing reading tables and retention windows stay in place. A missed refresh leaves the original observation times intact. After two days weekly growth expires. Staff and member snapshots are never cached.

The scheduler reuses summary timestamps for the current hour. The hourly table keeps the exact latest reading. The daily fallback updates on the first check of each hour and on changes to star counts or repository identity. Successful repository timestamps live in `jam_github_summary`. The root availability flag in `jam_source_checks` only needs to change on failure and recovery. Cache updates compare the previous serialized data inside the same transaction as the source writes. Overlapping updates fall back to a fresh SQL projection.

An empty draft queue sleeps until a nonempty candidate scan changes or the hourly eligibility check at five minutes past the hour. Existing decisions and source checks still apply during that interval. The two scan triggers invalidate only the idle marker. A rollback to the previous Worker can safely leave them installed.

Filter Worker logs for `directory-d1`. Each completed refresh reports the D1 rows read and written by the GitHub and contribution code. Feed and review samples cover about 1% of requests. Reads of at least 100 rows for the feed or 5,000 for a refresh or review always produce a warning. These counters exclude loading the catalog and initializing tables. Compare them with daily reads and writes in D1 Analytics. Check the first complete UTC day after a release, and inspect expensive queries if usage rises. A release rollback keeps the additive tables and indexes. Before reapplying this version after a rollback, check for stale projections and let the scheduler refresh them.

## GitHub and email sign-in

The live Worker uses the encrypted secrets `JAM_GITHUB_CLIENT_ID` and `JAM_GITHUB_CLIENT_SECRET` from the CommonJam OAuth app. The official instance uses `https://commonjam.com/api/auth/github/callback`. On a fork, register the equivalent HTTPS URL for your own hostname. Keep wildcard matching and device flow off. The GitHub option appears when both bindings exist. Local, trial and private beta access stay separate.

The [GitHub web flow](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps) uses state, a browser-bound HttpOnly cookie, S256 PKCE and a ten-minute single-use database record. The callback window passes a temporary code back to the originating tab over a same-origin channel. The Worker exchanges it and uses only the [verified primary email](https://docs.github.com/en/rest/users/emails#list-email-addresses-for-the-authenticated-user) to look up the account. No repository scopes or persistent GitHub tokens are needed. Changing the primary email changes which account GitHub opens. Email codes for the original address still work.

A verified new address gets a ten-minute registration in `jam_signups`. Selecting a public username or accepting a generated one finishes registration. Existing addresses sign in immediately. The email code, OAuth state and signup ticket are separate single-use proofs. Account deletion removes outstanding signup tickets for that email.

## Recovery drill

Run `node --experimental-strip-types --test --test-name-pattern="isolated backup" tests/github-stats.mjs`. This restores synthetic catalog pages, a moderation block and a declined contribution into a separate SQLite database. It checks integrity and verifies the restored state after a simulated bad write.

Before a release, verify that [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/) can return a bookmark from before the change. Record bookmarks privately. The local drill does not exercise hosted restoration. Practice hosted recovery on a disposable database with synthetic records. Never restore production as a test.

For an incident, pause writes and scheduled updates, record the current bookmark and confirm the intended recovery time with the maintainer. A Worker rollback alone leaves the database unchanged. Reconcile intervening deletions, moderation decisions and revoked sessions before reopening access. Recheck the signed-out catalog and reviewer permissions.
