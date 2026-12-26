# Check how CommonJam works

Why did a project appear first? Did its maker ask for help? You can check a listing in a browser or reproduce the ranking with sample data on your computer.

## Check one request without installing anything

1. Open [CommonJam](https://commonjam.com) while signed out. Pick a project, open its ways to help and copy the public CommonJam project link.
2. Follow the task to its original issue or contribution guide. Compare the repository owner, requested work and expected result. For an issue, check whether someone has already taken it. A general invitation to contribute can support several possible tasks. Each project page says whether the maker asked, the guide describes it or CommonJam suggested it. Check that this is right.
3. If you chose **No code**, identify a result you could send back without writing code. For example, a keyboard test could record where focus landed after closing a dialog.
4. Follow the license link. Check which files it covers and whether the task involves separately credited artwork or data.

If something is out of date, or you want a listing removed, choose **Report a problem** on the project page. Include the public project link, the maker’s instructions, the date you checked and the exact wording you would change. A task can close after our last check.

## Predict the order, then run the test

These three sample projects come from `tests/feed.mjs`. Which would you expect to see first in each view?

| Project | Total stars | Change over seven days | Repository age |
| --- | ---: | ---: | --- |
| A | 2,600 | +3 | Oldest |
| B | 17 | +12 | Newest |
| C | 570 | −2 | In between |

With Node 24, run `npm ci` once from the repository root. The checks below use local fixtures and need no GitHub account or production credentials.

```sh
node --experimental-strip-types --test --test-name-pattern="Discover sorts" tests/feed.mjs
```

Expect one passing test. **Popular** puts A first by total stars. **Trending** puts B ahead of A and leaves out C because its change is negative. **Newest** puts B first by repository creation date. The test also covers a missing reading and an archived project. Compare its expected order with `select` in `lib/feed.ts`.

## Reproduce the catalog

Run `npm run catalog:check` to build the public seed and recompute the reviewed job plans offline. To check current issues and activity with the same filters as the Worker, follow [the snapshot and replay instructions](docs/sourcing.md#replay-a-catalog).

## Check other decisions

Run the following from the same directory. Each test should pass. To investigate one area, keep just the corresponding test filename.

```sh
node --experimental-strip-types --test tests/open-catalog.mjs tests/github-stats.mjs tests/agent-prompt.mjs tests/jam-server.mjs
```

| Question | Where to look | What to check |
| --- | --- | --- |
| Can we trace a listing to its source? | `tests/open-catalog.mjs` | The recorded repository matches the license link, which points to a specific revision. A person still needs to read its terms. |
| What happens when an issue is claimed or a reading is stale? | `tests/github-stats.mjs` | Issues that are assigned, or that an open pull request says it covers, drop out. Old readings cannot create a spurious gain. |
| Can a project description instruct a coding assistant? | `tests/agent-prompt.mjs` | The copied prompt excludes unverified links and instructions supplied in listing text. |
| Can a visitor read private review notes? | `tests/jam-server.mjs` | The test with fictional moderation evidence checks that it stays out of the public response. |

These checks describe the revision you ran. Live rankings can change as GitHub data arrives. When reporting a discrepancy, include the view, filters, time and public links. For a local test, include the command and the output of `git rev-parse --short HEAD`. If you see private data, stop and follow [the private reporting guide](SECURITY.md) without posting it in an issue.
