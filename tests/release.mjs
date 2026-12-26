import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { releaseConfig } from '../scripts/release-config.mjs'

const placeholder = '00000000-0000-4000-8000-000000000000'
const database = '11111111-1111-4111-8111-111111111111'
const template = '22222222-2222-4222-8222-222222222222'
const sender = 'CommonJam <sample@mail.commonjam.com>'
const cron = '* * * * *'
const build = {
  name: 'commonjam', workers_dev: false, preview_urls: false,
  assets: { binding: 'ASSETS', run_worker_first: true },
  vars: { JAM_LIVE: '1', JAM_OPEN: '1', JAM_ANALYTICS: '0', JAM_FROM: 'test', JAM_LOGIN_TEMPLATE: 'local-test-template' },
  d1_databases: [{ database_name: 'commonjam-live', binding: 'DB', database_id: placeholder }],
  triggers: { crons: [cron] },
}
const bindings = [
  { name: 'DB', type: 'd1', database_id: database },
  ...Object.entries({ ...build.vars, JAM_FROM: sender, JAM_LOGIN_TEMPLATE: template })
    .map(([name, text]) => ({ name, type: 'plain_text', text })),
  ...['JAM_REVIEWERS', 'JAM_GITHUB_CLIENT_ID', 'JAM_GITHUB_CLIENT_SECRET', 'RESEND_API_KEY']
    .map(name => ({ name, type: 'secret_text' })),
]
const prepare = (config = build, current = bindings, crons = [{ cron }], id = database) =>
  releaseConfig(config, current, crons, id)

test('The release uses the current Worker bindings without provisioning resources or copying secrets', () => {
  const result = prepare()
  assert.equal(result.d1_databases[0].database_id, database)
  assert.deepEqual(result.ai, { binding: 'AI' })
  assert.equal(build.ai, undefined)
  assert.deepEqual(result.vars, { ...build.vars, JAM_FROM: sender, JAM_LOGIN_TEMPLATE: template })
  assert.equal(build.d1_databases[0].database_id, placeholder)
  assert.equal(build.vars.JAM_LOGIN_TEMPLATE, 'local-test-template')
})

test('Fail closed on a wrong database, incomplete bindings, missing cron or an unsafe release target', () => {
  for (const id of ['', placeholder, template]) assert.throws(() => prepare(build, bindings, [{ cron }], id))
  for (const binding of bindings) assert.throws(() => prepare(build, bindings.filter(b => b !== binding)))
  assert.throws(() => prepare(build, bindings, []))
  for (const changes of [{ name: 'commonjam-beta' }, { workers_dev: true }, { preview_urls: true },
    { vars: { ...build.vars, JAM_TRIAL: '1' } }, { assets: { ...build.assets, run_worker_first: false } }])
    assert.throws(() => prepare({ ...build, ...changes }))
})

test('Production requires the official main branch, passing checks and a separate publication decision', () => {
  const workflow = readFileSync('.github/workflows/deploy.yml', 'utf8')
  assert.doesNotMatch(workflow, /pull_request|secrets: inherit/)
  assert.match(workflow, /needs: check/)
  assert.match(workflow, /github\.repository == 'jlech42\/commonjam-app' && github\.ref == 'refs\/heads\/main'/)
  assert.match(workflow, /vars\.COMMONJAM_DEPLOY_ENABLED == '1'/)
  assert.match(workflow, /repository\.visibility == 'public' && vars\.COMMONJAM_SOURCE_PUBLIC == '1'/)
  assert.match(workflow, /node scripts\/verify-live\.mjs/)
  assert.equal(workflow.match(/secrets\.COMMONJAM_DEPLOY_TOKEN/g)?.length, 1)
})
