import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { grant } from '../scripts/beta-invite.mjs'
import { preview } from '../worker/preview.ts'

test('Beta invitation uses a private fragment and a bound, expiring grant', () => {
  const pass = grant(' Alice@example.test ', false, 1000)
  const url = new URL(pass.link)
  assert.equal(url.origin, 'https://beta.commonjam.com')
  assert.equal(url.search, '')
  assert.match(url.hash, /^#invite=[0-9a-f]{64}$/)
  const token = url.hash.slice(8)
  assert.equal(createHash('sha256').update(token).digest('hex'), pass.digest)
  assert.ok(!JSON.stringify(pass.queries).includes(token))
  assert.deepEqual(pass.queries[1].params, [pass.digest, 'alice@example.test', 0, 86401000])
  assert.notEqual(grant('alice@example.test').digest, pass.digest)
  assert.throws(() => grant('bad'))
})

test('Beta, trial and live hosts and write permissions stay separate', async () => {
  const request = (url, target, method = 'POST') =>
    preview(new Request(url, { method }), {}, async () => Response.json({ ok: true }), target)
  const api = 'https://beta.commonjam.com/api/jam'
  for (const [path, destination] of [['/privacy', '/beta-guide#privacy'], ['/guide/', '/beta-guide']]) {
    const page = await request('https://beta.commonjam.com' + path, 'beta', 'GET')
    assert.equal(page.status, 302)
    assert.equal(page.headers.get('location'), 'https://beta.commonjam.com' + destination)
  }
  assert.equal((await request(api, 'trial')).status, 421)
  assert.equal((await request('https://commonjam.com/api/jam', 'beta')).status, 421)
  assert.equal((await request('https://commonjam.com/api/jam', 'trial')).status, 405)
  assert.equal((await request('https://beta.commonjam.com/api/waitlist', 'beta')).status, 405)
  assert.equal((await request(api, 'beta', 'PUT')).status, 405)
  const res = await request(api, 'beta')
  assert.equal(res.status, 200)
  assert.match(res.headers.get('x-robots-tag'), /noindex/)
  assert.match(res.headers.get('cache-control'), /no-store/)
  const live = 'https://commonjam.com/api/jam'
  assert.equal((await request(live, 'live')).status, 200)
  assert.equal((await request(live, 'live')).headers.get('x-robots-tag'), null)
  assert.equal((await request('https://commonjam.com/api/waitlist', 'live')).status, 405)
  assert.equal((await request(api, 'live')).status, 421)
  const www = await request('https://www.commonjam.com/project/mpump?via=x', 'live', 'GET')
  assert.equal(www.headers.get('location'), 'https://commonjam.com/project/mpump?via=x')
})
