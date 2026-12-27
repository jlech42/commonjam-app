// Run after "npm run build:live". Only the compiled files are read. All
// requests, credentials, and D1 writes are local to this Miniflare instance.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { checkStyles } from './check-styles.mjs'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { convertV4MiniflareOptions, Miniflare } from 'miniflare'

const evidence = JSON.parse(readFileSync('lib/server/catalog-evidence.json', 'utf8'))
const sites = new Set(Object.values(evidence).flatMap(r => r.checks.filter(c => !c.path).map(c => c.url)))
const checkedSites = new Set()
const origin = 'https://commonjam.com'
const sourcePublic = process.env.COMMONJAM_SOURCE_PUBLIC === '1'
const root = fileURLToPath(new URL('../dist/server/', import.meta.url))
const config = JSON.parse(readFileSync(resolve(root, 'wrangler.json'), 'utf8'))
assert.equal(config.name, 'commonjam')
assert.equal(config.vars.JAM_LIVE, '1')
assert.equal(config.vars.JAM_OPEN, '1')
assert.equal(config.vars.JAM_ANALYTICS, '0')
assert.deepEqual(config.triggers.crons, ['* * * * *'])
const repositories = new Set()
const mailbox = new Map()
let challengeHash, verified = false, primaryEmail = 'SmokeReader@example.test'
const files = readdirSync(root, { recursive: true }).filter((f) => f !== config.main && f.endsWith('.js'))
const worker = new Miniflare(convertV4MiniflareOptions({
  cf: false,
  compatibilityDate: config.compatibility_date,
  compatibilityFlags: config.compatibility_flags,
  modulesRoot: root,
  modules: [config.main, ...files].map((file) => ({ type: 'ESModule', path: resolve(root, file) })),
  bindings: {
    ...config.vars, RESEND_API_KEY: 'local', JAM_REVIEWERS: 'reviewer@example.test',
    JAM_GITHUB_CLIENT_ID: 'test-client', JAM_GITHUB_CLIENT_SECRET: 'test-secret',
  },
  d1Databases: [config.d1_databases[0].binding],
  d1Persist: false,
  assets: {
    binding: config.assets.binding,
    directory: resolve(root, config.assets.directory),
    routerConfig: { invoke_user_worker_ahead_of_assets: true, has_user_worker: true },
  },
  outboundService: async (request) => {
    if (sites.has(request.url)) {
      assert.equal(request.headers.has('Authorization'), false)
      checkedSites.add(request.url)
      return new Response('OK')
    }
    if (request.url.startsWith('https://api.github.com/repos/')) {
      const [owner, name, path, number] = new URL(request.url).pathname.slice('/repos/'.length).split('/')
      const repo = owner + '/' + name
      if (path === 'contributors') return Response.json([{}, {}])
      if (path === 'readme' || (path === 'contents' && number)) {
        const suffix = request.url.split('/repos/' + repo + '/')[1]
        return Response.json({ sha: evidence[repo]?.checks.find(c => c.path === suffix)?.revision || 'a'.repeat(40) })
      }
      if (path === 'contents') return Response.json([{ name: 'AGENTS.md' }])
      if (path === 'issues' && number)
        return Response.json({ number: Number(number), state: name === 'lamplit' ? 'closed' : 'open', assignees: [] })
      if (path === 'issues' && name === 'openstand') return Response.json([{
        number: 777, title: 'Looking for volunteer testers', body: 'Please test a practice track. Private queue marker.',
        state: 'open', labels: [], assignees: [],
      }])
      if (path === 'issues' || path === 'commits') return Response.json([])
      assert.match(repo, /^[\w-]+\/[\w.-]+$/)
      assert.equal(request.headers.get('Authorization'), 'Basic ' + btoa('test-client:test-secret'))
      repositories.add(repo)
      return Response.json({
        full_name: repo, private: false, created_at: new Date(Date.now() - 86400000).toISOString(),
        stargazers_count: 1234,
      })
    }
    if (request.url === 'https://github.com/login/oauth/access_token') {
      const body = new URLSearchParams(await request.text())
      assert.equal(body.get('client_secret'), 'test-secret')
      assert.equal(body.get('client_id'), 'test-client')
      assert.equal(body.get('redirect_uri'), origin + '/api/auth/github/callback')
      assert.equal(body.get('code'), 'oauth-code')
      assert.equal(createHash('sha256').update(body.get('code_verifier')).digest('base64url'), challengeHash)
      return Response.json({ access_token: 'test-access-token' })
    }
    if (request.url === 'https://api.github.com/user/emails?per_page=100') {
      assert.equal(request.headers.get('Authorization'), 'Bearer test-access-token')
      return Response.json([
        { primary: false, verified: true, email: 'reviewer@example.test' },
        { primary: true, verified, email: primaryEmail },
      ])
    }
    if (new URL(request.url).host === 'api.resend.com') {
      const mail = await request.json()
      assert.ok(mail.to.every(email => email.endsWith('@example.test')))
      if (mail.template) mailbox.set(mail.to[0], mail.template.variables.CODE)
      return Response.json({ id: 'local' })
    }
    return new Response('External traffic disabled', { status: 403 })
  },
}))

async function api(body, cookie = '', status = 200, headers = {}) {
  const res = await worker.dispatchFetch(origin + '/api/jam', {
    method: body ? 'POST' : 'GET',
    headers: { origin, cookie, 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0', ...headers },
    body: body && JSON.stringify(body),
  })
  const data = await res.json()
  assert.equal(res.status, status, (body?.type || 'read') + ' ' + (data.error || ''))
  assert.match(res.headers.get('cache-control'), /no-store/)
  assert.doesNotMatch(JSON.stringify(data), /@example\.test/)
  return { data, cookies: res.headers.getSetCookie() }
}

async function login(handle) {
  const email = handle + '@example.test'
  const sent = await api({ type: 'email', email })
  const challenge = sent.cookies.find(c => c.startsWith('cj_challenge=')).split(';')[0]
  const code = mailbox.get(email)
  assert.match(code, /^\d{6}$/)
  const logged = await api({ type: 'login', email, handle, code }, challenge)
  const session = logged.cookies.find(c => c.startsWith('cj_session='))
  const ttl = handle === 'reviewer' ? 1209600 : 7776000
  for (const flag of ['Secure', 'HttpOnly', 'SameSite=Lax', 'Max-Age=' + ttl]) assert.ok(session.includes(flag), flag)
  const cookie = session.split(';')[0]
  assert.equal((await api(undefined, cookie)).data.member.handle, handle)
  return cookie
}

try {
  const guest = (await api()).data
  assert.equal(guest.live, true)
  assert.equal(guest.member, null)
  assert.equal(guest.projects.length, sourcePublic ? 30 : 29)
  assert.equal(guest.archive.length, 48)
  assert.ok(
    guest.projects.every(
      (p) =>
        p.license &&
        p.sources.some((s) => s.role === 'Repository') &&
        p.maker &&
        !p.votes &&
        !p.comments.length
    )
  )
  for (const id of [
    'tokyo-subway-simulator',
    'school-remembers',
    'earthciv',
    'evening-on-the-nile',
    'tailfin',
    'openstand', 'chip-studio', 'farm-stories', 'baipix', 'openuhi', 'guestroll',
  ]) {
    assert.ok(guest.projects.some((p) => p.id === id && !p.owner && !p.openToIdeas && !p.invitations.length))
  }
  const home = await worker.dispatchFetch(origin)
  const html = await home.text()
  await checkStyles(html, (path) => worker.dispatchFetch(origin + path))
  const guide = await worker.dispatchFetch(origin + '/beta-guide', { redirect: 'manual' })
  assert.equal(guide.headers.get('location'), origin + '/guide')
  assert.match(home.headers.get('content-security-policy'), /frame-src 'none'/)
  assert.match(html, /<h1[^>]*>Open source\. Open <span[^>]*>invitation\.<\/span><\/h1>/)
  assert.ok(html.includes('Open source. Open invitation.') && html.includes('Contribute'))
  assert.doesNotMatch(html, /<iframe|<video|art\/live\//)
  assert.equal(guest.health, undefined)
  assert.match(html, /aria-label="Project feeds"/)
  assert.match(html, /Try it/)
  assert.match(html, /Sort by/)
  const first = guest.projects.find(p => html.includes('data-id="' + p.id + '"'))
  assert.ok(html.includes('href="/project/' + first.id + '">' + first.title + '</a>'))
  const tasks = await (await worker.dispatchFetch(origin + '/?help=1')).text()
  assert.match(tasks, /Ways to contribute/)
  const self = await worker.dispatchFetch(origin + '/project/commonjam')
  assert.equal(self.status, sourcePublic ? 200 : 404)
  const card = await worker.dispatchFetch(origin + '/art/share/commonjam.jpg')
  assert.equal(card.status, sourcePublic ? 200 : 404)
  if (sourcePublic) {
    assert.ok(html.includes('/project/commonjam#help') && html.includes('Help build CommonJam'))
    const selfPage = await self.text()
    assert.ok(selfPage.includes('AGPL-3.0-only') && selfPage.includes('id="help"'))
    assert.ok(selfPage.includes('CONTRIBUTING.md#try-it-on-a-phone'))
  } else {
    assert.ok(![...guest.projects, ...guest.archive].some(p => p.id === 'commonjam'))
    assert.doesNotMatch(JSON.stringify(guest), /jlech42\/commonjam-app/)
    assert.doesNotMatch(html, /commonjam-app|Help build CommonJam|project\/commonjam/)
    const client = resolve(root, '../client')
    for (const file of readdirSync(client, { recursive: true }).filter(name => name.endsWith('.js'))) {
      assert.ok(!readFileSync(resolve(client, file), 'utf8').includes('jlech42/commonjam-app'), file)
    }
  }
  for (const path of ['/guide', '/terms', '/privacy']) {
    const page = await worker.dispatchFetch(origin + path)
    assert.equal(page.status, 200)
    const content = await page.text()
    assert.ok(!content.includes('tokyo-subway-simulator'), 'Catalog embedded in ' + path)
    assert.equal(content.includes('jlech42/commonjam-app'), sourcePublic && path !== '/privacy', path)
    const title = path[1].toUpperCase() + path.slice(2) + ' · CommonJam'
    assert.ok(content.includes('<title>' + title + '</title>'), path)
    assert.ok(content.includes('property="og:title" content="' + title + '"'), path)
    for (const [, id] of content.matchAll(/href="#([^"]+)"/g)) {
      assert.ok(content.includes('id="' + id + '"'), path + '#' + id)
    }
    if (path === '/guide') {
      assert.ok(content.includes('id="check"') && content.includes('Check a listing'))
      assert.ok(content.includes('id="community"') && content.includes('href="/?help=1&amp;nocode=1"'))
      for (const doc of ['VERIFY.md', 'CONTRIBUTORS.md', 'CHANGELOG.md'])
        assert.equal(content.includes('/blob/main/' + doc), sourcePublic, doc)
    }
  }
  const missingPage = await worker.dispatchFetch(origin + '/missing-page')
  assert.equal(missingPage.status, 404)
  const missingContent = await missingPage.text()
  assert.match(missingContent, /<title>Page not found · CommonJam<\/title>/)
  assert.match(missingContent, /Discover projects/)
  assert.ok(guest.archive.some((p) => p.id === 'tangshi-gpt' && p.archived))
  assert.deepEqual(guest.collection, [])
  const archived = guest.archive[0].id
  const legacy = await worker.dispatchFetch(origin + '/project/' + archived)
  assert.equal(legacy.status, 200)
  assert.ok((await legacy.text()).includes('noindex'))
  const sitemap = await (await worker.dispatchFetch(origin + '/sitemap.xml')).text()
  assert.ok(sitemap.includes('/project/papertok') && !sitemap.includes('/project/deep-field') && !sitemap.includes('/project/' + archived))
  assert.equal(sitemap.includes('/project/commonjam'), sourcePublic)
  assert.ok(sitemap.includes('/project/tailfin'))
  const tailfin = await (await worker.dispatchFetch(origin + '/project/tailfin')).text()
  assert.ok(tailfin.includes('/art/share/tailfin.jpg'))

  assert.equal(repositories.size, 0, 'Rendering must not contact repositories')
  assert.equal(guest.github, true)
  const callback = await worker.dispatchFetch(origin + '/api/auth/github/callback?code=sample')
  assert.equal(callback.status, 200)
  assert.match(callback.headers.get('cache-control'), /no-store/)
  assert.equal(callback.headers.get('referrer-policy'), 'no-referrer')
  const callbackPage = await callback.text()
  assert.ok(callbackPage.includes('BroadcastChannel') && !callbackPage.includes('sample'))
  assert.match(callbackPage, /<script nonce=/)
  const reviewer = await login('reviewer')
  const maker = await login('firstmaker')
  const reader = await login('smokereader')
  const repository = 'https://github.com/firstmaker/river'
  const data = {
    kind: 'project',
    url: repository,
    title: 'River',
    verb: 'View code',
    topic: 'Games',
    summary: 'Navigate a raft.',
    maker: 'firstmaker',
    source: {
      role: 'Contribution guide',
      url: repository + '/blob/main/CONTRIBUTING.md',
      label: 'Help test the course',
    },
  }
  await api({ type: 'submit', data: { ...data, maker: undefined } }, reader, 400)
  await api({ type: 'submit', data: { ...data, url: 'https://example.org/river' } }, reader, 400)
  const submitted = await api({ type: 'submit', data }, reader)
  const review = {
    type: 'review',
    decision: 'approved',
    id: submitted.data.receipts[0].id,
    note: 'Verified evidence.',
  }
  const license = { name: 'MIT', scope: 'Code only', url: repository + '/blob/main/LICENSE' }
  await api(review, reviewer, 400)
  await api(
    { ...review, license: { ...license, url: 'https://github.com/other/repo/blob/main/LICENSE' } },
    reviewer,
    400
  )
  const published = (await api({ ...review, license }, reviewer)).data.projects.find(
    (p) => p.title === 'River'
  )
  const project = published.id
  assert.equal(published.sources.filter((s) => s.role === 'Repository' && s.url === repository).length, 1)
  assert.ok(published.sources.some((s) => s.role === 'Contribution guide' && s.url === data.source.url))
  const detail = await (await worker.dispatchFetch(origin + '/project/' + project)).text()
  assert.ok(detail.includes(data.source.url) && detail.includes('View code'))
  assert.doesNotMatch(detail, /<iframe|<video/)
  const correction = {
    kind: 'source',
    project,
    role: 'Discussion',
    url: 'https://x.com/creator/status/98765',
    label: 'Build notes',
  }
  const extra = (await api({ type: 'submit', data: correction }, reader)).data.receipts.find(
    (r) => r.data.url === correction.url
  )
  await api(
    {
      ...review,
      id: extra.id,
      license: { ...license, url: 'https://github.com/other/repo/blob/main/LICENSE' },
    },
    reviewer,
    400
  )
  const claim = { kind: 'claim', project, url: data.url, detail: 'Public verification on the project page.' }
  const claimed = (await api({ type: 'submit', data: claim }, maker)).data.receipts[0]
  await api({ ...review, id: claimed.id }, reviewer)
  const idea = { type: 'idea', project, maker: data.maker, body: 'Add a waterfall upstream?' }
  await api(idea, reader, 409)
  await api({ type: 'idea-settings', project, active: true }, maker)
  const sent = (await api(idea, reader)).data
  const ideas = (view) => view.projects.find((p) => p.id === project).ideas
  const id = ideas(sent)[0].id
  assert.equal(ideas((await api(undefined, maker)).data)[0].id, id)
  for (const cookie of ['', reviewer])
    assert.ok(!JSON.stringify((await api(undefined, cookie)).data).includes(idea.body))
  await api({ type: 'idea-status', project, idea: id, status: 'useful' }, maker)
  assert.equal(ideas((await api(undefined, reader)).data)[0].status, 'useful')
  for (const type of ['vote', 'comment'])
    await api({ type, project, active: true, body: 'Hello' }, reader, 410)
  for (const type of ['save', 'follow']) await api({ type, project, active: true }, reader)
  const open = { type: 'event', event: 'original', project }
  for (const headers of [{ dnt: '1' }, { 'sec-gpc': '1' }, { 'user-agent': 'ExampleBot' }, {}])
    await api(open, '', 200, headers)
  await api(open, reviewer)
  const stats = (await api(undefined, reviewer)).data.launch
  assert.deepEqual([stats.ideas, stats.useful, stats.saves, stats.follows, stats.opens], [1, 1, 1, 1, 1])
  // Return through GitHub with the email account. The verified secondary
  // address is deliberately a reviewer and must never grant its privileges.
  await api({ type: 'logout' }, reader)
  const oauth = (body, cookie, status) => api(body, cookie, status, { 'cf-connecting-ip': '192.0.2.45' })
  async function start() {
    const { data, cookies } = await oauth({ type: 'github-start' })
    const url = new URL(data.githubUrl)
    assert.equal(url.origin, 'https://github.com')
    assert.equal(url.searchParams.get('scope'), 'user:email')
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256')
    challengeHash = url.searchParams.get('code_challenge')
    const session = cookies.find((c) => c.startsWith('__Host-cj_github='))
    assert.ok(session.includes('Secure') && session.includes('HttpOnly') && session.includes('Max-Age=600'))
    const action = { type: 'github-login', state: url.searchParams.get('state'), code: 'oauth-code' }
    return { action, challenge: session.split(';')[0] }
  }
  const invalid = await start()
  await oauth(invalid.action, invalid.challenge, 403)
  verified = true
  await oauth(invalid.action, invalid.challenge, 401)
  const { action, challenge } = await start()
  await oauth(action, invalid.challenge, 401)
  const returned = await oauth(action, challenge)
  assert.equal(returned.data.signup, undefined)
  assert.equal(returned.data.member.handle, 'smokereader')
  assert.equal(returned.data.member.staff, false)
  assert.ok(returned.data.member.saved.includes(project))
  assert.ok(returned.data.member.followed.includes(project))
  assert.doesNotMatch(JSON.stringify(returned.data), /test-secret|test-access-token/)
  const signedIn = returned.cookies.find((c) => c.startsWith('cj_session='))
  assert.ok(signedIn.includes('Max-Age=7776000'))
  await oauth(action, challenge, 401)
  await oauth({ type: 'delete-account', confirm: 'smokereader' }, signedIn.split(';')[0])
  assert.equal(ideas((await oauth(undefined, maker)).data)?.length || 0, 0)
  primaryEmail = 'new@example.test'
  const fresh = await start()
  const signup = await oauth(fresh.action, fresh.challenge)
  assert.equal(signup.data.member, null)
  const ticket = signup.cookies.find((c) => c.startsWith('cj_signup=')).split(';')[0]
  const complete = { type: 'finish-signup', signup: signup.data.signup, handle: 'newreader' }
  await oauth(complete, '', 401)
  const joined = await oauth(complete, ticket)
  assert.equal(joined.data.member.handle, 'newreader')
  assert.equal(joined.data.member.staff, false)
  // Drive the compiled scheduled handler with a simulated public GitHub API.
  // The newly approved project must join the same job as the original collection.
  assert.equal(repositories.size, 0)
  const service = await worker.getWorker()
  const scheduled = () => service.scheduled({ cron: config.triggers.crons[0], scheduledTime: new Date() })
  for (let batch = 0; batch < 42; batch++) {
    const tick = await scheduled()
    assert.equal(tick.outcome, 'ok')
  }
  assert.equal(repositories.size, guest.projects.length + 1)
  assert.equal(repositories.has('jlech42/commonjam-app'), sourcePublic)
  assert.ok(repositories.has('felixpy/tailfin'))
  assert.ok(repositories.has('firstmaker/river') && !repositories.has('spawnite/arcade'))
  const refreshed = (await api()).data
  const lamplit = refreshed.projects.find((p) => p.id === 'lamplit')
  assert.ok(!lamplit.sources.some((s) => s.url.endsWith('/issues/2')))
  assert.ok(refreshed.projects.every(p => p.githubStats?.stars === 1234 && p.githubStats.week === 1234))
  assert.ok(refreshed.projects.every((p) => p.community?.contributors === 2 && p.community.docs.includes('AGENTS.md')))
  assert.ok(refreshed.archive.every(p => !p.githubStats))
  const trending = await (await worker.dispatchFetch(origin + '/?sort=trending')).text()
  assert.match(trending, /Trending this week/)
  assert.match(trending, /1,234/)
  assert.doesNotMatch(trending, /test-secret|test-access-token/)
  assert.ok(checkedSites.has('https://openstand-eta.vercel.app/'))
  assert.equal(refreshed.health, undefined)
  const staff = (await api(undefined, reviewer)).data
  assert.ok(staff.health.some(item => item.id === 'lamplit' && item.reason.includes('unavailable')))
  const lead = staff.leads.find(l => l.project === 'openstand' && l.kind === 'issue')
  assert.ok(lead.evidence.includes('Private queue marker'))
  assert.equal(refreshed.leads, undefined)
  assert.doesNotMatch(JSON.stringify(refreshed), /Private queue marker/)
  const approval = { type: 'review-job', id: lead.id, version: lead.version, decision: 'approved',
    copy: { label: 'Try a practice track', detail: 'Play one track and share your observations on the issue.', noCode: true } }
  await api(approval, '', 403)
  await api(approval, reader, 403)
  await api({ ...approval, copy: { ...approval.copy, detail: 'Message me at https://example.org/' } }, reviewer, 400)
  const reviewed = (await api(approval, reviewer)).data
  await api(approval, reviewer, 409)
  const jobPage = async () => (await worker.dispatchFetch(origin + '/project/openstand')).text()
  const publishedJob = await jobPage()
  assert.match(publishedJob, /Try a practice track/)
  assert.match(publishedJob, /issues\/777/)
  assert.doesNotMatch(publishedJob, /Private queue marker/)
  const version = reviewed.leads.find(l => l.id === lead.id).version
  await api({ ...approval, version, decision: 'declined' }, reviewer)
  assert.doesNotMatch(await jobPage(), /Try a practice track/)
  const refreshedTailfin = await (await worker.dispatchFetch(origin + '/project/tailfin')).text()
  assert.ok(refreshedTailfin.includes('Share a flyby') && refreshedTailfin.includes('https://github.com/felixpy/tailfin/blob/main/CONTRIBUTING.md'))
  assert.doesNotMatch(refreshedTailfin, /Issue unavailable or taken/)
  console.log('Project discovery, background checks and reviewer visibility passed.')
  console.log('Open collection, archive, sign-in, attribution, review, ideas, metrics and deletion passed.')
} finally {
  await worker.dispose()
}
