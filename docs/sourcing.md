# Finding and checking projects

Run from the repository root with Node 24 and the locked dependencies installed.

```sh
mkdir -p work
node --experimental-strip-types scripts/source.mjs --hn --github --limit 40 --out work/review.csv
```

This checks up to 40 Show HN stories for open source or contribution leads. On GitHub it looks for public repositories tagged `good-first-issue` or `creative-coding`. Reviewers check every license before publication.

For nominations from Reddit, X, other websites or your own research, put one destination per line in `work/leads.tsv`. Optional columns, separated by tabs, are the evidence URL, project name, credit to verify, and a short note. Leave unknown fields empty. Blank lines and lines starting with # are ignored. Use only public links and information suitable for editorial review.

```sh
node --experimental-strip-types scripts/source.mjs --input work/leads.tsv --out work/nominations.csv
```

Combine `--input` with either network flag to include all sources. Without network flags the workflow is offline. By default the script compares with the real projects in `lib/editorial.ts`. For the current directory, use a fresh signed-out snapshot to include projects added through review. Check archived projects separately before submitting a duplicate.

```sh
curl --fail --silent --show-error https://commonjam.com/api/jam -o work/public.json
node --experimental-strip-types scripts/source.mjs --hn --github --catalogue work/public.json --out work/next.csv
```

For a single listing, follow [the browser walkthrough](../VERIFY.md#check-one-request-without-installing-anything).

## Reviewing a batch

1. Start with **To review**. The sort favors contribution opportunities and repository links, distinct destinations and creative or interactive work. These are text matches. Verify each claim and maker credit against the original source, especially when the lead is a repository owner or a forum poster.
2. Review **Other links** before deciding. Equal destinations or sources are grouped using the app’s URL rules. A single source may describe several independent works. Check possible title, website and author matches separately.
3. Verify the repository, maker, license and scope. Check that any instructions for contributors come from the maintainer.
4. Submit selected work through the normal CommonJam workflow. For **Check existing listing**, compare with the linked project and propose a new source if useful. Leave unresolved leads in the CSV with a note.

Use a fresh output filename each run. The script refuses to overwrite review notes. If a provider fails or returns incomplete results, it reports the problem to stderr and exits with code 2. Other available results are still exported. A complete network failure with no manual leads produces no file. Exit code 1 indicates input or local errors. Run `node --experimental-strip-types --test tests/sourcing.mjs` for offline checks.

## Writing the steps for a task

Give every hand-written seed task an entry in [lib/how-to-help.ts](../lib/how-to-help.ts), keyed by its request or guide link. Say what someone needs, three steps and one way to finish: a prompt for a coding agent, a starter reply or the page where the work happens. Take the steps from the maker’s own text.

Set `origin` to `request` when the maker posted it or `guide` when the project’s guide or form describes it. Leave the project visible without a task if the sources offer no invitation. The review queue stores approved contributions separately.

## Replay a catalog

The seed includes OpenStand, Chip Studio, Farm Stories, Baipix, OpenUHI and Guestroll. They follow the same checks as the rest of the directory. Use Node 24 and run `npm ci` once.

1. Run `npm run catalog:check` offline. It builds the public seed, checks for duplicate repositories, reconstructs each reviewed job and compares its instructions and source list with [the evidence file](../lib/server/catalog-evidence.json). It also replays the checked-in activity snapshot and verifies the full job list, including automatically selected issues. CI runs this check too.
2. For current activity, sign in to the GitHub CLI and run `npm run catalog:snapshot`. This reads public repository metadata, commits, contributors, issues, pull requests and root files. It saves normalized inputs and job fingerprints in `work/catalog-snapshot.json`. For one project use `npm run catalog:snapshot -- chip-studio`. Each successful capture replaces the previous local file.
3. Disconnect and run `npm run catalog:replay` from the same revision. It rebuilds each job list from that file and fails on a fingerprint mismatch. A fresh capture can legitimately differ. The replay covers GitHub activity and reviewed instructions. It excludes live moderation, externally hosted site responses and time-based expiry.
4. To update the initial public readings, inspect a full capture, then run `npm run catalog:seed`. Review the changes to `community-baseline.json` and `github-launch.json` before committing. Never import private reports or a production database.

## Discover and review contributions

Run a read-only scan from a checkout with an authenticated GitHub CLI. Omit the IDs for the whole public seed.

```sh
npm run catalog:discover -- openstand chip-studio farm-stories baipix openuhi guestroll
```

The scan writes short excerpts, source links, candidate IDs and failed channels to `work/contribution-leads.json`. Keep that file local. A repeat scan replaces it. The command uses the same extraction and filtering code as the Worker. It makes no model calls and publishes nothing. For an offline exercise, run `node --experimental-strip-types --test tests/github-stats.mjs` with the synthetic sources and model responses. The public seed replay excludes private review data.

The scheduled Worker looks for feature requests, feedback, testing, translations, artwork and other invitations. Every 15 minutes the issue scan considers up to eight candidates per project from the first 100 open issues and pull requests. It skips featured issues, assignments and work it detects in open pull requests. The original automatic feed still shows eligible labeled GitHub issues using their original titles. A draft adds no new public content until approval.

The six-hour scan reads the README, root and `.github` contribution guides, root and `docs` roadmaps and, when enabled, the 20 most recently updated discussions. It considers one excerpt per document and up to three open, unlocked, unanswered discussions. It processes two sources per minute. The initial pass across 29 projects can take about 90 minutes. A project may have no qualifying requests.

1. Sign in as a reviewer and open **Review queue → Contribution drafts**. Check whether AI drafting and Discussions are connected and look for overdue checks.
2. Read the original source, including comments and related pull requests. A feature request or discussion may come from a visitor. Confirm there is a concrete, welcome task, no duplicate, and a useful result someone can share.
3. Edit the title and instructions. Mark **Can be completed without programming** only when the whole task can be completed without programming. Approve to publish, or decline. Declining a labeled issue also suppresses its automatic listing for that revision.
4. Use **Approved** to edit or withdraw. The decision is tied to the project, source URL and evidence fingerprint. Changed content needs a new review. A closed or claimed issue disappears on the next successful scan. Unverified jobs expire after an hour for issues or twelve hours for documents and discussions. Review decisions never replace the original source link.

The release configuration supplies a Workers AI binding named `AI`. Inference can incur usage charges. The Worker attempts at most one draft every five minutes and 50 per UTC day using a short excerpt from public GitHub data. It excludes account data, submissions, reviewer notes and comments. The model has no tools or publication permissions. Its response must pass plain-text validation. Failed or inconclusive results remain available for manual writing. Empty pending drafts created before structured output get one additional attempt. The Worker logs only the failure category for drafting errors. A saved draft and reviewer edits can be reused without rerunning inference. Model outputs may vary across runs.

For hosted discussion discovery, provision `JAM_DISCUSSIONS_TOKEN` in the Worker secret store with read access to public GitHub Discussions only. Never reuse a member token. With no secret, the queue shows Discussions as off and the other scans continue. The local CLI uses its own authentication for read-only GraphQL queries.

## Review a changed source

The live Worker reads the published listings once a minute. Stars target five minutes, GitHub issues, open pull requests and commits fifteen minutes, contributor counts one hour, README files and linked guides six hours, and license files and approved websites one day. Work runs in bounded batches. The first pass takes several ticks. No page view triggers an upstream lookup.

Reviewers can open **Catalog checks** in the review queue. A missing site falls back to the repository. Changed guide files and changed issue titles or bodies pause the affected instructions. Closed, assigned and apparently claimed issues leave the task list. After an hour without verification, live issue jobs expire. A temporary file or site failure retries after fifteen minutes and keeps the previous successful reading. A guide expires after two missed intervals. Redirects need review. We never send GitHub credentials to project sites.

The GitHub scan uses the first 100 open issues and pull requests together. It checks a featured issue separately if needed. It can miss older pull requests or work claimed in comments. Check the discussion before starting. The directory fills up to three places with featured and automatically selected jobs. Additional approved contributions remain available on the project page. A labeled issue gets standard steps and an issue link. Editorial instructions and credits still need human review.

1. Compare the current source to the published steps and inspect the demo, license scope, credit, and relevant pull requests. A README edit can be unrelated to the job. Inspect the actual change.
2. For the six launch picks, update [the listing](../lib/server/help-requests.ts) and [the steps](../lib/how-to-help.ts) as needed. Keep the original request order to preserve upgrades. Supply an explicit migration for stored listing changes and honor blocks and removals. For standard tasks the shared template is sufficient. Bump the recipe version when the generation rules change.
3. Run `npm run catalog:refresh -- chip-studio` with the affected project ID. Omit the ID only for a full catalog review. The command reads GitHub and updates the local evidence file. After changing job plans, capture and seed a new activity snapshot to update their replay fingerprints. Check every changed URL, file revision, issue fingerprint and plan fingerprint before accepting the diff. The reviewed site URLs also serve as the exact allowlist for anonymous background checks. New sites require review before automation.
4. Run `npm run check` and `npm run build:live`. Submit the reviewed diff through the normal release process. The Worker compares stored observations with the new evidence after deployment.

The production database keeps the latest source observations in `jam_source_checks`, normalized activity in `jam_community` and changed job inputs for 30 days in `jam_job_versions`. Each version records the repository, recipe version and relevant issue references. It excludes issue bodies, comments, user credentials and private reports. The project record survives changes to its jobs.
