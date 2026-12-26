# Help build CommonJam

A useful contribution can be as small as telling us which instruction lost you. No setup is needed for the first three tasks.

## Try it on a phone

1. Open [CommonJam](https://commonjam.com) on your own phone. Stay signed out.
2. Choose **Contribute** and then **No code**. Open one task and follow its link to the maker’s instructions.
3. Go back. Did you keep your place and filters? Could you tell what the maker needed?
4. [Share your observations](https://github.com/jlech42/commonjam-app/issues/1) or email [hello@commonjam.com](mailto:hello@commonjam.com). Include your device, browser, project, expected result and what happened. A successful run helps too. Leave private tabs, account details and invitation links out of screenshots.

If the issue is closed, [look for a current task](https://github.com/jlech42/commonjam-app/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22no%20code%22) or email a new finding.

## Help with the directory

- [Nominate a project](https://github.com/jlech42/commonjam-app/issues/2). Search first. Use **Share a project** on the site or send the public repository, maker credit, license link and one specific way to help by email.
- [Check five listings](https://github.com/jlech42/commonjam-app/issues/3). Trace each credit and license to the original source. Note exceptions for images, models or other material. Check that the maker actually requested the task. The [sourcing guide](docs/sourcing.md) explains how to review a batch.
- To fix a credit, request removal or appeal a decision, use **Report or appeal** on the site. Reviewers can act on existing records. Changing a seed file alone cannot correct a stored listing.
- For a vulnerability or exposed private data, use the [private reporting process](SECURITY.md).

## Work on code or documentation

1. Look for an [unassigned first issue](https://github.com/jlech42/commonjam-app/issues?q=is%3Aopen%20is%3Aissue%20no%3Aassignee%20label%3A%22good%20first%20issue%22). Check the latest comments and pull requests. Say what you plan to try. For a larger change, agree on scope with a maintainer first.
2. Fork the repository, clone your fork and create a branch with `git switch -c improve-search`. Follow the [local setup](README.md#run-locally). Use sample data.
3. Make one focused change. Reproduce bugs first and add a regression test. For UI work, try a narrow viewport and a keyboard. Share before and after screenshots without personal data.
4. Run `npm run check`. For changes to accounts, publishing, catalog data or the Worker, run `npm run build:live` as well. Report checks you skipped and why. For wording-only changes, check links and rendered Markdown.
5. Push your branch and open a pull request against `main`. Link the issue, explain who benefits and include the checks you actually ran. A maintainer reviews the work, may request changes and decides whether to merge. A merge here does not deploy the service.

## Working with AI

Codex, Claude Code and other tools are welcome. Read [AGENTS.md](AGENTS.md), review the complete diff and explain the change in your own words. Mention substantial assistance and what you verified. Never paste private data into an agent. A tool cannot report a test you did not perform or speak for a maker.

## Credit and permissions

Contribute work you have the right to share. Code and documentation contributions use the [project license](LICENSE). For new media or data, identify the creator, source and redistribution terms first. See [reuse and credits](NOTICES.md).

GitHub records pull request authorship. For an email contribution, tell us how you want to be credited, or ask to stay anonymous. We ask before publishing your message or personal details. Everyone here follows the [code of conduct](CODE_OF_CONDUCT.md).
