# How CommonJam works

CommonJam runs a React application and its API in one Cloudflare Worker. Vinext builds the pages. D1 holds the directory, accounts and review state. You can follow both paths below using [a local checkout](README.md#run-locally) and fictional data.

## A visitor opens a project

1. [The Worker](worker/index.ts) handles the request. [The hosted wrapper](worker/preview.ts) applies domain, caching and browser policies. [The page loader](lib/server/page.ts) requests a snapshot for rendering.
2. [The public reader](lib/server/public.ts) loads the directory through [the store](lib/server/store.ts) with no signed-in actor. [The model](lib/server/model.ts) selects what a visitor can see. [Discovery](lib/server/discovery.ts) determines which reviewed projects appear in the feed or archive.
3. [GitHub activity](lib/server/github-stats.ts) adds stored readings. [The feed](lib/feed.ts) filters and sorts. [Project details](components/jam/detail.tsx) show the public credit, license evidence and ways to help.
4. The browser can request a personal view from [the API](app/api/jam/route.ts). Keep private data out of shared HTML, the [sitemap](app/sitemap.ts), share cards, analytics and [copied prompts](lib/agent-prompt.ts).

**Try it.** Change a filter, copy the address and open it in a signed-out window. The view should preserve the filter without carrying over the reader’s saved projects. See [the ranking example](VERIFY.md#predict-the-order-then-run-the-test).

## Someone corrects a credit

1. On the project page, **Suggest a correction** starts a [submission](components/workflows). The browser sends a structured action to the API.
2. The API checks the session and input. [Validation](lib/server/checks.ts) and [server actions](lib/server/actions.ts) enforce permissions and record a pending submission. A name on a listing grants no account access.
3. A reviewer checks the evidence in the [review queue](components/workflows/review.tsx). The server checks the reviewer’s permissions again before committing an approved change.
4. The next public snapshot can include the corrected credit. The report and moderation evidence remain private. Use two local browser profiles to test the submitter and reviewer separately.

## What changes in the background

A scheduled event runs every minute. It checks groups of repositories on separate schedules for stars, issues and contributor counts. [Source checks](lib/server/source-checks.ts) compare approved evidence with current files and check reviewed websites. Changed job inputs are versioned separately from project records. The scheduler reuses closed daily readings until UTC midnight, loads the comparison hours once per UTC hour and computes growth when each star reading arrives. It updates the cached rows it already has and rebuilds a set from its source tables if another refresh has changed it. See the [read budget and recovery notes](docs/backend.md#directory-read-budget). A [D1 cache](lib/server/directory-cache.ts) publishes compact summaries in the same transaction as the readings. Pages load the results, then apply current expiry times, permissions and blocked URLs. [Replay the catalog](docs/sourcing.md#replay-a-catalog) without access to production. Review [the calculations](lib/server/github-stats.ts), [issue selection](lib/server/github-community.ts) and [ranking rules](GOVERNANCE.md#how-ranking-works) together.

[Contribution discovery](lib/server/leads.ts) extracts short excerpts and validates model output. [Review decisions](lib/server/job-review.ts) are stored separately from the public catalog. `jam_lead_scans` holds the latest candidates for each source and `jam_lead_reviews` holds versioned decisions. Only signed-in reviewers receive the drafts. Public reads look up just the sources with decisions. They match the current revision before showing approved descriptions or hiding declined issues. Reviewers still see the full queue. [Try the workflow](docs/sourcing.md#discover-and-review-contributions).

[Initial listings](lib/editorial.ts) and [catalog upgrades](lib/server/december-edition.ts) seed new installations and update existing ones. A correction to an existing live listing goes through review. Preserve prior removals, merges and blocks when testing upgrades.

## Where to start a change

| Change | Focused check |
| --- | --- |
| Filters and project display | [Feed](tests/feed.mjs) and [rendered pages](tests/explore.mjs) |
| Sources, tasks and licenses | [Catalog](tests/open-catalog.mjs) and [prompts](tests/agent-prompt.mjs) |
| Ranking data | [GitHub snapshots](tests/github-stats.mjs) |
| Permissions and account data | [Server tests](tests/jam-server.mjs) and [backend notes](docs/backend.md) |
| Release behavior | [Deployment tests](tests/release.mjs) and [release procedure](docs/reviewing.md#releasing-the-site) |

Run a focused test with `node --experimental-strip-types --test tests/feed.mjs`. Before submitting, follow [the contributor checks](CONTRIBUTING.md#work-on-code-or-documentation).
