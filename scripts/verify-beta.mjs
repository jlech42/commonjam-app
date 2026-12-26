// Read-only check of the deployed beta. No accounts or test records required.
import assert from 'node:assert/strict'

const origin = 'https://beta.commonjam.com'
const get = async (path) => {
  const r = await fetch(origin + path, { redirect: 'error', signal: AbortSignal.timeout(15000) })
  assert.equal(r.status, 200, path)
  assert.match(r.headers.get('x-robots-tag') || '', /noindex/)
  assert.match(r.headers.get('cache-control') || '', /no-store/)
  return r
}
const data = await (await get('/api/jam')).json()
assert.ok(data.beta && !data.demo && !data.trial && !data.local)
assert.equal(data.member, null)
assert.deepEqual(data.receipts, [])
assert.ok(data.projects.length > 0 && data.projects.every((p) => !p.demo))
const home = await get('/')
assert.match(home.headers.get('content-security-policy') || '', /script-src 'self' 'nonce-/)
assert.match(await home.text(), /beta-guide/)
assert.match(await (await get('/beta-guide')).text(), /Community guidelines/)
console.log('Live beta is serving', data.projects.length, 'listings with guest and indexing restrictions.')
