import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { createHash, randomBytes } from 'node:crypto'
import { build } from 'esbuild'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const bundled = await build({
  // Exercise the publication path independently of the private hosted default.
  define: { __COMMONJAM_SOURCE_PUBLIC__: 'true' },
  bundle: true,
  entryPoints: ['app/api/jam/route.ts'],
  external: ['cloudflare:workers'],
  packages: 'external',
  format: 'cjs',
  platform: 'node',
  write: false,
})

// Mimic the D1 binding on an actual SQLite engine. Every batch runs in a
// transaction, including concurrent compare-and-swap writes and login attempts.
function setup(t, send) {
  const sql = new DatabaseSync(':memory:')
  t.after(() => sql.close())
  const DB = {
    prepare(query) {
      const stmt = () => sql.prepare(query)
      let values = []
      return {
        bind(...params) {
          values = params
          return this
        },
        all() {
          return { results: stmt().all(...values) }
        },
        first(key) {
          const row = stmt().get(...values)
          return (key ? row?.[key] : row) ?? null
        },
        run() {
          return { meta: stmt().run(...values) }
        },
      }
    },
    batch(statements) {
      sql.exec('BEGIN')
      try {
        const result = statements.map((s) => s.run())
        sql.exec('COMMIT')
        return result
      } catch (e) {
        sql.exec('ROLLBACK')
        throw e
      }
    },
  }
  const env = { DB }
  const api = { exports: {} }
  const mailbox = []
  const tasks = []
  const alerts = []
  const provider = async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails')
    if (send) return send(options)
    const message = JSON.parse(options.body)
    if (options.headers['Idempotency-Key'].startsWith('review/')) alerts.push(message)
    else mailbox.push({ to: message.to[0], code: message.text.match(/\d{6}/)?.[0] })
    return Response.json({ id: crypto.randomUUID() })
  }
  Function(
    'module',
    'require',
    'fetch',
    bundled.outputFiles[0].text
  )(api, (id) => (id === 'cloudflare:workers' ? { env, waitUntil: (task) => tasks.push(task) } : require(id)), provider)
  function browser(origin = 'http://localhost:5173') {
    const jar = new Map()
    const request = async (body, expected = 200, additional = {}) => {
      const headers = {
        origin,
        'content-type': 'application/json',
        cookie: [...jar].map(([k, v]) => k + '=' + v).join('; '),
        ...additional,
      }
      const method = body ? 'POST' : 'GET'
      const req = new Request(origin + '/api/jam', { method, headers, body: JSON.stringify(body) })
      const res = await api.exports[method](req)
      const data = await res.json()
      const message = body?.type + ' ' + (data.error || '')
      if (Array.isArray(expected)) assert.ok(expected.includes(res.status), message)
      else assert.equal(res.status, expected, message)
      for (const str of res.headers.getSetCookie()) {
        assert.match(str, /HttpOnly/)
        if (origin.startsWith('https')) assert.match(str, /Secure/)
        const [key, val] = str.split(';')[0].split('=')
        jar.set(key, val)
      }
      return data
    }
    return Object.assign(request, {
      jar,
      demo: (as) => request({ type: 'demo', as }),
      submit: (data, status = 200) => request({ type: 'submit', data }, status),
      review: (id, extra = {}, status = 200) =>
        request(
          { type: 'review', id, note: 'Reviewed public evidence.', decision: 'approved', ...extra },
          status
        ),
      async signIn(handle) {
        const email = handle + '@example.test'
        const { loginCode: code } = await request({ type: 'email', email })
        assert.match(code, /^\d{6}$/)
        return request({ type: 'login', email, code, handle })
      },
    })
  }
  return { browser, env, sql, mailbox, alerts, settle: () => Promise.all(tasks) }
}

const submission = {
  kind: 'project',
  url: 'https://thing.example/water?utm_source=forum&id=2',
  title: 'A model river',
  summary: 'Watch a river flow.',
  topic: 'Science',
  ai: 'The maker used AI for the simulation.',
  verb: 'Try it',
}
const vote = { type: 'vote', project: 'water', active: true }
const last = (view) => view.receipts.find((r) => r.status === 'pending').id
const get = (view, id) => view.projects.find((p) => p.id === id)

test('Anonymous browsing, scoped demo, private actions, one-time email challenge and logout', async (t) => {
  const { browser } = setup(t),
    a = browser(),
    b = browser(),
    prod = browser('https://commonjam.example')
  const initial = await a()
  assert.equal(initial.projects.length, 25)
  assert.equal(initial.member, null)
  assert.deepEqual(initial.receipts, [])
  assert.equal((await prod()).projects.length, 0)
  await prod({ type: 'demo', as: 'reviewer' }, 403)
  await prod({ type: 'email', email: 'test@example.test' }, 503)
  await a(vote, 401)
  await a(vote, 403, { origin: 'https://elsewhere.example' })
  await a({ ...vote, spam: 'x'.repeat(35000) }, 413)
  const email = 'sam@example.test'
  const { loginCode: code } = await a({ type: 'email', email })
  await b({ type: 'login', email, code, handle: 'sam' }, 401)
  await a({ type: 'login', email, code, handle: 'northlamp' }, 409)
  const savedChallenge = a.jar.get('cj_challenge')
  const login = await a({ type: 'login', email, code, handle: 'sam' })
  assert.equal(login.member.handle, 'sam')
  assert.equal(login.member.staff, false)
  a.jar.set('cj_challenge', savedChallenge)
  await a({ type: 'login', email, code }, 401)
  await a({ type: 'save', project: 'penn', active: true })
  assert.deepEqual((await a()).member.saved, ['penn'])
  await b.demo('maker')
  assert.deepEqual((await b()).member.saved, [])
  const token = a.jar.get('cj_session')
  await a({ type: 'logout' })
  a.jar.set('cj_session', token)
  assert.equal((await a()).member, null)
  assert.deepEqual((await a.signIn('sam')).member.saved, ['penn'])
})

test('Concurrent writers, replay-safe voting, oldest-first comments, soft deletion and member isolation', async (t) => {
  const { browser } = setup(t),
    a = browser(),
    b = browser(),
    staff = browser()
  const initial = get(await a.demo('reader'), 'water').votes
  await b.demo('maker')
  await staff.demo('reviewer')
  const submitted = last(await staff.submit(submission))
  const own = (await staff.review(submitted)).receipts.find((r) => r.id === submitted).destination
  assert.match((await staff({ ...vote, project: own }, 403)).error, /own listing/)
  await b({ ...vote, project: 'penn' }, 403)
  await Promise.all([a(vote), a(vote), b(vote)])
  assert.equal(get(await a(), 'water').votes, initial + 2)
  await a({ ...vote, active: false })
  assert.equal(get(await a({ ...vote, active: false }), 'water').votes, initial + 1)
  const comment = { type: 'comment', project: 'water', body: '<em>plain text</em>' }
  const parent = get(await a(comment), 'water').comments.at(-1).id
  const child = get(await b({ ...comment, parent }), 'water').comments.at(-1).id
  await a({ ...comment, parent: child }, 400)
  const remove = { type: 'delete', project: 'water', comment: parent }
  await b(remove, 403)
  const thread = get(await a(remove), 'water').comments
  assert.equal(thread.find((c) => c.id === parent).body, '')
  assert.equal(thread.find((c) => c.id === child).parent, parent)
})

test('Reviewer votes count once in every time window and stay independent of editorial picks', async (t) => {
  const { browser, env, mailbox } = setup(t)
  const origin = 'https://beta.commonjam.com'
  const staff = browser(origin)
  const guest = browser(origin)
  const email = 'reviewer@example.test'
  Object.assign(env, { JAM_BETA: '1', JAM_REVIEWERS: email, JAM_FROM: 'beta@example.test', RESEND_API_KEY: 'mock' })
  await staff({ type: 'email', email })
  const initial = await staff({ type: 'login', email, code: mailbox[0].code, handle: 'curator' })
  assert.equal(initial.member.staff, true)
  const project = initial.projects[0].id
  const cast = { ...vote, project }
  const totals = (view) => {
    const { votes, votesDay, votesWeek } = get(view, project)
    return [votes, votesDay, votesWeek]
  }
  await staff(cast)
  const repeated = await staff(cast)
  assert.deepEqual(repeated.member.voted, [project])
  assert.deepEqual(repeated.collection, initial.collection)
  assert.deepEqual(totals(await guest()), [1, 1, 1])
  await staff({ type: 'curate', projects: [project] })
  assert.deepEqual(totals(await guest()), [1, 1, 1])
  assert.deepEqual((await staff({ ...cast, active: false })).member.voted, [])
  const after = await guest()
  assert.deepEqual(totals(after), [0, 0, 0])
  assert.deepEqual(after.collection, [project])
})

test('Two submissions resolve to one listing, second source, checked license, claim, update, invitation and closure', async (t) => {
  const { browser } = setup(t),
    finder = browser(),
    reader = browser(),
    maker = browser(),
    editor = browser(),
    guest = browser()
  await finder.demo('reader')
  await reader.signIn('riverfan')
  await maker.signIn('riverartist')
  await editor.demo('reviewer')
  const [first, second] = await Promise.all([
    finder.submit(submission),
    reader.submit({ ...submission, url: 'https://github.com/river-artist/model', verb: 'View code' }),
  ])
  const id = (await editor.review(last(first))).receipts.find((r) => r.id === last(first)).destination
  const initial = get(await guest(), id)
  assert.equal(initial.finder, 'jules')
  assert.equal(initial.url, 'https://thing.example/water?id=2')
  assert.equal(initial.owner, undefined)
  await finder({ ...vote, project: id }, 403)
  const combined = get(await editor.review(last(second), { target: id }), id)
  assert.equal(combined.listed, initial.listed)
  assert.equal(combined.code, 'Code visible')
  assert.equal(combined.license, undefined)
  assert.deepEqual(
    combined.sources.map((src) => src.by),
    ['jules', 'riverfan']
  )
  await reader.submit(submission, 409)
  const source = last(
    await reader.submit({
      kind: 'source',
      role: 'Repository',
      url: 'https://github.com/river-artist/sources',
      project: id,
      label: 'Simulation',
    })
  )
  await editor.review(
    source,
    { license: { name: 'Personal use', scope: 'Code', url: 'https://thing.example/license' } },
    400
  )
  const checked = get(
    await editor.review(source, {
      license: { name: 'MIT', scope: 'Code only', url: 'https://thing.example/license' },
    }),
    id
  )
  assert.equal(checked.license.name, 'MIT')
  const claim = {
    kind: 'claim',
    project: id,
    url: 'https://thing.example/profile',
    detail: 'Private claim details.',
  }
  const update = {
    kind: 'update',
    project: id,
    body: 'A new river delta.',
    url: 'https://thing.example/delta',
  }
  const invitation = {
    kind: 'invitation',
    project: id,
    title: 'Check the flow rate',
    detail: 'Measure the flow at the delta.',
    terms: 'Volunteer',
    url: 'https://thing.example/help',
    mode: 'help',
  }
  await maker({ ...vote, project: id })
  const receipt = last(await maker.submit(claim))
  assert(!JSON.stringify(await reader()).includes(claim.detail))
  assert(!JSON.stringify(await guest()).includes(claim.detail))
  await maker.submit(update, 403)
  await maker.submit(invitation, 403)
  await reader({ type: 'follow', project: id, active: true })
  const approved = get(await editor.review(receipt), id)
  assert.equal(approved.owner, 'riverartist')
  assert.equal(approved.votes, 0)
  await editor.review(last(await maker.submit(update)))
  assert.equal(get(await reader(), id).updates[0].body, update.body)
  const request = get(await editor.review(last(await maker.submit(invitation))), id).invitations[0]
  await maker.submit(invitation, 409)
  await reader({ type: 'close', project: id, invitation: request.id }, 403)
  await maker({ type: 'close', project: id, invitation: request.id, outcome: 'Yes · tested' })
  const closed = get(await guest(), id).invitations[0].closed
  assert.ok(closed)
  // The renewal must postdate the closure even on a sub-millisecond test run.
  t.mock.method(Date, 'now', () => closed + 1)
  const renewed = get(
    await editor.review(last(await maker.submit({ ...invitation, invitation: request.id }))),
    id
  )
  assert.equal(renewed.invitations.length, 1)
  assert.equal(renewed.invitations[0].id, request.id)
  assert.equal(renewed.invitations[0].closed, undefined)
})

test('Merges preserve history, earliest vote and private lists, then restore IDs without a rollback of intervening writes', async (t) => {
  const { browser } = setup(t),
    reader = browser(),
    editor = browser()
  const before = await reader.demo('reader')
  await editor.demo('reviewer')
  const old = get(before, 'moth'),
    fresh = get(before, 'water')
  for (const project of ['moth', 'water']) {
    for (const type of ['save', 'follow', 'vote']) await reader({ ...vote, project, type })
  }
  const id = last(
    await editor.submit({ kind: 'merge', project: 'water', target: 'moth', detail: 'Same public contents.' })
  )
  const result = await editor.review(id)
  assert.equal(result.redirects.water, 'moth')
  assert.equal(get(result, 'moth').votes, old.votes + fresh.votes + 1)
  assert.equal(get(result, 'moth').sources.length, old.sources.length + fresh.sources.length)
  assert.deepEqual((await reader()).member.voted, ['moth'])
  await reader({ type: 'comment', project: 'water', body: 'After merge.' })
  await editor.review(id, { decision: 'restore' })
  const restored = await reader()
  assert.equal(restored.redirects.water, undefined)
  assert.deepEqual(restored.member.voted, ['moth', 'water'])
  assert.equal(get(restored, 'moth').comments.at(-1).body, 'After merge.')
  assert.equal(get(restored, 'water').comments.length, fresh.comments.length)
})

test('Safety checks, receipts, reporter privacy, quarantine, restore, review controls and read-only mode', async (t) => {
  const { browser, env } = setup(t),
    guest = browser(),
    maker = browser(),
    editor = browser()
  await maker.demo('maker')
  await editor.demo('reviewer')
  await maker.submit({ ...submission, url: 'https://127.0.0.1' }, 400)
  const id = last(await maker.submit(submission))
  await maker.review(id, {}, 403)
  await editor.review(id, { decision: 'clarify', note: 'Please add the maker name.' })
  const revised = last(
    await maker({ type: 'submit', data: { ...submission, maker: 'junelee' }, revises: id })
  )
  await editor.review(revised, { decision: 'declined', note: 'This is a waitlist.' })
  assert.equal((await maker()).receipts[0].status, 'declined')
  async function moderate(effect, url) {
    const report = {
      kind: 'report',
      project: 'penn',
      detail: 'Private notes for reviewer.',
      category: 'Harmful link',
      url,
    }
    const response = await guest.submit(report)
    assert(!JSON.stringify(response).includes(report.detail))
    return get(await editor.review(last(await editor()), { effect }), 'penn')
  }
  assert.equal((await moderate('freeze')).owner, undefined)
  await maker.submit({ kind: 'update', project: 'penn', body: 'New.', url: 'https://thing.example' }, 409)
  const original = await moderate('unfreeze')
  assert.equal(original.owner, 'northlamp')
  const fallback = await moderate('remove-link', original.url)
  assert.equal(fallback.verb, 'View code')
  assert(!JSON.stringify(fallback).includes(original.url))
  const hidden = await moderate('quarantine')
  assert.equal(hidden.url, '')
  assert.deepEqual(hidden.sources, [])
  assert.equal((await moderate('restore-link')).url, original.url)
  env.JAM_PAUSE_SUBMISSIONS = '1'
  await maker.submit(submission, 503)
  env.JAM_READ_ONLY = '1'
  await maker(vote, 503)
  assert((await guest()).readOnly)
})

test('Returning readers use UTC day boundaries, deliberate opens and unique readers, excluding staff, bots and opt-out', async (t) => {
  const { browser, sql } = setup(t),
    guest = browser(),
    member = browser(),
    staff = browser()
  await member.demo('reader')
  await staff.demo('reviewer')
  const open = { type: 'event', event: 'original', project: 'water', surface: 'feed' }
  await guest(open)
  await guest(open)
  await member(open)
  await member({ ...open, event: 'project' })
  await staff(open)
  await guest(open, 200, { 'user-agent': 'SpiderBot' })
  await guest(open, 200, { DNT: '1' })
  sql.exec('UPDATE jam_events SET at=at-86400000')
  await guest(open)
  await member({ ...open, project: 'cloud' })
  assert.deepEqual((await staff()).metrics, {
    returning: 2,
    accounts: 1,
    anonymous: 1,
    different: 1,
    opens: 5,
  })
  assert.equal((await guest()).metrics, undefined)
})

test('Public trial lists independent finds and rejects all remote role grants, email and writes', async (t) => {
  const { browser, env, mailbox } = setup(t)
  const guest = browser('https://commonjam.com')
  env.JAM_PREVIEW = '1'
  const original = await guest()
  assert.equal(original.projects.length, 25)
  env.JAM_TRIAL = '1'
  const start = await guest()
  assert.equal(start.trial, true)
  assert.equal(start.local, false)
  assert.equal(start.projects.length, 64)
  const shell = await browser('http://localhost')()
  assert.equal(shell.trial, true)
  assert.deepEqual(shell.projects, start.projects)
  assert.equal(new Set(start.projects.map((p) => p.url)).size, start.projects.length)
  assert.equal(new Set(start.projects.map((p) => p.id)).size, start.projects.length)
  assert.equal(start.projects.filter((p) => p.demo).length, 25)
  assert.ok(new Set(start.projects.map((p) => p.topic)).size >= 5)
  assert.equal(start.collection.length, 20)
  assert.equal(start.collection[0], 'deep-field')
  for (const id of ['deep-field', 'micro-racers', 'threejs-scenes', 'opendraft', 'constellation-defense']) {
    const find = start.projects.find((p) => p.id === id)
    assert.ok(start.collection.includes(id))
    assert.equal(find.sources[1].role, 'Repository')
    assert.ok(find.sources[1].url.startsWith('https://github.com/' + find.maker + '/'))
  }
  const storm = start.projects.find((p) => p.id === 'too-close')
  assert.equal(storm.maker, 'David Zarinski')
  assert.deepEqual(storm.sources.map((source) => source.role), ['Project site', 'Maker post', 'Repository'])
  for (const p of start.projects) {
    assert.ok(p.maker && !p.owner)
    assert.equal(p.finder, 'CommonJam')
    assert.equal(p.votes + p.votesDay + p.votesWeek + p.comments.length + p.updates.length + p.invitations.length, 0)
    if (p.demo) {
      assert.equal(p.maker, 'CommonJam')
      assert.equal(p.url, 'https://commonjam.com/project/' + p.id)
      assert.equal(p.sources.length, 0)
      assert.ok(!p.license && !p.published && !start.collection.includes(p.id))
      continue
    }
    assert.ok(p.ai)
    assert.equal(p.sources[0].url, p.url)
    assert.ok(p.sources.every((s) => s.url.startsWith('https://') && !s.url.includes('.example')))
    if (start.collection.includes(p.id)) assert.ok(['Play', 'Try it'].includes(p.verb))
  }
  await guest({ type: 'email', email: 'sample@example.org' }, 405)
  await guest({ type: 'demo', as: 'reviewer' }, 405)
  await guest({ type: 'comment', project: 'mpump', body: 'test' }, 405)
  assert.equal(mailbox.length, 0)
  assert.equal((await guest()).member, null)
  delete env.JAM_TRIAL
  assert.deepEqual((await guest()).projects, original.projects)
})

test('Hosted API uses provider, isolates staging and live data, enforces grants, guesses and cross-browser code replay', async (t) => {
  const { browser, env, mailbox } = setup(t)
  const a = browser('https://commonjam.example'),
    b = browser('https://commonjam.example')
  const email = 'review@example.test'
  Object.assign(env, {
    RESEND_API_KEY: 'mock',
    JAM_FROM: 'fiction@example.test',
    JAM_REVIEWERS: email,
    JAM_PREVIEW: '1',
  })
  const request = { type: 'email', email }
  const challenge = await a(request)
  assert.equal(challenge.projects.length, 25)
  assert.equal(challenge.local, false)
  assert.equal(challenge.loginCode, undefined)
  assert.equal(mailbox[0].to, email)
  const login = { type: 'login', code: mailbox[0].code, email }
  await b(login, 401)
  const wrong = { ...login, code: login.code === '000000' ? '000001' : '000000' }
  for (let i = 0; i < 5; i++) await a(wrong, 401)
  await a(login, 401)
  await a(request)
  const newCode = { ...login, code: mailbox.at(-1).code }
  const result = await a(newCode)
  assert.equal(result.member.staff, true)
  assert(!JSON.stringify(result).includes(email))
  env.JAM_REVIEWERS = ''
  assert.equal((await a()).member.staff, false)
  env.JAM_REVIEWERS = email
  assert.equal((await a()).member.staff, false)
  env.JAM_PREVIEW = '0'
  const live = await a()
  assert.equal(live.member, null)
  assert.equal(live.projects.length, 0)
  assert.equal(live.demo, false)
  await b({ type: 'demo', as: 'reviewer' }, 403)
})

test('One-time beta passes enforce expiry, role grants, scope and single-use across simultaneous requests', async (t) => {
  const { browser, env, sql, mailbox } = setup(t)
  const origin = 'https://beta.commonjam.com'
  const one = browser(origin)
  const two = browser(origin)
  const reader = 'visitor@example.test'
  const reviewer = 'moderation@example.test'
  const mint = (email, staff = 0, ttl = 60000) => {
    const token = randomBytes(32).toString('hex')
    const key = createHash('sha256').update(token).digest('hex')
    sql
      .prepare('INSERT INTO jam_invites(scope,digest,email,staff,expires) VALUES(?,?,?,?,?)')
      .run('beta', key, email, staff, Date.now() + ttl)
    return { type: 'redeem', token }
  }
  env.JAM_BETA = '1'
  const opened = await one()
  assert.equal(opened.beta, true)
  assert.equal(opened.local, false)
  assert.equal(opened.demo, false)
  assert.equal(opened.projects.length, 39)
  assert.ok(opened.projects.every((p) => !p.demo))
  const pass = mint(reader)
  await one(pass, 401)
  env.JAM_INVITES = reader
  env.JAM_REVIEWERS = reviewer
  await one({ type: 'redeem', token: 'abc' }, 401)
  await one(mint(reader, 0, -1), 401)
  await one({ ...pass, handle: 'admin' }, 409)
  delete env.JAM_BETA
  await one(pass, 403)
  env.JAM_BETA = '1'
  env.JAM_READ_ONLY = '1'
  await one(pass, 503)
  delete env.JAM_READ_ONLY
  // Don't assume which request wins the race.
  const wins = await Promise.all([
    one({ ...pass, handle: 'visitor', staff: 1, email: reviewer }, [200, 401]),
    two({ ...pass, handle: 'visitor', staff: 1, email: reviewer }, [200, 401]),
  ])
  assert.equal(wins.filter((r) => r.member).length, 1)
  const winner = wins.find((r) => r.member)
  assert.equal(winner.member.handle, 'visitor')
  assert.equal(winner.member.staff, false)
  assert(!JSON.stringify(winner).includes(pass.token))
  assert(!JSON.stringify(winner).includes(reader))
  assert.equal(sql.prepare('SELECT count(*) AS n FROM jam_sessions').get().n, 1)
  assert.equal(sql.prepare('SELECT count(*) AS n FROM jam_accounts').get().n, 1)
  await browser(origin)(pass, 401)
  const repeat = await browser(origin)({ ...mint(reader, 1), handle: 'override' })
  assert.equal(repeat.member.handle, 'visitor')
  assert.equal(repeat.member.staff, false)
  const ordinary = browser(origin)
  const staff = browser(origin)
  assert.equal((await ordinary(mint(reviewer))).member.staff, false)
  assert.equal((await staff(mint(reviewer, 1))).member.staff, true)
  assert.equal((await ordinary()).member.staff, false)
  await ordinary({ type: 'curate', projects: [] }, 403)
  await staff({ type: 'curate', projects: [] })
  delete env.JAM_REVIEWERS
  assert.equal((await staff()).member, null)
  env.JAM_REVIEWERS = reviewer
  assert.equal((await ordinary()).member, null)
  assert.equal(mailbox.length, 0)
})

test('Beta hides the invitation list, gates reports, and rechecks pending challenges and active sessions', async (t) => {
  const { browser, env, sql, mailbox } = setup(t)
  const guest = browser('https://beta.commonjam.com')
  const email = 'reader@example.test'
  env.JAM_BETA = '1'
  const request = { type: 'email', email }
  await guest(request, 503)
  env.JAM_FROM = 'signin@example.test'
  await guest(request, 503)
  env.RESEND_API_KEY = 'mock'
  const denied = await guest(request)
  assert.equal(denied.member, null)
  assert.equal(denied.loginCode, undefined)
  assert.ok(guest.jar.get('cj_challenge'))
  assert.equal(mailbox.length, 0)
  assert.equal(sql.prepare('SELECT count(*) AS n FROM jam_challenges').get().n, 0)
  await guest({ type: 'login', email, code: '123456' }, 401)
  await guest({ type: 'demo', as: 'reviewer' }, 403)
  await browser('http://localhost')({ type: 'demo', as: 'reviewer' }, 403)
  const report = { kind: 'report', category: 'Harmful link', detail: 'Remove this.' }
  await guest.submit(report, 403)
  await guest.submit(submission, 403)
  await guest(vote, 403)
  await guest({ type: 'event', event: 'feed' })
  assert.equal((await guest()).member, null)

  env.JAM_INVITES = ' OTHER@Example.test, Reader@Example.test , '
  const allowed = await guest({ ...request, email: ' READER@example.Test ' })
  assert.deepEqual(denied, allowed)
  assert.equal(mailbox[0].to, email)
  env.JAM_INVITES = ''
  await guest({ type: 'login', email, code: mailbox[0].code }, 401)
  assert.equal(sql.prepare('SELECT count(*) AS n FROM jam_accounts').get().n, 0)
  env.JAM_INVITES = email
  await guest(request)
  const signedIn = await guest({ type: 'login', email, code: mailbox.at(-1).code })
  assert.equal(signedIn.member.staff, false)
  assert.equal((await guest.submit(report)).receipts.length, 1)
  delete env.JAM_INVITES
  const revoked = await guest()
  assert.equal(revoked.member, null)
  assert.deepEqual(revoked.receipts, [])
  await guest.submit(report, 403)
  env.JAM_INVITES = email
  assert.equal((await guest()).member, null)
})

test('Beta members submit, review, claim, update and follow across independent Cloudflare email sessions', async (t) => {
  const { browser, env, sql, mailbox } = setup(t)
  const origin = 'https://beta.commonjam.com'
  const outside = browser(origin)
  const codes = new Map()
  Object.assign(env, {
    JAM_BETA: '1',
    JAM_FROM: 'signin@example.test',
    JAM_REVIEWERS: '  RELEASE@example.test ',
    JAM_INVITES: 'observer@example.test, creator@example.test, contributor@example.test',
    JAM_EMAIL: {
      async send({ to, from, subject, text }) {
        assert.equal(from, env.JAM_FROM)
        assert.equal(subject, 'Your CommonJam sign-in code')
        codes.set(to, text.match(/\d{6}/)[0])
        return { messageId: crypto.randomUUID() }
      },
    },
  })
  const signIn = async (handle) => {
    const person = browser(origin)
    const email = handle + '@example.test'
    const response = await person({ type: 'email', email })
    assert.equal(response.loginCode, undefined)
    assert(!JSON.stringify(response).includes(email))
    const login = await person({ type: 'login', email, code: codes.get(email), handle })
    assert.equal(login.member.staff, handle === 'release')
    return person
  }
  const finder = await signIn('contributor')
  const reviewer = await signIn('release')
  const maker = await signIn('creator')
  const reader = await signIn('observer')
  assert.equal(mailbox.length, 0)
  const url = 'https://example.org/river'
  const start = await outside()
  const proposal = last(await finder.submit({ ...submission, url }))
  await reader.review(proposal, {}, 403)
  assert.equal((await outside()).projects.length, start.projects.length)
  assert.deepEqual((await reader()).receipts, [])
  const id = (await reviewer.review(proposal)).receipts.find((r) => r.id === proposal).destination
  assert.equal(get(await outside(), id).finder, 'contributor')
  await reader({ type: 'follow', active: true, project: id })
  await reader({ type: 'save', active: true, project: id })
  const change = { kind: 'update', project: id, url: url + '/update', body: 'Expanded the delta.' }
  await maker.submit(change, 403)
  const claim = last(
    await maker.submit({ kind: 'claim', project: id, url: url + '/proof', detail: 'Proof of authorship.' })
  )
  await reviewer.review(claim)
  assert.equal(get(await outside(), id).owner, 'creator')
  const update = last(await maker.submit(change))
  assert.deepEqual(get(await reader(), id).updates, [])
  await reviewer.review(update)
  const anotherDevice = await signIn('observer')
  const refreshed = await anotherDevice()
  assert.deepEqual(refreshed.member.followed, [id])
  assert.deepEqual(refreshed.member.saved, [id])
  assert.deepEqual(get(refreshed, id).updates.map((item) => item.body), [change.body])
  assert.deepEqual((await finder()).member.followed, [])
  assert.deepEqual((await outside()).receipts, [])
  assert.equal(sql.prepare('SELECT count(*) AS n FROM jam_accounts').get().n, 4)
  delete env.JAM_REVIEWERS
  assert.equal((await reviewer()).member, null)
  await reviewer.review(update, {}, 403)
})

test('Failed native mail delivery returns a safe error and leaves no valid proof', async (t) => {
  const { browser, env, sql } = setup(t)
  const email = 'invited@example.test'
  Object.assign(env, {
    JAM_BETA: '1',
    JAM_INVITES: email,
    JAM_FROM: 'signin@example.test',
    JAM_EMAIL: {
      async send() {
        throw new Error('private provider detail')
      },
    },
  })
  const guest = browser('https://beta.commonjam.com')
  const response = await guest({ type: 'email', email }, 503)
  assert.match(response.error, /send a code/)
  assert(!response.error.includes('provider'))
  assert.equal(guest.jar.has('cj_challenge'), false)
  assert.equal(sql.prepare('SELECT count(*) AS n FROM jam_challenges').get().n, 0)
})

test('Suspicious vote bursts pause for a human decision, then move once', async (t) => {
  const { browser } = setup(t)
  const editor = browser()
  const start = get(await editor.demo('reviewer'), 'water').votes
  let viewer
  for (let i = 0; i < 13; i++) {
    viewer = browser()
    await viewer.signIn('visitor_' + i)
    await viewer(vote)
  }
  const held = await editor()
  assert.equal(get(held, 'water').votes, start + 12)
  const receipt = held.receipts.find((r) => r.data.category === 'Vote activity')
  await viewer.review(receipt.id, { effect: 'release-votes' }, 403)
  await editor.review(receipt.id, { effect: 'release-votes' })
  const result = await viewer(vote)
  assert.equal(get(result, 'water').votes, start + 13)
  await editor.review(receipt.id, { effect: 'release-votes' }, 409)
})

test('Reviewing disputes revokes prior permissions and blocks stale edits, then allows a fresh verified claim', async (t) => {
  const { browser } = setup(t),
    first = browser(),
    other = browser(),
    staff = browser(),
    guest = browser()
  await first.demo('maker')
  await other.demo('reader')
  await staff.demo('reviewer')
  const change = { kind: 'update', project: 'penn', body: 'New floor.', url: 'https://penn.example/lobby' }
  const stale = last(await first.submit(change))
  await guest.submit({
    kind: 'report',
    project: 'penn',
    category: 'Impersonation',
    detail: 'Ownership changed.',
  })
  const id = last(await staff())
  const view = get(await staff.review(id, { effect: 'remove-claim' }), 'penn')
  assert.equal(view.owner, undefined)
  assert(view.invitations[0].closed)
  await staff.review(stale, {}, 403)
  const claim = last(
    await other.submit({
      kind: 'claim',
      project: 'penn',
      url: 'https://penn.example/ownership',
      detail: 'Code supplied on project page.',
    })
  )
  await staff.review(claim)
  await first.submit(change, 403)
  await other.submit(change)
  assert.equal(get(await guest(), 'penn').owner, 'jules')
})

test('Catalogue paging preserves Unicode and never leaks moderator evidence into public projections or event records', async (t) => {
  const { browser, sql } = setup(t)
  const reader = browser(),
    editor = browser(),
    guest = browser()
  await reader.demo('reader')
  await editor.demo('reviewer')
  const state = JSON.parse(sql.prepare("SELECT value FROM jam_pages WHERE scope='local' AND n=0").get().value)
  const audit = { by: 'editor', at: Date.now(), id: 'moderation', action: 'history', reason: '' }
  state.audit.push(audit)
  const prefixLength = JSON.stringify(state).indexOf('"reason":""') + '"reason":"'.length
  const reason = 'X'.repeat(299999 - prefixLength) + '🌊'.repeat(100) + ' private moderator evidence'
  audit.reason = reason
  sql.prepare("UPDATE jam_pages SET value=? WHERE scope='local' AND n=0").run(JSON.stringify(state))
  const input = {
    type: 'event',
    event: 'original',
    project: 'water',
    surface: 'https://private.example/person',
    channel: 'some@example.test',
    outcome: 'private evidence',
  }
  await reader(input)
  const report = { kind: 'report', category: 'Other', project: 'water', detail: 'private moderator evidence' }
  await reader.submit(report)
  const pending = await editor()
  assert.equal(pending.receipts[0].data.detail, report.detail)
  await editor.review(last(pending), { effect: 'resolve' })
  const pages = sql.prepare("SELECT value FROM jam_pages WHERE scope='local' ORDER BY n").all()
  assert(pages.length >= 2)
  assert.equal(JSON.parse(pages.map((p) => p.value).join('')).audit[0].reason, reason)
  assert(!JSON.stringify(await guest()).includes(report.detail))
  const events = sql.prepare('SELECT * FROM jam_events').all()
  assert(events.some((e) => e.event === 'report' && e.outcome === 'resolve'))
  for (const field of [input.surface, input.channel, input.outcome, report.detail])
    assert(!JSON.stringify(events).includes(field))
})

test('Only reviewers can curate. Original positions survive aliases, quarantine, undo and withdrawal', async (t) => {
  const { browser, sql } = setup(t)
  const staff = browser(),
    guest = browser(),
    reader = browser()
  const before = await staff.demo('reviewer')
  const original = before.projects.map((p) => p.id)
  assert.equal(original.length, 25)
  assert.deepEqual(before.collection, original)
  assert.deepEqual((await browser('https://commonjam.example')()).collection, [])
  // Existing databases created before collections keep their sample order.
  sql
    .prepare("UPDATE jam_pages SET value=json_remove(value,'$.collection') WHERE scope='local' AND n=0")
    .run()
  assert.deepEqual((await guest()).collection, original)
  const picks = ['water', 'penn', 'moth', 'cloud']
  const edit = { type: 'curate', projects: picks }
  await guest(edit, 401)
  await reader.demo('reader')
  await reader(edit, 403)
  await staff({ ...edit, projects: ['missing'] }, 409)
  await staff({ ...edit, projects: [...original, 'water'] }, 400)
  await staff({ ...edit, projects: 'water' }, 400)
  await staff({ ...edit, projects: [null] }, 400)
  const first = await staff({ ...edit, projects: [...picks, 'penn'] })
  assert.deepEqual(first.collection, picks)
  assert.deepEqual((await guest()).projects, before.projects)
  const merge = last(
    await staff.submit({ kind: 'merge', project: 'moth', target: 'water', detail: 'Confirmed duplicate.' })
  )
  await staff.review(merge)
  assert.deepEqual((await guest()).collection, ['moth', 'penn', 'cloud'])
  await staff.review(merge, { decision: 'restore' })
  assert.deepEqual((await guest()).collection, picks)
  for (const effect of ['quarantine', 'restore-link']) {
    await guest.submit({
      kind: 'report',
      category: 'Harmful link',
      detail: 'Check the destination.',
      project: 'penn',
    })
    await staff.review(last(await staff()), { effect })
    assert.deepEqual(
      (await reader()).collection,
      effect === 'quarantine' ? ['water', 'moth', 'cloud'] : picks
    )
  }
  await staff({ ...edit, projects: [] })
  assert.deepEqual((await guest()).collection, [])
})

test('Resend retries reuse one code, template and idempotency key, then a fresh attempt gets a new key', async (t) => {
  const calls = []
  const { browser, env, sql } = setup(t, async (request) => {
    calls.push(request)
    if (calls.length === 1) throw Error('timeout')
    if (calls.length === 2) return new Response(null, { status: 429, headers: { 'Retry-After': '0' } })
    if (calls.length === 3) return Response.json({ id: 'unit-test' })
    return new Response(null, { status: 422 })
  })
  const email = 'member@example.test'
  Object.assign(env, { JAM_BETA: '1', JAM_INVITES: email, RESEND_API_KEY: 'mock', JAM_FROM: 'login@example.test', JAM_LOGIN_TEMPLATE: 'login' })
  const client = browser('https://beta.commonjam.com')
  await client({ type: 'email', email })
  assert.equal(calls.length, 3)
  assert.ok(calls.every(r => r.redirect === 'manual'))
  const key = (r) => r.headers['Idempotency-Key']
  assert.match(key(calls[0]), /^signin\/[0-9a-f-]{36}$/)
  assert.equal(new Set(calls.map(key)).size, 1)
  assert.equal(new Set(calls.map((r) => r.body)).size, 1)
  const body = JSON.parse(calls[0].body)
  assert.equal(body.template.id, 'login')
  assert.deepEqual(Object.keys(body.template.variables), ['CODE'])
  assert.equal(body.text, undefined)
  const code = body.template.variables.CODE
  assert.match(code, /^\d{6}$/)
  assert.ok((await client({ type: 'login', email, code })).member)
  await client({ type: 'email', email }, 503)
  assert.equal(calls.length, 4)
  assert.notEqual(key(calls[3]), key(calls[0]))
  assert.equal(sql.prepare('SELECT count(*) n FROM jam_challenges').get().n, 0)
})

test('A stranger who knows a member’s email cannot use up or replace their code', async (t) => {
  const { browser, env, sql, mailbox } = setup(t)
  const email = 'member@example.test'
  Object.assign(env, { JAM_BETA: '1', JAM_INVITES: email, JAM_FROM: 'login@example.test', RESEND_API_KEY: 'mock' })
  const origin = 'https://beta.commonjam.com'
  const from = (ip) => ({ 'cf-connecting-ip': ip })
  const home = from('192.0.2.1')
  const member = browser(origin)
  const guesser = browser(origin)
  await member({ type: 'email', email }, 200, home)
  const { code } = mailbox.at(-1)
  const wrong = code === '000000' ? '000001' : '000000'

  // Guess with an invented challenge, then with codes requested for the member.
  guesser.jar.set('cj_challenge', crypto.randomUUID())
  for (let i = 0; i < 6; i++)
    await guesser({ type: 'login', email, code: wrong }, 401, from('198.51.100.7'))
  // Rotating through one IPv6 allocation doesn't raise the limit.
  for (let i = 1; i <= 3; i++)
    await guesser({ type: 'email', email }, 200, from('2001:db8:0:1::' + i))
  await guesser({ type: 'email', email }, 429, from('2001:0db8::1:9:8:7:6'))
  await guesser({ type: 'login', email, code }, 401, from('198.51.100.7'))
  assert.equal(sql.prepare('SELECT count(*) AS n FROM jam_challenges').get().n, 2)

  const signedIn = await member({ type: 'login', email, code, handle: 'member' }, 200, home)
  assert.equal(signedIn.member.handle, 'member')
  await browser(origin)({ type: 'email', email }, 200, home)
})

test('A code stops working after three wrong attempts or a newer request in the same browser', async (t) => {
  const { browser, env, mailbox } = setup(t)
  const email = 'member@example.test'
  Object.assign(env, { JAM_BETA: '1', JAM_INVITES: email, JAM_FROM: 'login@example.test', RESEND_API_KEY: 'mock' })
  const member = browser('https://beta.commonjam.com')
  await member({ type: 'email', email })
  const first = mailbox.at(-1).code
  const challenge = member.jar.get('cj_challenge')
  await member({ type: 'email', email })
  const second = mailbox.at(-1).code
  const latest = member.jar.get('cj_challenge')
  member.jar.set('cj_challenge', challenge)
  await member({ type: 'login', email, code: first }, 401)
  member.jar.set('cj_challenge', latest)
  const wrong = second === '000000' ? '000001' : '000000'
  for (let i = 0; i < 3; i++) await member({ type: 'login', email, code: wrong }, 401)
  await member({ type: 'login', email, code: second }, 401)
})

test('The live site opens with real listings, lets anyone join and removes everything on request', async (t) => {
  const { browser, env, sql, mailbox } = setup(t)
  Object.assign(env, {
    JAM_LIVE: '1',
    JAM_ANALYTICS: '1',
    JAM_REVIEWERS: 'helen@example.test',
    JAM_FROM: 'login@example.test',
    RESEND_API_KEY: 'mock',
  })
  const origin = 'https://commonjam.com'
  // The Worker proxy can render the page through a loopback host.
  assert.equal((await browser('http://localhost:5173')()).local, false)
  async function join(handle) {
    const person = browser(origin)
    const email = handle + '@example.test'
    await person({ type: 'email', email })
    await person({ type: 'login', email, code: mailbox.at(-1).code, handle })
    return person
  }
  const guest = await browser(origin)()
  assert.ok(guest.live && !guest.beta && !guest.trial && !guest.demo)
  assert.ok(guest.projects.length > 30 && guest.projects.every((p) => !p.demo))
  await browser(origin)({ type: 'comment', project: 'mpump', body: 'Hi' }, 401)

  const mina = await join('mina')
  const sam = await join('sam')
  const staff = await join('helen')
  await browser(origin)({ type: 'inspect', url: 'https://project.org' }, 401)
  await mina({ type: 'inspect', url: 'https://project.org/?token=private' }, 400)
  const cover = crypto.randomUUID()
  const add = sql.prepare("INSERT INTO jam_covers VALUES('live', ?, 'mina', ?, ?, ?)")
  add.run(cover, 'https://thing.dev/water', Buffer.from([0]), Date.now())
  add.run(crypto.randomUUID(), 'https://thing.dev/private', Buffer.from([0]), Date.now())
  const receipt = last(await mina.submit({ ...submission, url: 'https://thing.dev/water', cover }))
  await staff.review(receipt)
  await mina.submit({ kind: 'claim', project: 'mpump', url: 'https://mpump.live/proof', detail: 'See the page.' })
  await staff.review(last(await staff()))
  await mina.submit({ kind: 'source', project: 'linjal', url: 'https://thing.dev/note', role: 'Article', label: 'Note' })
  await mina({ type: 'comment', project: 'linjal', body: 'Private thought from mina' })
  await mina({ type: 'vote', project: 'linjal', active: true })
  await sam({ type: 'vote', project: 'linjal', active: true })
  await sam({ type: 'comment', project: 'linjal', body: 'Still here' })
  const cookie = mina.jar.get('cj_session')

  await mina({ type: 'delete-account', confirm: 'sam' }, 400)
  await staff({ type: 'delete-account', confirm: 'helen' }, 403)
  await browser(origin)({ type: 'delete-account', confirm: 'mina' }, 401)
  const after = await mina({ type: 'delete-account', confirm: 'mina' })
  assert.equal(after.member, null)
  mina.jar.set('cj_session', cookie)
  assert.equal((await mina()).member, null)
  const tables = sql.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()
  const dump = JSON.stringify(tables.map(({ name }) => sql.prepare('SELECT * FROM ' + name).all()))
  assert.doesNotMatch(dump, /mina/)
  assert.deepEqual(sql.prepare('SELECT id FROM jam_covers').all().map(row => row.id), [cover])
  const key = createHash('sha256').update('live/account/mina').digest('hex')
  assert.equal(sql.prepare('SELECT count(*) AS n FROM jam_events WHERE actor=?').get(key).n, 0)

  const view = await sam()
  assert.equal(view.member.handle, 'sam')
  assert.equal(get(view, 'linjal').votes, 1)
  assert.equal(get(view, 'linjal').comments.at(-1).body, 'Still here')
  assert.equal(get(view, 'mpump').owner, undefined)
  assert.ok(view.projects.some((p) => p.title === submission.title && !p.finder))
})

test('Reviewers hear about a new queue once, without submitted text, and a flood stays quiet', async (t) => {
  const { browser, env, mailbox, alerts, settle } = setup(t)
  Object.assign(env, {
    JAM_LIVE: '1',
    JAM_REVIEWERS: 'helen@example.test, omar@example.test',
    JAM_FROM: 'login@example.test',
    RESEND_API_KEY: 'mock',
  })
  const origin = 'https://commonjam.com'
  const staff = browser(origin)
  await staff({ type: 'email', email: 'helen@example.test' })
  await staff({ type: 'login', email: 'helen@example.test', code: mailbox.at(-1).code, handle: 'helen' })
  const guest = browser(origin)
  const report = (detail) => guest.submit({ kind: 'report', project: 'linjal', category: 'Other', detail })
  await report('Secret evidence')
  await settle()
  assert.equal(alerts.length, 1)
  assert.deepEqual(alerts[0].to, ['helen@example.test', 'omar@example.test'])
  assert.match(alerts[0].text, /https:\/\/commonjam\.com\/review/)
  assert.doesNotMatch(JSON.stringify(alerts), /Secret evidence|linjal/i)

  // One reminder while something still waits, then silence for six hours.
  await report('Second')
  await report('Third')
  await report('Fourth')
  await settle()
  assert.equal(alerts.length, 2)
  assert.match(alerts[1].subject, /2 items/)

  // Votes, comments and a reviewer's own submissions never send one.
  await staff({ type: 'vote', project: 'linjal', active: true })
  await staff.submit({ kind: 'source', project: 'linjal', url: 'https://thing.dev/a', role: 'Article', label: 'A' })
  // Clearing the queue makes the next item news again.
  for (const r of (await staff()).receipts.filter((r) => r.status === 'pending'))
    await staff.review(r.id, { decision: 'declined' })
  await report('Fifth')
  await settle()
  assert.equal(alerts.length, 3)
})

test('Existing cover images remain bound to the checked link and finder', async (t) => {
  const { browser, env, sql, mailbox } = setup(t)
  const origin = 'https://beta.commonjam.com'
  const reader = browser(origin), guest = browser(origin)
  const email = 'finder@example.test'
  Object.assign(env, { JAM_BETA: '1', JAM_INVITES: email, JAM_FROM: 'beta@example.test', RESEND_API_KEY: 'mock' })
  await reader({ type: 'email', email })
  await reader({ type: 'login', email, code: mailbox[0].code, handle: 'alice' })
  const cover = crypto.randomUUID()
  const data = { ...submission, url: 'https://project.org', cover }
  await reader.submit(data, 409)
  const insert = sql.prepare("INSERT INTO jam_covers VALUES('beta', ?, ?, ?, ?, ?)")
  insert.run(cover, 'bob', 'https://project.org/', Buffer.from([0]), Date.now())
  await reader.submit(data, 409)
  sql.exec("UPDATE jam_covers SET by_handle='alice'")
  await reader.submit({ ...data, url: 'https://other.org/' }, 409)
  const pending = await reader.submit(data)
  assert.equal(pending.receipts[0].data.cover, cover)
  assert.equal(sql.prepare('SELECT added FROM jam_covers').get().added, null)
  assert.ok(!JSON.stringify(await guest()).includes(cover))
})

test('The December collection upgrades existing live records once and preserves archives and moderation', async t => {
  const { env, browser, sql } = setup(t)
  env.JAM_LIVE = '1'
  const guest = browser('https://commonjam.com')
  const before = await guest()
  const earth = before.projects.find(p => p.id === 'earthciv')
  assert.equal(before.projects.length, 39)
  env.JAM_OPEN = '1'
  const edition = await guest()
  assert.equal(edition.projects.length, 30)
  assert.equal(edition.archive.length, 48)
  const combined = [...edition.projects, ...edition.archive]
  assert.equal(new Set(combined.map(p => p.id)).size, 78)
  for (const p of before.projects) assert.ok(combined.some(item => item.id === p.id && item.finder === p.finder))
  const restored = edition.projects.find(p => p.id === earth.id)
  assert.equal(restored.listed, earth.listed)
  assert.equal(restored.image, earth.image)
  const picks = edition.projects.filter(p => Number(p.image) >= 90 && p.id !== 'commonjam')
  assert.equal(picks.length, 23)
  assert.ok(picks.every(p => p.license && !p.ai && !p.owner))
  const added = edition.projects.filter(p => p.id !== 'commonjam' && !picks.includes(p) && (p.id === earth.id || !before.projects.some(q => q.id === p.id)))
  assert.equal(added.length, 6)
  for (const p of added) {
    assert.ok(!p.owner && !p.openToIdeas && !p.invitations.length && p.maker && p.ai && p.tools.length)
    const repo = p.sources.find(src => src.role === 'Repository')
    assert.ok(repo && p.license.url.startsWith(repo.url + '/blob/'))
    assert.match(p.license.url, /\/blob\/[a-f0-9]{40}\/LICENSE$/)
    assert.ok(p.license.scope && p.license.name === 'MIT')
  }
  assert.deepEqual((await guest()).projects, edition.projects)

  // A live database saved with both earlier flags, before the requests existed.
  const page = sql.prepare("SELECT value FROM jam_pages WHERE scope='live' AND n=0")
  const saved = JSON.parse(page.get().value)
  const store = value => sql.prepare("UPDATE jam_pages SET value=? WHERE scope='live' AND n=0").run(JSON.stringify(value))
  const earlier = { ...saved, december2026: true, githubPicks: true, projects: [
    ...saved.projects.filter(p => p.id !== earth.id),
    ...edition.projects.filter(p => Number(p.image) < 95 && (p.id === earth.id || !before.projects.some(q => q.id === p.id))),
  ] }
  delete earlier.commonJamListed
  delete earlier.helpRequests
  store(earlier)
  const upgraded = await guest()
  assert.equal(upgraded.projects.length, 30)
  assert.deepEqual(upgraded.projects.filter(p => Number(p.image) >= 95), edition.projects.filter(p => Number(p.image) >= 95))
  store(saved)

  // A copy of the old state with prior moderation and an independently listed destination.
  const read = sql.prepare("SELECT value FROM jam_pages WHERE scope='live' AND n=0")
  const original = JSON.parse(read.get().value)
  const tokyo = added.find(p => p.id === 'tokyo-subway-simulator')
  original.blocked.push(restored.license.url)
  original.projects.push({ ...tokyo, id: 'existing-tokyo', finder: 'someone' })
  sql.prepare("UPDATE jam_pages SET value=? WHERE scope='live' AND n=0").run(JSON.stringify(original))
  const next = await guest()
  assert.ok(next.archive.some(p => p.id === earth.id))
  assert.ok(!next.projects.some(p => p.id === tokyo.id))
  assert.ok(next.projects.some(p => p.id === 'existing-tokyo' && p.finder === 'someone'))
})


test('Only new verified addresses see username setup. A retry keeps proof and returning members keep saves.', async (t) => {
  const { browser, sql } = setup(t)
  const newcomer = browser(),
    stranger = browser()
  const email = 'new@example.test'
  const { loginCode: code } = await newcomer({ type: 'email', email })
  assert.equal((await newcomer()).signup, undefined)
  const login = { type: 'login', email, code, onboard: true }
  const { member, signup } = await newcomer(login)
  assert.equal(member, null)
  assert.ok(signup)
  await newcomer(login, 401)
  const key = newcomer.jar.get('cj_signup')
  const finish = { type: 'finish-signup', signup, handle: 'orchid' }
  await stranger(finish, 401)
  await newcomer({ ...finish, handle: 'editor' }, 409)
  const joined = await newcomer(finish)
  assert.equal(joined.member.handle, 'orchid')
  assert.equal(joined.signup, undefined)
  stranger.jar.set('cj_signup', key)
  await stranger(finish, 401)
  await newcomer({ type: 'save', project: 'penn', active: true })
  await newcomer({ type: 'logout' })
  const next = await stranger({ type: 'email', email })
  const returned = await stranger({ ...login, email: email.toUpperCase(), code: next.loginCode })
  assert.equal(returned.signup, undefined)
  assert.equal(returned.member.handle, 'orchid')
  assert.deepEqual(returned.member.saved, ['penn'])
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM jam_accounts').get().n, 1)
})

test('Registration is time-limited and a generated username can be chosen without a second code', async (t) => {
  const { browser, sql } = setup(t)
  const a = browser()
  async function begin(email) {
    const { loginCode: code } = await a({ type: 'email', email })
    const { signup } = await a({ type: 'login', email, code, onboard: true })
    return { type: 'finish-signup', signup }
  }
  const expired = await begin('expired@example.test')
  sql.exec('UPDATE jam_signups SET expires=0')
  await a(expired, 401)
  assert.equal((await a()).member, null)
  assert.match((await a(await begin('fresh@example.test'))).member.handle, /^reader_[a-f0-9]{8}$/)
})

test('GitHub only starts on configured live Workers and rejects mismatched or stale browser challenges', async (t) => {
  const { browser, env, sql } = setup(t)
  const live = browser('https://commonjam.com')
  const start = { type: 'github-start' }
  env.JAM_LIVE = '1'
  assert.equal((await live()).github, false)
  await live(start, 503)
  Object.assign(env, { JAM_GITHUB_CLIENT_ID: 'example', JAM_GITHUB_CLIENT_SECRET: 'mock-secret' })
  env.JAM_READ_ONLY = '1'
  await live(start, 503)
  env.JAM_READ_ONLY = '0'
  const result = await live(start)
  const state = new URL(result.githubUrl).searchParams.get('state')
  assert.equal(result.github, true)
  assert.doesNotMatch(JSON.stringify(result), /mock-secret/)
  const login = { type: 'github-login', state, code: 'code' }
  await live({ ...login, state: crypto.randomUUID() }, 401)
  await browser('https://commonjam.com')(login, 401)
  sql.exec('UPDATE jam_oauth SET expires=0')
  await live(login, 401)
  env.JAM_LIVE = '0'
  env.JAM_BETA = '1'
  const beta = browser('https://beta.commonjam.com')
  assert.equal((await beta()).github, false)
  await beta(start, 503)
})
