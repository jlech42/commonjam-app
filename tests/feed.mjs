import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const bundle = await build({
  stdin: {
    contents: "export * from './lib/feed'; export * from './lib/seed'",
    resolveDir: process.cwd(),
  },
  platform: 'node',
  format: 'esm',
  write: false,
  bundle: true,
  alias: { '@/lib/features': './tests/extras-on.ts' },
})
const { seed, select, parseFilter, filterPath, week, DAY } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64')
)

const now = Date.UTC(2026, 9, 13)
const projects = seed(now)
const defaults = () => parseFilter(new URLSearchParams())
const ids = (filter, items = projects, member, at = now) =>
  select({ projects: items, member }, { ...defaults(), ...filter }, at).map((p) => p.id)

test('Discover is the default, leads with the most starred and keeps the home URL clean', () => {
  assert.equal(defaults().sort, 'Discover')
  assert.equal(defaults().view, 'grid')
  assert.equal(parseFilter(new URLSearchParams('view=bogus')).view, 'grid')
  assert.equal(filterPath(defaults()), '/')
  const fresh = { ...projects[0], listed: now, votes: 0 }
  const popular = { ...projects[1], listed: now - DAY, githubStats: { created: now, stars: 400, week: 400 } }
  assert.deepEqual(ids({}, [popular, fresh]), [popular.id, fresh.id])
})

test('Discover sorts by creation date, total stars or positive weekly gains', () => {
  const [a, b, c, missing] = projects.slice(0, 4)
  const items = [
    { ...a, listed: now - 2 * week, githubStats: { created: 100, stars: 2600, week: 3 } },
    { ...b, listed: now - DAY, githubStats: { created: 300, stars: 17, week: 12 } },
    { ...c, githubStats: { created: 200, stars: 570, week: -2 } },
    missing,
    { ...a, id: 'gone', archived: true },
  ]
  assert.deepEqual(ids({ sort: 'Newest' }, items), [b.id, c.id, a.id, missing.id])
  assert.deepEqual(ids({ sort: 'Trending' }, items), [b.id, a.id])
  assert.deepEqual(ids({ sort: 'Popular' }, items), [a.id, c.id, b.id, missing.id])
  for (const sort of ['Trending', 'Newest', 'Popular']) {
    const filter = { ...defaults(), sort, topic: b.topic, count: 40, q: b.title }
    assert.deepEqual(parseFilter(new URL(filterPath(filter), 'https://commonjam.com').searchParams), filter)
    assert.deepEqual(ids(filter, items), [b.id])
  }
})

test('New respects listing date, and Top uses the chosen vote window', () => {
  const a = { ...projects[0], listed: now - DAY, votes: 20, votesWeek: 15, votesDay: 0 }
  const b = { ...projects[1], listed: now - 3600000, votes: 7, votesWeek: 7, votesDay: 6 }
  const c = { ...projects[2], listed: now - week, votes: 300, votesWeek: 2, votesDay: 1 }
  const items = [a, b, c]
  assert.deepEqual(ids({ sort: 'New' }, items), [b.id, a.id, c.id])
  for (const [window, first] of [
    ['day', b],
    ['week', a],
    ['all', c],
  ]) {
    assert.equal(ids({ sort: 'Top', window }, items)[0], first.id)
  }
})

test('licensed code and maker invitations stay independent, including at expiration', () => {
  const f = { sort: 'New', help: true }
  assert.ok(ids(f).includes('beetle'))
  assert.ok(!ids({ ...f, open: true }).includes('beetle'))
  assert.ok(ids({ ...f, open: true }).includes('penn'))
  assert.ok(!ids({ sort: 'New', open: true }).includes('cloud'))
  const penn = projects.find((p) => p.id === 'penn')
  const expires = penn.invitations[0].added + 30 * DAY
  assert.deepEqual(ids(f, [penn], null, expires - 1), ['penn'])
  assert.deepEqual(ids(f, [penn], null, expires), [])
  assert.deepEqual(ids(f, [{ ...penn, frozen: true }]), [])
  assert.deepEqual(ids({ sort: 'New', open: true }, [penn], null, expires), ['penn'])
})

test('personal views show the latest intentional save and the latest followed event once', () => {
  const member = { saved: ['water', 'penn'], followed: ['penn', 'water'] }
  const [water, penn] = projects
  const update = { added: now - 1, body: 'New keyboard controls' }
  const items = [{ ...water, updates: [update, ...water.updates] }, penn]
  assert.deepEqual(ids({ sort: 'Saved' }, items, member), ['penn', 'water'])
  assert.deepEqual(ids({ sort: 'Following' }, items, member), ['water', 'penn'])
  assert.deepEqual(ids({ sort: 'Saved' }, items), [])
  assert.deepEqual(ids({ sort: 'Following' }, items), [])
})

test('search recognizes makers, tools and original URLs, and filters survive copied links', () => {
  assert.deepEqual(ids({ q: '@northlamp' }), ['penn', 'islands'])
  for (const q of ['colmap station', 'https://reddit.commonjam.example/penn?utm_source=feed']) {
    assert.deepEqual(ids({ q }), ['penn'])
  }
  const f = {
    ...defaults(),
    sort: 'Top',
    topic: 'Film',
    q: 'Station',
    open: true,
    help: true,
    window: 'all',
    count: 40,
  }
  const copied = (filter) => parseFilter(new URL(filterPath(filter), 'https://example.org').searchParams)
  assert.deepEqual(copied(f), f)
  assert.deepEqual(copied({ ...f, view: 'list' }), { ...f, view: 'list' })
  assert.deepEqual(copied({ ...f, noCode: true }), { ...f, noCode: true })
  assert.equal(copied({ ...f, help: false, noCode: true }).noCode, true)
})
