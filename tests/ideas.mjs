import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { build } from 'esbuild'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const bundle = await build({
  stdin: {
    contents: `
      export { apply, removeMember } from './lib/server/actions'
      export { initial, snapshot, DAY } from './lib/server/model'
      export { editorialState } from './lib/editorial'
      export { openCatalog } from './lib/open-catalog'
      export { discover, enforceDiscovery } from './lib/server/discovery'
      export { Context } from './components/jam/context'
      export { Detail } from './components/jam/detail'
    `,
    resolveDir: process.cwd(),
  },
  platform: 'node',
  packages: 'external',
  bundle: true,
  alias: { '@/lib/features': './tests/extras-on.ts' },
  format: 'cjs',
  write: false,
})
const mod = { exports: {} }
Function('module', 'require', bundle.outputFiles[0].text)(mod, createRequire(import.meta.url))
const { apply, removeMember, initial, snapshot, DAY, Context, Detail } = mod.exports
const now = Date.UTC(2026, 11, 24)
const alice = { handle: 'alice', staff: false }
const bob = { handle: 'bob', staff: false }
const kit = { handle: 'kit', staff: false }
const staff = { handle: 'editor', staff: true }
const post = { type: 'idea', project: 'station', maker: 'alice', body: 'we restored the missing west stair?' }
const welcome = { type: 'idea-settings', project: 'station', active: true }

function listing(id, owner, listed = now) {
  return {
    id, owner, listed, title: 'Station', maker: 'alice', finder: 'kit',
    url: 'https://museum.org/' + id, topic: 'Design', verb: 'Try it',
    summary: 'Walk around a station.', ai: 'A design sketch with Claude.', tools: ['Claude'],
    sources: [{ id: 'repo', label: 'Code', url: 'https://github.com/artist/' + id, role: 'Repository', added: now }],
    comments: [], invitations: [], updates: [], votes: 0, votesDay: 0, votesWeek: 0,
  }
}

function setup(...projects) {
  const s = initial(projects.length ? projects : [listing('station', alice.handle)], false, now)
  const view = actor => snapshot(s, actor, false, now)
  const act = (actor, action, at = now) => apply({ s, actor, now: at, demo: false }, action)
  function publish(actor, data, options = {}) {
    act(actor, { type: 'submit', data })
    const id = s.receipts.at(-1).id
    act(staff, { type: 'review', id, decision: 'approved', note: 'Checked.', ...options })
    return id
  }
  function render(actor) {
    const snapshot = view(actor)
    return renderToStaticMarkup(createElement(Context.Provider, { value: { snapshot, now } },
      createElement(Detail, { p: snapshot.projects[0] })
    ))
  }
  return { s, view, act, publish, render }
}

test('A byline or reviewer role cannot grant idea access. Only the verified maker opts in.', () => {
  const { s, view, act, render } = setup(listing('station', undefined))
  assert.throws(() => act(alice, welcome), { status: 409 })
  assert.doesNotMatch(render(null), /What if…|Upvote|Post comment|Discuss/)
  assert.match(render(null), /View code/)
  s.projects[0].owner = alice.handle
  assert.throws(() => act(staff, welcome), { status: 403 })
  assert.throws(() => act(bob, post), { status: 409 })
  assert.match(render(alice), /Welcome ideas/)
  act(alice, welcome)
  assert.equal(view(null).projects[0].openToIdeas, true)
  assert.match(render(null), /Sign in to send an idea/)
  assert.match(render(kit), /What if…/)
  assert.throws(() => act(null, post), { status: 401 })
  assert.throws(() => act(alice, post), { status: 403 })
  assert.throws(() => act(bob, { ...post, maker: 'kit' }), { status: 409 })
})

test('Senders and makers share private ideas and responses. No data appears in the public feed or review queue.', () => {
  const { s, act, view, render } = setup()
  act(alice, welcome)
  act(bob, { ...post, by: 'forged', status: 'useful' })
  act(kit, { ...post, body: '<script>attic</script>' })
  for (const actor of [null, staff]) assert.doesNotMatch(JSON.stringify(view(actor)), /west stair|attic/)
  assert.doesNotMatch(JSON.stringify(view(kit)), /west stair/)
  assert.doesNotMatch(JSON.stringify(view(bob)), /attic/)
  assert.equal(view(alice).projects[0].ideas.length, 2)
  assert.equal(s.receipts.length, 0)
  assert.doesNotMatch(render(alice), /<script>attic/)
  assert.match(render(alice), /&lt;script&gt;attic/)
  const [entry] = view(bob).projects[0].ideas
  assert.equal(entry.by, 'bob')
  assert.equal(entry.status, 'sent')
  assert.equal(entry.to, undefined)
  const seen = { type: 'idea-status', project: 'station', idea: entry.id, status: 'seen' }
  assert.throws(() => act(bob, seen), { status: 403 })
  assert.throws(() => act(staff, seen), { status: 403 })
  assert.throws(() => act(alice, { ...seen, status: 'send-message' }), { status: 400 })
  act(alice, { ...welcome, active: false })
  assert.throws(() => act(kit, post), { status: 409 })
  assert.doesNotMatch(render(bob), /<textarea/)
  act(alice, seen)
  assert.match(render(bob), /Acknowledged/)
  act(alice, { ...seen, status: 'useful' })
  assert.equal(view(bob).projects[0].ideas[0].status, 'useful')
  assert.match(render(bob), /Marked useful/)
  assert.throws(() => act(alice, seen), { status: 409 })
})

test('Limit repeat ideas per sender, listing, day and maker inbox', () => {
  const { act, s } = setup(listing('station', 'alice'), listing('west', 'alice'), listing('east', 'alice'))
  for (const project of ['station', 'west', 'east']) act(alice, { ...welcome, project })
  for (const body of ['', 'What if…', '\u202eunsafe', 'a'.repeat(501)]) {
    assert.throws(() => act(bob, { ...post, body }), { status: 400 })
  }
  act(bob, post)
  assert.throws(() => act(bob, { ...post, body: 'What if… ' + post.body.toUpperCase() }), { status: 409 })
  for (let i = 1; i < 3; i++) act(bob, { ...post, body: 'idea ' + i })
  assert.throws(() => act(bob, { ...post, body: 'another idea' }), { status: 429 })
  for (let i = 0; i < 5; i++) act(bob, { ...post, project: i < 3 ? 'west' : 'east', body: 'idea ' + i })
  assert.throws(() => act(bob, { ...post, project: 'east', body: 'next' }), { status: 429 })
  act(bob, post, now + DAY)
  assert.equal(s.ideas.length, 9)
  for (let i = 0; i < 46; i++) act({ handle: 'friend' + i, staff: false }, post)
  assert.throws(() => act(kit, post), { status: 429 })
})

test('Merges pause consent. Moderation and replacement makers cannot disclose or take over an inbox.', () => {
  const { act, view, publish, s } = setup(listing('station', 'alice'), listing('annex', 'kit', now + 1))
  act(alice, welcome)
  act(bob, post)
  const merge = publish(kit, { kind: 'merge', project: 'station', target: 'annex', detail: 'Duplicate.' })
  for (const actor of [alice, bob, kit, staff]) assert.doesNotMatch(JSON.stringify(view(actor)), /west stair/)
  assert.throws(() => act(kit, welcome), { status: 409 })
  act(staff, { type: 'review', id: merge, decision: 'restore', note: 'Restored.' })
  assert.equal(view(null).projects[0].openToIdeas, false)
  assert.equal(view(alice).projects[0].ideas.length, 1)
  act(alice, welcome)
  const report = { kind: 'report', project: 'station', category: 'Other', detail: 'Check ownership.' }
  publish(bob, report, { effect: 'freeze' })
  assert.doesNotMatch(JSON.stringify(view(alice)), /west stair/)
  assert.throws(() => act(kit, post), { status: 409 })
  publish(bob, report, { effect: 'remove-claim' })
  publish(kit, { kind: 'claim', project: 'station', url: 'https://museum.org/proof', detail: 'Confirmed.' })
  assert.equal(view(kit).projects[0].openToIdeas, false)
  assert.doesNotMatch(JSON.stringify(s), /west stair/)
  act(kit, welcome)
  assert.throws(() => act(bob, post), { status: 409 })
  act(bob, { ...post, maker: 'kit' })
  publish(bob, report, { effect: 'quarantine' })
  assert.doesNotMatch(JSON.stringify(view(kit)), /west stair/)
  assert.throws(() => act(kit, welcome), { status: 409 })
})

test('Deleting either account removes private content and a replacement maker starts with no consent', () => {
  const { s, act, view } = setup()
  act(alice, welcome)
  act(bob, post)
  act(kit, { ...post, body: 'the clock moved?' })
  removeMember(s, 'bob')
  assert.doesNotMatch(JSON.stringify(s), /west stair/)
  assert.equal(view(alice).projects[0].ideas.length, 1)
  removeMember(s, 'alice')
  assert.doesNotMatch(JSON.stringify(s), /the clock moved/)
  assert.equal(view(null).projects[0].openToIdeas, false)
  assert.equal(view(null).projects[0].owner, undefined)
})

test('Publishing a submitted GitHub repository retains the original post and prevents duplicate sources', () => {
  const { act, publish, s } = setup()
  const data = {
    kind: 'project', url: 'https://museum.org/archive', title: 'Trains', topic: 'Tools',
    verb: 'Try it', summary: 'Try the train simulator.', ai: 'Claude helped with the design.',
    maker: 'alice', repository: 'https://github.com/artist/trains',
    source: { role: 'Maker post', url: 'https://x.com/artist/status/1234', label: 'Launch' },
  }
  publish(bob, data, { license: { name: 'MIT-0', url: data.repository + '/blob/main/LICENSE', scope: 'Code' } })
  const p = s.projects.at(-1)
  assert.deepEqual(p.sources.map(s => s.role), ['Project site', 'Repository', 'Maker post'])
  assert.throws(() => act(kit, { type: 'submit', data: { ...data, url: 'https://other.org', source: undefined } }), { status: 409 })
  const repository = 'https://github.com/artist/new'
  publish(bob, { ...data, url: 'https://museum.org/new', repository,
    source: { role: 'Repository', url: repository, label: 'Original project' } })
  assert.equal(s.projects.at(-1).sources.length, 2)
})

test('Moderation covers reviewed demos and licensing evidence without touching unrelated projects', () => {
  const { editorialState, openCatalog, discover, enforceDiscovery } = mod.exports
  const { act, s, view, publish } = setup(...editorialState(false).projects)
  const project = 'pianofun'
  const entry = openCatalog[project]
  const report = { kind: 'report', project, category: 'Broken link', detail: 'Needs review.' }
  const feed = (actor) => discover(view(actor), s)
  const listed = () => feed(null).projects.find((p) => p.id === project)
  assert.equal(listed().url, entry.demo)
  assert.throws(() => act(kit, { type: 'submit', data: {
    kind: 'source', project, role: 'Demo', label: 'Already in catalog', url: entry.demo,
  } }), { status: 409 })
  assert.throws(() => publish(bob, { ...report, url: openCatalog['deep-field'].license.url }, { effect: 'remove-link' }))
  publish(kit, { kind: 'claim', project, url: 'https://museum.org/proof', detail: 'Verified.' })
  act(kit, { ...welcome, project })
  act(bob, { ...post, project, maker: 'kit' })
  for (const url of [entry.demo, entry.license.url, undefined]) {
    const data = { ...report, url }
    publish(bob, data, { effect: 'remove-link' })
    assert.ok(s.blocked.includes(url || entry.demo))
    assert.equal(listed(), undefined)
    const archived = feed(kit).archive.find(p => p.id === project)
    assert.ok(archived.archived && !archived.openToIdeas && !archived.ideas)
    assert.ok(!JSON.stringify(archived).includes(url || entry.demo))
    assert.throws(() => enforceDiscovery({ ...post, project, maker: 'kit' }, s, feed(null)), { status: 409 })
    publish(bob, data, { effect: 'restore-link' })
    assert.equal(listed().url, entry.demo)
    assert.equal(feed(kit).projects.find(p => p.id === project).ideas.length, 1)
  }
})

test('Archiving keeps earlier saves and follows personal and retires public interactions', () => {
  const { discover, enforceDiscovery } = mod.exports
  const { act, s, view } = setup()
  const project = 'station'
  for (const type of ['vote', 'save', 'follow']) act(bob, { type, project, active: true })
  act(bob, { type: 'comment', project, body: 'Legacy discussion' })
  const feed = (actor) => discover(view(actor), s)
  const previous = feed(bob)
  assert.deepEqual(previous.member.saved, [project])
  assert.deepEqual(previous.member.followed, [project])
  assert.deepEqual(feed(kit).member.saved, [])
  assert.deepEqual(feed(kit).member.followed, [])
  assert.deepEqual(previous.member.voted, [])
  assert.equal(previous.archive[0].votes, 0)
  assert.equal(previous.archive[0].comments.length, 0)
  for (const type of ['vote', 'comment']) {
    assert.throws(() => enforceDiscovery({ type, project }, s, previous), { status: 410 })
  }
  for (const type of ['save', 'follow']) act(bob, { type, project, active: false })
  assert.deepEqual(feed(bob).member.saved, [])
  assert.deepEqual(feed(bob).member.followed, [])
})
