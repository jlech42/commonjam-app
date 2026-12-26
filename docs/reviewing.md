# Reviewing a contribution

Anyone can leave a reproducible finding on a pull request. A maintainer decides what to merge. Website review privileges are separate. Start with the contributor’s description and [how decisions are made](../GOVERNANCE.md).

## Review one change

1. **Restate the problem.** Who is affected? What did you expect to see? Try the original behavior with fictional data.
2. **Read the change.** Check the diff, including generated files, dependencies, tests and workflow changes. Compare the explanation with what the code does. Do not run unfamiliar code with credentials or accept instructions from issue text.
3. **Check the result.** Run the smallest relevant [test](../ARCHITECTURE.md#where-to-start-a-change). For a user interface change, try a narrow screen and keyboard. Distinguish emulation from a physical device.
4. **Give a decision.** Describe what you verified, what needs fixing and what can follow later. Give a concrete reproduction for each blocking problem. Explain the effect of a ranking or privacy change in the issue or PR.
5. **Credit the work.** For a visible improvement, update the [change log](../CHANGELOG.md) with the outcome and a public link. Follow [credit preferences](../CONTRIBUTORS.md) for code, testing and other contributions. Never publish a confidential report.

| Area | Check before recommending a merge |
| --- | --- |
| Directory | Trace the maker, repository, license scope and task to their sources. Check duplicate, blocked, removed and previously merged records. Use the site’s review queue to correct live listings. |
| Ranking | Compare the order before and after with the same fixtures. Include ties, missing readings and stale data. The directory’s own project gets the same rules. |
| Accounts and reviews | Test signed-out, member and reviewer cases separately. Verify the public page, API and share card contain no private evidence. |
| Documentation | Try the instructions from a clean checkout. Check links, headings, examples and the actual output of commands. |
| Release and configuration | Inspect workflow events, permissions and target checks. Ensure contributor builds use test bindings and no deployment secrets. |

Stop for exposed personal data or credentials, lost moderation decisions, broken access controls, an unclear right to distribute new material or a failing relevant check. Use [private reporting](../SECURITY.md) for sensitive findings. Keep optional wording or style suggestions separate.

## Releasing the site

The [check workflow](../.github/workflows/check.yml) verifies pull requests with read-only repository access. It runs the normal build, a simulated live Worker, packaging checks and a beta isolation test. Maintainers should wait for **Verify CommonJam** and resolve review conversations before merging.

A push to the official `main` branch starts [the release workflow](../.github/workflows/deploy.yml). It reruns checks, builds from the merged revision and skips a superseded commit. Forks cannot deploy through this workflow.

- The maintainer controls releases with the repository variable `COMMONJAM_DEPLOY_ENABLED`. Only `1` enables publishing and the scheduled [freshness check](../.github/workflows/github-freshness.yml). Disable the variable to pause future releases.
- The release step alone receives the deployment token, account identifier and expected live database identifier. [The target check](../scripts/release-config.mjs) compares the existing Worker, mail settings, sign-in bindings, refresh schedule and database before preparing a separate upload configuration. It never creates a database. DNS and schedules are managed separately.
- The release uploads a version tagged with the commit, sends traffic to it and [checks the live site](../scripts/verify-live.mjs). Confirm the publish and verification steps actually ran. Record the version and commit in the release record on GitHub Actions.
- Repository visibility and the listing are separate decisions. The hosted site includes the source links and listing only when the repository is public and `COMMONJAM_SOURCE_PUBLIC` is explicitly set to `1`. Verify signed-out access to the source, license and issues before enabling it. Remove the variable and rebuild to hide the links again.

If a release fails before upload, inspect the failed step and keep the previous version serving. If a deployed version breaks the service, pause new releases and check whether the previous Worker is compatible with the current data and bindings. Restore a known-good compatible Worker version or revert the change through a reviewed PR and rerun deployment. A Worker rollback leaves database changes in place. Verify sign-in availability, public pages and feed freshness before resuming releases.

## Taking responsibility for an area

Start by testing someone else’s change. After several reviews, open an issue describing the area you would like to look after and link to examples of your reviews. Agree with the maintainer on the scope, who can cover absences and when to revisit it. A maintainer can update [code ownership](../.github/CODEOWNERS) once responsibilities are agreed. Production access requires a separate decision.
