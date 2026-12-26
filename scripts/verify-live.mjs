// Read-only check of the deployed live site. No accounts or test records required.
import assert from 'node:assert/strict'
import { checkStyles } from './check-styles.mjs'
import { setTimeout as wait } from 'node:timers/promises'

const origin = 'https://commonjam.com'
const path = '/project/mpump?via=check'
const get = (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(15000) })

async function verify() {
  for (const url of ['http://commonjam.com', 'http://www.commonjam.com', 'https://www.commonjam.com']) {
    const response = await get(url + path, { redirect: 'manual' })
    assert.ok([301, 308].includes(response.status), 'Missing permanent redirect on ' + url)
    await response.body?.cancel()
  }
  const home = await get(origin)
  assert.equal(home.status, 200)
  assert.equal(home.headers.get('x-robots-tag'), null)
  assert.match(home.headers.get('strict-transport-security') || '', /max-age=[1-9]/)
  const html = await home.text()
  await checkStyles(html, path => get(origin + path))
  assert.ok(html.includes('/terms') && html.includes('/privacy'), 'Missing footer links')
  assert.match(html, /<h1[^>]*>Open source\. Open <span[^>]*>invitation\.<\/span><\/h1>/)
  assert.ok(html.includes('Open source. Open invitation.') && html.includes('Contribute') && !/<iframe|<video/.test(html), 'Missing discovery homepage')
  const scripts = new Set(html.match(/\/_next\/static\/chunks\/[\w-]+\.js/g))
  assert.ok(scripts.size, 'Missing website scripts')
  for (const script of scripts) assert.equal((await get(origin + script)).status, 200, script)
  assert.doesNotMatch(html, /<meta name="robots" content="noindex/)
  for (const page of ['/guide', '/terms', '/privacy']) {
    const response = await get(origin + page)
    assert.equal(response.status, 200, page)
    const body = await response.text()
    if (page === '/guide') assert.ok(body.includes('id="check"'), 'Missing listing review guide')
    if (page !== '/privacy') assert.equal(body.includes('jlech42/commonjam-app'), process.env.COMMONJAM_SOURCE_PUBLIC === '1', page)
  }
  assert.equal((await get(origin + '/project/no-such-project')).status, 404)
  assert.match(await (await get(origin + '/sitemap.xml')).text(), /commonjam\.com\/project\//)
  const data = await (await get(origin + '/api/jam')).json()
  assert.ok(data.live && !data.trial && !data.demo && !data.beta && !data.local)
  assert.equal(data.member, null)
  assert.equal(data.health, undefined)
  assert.match(html, /aria-label="Project feeds"/)
  assert.match(await (await get(origin + '/?help=1')).text(), /Ways to contribute/)
  if (process.env.COMMONJAM_SOURCE_PUBLIC !== '1') {
    assert.doesNotMatch(html, /jlech42\/commonjam-app|Help build CommonJam|project\/commonjam/)
    assert.doesNotMatch(JSON.stringify(data), /jlech42\/commonjam-app/)
    assert.ok(![...data.projects, ...data.archive].some(p => p.id === 'commonjam'))
    assert.equal((await get(origin + '/project/commonjam')).status, 404)
    assert.equal((await get(origin + '/art/share/commonjam.jpg')).status, 404)
  }
  for (const sort of ['popular', 'trending', 'newest']) {
    const feed = await get(origin + '/?sort=' + sort)
    assert.equal(feed.status, 200)
    assert.ok((await feed.text()).includes({ popular: 'Open source. Open invitation.', trending: 'Trending this week.', newest: 'Newest projects.' }[sort]), 'Broken ' + sort + ' link')
  }
  assert.ok(data.projects.some(p => p.githubStats?.created && Number.isInteger(p.githubStats.stars)),
    'No GitHub repository activity available')
  assert.equal(data.github, true, 'GitHub sign-in needs both encrypted Worker secrets')
  const callback = await get(origin + '/api/auth/github/callback')
  assert.equal(callback.status, 200)
  assert.match(callback.headers.get('cache-control'), /no-store/)
  assert.match(await callback.text(), /BroadcastChannel/)
  assert.deepEqual(data.receipts, [])
  assert.ok(data.projects.length > 0 && data.projects.every((p) =>
    !p.demo && !p.archived && !p.ideas?.length && !p.votes && !p.comments.length && p.license &&
    p.maker && p.sources.some(s => s.role === 'Repository')))
  assert.ok(Array.isArray(data.archive) && !data.launch)
  if (data.archive.length) {
    const legacy = await get(origin + '/project/' + encodeURIComponent(data.archive[0].id))
    assert.equal(legacy.status, 200)
    assert.match(await legacy.text(), /<meta name="robots" content="noindex/)
  }
}

for (let attempt = 1; attempt <= 6; attempt++) {
  try {
    await verify()
    console.log('CommonJam is live with real accounts, search indexing and the expected redirects.')
    break
  } catch (error) {
    if (attempt === 6) throw error
    console.warn('Retrying after edge propagation.', error.message)
    await wait(10000)
  }
}
