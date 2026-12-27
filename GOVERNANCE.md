# How CommonJam works

## Who decides

[Justin Lechner](https://github.com/jlech42) maintains the application and operates commonjam.com. The maintainer decides what merges and when to release. Editorial reviewers check listings, ownership claims, reports and appeals. A role on the website does not give someone repository permissions.

Open an [issue](https://github.com/jlech42/commonjam-app/issues) to propose a change. Explain who would benefit, give one example and say how we could tell whether it worked. For changes to ranking, privacy or governance, record the tradeoffs and the decision in the issue or pull request. Keep confidential reports and personal data out of public discussion.

Anyone can help triage issues, test fixes or review a proposal. After contributing consistently, ask the maintainer about responsibility for a specific area. We look for sound judgment, constructive reviews and care with attribution and personal data. Agree on the scope publicly before any access change. Production access is a separate decision.

See the [review handbook](docs/reviewing.md) for how to recommend a decision and the [verification guide](VERIFY.md) for ways to check it.

## What appears in the directory

A reviewer checks the public repository, maker credit, open source license and its scope. A project can have a software license while its photos, models or data have other terms. A demo is optional. Check for duplicates and link back to the maker’s instructions. A listing or GitHub handle cannot establish control of a project.

Reviewers look for a maker’s request, contribution guide or explicit invitation for ideas. Older listings with only a CommonJam suggestion can remain accessible by direct link while they are out of discovery. A maintainer’s request should link to the original guide or open issue. We have retired editor-invented tasks. A reviewer must check a new description against its source before publication, including drafts prepared with AI. Editors may assemble a separate collection by hand, checking that the links work and the credits and instructions are accurate. Editorial selection does not add stars or a ranking bonus. CommonJam’s own listing follows these rules too.

## How ranking works

**Discover** defaults to total GitHub stars. **Newest** uses repository creation time. **Trending** uses positive weekly star gains, with estimates and shorter windows labeled. A subfolder shares the repository’s stats. A task closing leaves the project in discovery.

**Contribute** prioritizes maker requests, followed by project documentation, discussions and open GitHub issues. Within a group, more stars come first. A GitHub label alone does not establish that a maker wrote a request.

Ties use listing time, then project ID. Filters narrow both views. Searching for “no code” still finds tasks marked as possible without programming. Popularity favors established projects, so visitors can also choose recent projects or look for specific work.

The [feed logic](lib/feed.ts) and [GitHub activity calculations](lib/server/github-stats.ts) are available for review. The scheduled Worker checks stars every five minutes, activity and available issues every fifteen minutes, and contributor counts hourly. Checks run in batches. Failed requests can delay a reading. Stars measure attention. They cannot tell you how welcoming a maintainer will be.

## Moderation and appeals

Use **Report or appeal** or email [hello@commonjam.com](mailto:hello@commonjam.com). Include the listing and the specific change you need. Reviewers can correct attribution, block links, merge duplicates, quarantine listings or pause ownership privileges during a dispute. Makers can request removal. Appeals should include the original decision and any new evidence. A different reviewer should handle an appeal when available.

Accounts, saved projects, private suggestions, pending submissions, claim evidence and moderation records stay outside the source repository. The [privacy policy](https://commonjam.com/privacy) covers the hosted service.

## AI and human review

Justin has used Codex and Claude Code to build and test the application. Some illustrations were generated with AI. A copied prompt runs only when you take it to a tool and use it. CommonJam does not send it to an agent. People remain responsible for checking source evidence, deciding what ships and giving contributors credit.

## Money and placement

CommonJam is free to use. There is no paid placement or paid boost in the ranking algorithm.
