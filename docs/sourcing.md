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

Give every listed task an entry in [lib/how-to-help.ts](../lib/how-to-help.ts), keyed by its request or guide link. Say what someone needs, three steps and one way to finish: a prompt for a coding agent, a starter reply or the page where the work happens. Take the steps from the maker’s own text.

Set `origin` to `request` when the maker posted it, `guide` when the project’s guide or form describes it and `idea` when CommonJam made it up. A task without an entry gets general steps.
