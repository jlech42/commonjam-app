// Produce a separate upload config for the existing live Worker. The checked
// build stays usable with local fixtures. Never copy Cloudflare secret values.
import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const placeholder = '00000000-0000-4000-8000-000000000000'
const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/

export function releaseConfig(build, bindings, schedules, database) {
  const [db] = build.d1_databases
  if (build.name !== 'commonjam' || build.workers_dev !== false || build.preview_urls !== false ||
      build.assets?.binding !== 'ASSETS' || build.assets.run_worker_first !== true ||
      build.vars?.JAM_LIVE !== '1' || build.vars.JAM_OPEN !== '1' || build.vars.JAM_ANALYTICS !== '0' ||
      build.vars.JAM_BETA || build.vars.JAM_TRIAL || build.vars.JAM_PREVIEW ||
      build.d1_databases.length !== 1 || db.binding !== 'DB' || db.database_name !== 'commonjam-live' ||
      db.database_id !== placeholder) throw new Error('Expected the simulated live build')
  const one = (name, type) => {
    const selected = bindings.filter(b => b.name === name && b.type === type)
    if (selected.length !== 1) throw new Error('Check live Worker binding ' + name)
    return selected[0]
  }
  const value = name => one(name, 'plain_text').text
  if (!uuid.test(database) || database === placeholder || one('DB', 'd1').database_id !== database ||
      value('JAM_LIVE') !== '1' || value('JAM_OPEN') !== '1' || value('JAM_ANALYTICS') !== '0')
    throw new Error('Live Worker or database mismatch')
  for (const name of ['JAM_REVIEWERS', 'RESEND_API_KEY', 'JAM_GITHUB_CLIENT_ID', 'JAM_GITHUB_CLIENT_SECRET'])
    one(name, 'secret_text')
  const sender = value('JAM_FROM')
  const template = value('JAM_LOGIN_TEMPLATE')
  if (!sender?.endsWith('@mail.commonjam.com>') || !uuid.test(template)) throw new Error('Check live mail settings')
  // Version uploads leave triggers untouched. Require the schedule the code expects.
  const crons = build.triggers?.crons
  if (crons?.length !== 1 || crons[0] !== '* * * * *' || !schedules.some(s => s.cron === crons[0]))
    throw new Error('Check the GitHub refresh schedule before deploying')
  return {
    ...build,
    ai: { binding: 'AI' },
    d1_databases: [{ ...db, database_id: database }],
    vars: { ...build.vars, JAM_FROM: sender, JAM_LOGIN_TEMPLATE: template },
  }
}

async function prepare() {
  const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token, COMMONJAM_LIVE_DATABASE_ID: database } = process.env
  if (!/^[a-f0-9]{32}$/.test(account) || !token || !database) throw new Error('Missing release settings')
  async function read(path) {
    const response = await fetch('https://api.cloudflare.com/client/v4/accounts/' + account + '/workers/scripts/commonjam/' + path, {
      headers: { Authorization: 'Bearer ' + token }, redirect: 'error', signal: AbortSignal.timeout(20000),
    })
    if (!response.ok) throw new Error('Cannot read Worker ' + path + ' (' + response.status + ')')
    const body = await response.json()
    if (!body.success) throw new Error('Cannot confirm Worker ' + path)
    return body.result
  }
  const { bindings } = await read('settings')
  const { schedules } = await read('schedules')
  const build = JSON.parse(await readFile('dist/server/wrangler.json', 'utf8'))
  const config = releaseConfig(build, bindings, schedules, database)
  for (const value of [config.vars.JAM_FROM, config.vars.JAM_LOGIN_TEMPLATE])
    console.log('::add-mask::' + value.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A'))
  await writeFile('dist/server/release.json', JSON.stringify(config), { mode: 0o600, flag: 'wx' })
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await prepare()
