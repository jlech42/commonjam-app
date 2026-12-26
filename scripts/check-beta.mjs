// Run after "npm run build:beta". Only the compiled files are read. All
// requests, credentials, and D1 writes are local to this Miniflare instance.
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { convertV4MiniflareOptions, Miniflare } from 'miniflare'

const origin = 'https://beta.commonjam.com'
const root = fileURLToPath(new URL('../dist/server/', import.meta.url))
const config = JSON.parse(readFileSync(resolve(root, 'wrangler.json'), 'utf8'))
assert.equal(config.name, 'commonjam-beta', 'Run npm run build:beta first')
assert.equal(config.vars.JAM_BETA, '1')
assert.equal(config.vars.JAM_ANALYTICS, '1')
assert.deepEqual(config.routes, [{ pattern: 'beta.commonjam.com', custom_domain: true }])
assert.equal(config.d1_databases.length, 1)
assert.equal(config.d1_databases[0].database_name, 'commonjam-beta')
assert.equal(config.d1_databases[0].database_id, '00000000-0000-4000-8000-000000000000')
assert.ok(!config.vars.JAM_TRIAL && !config.vars.JAM_PREVIEW)
assert.equal(config.assets.run_worker_first, true)
assert.equal(config.workers_dev, false)
assert.equal(config.preview_urls, false)

const email = 'smoke@example.test'
const files = readdirSync(root, { recursive: true }).filter((f) => f !== config.main && f.endsWith('.js'))
const worker = new Miniflare(convertV4MiniflareOptions({
  cf: false,
  compatibilityDate: config.compatibility_date,
  compatibilityFlags: config.compatibility_flags,
  modulesRoot: root,
  modules: [config.main, ...files].map((file) => ({ type: 'ESModule', path: resolve(root, file) })),
  bindings: { ...config.vars, JAM_INVITES: email, JAM_REVIEWERS: '' },
  d1Databases: [config.d1_databases[0].binding],
  d1Persist: false,
  assets: {
    binding: config.assets.binding,
    directory: resolve(root, config.assets.directory),
    routerConfig: { invoke_user_worker_ahead_of_assets: true, has_user_worker: true },
  },
  outboundService: async () => new Response('External traffic disabled', { status: 403 }),
}))

async function page(path) {
  const response = await worker.dispatchFetch(origin + path)
  assert.equal(response.status, 200, path)
  assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow')
  assert.equal(response.headers.get('x-frame-options'), 'DENY')
  assert.match(response.headers.get('strict-transport-security') || '', /max-age=[1-9]/)
  assert.match(response.headers.get('cache-control') || '', /no-store/)
  const csp = response.headers.get('content-security-policy') || ''
  assert.match(csp, /connect-src 'self';/)
  const nonce = csp.match(/script-src 'self' 'nonce-([a-f0-9]+)'/)?.[1]
  const html = await response.text()
  assert.ok(nonce && html.includes('nonce="' + nonce + '"'), 'Missing CSP nonce on ' + path)
  return html
}

async function api(body, cookie = '', expected = 200) {
  const response = await worker.dispatchFetch(origin + '/api/jam', {
    method: body ? 'POST' : 'GET',
    headers: { origin, cookie, 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
  })
  assert.equal(response.status, expected, body?.type || 'Read public feed')
  assert.match(response.headers.get('cache-control') || '', /no-store/)
  const data = await response.json()
  assert.ok(!JSON.stringify(data).includes(email), 'A private email leaked into the snapshot')
  return { data, headers: response.headers }
}

try {
  const home = await page('/')
  assert.ok(home.includes('deep-field') && home.includes('/beta-guide'), 'Missing feed or guide link')
  const guide = await page('/beta-guide')
  assert.ok(guide.includes('Community guidelines') && guide.includes('id="privacy"'), 'Missing beta guide')
  const asset = await worker.dispatchFetch(origin + '/favicon.svg')
  assert.equal(asset.status, 200)
  assert.match(asset.headers.get('content-type') || '', /image\/svg/)
  await asset.body?.cancel()

  const legacy = await worker.dispatchFetch(origin + '/api/waitlist', { method: 'POST' })
  assert.equal(legacy.status, 405)
  await legacy.body?.cancel()
  const { data: guest } = await api()
  assert.equal(guest.beta, true)
  assert.equal(guest.local, false)
  assert.equal(guest.trial, false)
  assert.equal(guest.demo, false)
  assert.equal(guest.member, null)
  assert.ok(guest.projects.length >= 39 && guest.projects.every((p) => !p.demo))
  const project = 'deep-field'
  const comment = { type: 'comment', project, body: 'Local beta smoke test' }
  await api({ type: 'demo', as: 'reviewer' }, '', 403)
  await api(comment, '', 403)

  const db = await worker.getD1Database('DB')
  const token = randomBytes(32).toString('hex')
  const digest = createHash('sha256').update(token).digest('hex')
  await db
    .prepare("INSERT INTO jam_invites(scope,digest,email,staff,expires) VALUES('beta',?,?,0,?)")
    .bind(digest, email, Date.now() + 60_000)
    .run()
  const redeem = { type: 'redeem', token, handle: 'smokereader' }
  const { data, headers } = await api(redeem)
  assert.equal(data.member.handle, redeem.handle)
  assert.equal(data.member.staff, false)
  const session = headers.getSetCookie().find((value) => value.startsWith('cj_session='))
  assert.ok(session && session.includes('HttpOnly') && session.includes('Secure'), 'Missing secure session')
  const cookie = session.split(';')[0]
  await api(redeem, '', 401)
  const post = 'https://x.com/creator/status/123456'
  // An image stays private until the paired links are approved.
  const cover = '00000000-0000-4000-8000-000000000001'
  const url = 'https://demo.org/game'
  const jpeg = new Uint8Array([255, 216, 255, 217])
  await db.prepare("INSERT INTO jam_covers VALUES('beta',?,?,?,?,?)")
    .bind(cover, redeem.handle, url, jpeg.buffer, Date.now()).run()
  const coverStatus = async (value = '') => {
    const response = await worker.dispatchFetch(origin + '/api/jam?cover=' + cover, { headers: { cookie: value } })
    if (response.ok) {
      assert.equal(response.headers.get('content-type'), 'image/jpeg')
      assert.deepEqual(new Uint8Array(await response.arrayBuffer()), jpeg)
    }
    return response.status
  }
  assert.equal(await coverStatus(), 404)
  assert.equal(await coverStatus(cookie), 200)
  const entry = await api({ type: 'submit', data: {
    kind: 'project', url, cover, title: 'Crane', topic: 'Games', verb: 'Play', summary: 'A browser game.',
    ai: 'Created with Astra.', source: { url: post, role: 'Maker post', label: 'Announcement' },
  } }, cookie)
  assert.equal(entry.data.receipts[0].data.source.url, post)
  assert.equal(await coverStatus(), 404)
  await api({ type: 'save', project, active: true }, cookie)
  await api(comment, cookie)
  assert.deepEqual((await api(undefined, cookie)).data.member.saved, [project])
  const { data: another } = await api()
  assert.equal(another.member, null)
  const shared = another.projects.find((p) => p.id === project)
  assert.equal(shared.comments.at(-1).body, comment.body)
  assert.equal(shared.comments.at(-1).by, redeem.handle)
  await api({ type: 'logout' }, cookie)
  assert.equal((await api(undefined, cookie)).data.member, null)
  console.log('Beta Worker passed the local D1, account, sharing, guide and response header checks.')
} finally {
  await worker.dispose()
}
