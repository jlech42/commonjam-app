# How we want CommonJam to work

**A project is worth discovering even when it has no open tasks.**

Someone should be able to find a project, try it and leave happy. If they want to help, the next step should be easy to find. Use that order when designing a page, reviewing a listing or changing how discovery works.

> **Where we are today.** [Discover](components/jam/feed.tsx) leads with projects. Contribute prioritizes maker requests. Closing a job leaves the project in Discover. [Some older listings](lib/server/discovery.ts) remain outside the reviewed collection. [Governance](GOVERNANCE.md) documents the current rules.

## Start with the project

In Discover, lead with the project’s name, what makes it interesting and who made it. Offer the most useful way to experience it. That might be a demo, a recording, a page to read or the source itself. Make the repository and license easy to find.

Give each project one place people can share and return to. If it has three requests, show it once in Discover and let interested visitors explore all three on the project page. When the last one closes, keep the project discoverable if it otherwise meets the directory’s standards. Let people looking for ways to help filter for current opportunities.

## Choose work worth coming back to

- **Check the original.** Verify the maker, public repository, license and what it covers. Try the main link. Keep the original credit visible when someone else shares the work.
- **Look for signs of care.** Prefer recent releases, meaningful updates or replies from maintainers. A useful finished project can be quiet. Stars alone tell us little about whether someone is there to welcome a contribution.
- **Earn the recommendation.** Describe one thing a visitor can experience. Never invent a task to justify a listing. Keep paid placement out of discovery and apply the same standards to CommonJam.

Follow the [sourcing guide](docs/sourcing.md) for current review steps. Respect corrections, blocks, merges and removal requests through every refresh.

## Let the maker set the invitation

Separate a direct request, instructions in a contribution guide and an idea from CommonJam. Link to the evidence. An open source license alone doesn’t tell us whether a maker wants feedback or help.

For each invitation, say what someone needs, what a useful result looks like and where to send it. A person who can check a translation or test a button on a phone deserves instructions as clear as someone submitting code. Explain when an account is needed. Let people use the original instructions without a coding assistant.

## Keep information current and reproducible

The [background checks](ARCHITECTURE.md#what-changes-in-the-background) refresh GitHub activity, check approved websites and compare source revisions. Editors [write task instructions](lib/how-to-help.ts) for featured jobs. Other eligible issues use shared steps. [Replay the catalog](docs/sourcing.md#replay-a-catalog) to check both kinds of work.

Check each kind of information against its own source and keep the time of the last successful check. A visitor opening a page shouldn’t have to trigger a refresh.

| When this happens | What should happen next |
| --- | --- |
| A scheduled check finds an issue closed, assigned or covered by a pull request | Stop offering that task as available. Keep the project and any other valid invitations. |
| A source is unreachable or a check is overdue | Show when we last checked and avoid claiming the task is still open. |
| A maker changes the instructions | Flag the summary for review. Preserve the source link, the checked revision or date and the distinction between the maker’s words and our guidance. |
| Someone runs a fresh local installation | A repeatable import with the same public inputs, review decisions and clock should show the same projects and requests. Use fictional fixtures in place of private data. |

Keep the steps for fetching and filtering public data in the repo alongside examples of the inputs and expected results. Record any hand-written guidance with its source so another editor can check it. A background check can tell us that an issue closed. Only the maker can tell us whether a contribution helped.

## Try the decision before shipping

Take [the station in our manifesto](MANIFESTO.md#look-what-we-made). Remove the request for a roof drawing. Can a visitor still find the station, understand who built it and take the tour? Now put the request back. Can someone who has never used GitHub tell what to send and where? Close it again. Does the old link stop asking for help?

Use [the verification guide](VERIFY.md) to check today’s behavior. If a change affects selection or ranking, show the before and after with the same examples and [record the decision](GOVERNANCE.md#who-decides).
