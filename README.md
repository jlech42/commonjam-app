# CommonJam

**Find an open source project you can help with.** CommonJam pairs each project with its maker, source and license. You can try a keyboard shortcut, check a map against a street you know or work on a maintainer’s open issue.

[Explore CommonJam](https://commonjam.com) · [Find a task](https://commonjam.com/?help=1) · [Help build the directory](CONTRIBUTING.md) · [Roadmap](ROADMAP.md)

![The Discover feed with project illustrations, maker credits and ways to contribute](docs/images/discover.png)

## Pick a first contribution

| If you have… | Try this |
| --- | --- |
| A phone and a few minutes | [Follow a task and tell us where you got stuck](CONTRIBUTING.md#try-it-on-a-phone) |
| A project you love | [Check its source and nominate it](https://github.com/jlech42/commonjam-app/issues/2) |
| An eye for detail | [Check five maker credits and licenses](https://github.com/jlech42/commonjam-app/issues/3) |
| A keyboard | [Test focus after closing search](https://github.com/jlech42/commonjam-app/issues/5) |

You can also send observations to [hello@commonjam.com](mailto:hello@commonjam.com). You don’t need GitHub to help. If you use a coding assistant, read [AGENTS.md](AGENTS.md) and review every change.

## Run locally

Use **Node.js 24** and npm. The site uses React, Vinext and a local Cloudflare D1 database. You can run it without a cloud account, API keys or an email provider.

```sh
git clone https://github.com/jlech42/commonjam-app.git
cd commonjam-app
npm ci
npm run dev
```

Open the printed address, usually [127.0.0.1:5173](http://127.0.0.1:5173). Choose **Contribute** and **No code**. You should see **Find a task on your phone**. Open [CommonJam’s own listing](http://127.0.0.1:5173/project/commonjam#help) for the step-by-step guide.

Local sign-in offers demo roles and a code shown in the browser. Use fictional details. The local reviewer can see the test queue. State persists under `.wrangler/state`. Keep the server on loopback.

<details>
<summary>See the contribution feed and CommonJam’s project page</summary>

![No-code tasks with links to the makers’ instructions](docs/images/contribute.png)

![CommonJam’s project page with source, code license and a phone test](docs/images/commonjam.png)

</details>

## Check a change

```sh
npm run check
npm run build:live
```

The first command runs tests, type checking, lint and a local build. The second runs the compiled Worker against a temporary database with simulated GitHub and email. Both stay local. For a compiled preview, stop the development server and run `npm run build` followed by `npm start`. See [running the Worker](docs/running.md) for details.

## Find the code

| Area | Start here |
| --- | --- |
| Pages and navigation | [app/page.tsx](app/page.tsx), [components/jam](components/jam) |
| Search, ranking and ways to help | [lib/feed.ts](lib/feed.ts), [lib/explore.ts](lib/explore.ts), [lib/agent-prompt.ts](lib/agent-prompt.ts) |
| Submissions and review | [components/workflows](components/workflows), [review guide](docs/sourcing.md) |
| Accounts, storage and privacy | [lib/server](lib/server), [backend notes](docs/backend.md) |
| Artwork and share cards | [Illustrations and rendering](docs/artwork.md) |
| Automated checks | [tests](tests), [GitHub Actions](.github/workflows/check.yml) |

## How we work

See [governance](GOVERNANCE.md) for selection, rankings, funding and decision making. Read the [code of conduct](CODE_OF_CONDUCT.md) and [report security problems privately](SECURITY.md).

CommonJam application code is licensed under [GNU AGPL version 3 only](LICENSE). The [reuse guide](NOTICES.md) explains the scope, third-party notices, artwork, credits and user content.
