# Running CommonJam

Use Node 24 and `npm ci` from a clean checkout. Start with the [README](../README.md#run-locally). Local D1 tables are created on first use, so there is no SQL import or cloud login. Use the loopback URL. The local role selector and inline sign-in codes are intended for a single trusted computer.

## Check a change

| Command | What it checks |
| --- | --- |
| `npm run check` | Tests, TypeScript, ESLint and the local application build |
| `npm run build:live` | Compiled Worker, temporary D1, simulated email and GitHub sign-in, catalog, moderation, private ideas, metrics and account deletion |
| `npm run build:beta && node scripts/check-beta.mjs` | Isolated invitation-only beta behavior |
| `npm run build && npm start` | Compiled local preview at [127.0.0.1:8787](http://127.0.0.1:8787) |

Stop a running server before changing build modes. Each build writes to `dist`. If a test cannot listen on localhost, run it where loopback sockets are permitted. If the development port is in use, follow the URL printed by the server. Use a second checkout for a fresh database without disturbing existing local data.

To verify a first contribution, open `/project/commonjam#help` and check the source and guide links. From **Contribute**, select **No code**. Reload and check that the filter stays active. Try a phone width and keyboard navigation.

## What a fork needs

Pull requests and forks run checks only. The [release workflow](../.github/workflows/deploy.yml) can publish from the official repository’s main branch after checks pass. See [the release procedure](reviewing.md#releasing-the-site). The hosted-mode configurations reproduce CommonJam’s host checks with placeholder database and mail settings. They do not provision infrastructure. Never deploy the test output.

For an independent service, configure your own Worker name, domain, D1 binding and sender. Update [Vite bindings](../vite.config.ts), [host checks](../worker/preview.ts), [public addresses and source link](../lib/jam.ts), page metadata, sign-in callbacks, support inbox, legal pages and branding. Review the analytics script and remove the original operator’s endpoint. Use your own verified domain and credentials. Do not reuse CommonJam’s OAuth app, data or accounts.

Read the [backend notes](backend.md) for permissions, data boundaries and backups. Keep secrets in your hosting provider's secret store. Test migrations against a disposable copy containing synthetic data before opening sign-in. Check email delivery and account deletion in an environment you control. The simulated checks cannot confirm delivery or the availability of third-party services.
