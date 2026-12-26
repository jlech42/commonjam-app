import vinext from 'vinext'
import { defineConfig } from 'vite'
import { configureToolEnvironment } from './scripts/tool-environment.mjs'

// Local D1 and the integration test builds never use a hosted database.
const localDatabase = '00000000-0000-4000-8000-000000000000'
const isCodexSeatbeltSandbox = process.env.CODEX_SANDBOX === 'seatbelt'

// Keep local development independent from the isolated hosted catalogue.
const hostedBeta = process.env.COMMONJAM_TARGET === 'beta'
const hostedLive = process.env.COMMONJAM_TARGET === 'live'
const hostedTrial = process.env.COMMONJAM_TARGET === 'trial'
const localBindingConfig = {
  main: './worker/index.ts',
  vars: { JAM_OPEN: '1' },
  compatibility_flags: ['nodejs_compat'],
  d1_databases: [{ binding: 'DB', database_name: 'commonjam-local', database_id: localDatabase }],
}

export default defineConfig(async ({ command }) => {
  configureToolEnvironment(process.cwd())
  // Wrangler snapshots its log path while the Cloudflare plugin is imported.
  const { cloudflare } = await import('@cloudflare/vite-plugin')

  return {
    // Local examples include our listing. Hosted builds require an explicit opt-in.
    define: {
      __COMMONJAM_SOURCE_PUBLIC__: JSON.stringify(
        (!hostedLive && !hostedBeta && !hostedTrial) || process.env.COMMONJAM_SOURCE_PUBLIC === '1',
      ),
    },
    server: {
      ...(isCodexSeatbeltSandbox ? { watch: { useFsEvents: false, usePolling: true } } : {}),
    },
    plugins: [
      vinext(),
      cloudflare({
        viteEnvironment: { name: 'rsc', childEnvironments: ['ssr'] },
        inspectorPort: false,
        config: {
          ...localBindingConfig,
          ...(hostedBeta && command === 'build'
            ? {
                name: 'commonjam-beta',
                compatibility_date: '2026-05-15',
                workers_dev: false,
                preview_urls: false,
                routes: [{ pattern: 'beta.commonjam.com', custom_domain: true }],
                d1_databases: [{
                  binding: 'DB',
                  database_name: 'commonjam-beta',
                  database_id: localDatabase,
                }],
                assets: { binding: 'ASSETS', run_worker_first: true },
                observability: { enabled: true, logs: { enabled: true, invocation_logs: false } },
                vars: {
                  JAM_BETA: '1',
                  JAM_ANALYTICS: '1',
                  JAM_FROM: 'CommonJam <login@example.test>',
                  JAM_LOGIN_TEMPLATE: 'local-test-template',
                },
                keep_vars: true,
              }
            : {}),
          ...(hostedLive && command === 'build'
            ? {
                name: 'commonjam',
                compatibility_date: '2026-05-15',
                workers_dev: false,
                preview_urls: false,
                routes: [
                  { pattern: 'commonjam.com', custom_domain: true },
                  { pattern: 'www.commonjam.com', custom_domain: true },
                ],
                triggers: { crons: ['* * * * *'] },
                d1_databases: [{ binding: 'DB', database_name: 'commonjam-live', database_id: localDatabase }],
                assets: { binding: 'ASSETS', run_worker_first: true },
                observability: { enabled: true, logs: { enabled: true, invocation_logs: false } },
                vars: {
                  JAM_LIVE: '1',
                  JAM_OPEN: '1',
                  // Measurement sets cookies. The privacy page says the live site doesn't.
                  JAM_ANALYTICS: '0',
                  JAM_FROM: 'CommonJam <login@example.test>',
                  JAM_LOGIN_TEMPLATE: 'local-test-template',
                },
              }
            : {}),
          ...(hostedTrial && command === 'build'
            ? {
                name: 'commonjam',
                compatibility_date: '2026-05-15',
                workers_dev: false,
                preview_urls: false,
                routes: [
                  { pattern: 'commonjam.com', custom_domain: true },
                  { pattern: 'www.commonjam.com', custom_domain: true },
                ],
                d1_databases: [
                  {
                    binding: 'DB',
                    database_name: 'commonjam-preview',
                    database_id: localDatabase,
                  },
                ],
                assets: { binding: 'ASSETS', run_worker_first: true },
                vars: { JAM_PREVIEW: '1', JAM_TRIAL: '1', JAM_OPEN: '1', JAM_ANALYTICS: '0' },
              }
            : {}),
        },
      }),
    ],
  }
})
