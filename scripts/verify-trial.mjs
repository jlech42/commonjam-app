import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'

const origin = 'https://commonjam.com'
const path = '/project/mpump?via=check'

async function verify() {
  for (const url of ['http://commonjam.com', 'http://www.commonjam.com', 'https://www.commonjam.com']) {
    const response = await fetch(url + path, { redirect: 'manual', signal: AbortSignal.timeout(15000) })
    assert.ok([301, 308].includes(response.status), 'Missing permanent redirect on ' + url)
    const target = url.startsWith('http:') ? url.replace('http:', 'https:') : origin
    assert.equal(response.headers.get('location'), target + path)
    await response.body?.cancel()
  }
  const root = await fetch(origin, { signal: AbortSignal.timeout(15000) })
  assert.equal(root.status, 200)
  assert.match(root.headers.get('strict-transport-security') || '', /max-age=[1-9]/)
  const html = await root.text()
  assert.match(html, /CommonJam/)
  const scripts = new Set(html.match(/\/_next\/static\/chunks\/[\w-]+\.js/g))
  assert.ok(scripts.size, 'Missing website scripts')
  for (const script of scripts) {
    const asset = await fetch(origin + script, { signal: AbortSignal.timeout(15000) })
    assert.equal(asset.status, 200, script)
    assert.match(asset.headers.get('content-type') || '', /javascript/)
    await asset.body?.cancel()
  }
  const api = await fetch(origin + '/api/jam', { signal: AbortSignal.timeout(15000) })
  assert.equal(api.status, 200)
  const data = await api.json()
  assert.equal(data.trial, true)
  assert.equal(data.local, false)
  assert.equal(data.member, null)
  assert.doesNotMatch(html, /<iframe|<video/)
  assert.ok(data.projects.length >= 28)
  assert.ok(data.projects.every((p) => !p.demo && p.license && p.sources.some(s => s.role === 'Repository')))
  assert.ok(data.projects.some((p) => p.sources.some(s => s.role === 'Contribution guide')))
  assert.ok(data.projects.some((p) => p.id === 'mpump' && p.url === 'https://mpump.live/'))
}

for (let attempt = 1; attempt <= 6; attempt++) {
  try {
    await verify()
    console.log('CommonJam is serving the trial over HTTPS with the expected redirects and assets.')
    break
  } catch (error) {
    if (attempt === 6) throw error
    console.warn('Retrying after edge propagation.', error.message)
    await wait(10000)
  }
}
