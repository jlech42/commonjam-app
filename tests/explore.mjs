import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { build } from 'esbuild'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const bundle = await build({
  stdin: {
    contents: `
      export * from './lib/explore'
      export { addDecemberEdition } from './lib/server/december-edition'
      export { parseFilter, select } from './lib/feed'
      export { editorialState } from './lib/editorial'
      export { discover } from './lib/server/discovery'
      export { snapshot } from './lib/server/model'
      export { default as Site } from './components/jam/site'
      export { Feed, Profile, Collection } from './components/jam/feed'
      export { Detail } from './components/jam/detail'
      export { Context } from './components/jam/context'
    `,
    resolveDir: process.cwd(),
  },
  platform: 'node',
  format: 'cjs',
  packages: 'external',
  write: false,
  // Exercise the publication path independently of the private hosted default.
  define: { __COMMONJAM_SOURCE_PUBLIC__: 'true' },
  bundle: true,
})
const out = { exports: {} }
Function('module', 'require', bundle.outputFiles[0].text)(out, (name) => name === 'next/image' ? () => null : createRequire(import.meta.url)(name))
const { parseFilter, select, editorialState, discover, snapshot, Feed, Profile, Collection, Context, Detail } = out.exports
const state = editorialState(false)
const now = Date.UTC(2026, 11, 24, 16)
const view = { ...discover(snapshot(state, null, false, now), state), live: true }
const defaults = parseFilter(new URLSearchParams('sort=new'), view.projects, now)
const deep = view.projects.find(p => p.id === 'deep-field')
const ids = (q, projects = view.projects) =>
  select({ ...view, projects }, { ...defaults, q }, now).map(p => p.id)
function page(path = '/', snapshot = view, component = Feed, props = {}) {
  const filter = parseFilter(new URL(path, 'https://commonjam.com').searchParams, snapshot.projects, now)
  return renderToStaticMarkup(createElement(Context.Provider, {
    value: { path, snapshot, filter, ready: true, now },
  }, createElement(component, props)))
}

test('Discover renders Popular on home and direct links, with the highest star count first', () => {
  const projects = [2, 517, 30].map((stars, i) => ({
    ...deep, id: 'project-' + i, listed: now - i, githubStats: { stars, checked: now, created: now - i },
  }))
  for (const path of ['/', '/?sort=popular', '/?sort=discover']) {
    const html = renderToStaticMarkup(createElement(out.exports.Site, { initial: { ...view, projects }, time: now, path }))
    assert.match(html, /<option value="Popular" selected="">Popular<\/option>/)
    assert.doesNotMatch(html, />Featured</)
    assert.deepEqual([...html.matchAll(/data-id="project-(\d)"/g)].map(m => m[1]), ['1', '2', '0'])
  }
})

test('The header keeps both discovery sorts under Discover and retains the search shortcut', () => {
  for (const path of ['/', '/?sort=newest', '/?sort=trending', '/?help=1']) {
    const html = renderToStaticMarkup(createElement(out.exports.Site, { initial: view, time: now, path }))
    const header = html.match(/<header class="mast">.*?<\/header>/s)[0]
    const nav = header.match(/<nav.*?<\/nav>/s)[0]
    assert.deepEqual([...nav.matchAll(/<a [^>]*>([^<]+)<\/a>/g)].map(m => m[1]), ['Discover', 'Contribute'])
    assert.equal(nav.match(/aria-current="page"[^>]*>([^<]+)/)[1], path.includes('help') ? 'Contribute' : 'Discover')
    assert.match(header, /aria-label="Search projects" aria-keyshortcuts="\/"/)
    assert.doesNotMatch(header, /<kbd|>Search</)
  }
})

test('Natural-language discovery keeps useful intent, source links and maker handles', () => {
  assert.deepEqual(ids('I want to explore outer space'), ['deep-field'])
  assert.deepEqual(ids('Show me something I can draw a floor plan with'), ['opendraft'])
  assert.ok(ids('I’d like to play a musical instrument').includes('pluck-lab'))
  assert.ok(ids('Games built with Claude').includes('too-close'))
  assert.deepEqual(ids('@w00l23'), ['deep-field'])
  assert.deepEqual(ids('https://github.com/w00l23/deep-field?utm_source=maker'), ['deep-field'])
  assert.deepEqual(ids('Show me projects about sharks'), [])
  assert.deepEqual(ids('Which projects are open to ideas?'), [])
})

test('Ideas and requests remain opt-in and frozen projects stay out of participation results', () => {
  const idea = { ...deep, owner: deep.maker, openToIdeas: true }
  const request = { ...deep, id: 'ask', invitations: [{ id: 'help', added: now, title: 'Test it', url: 'https://example.org/task' }] }
  const projects = [idea, request, { ...idea, id: 'hidden', frozen: true }]
  const data = { ...view, projects }
  assert.deepEqual(ids('Where can I suggest an idea?', projects), [idea.id])
  assert.deepEqual(ids('Find projects I can contribute to', projects).sort(), [request.id, idea.id])
  assert.deepEqual(select(data, { ...defaults, help: true }, now).map(p => p.id).sort(), [request.id, idea.id])
  assert.match(page('/', data), /href="\/project\/deep-field#ideas"/)
  assert.match(page('/', data), /href="\/project\/ask\/request\/help"/)
})

test('Discovery gives each project a single row with a maker and one main button', () => {
  const home = page()
  assert.match(home, /Discover something worth building together/)
  assert.equal((home.match(/data-id="deep-field"/g) || []).length, 1)
  assert.match(home, /href="https:\/\/github.com\/w00l23\/deep-field"/)
  for (const html of [home, page('/', view, Collection), page('/', view, Profile, { handle: 'w00l23' })])
    assert.doesNotMatch(html, /Copy prompt|aria-label="Share Deep Field"/)
  assert.match(home, /href="\/people\/w00l23"/)
  assert.equal((home.match(/<h1\b/g) || []).length, 1)
  assert.match(page('/?q=space'), /Deep Field/)
  assert.doesNotMatch(page('/?q=space'), /OpenDraft/)
  assert.match(page('/?sort=following'), /Sign in to continue/)
  for (const html of [home, page('/?sort=top'), page('/', view, Collection), page('/', view, Profile, { handle: 'w00l23' })])
    assert.doesNotMatch(html, /<iframe|<video|Upvote|#discussion|Show me something else|art\/live\//)
})

test('Project pages link out and keep ownership and attribution visible', () => {
  const html = page('/project/deep-field', view, Detail, { p: deep })
  assert.match(html, /View code/)
  assert.match(html, /Project site/)
  assert.match(html, /Claim this project/)
  assert.ok(html.includes(deep.license.url) && html.includes(deep.url))
  assert.doesNotMatch(html, /<iframe|<video|How it was made/)
  const claimed = page('/project/deep-field', view, Detail, { p: { ...deep, owner: deep.maker } })
  assert.doesNotMatch(claimed, /Claim this project/)
})

const guided = (id, label, fields = {}) => ({
  ...deep, id, title: 'Project ' + id, sources: [...deep.sources, {
    id: id + '-guide', role: 'Contribution guide', label, detail: 'Details for ' + id,
    url: 'https://example.org/' + id, added: now, ...fields,
  }],
})
const row = (html, id) => html.match(new RegExp('<li class="entry" data-id="' + id + '".*?</li>'))?.[0]

test('Contribute rows lead with the job, name the project and mark work that needs no code', () => {
  const invitation = { id: 'help', kind: 'help', added: now, title: 'Record a birdsong', detail: '', terms: 'Credit', url: 'https://example.org/task' }
  const projects = [
    guided('easy', 'Fix a building on the map', { noCode: true }),
    guided('coded', 'Repair the renderer'),
    { ...guided('asking', 'Unused guide', { noCode: true }), invitations: [invitation] },
    { ...deep, id: 'open', title: 'Idea box', owner: deep.maker, openToIdeas: true },
  ]
  const data = { ...view, projects }
  const html = page('/?help=1', data)
  const easy = row(html, 'easy')
  assert.match(easy, /<h2><a[^>]*href="\/project\/easy"[^>]*>Fix a building on the map<span class="sr"> · Project easy<\/span>/)
  assert.ok(easy.includes('<b>Project easy</b> · ' + deep.tagline))
  assert.match(easy, /No code/)
  assert.match(easy, /Copy prompt/)
  assert.doesNotMatch(easy, /Share/)
  assert.doesNotMatch(row(html, 'coded'), /No code/)
  assert.match(row(html, 'asking'), /<h2><a[^>]*>Record a birdsong/)
  assert.doesNotMatch(row(html, 'asking'), /No code|Unused guide/)
  assert.match(row(html, 'open'), /<h2><a[^>]*>Idea box<\/a>/)
  assert.match(row(page('/', data), 'easy'), /<h2><a[^>]*>Project easy<\/a>/)
})

test('The No code filter appears only when useful and combines with topics', () => {
  const pill = /<button class="pill" aria-pressed="(true|false)">No code<\/button>/
  const easy = guided('easy', 'Fix a building', { noCode: true })
  const coded = guided('coded', 'Repair the renderer')
  const projects = [easy, coded, { ...easy, id: 'game', topic: 'Games' }]
  const data = { ...view, projects }
  assert.match(page('/?help=1', data), />All topics<\/button><button class="pill" aria-pressed="false">No code</)
  assert.doesNotMatch(page('/', data), pill)
  assert.doesNotMatch(page('/?nocode=1', data), pill)
  assert.doesNotMatch(page('/?help=1', { ...view, projects: [coded] }), pill)
  const shown = (path) => [...page(path, data).matchAll(/data-id="(\w+)"/g)].map((m) => m[1]).sort()
  assert.equal(page('/?help=1&nocode=1', data).match(pill)[1], 'true')
  assert.deepEqual(shown('/?help=1&nocode=1'), ['easy', 'game'])
  assert.deepEqual(shown('/?help=1&nocode=1&topic=Games'), ['game'])
})

test('Searching for no-code work finds guides that need none, and guide labels are searchable', () => {
  const projects = [
    guided('easy', 'Fix a building', { noCode: true }),
    guided('coded', 'Repair the renderer code'),
    { ...guided('paused', 'Fix a bridge', { noCode: true }), frozen: true },
  ]
  for (const q of ['no code', 'No-code', 'nocode', 'no coding', 'without writing code', 'no coding skills needed', 'I can’t code', 'contribute without coding'])
    assert.deepEqual(ids(q, projects), ['easy'], q)
  assert.deepEqual(ids('no code building', projects), ['easy'])
  assert.deepEqual(ids('no code bridge', projects), [])
  assert.deepEqual(ids('repair the renderer', projects), ['coded'])
  assert.ok(ids('code', projects).includes('coded'))
})

test('A project page has one lead button and links its guide once more in the contribution box', () => {
  const p = guided('easy', 'Fix a building')
  const actions = (html) => html.match(/<div class="project-actions.*?<div class="project-body">/)[0]
  const labels = (html) => [...actions(html).matchAll(/<(?:a|button)[^>]*>(.*?)<\/(?:a|button)>/g)]
    .map((m) => m[1].replace(/<[^>]+>/g, '').trim())
  const html = page('/project/easy', view, Detail, { p })
  assert.deepEqual(labels(html), ['Contribute', 'Project site', 'View code', 'Share', 'Save'])
  assert.match(html, /<header class="intro"><span class="artwork/)
  assert.equal(html.split('https://example.org/easy"').length - 1, 2)
  assert.doesNotMatch(html, /<span>Contribution guide<\/span>/)
  assert.match(html, /class="plain follow"/)
  assert.deepEqual(labels(page('/project/deep-field', view, Detail, { p: deep })), ['View code', 'Project site', 'Share', 'Save'])

  const invitation = { id: 'help', kind: 'help', added: now, title: 'Record a birdsong', detail: '', terms: 'Credit', url: 'https://example.org/task' }
  const asking = { ...p, invitations: [invitation] }
  const request = page('/project/easy', view, Detail, { p: asking })
  assert.match(actions(request), /href="\/project\/easy\/request\/help"/)
  assert.match(request, /<span>Contribution guide<\/span>/)
  assert.doesNotMatch(actions(page('/project/easy/request/help', view, Detail, { p: asking, request: 'help' })), /Contribute/)
})

test('Archived links remain reachable through personal lists, never public discovery', () => {
  const archive = { ...deep, id: 'older', title: 'Earlier project', archived: true, openToIdeas: false }
  const snapshot = {
    ...view, member: { handle: 'reader', saved: [archive.id], followed: [archive.id] },
    projects: [archive, ...view.projects],
  }
  assert.doesNotMatch(page('/', snapshot), /Earlier project/)
  for (const sort of ['saved', 'following']) {
    const html = page('/?sort=' + sort, snapshot)
    assert.match(html, /Earlier project/)
    assert.match(html, /Archived/)
    assert.doesNotMatch(html, /#ideas|#cj-feature|Show me something else/)
  }
})

test('Maintainer guides are discoverable and removed links stay removed', () => {
  const s = editorialState(false)
  out.exports.addDecemberEdition(s)
  const live = () => ({ ...discover(snapshot(s, null, false, now), s), live: true })
  const help = () => select(live(), { ...defaults, help: true }, now)
  const guides = help()
  assert.equal(live().projects.length, 48)
  assert.equal(guides.length, 30)
  assert.deepEqual(ids('Find projects I can contribute to', live().projects), guides.map(p => p.id))
  const html = page('/?help=1&n=40', live())
  for (const project of guides) {
    const guide = project.sources.find(src => src.role === 'Contribution guide')
    assert.ok(html.includes(guide.url) && html.includes(guide.label))
    const detail = page('/project/' + project.id, live(), Detail, { p: project })
    assert.ok(detail.includes(guide.url) && detail.includes(guide.detail))
    assert.doesNotMatch(detail, /<iframe|<video/)
  }
  const link = s.projects.find(p => p.id === 'tokyo-subway-simulator').sources.find(src => src.role === 'Contribution guide')
  link.role = 'Article'
  assert.equal(help().length, 30)
  s.blocked.push(link.url)
  assert.equal(help().length, 29)
  assert.ok(!page('/', live()).includes(link.url))
})

test('An existing December database receives new picks once and respects previous moderation and ownership', () => {
  const s = editorialState(false)
  s.december2026 = true
  const repo = 'https://github.com/william-wei-zhu/opencities'
  s.blocked.push(repo, 'https://github.com/burhanazeem/open-cambridge/blob/main/CONTRIBUTING.md#share-a-correction-or-photo')
  s.projects.push({ ...deep, id: 'other', url: 'https://builtbyhumans.world/', finder: 'reader' })
  out.exports.addDecemberEdition(s)
  const before = structuredClone(s.projects)
  out.exports.addDecemberEdition(s)
  assert.deepEqual(s.projects, before)
  assert.ok(!s.projects.some(p => ['opencities', 'builtbyhumans'].includes(p.id)))
  assert.ok(s.projects.find(p => p.id === 'open-cambridge').sources.every(s => s.role !== 'Contribution guide'))
  assert.equal(s.projects.find(p => p.id === 'other').finder, 'reader')
  assert.equal(s.projects.filter(p => p.id === 'open-math-agents').length, 1)
})

const launch = ['openstand', 'chip-studio', 'farm-stories', 'baipix', 'openuhi', 'guestroll']
const requested = ['speakstill', 'neon-protocol', 'snowball-rave', 'scam-check', 'lamplit', 'papertok', 'benskin',
  'garage', 'chessmate', 'koreaworld-rpg', 'not-starcraft-3', 'manimvox', ...launch]

// A snapshot from before issue requests, no-code labels and Tailfin.
function savedDatabase() {
  const s = editorialState(false)
  out.exports.addDecemberEdition(s)
  s.projects = s.projects.filter(p => !['commonjam', 'tailfin', ...requested].includes(p.id))
  s.githubPicks = true
  for (const p of s.projects) for (const source of p.sources) delete source.noCode
  delete s.commonJamListed
  delete s.helpRequests
  return JSON.parse(JSON.stringify(s))
}
const publicView = s => discover(snapshot(s, null, false, now), s).projects
const noCode = s => publicView(s).filter(p => p.sources.some(source => source.noCode)).map(p => p.id).sort()

test('A saved database gains Tailfin, CommonJam and the requests once and keeps later removals', () => {
  const s = savedDatabase()
  const stored = structuredClone(s.projects)
  assert.equal(publicView(s).length, 28)
  out.exports.addDecemberEdition(s)
  assert.deepEqual(s.projects.slice(0, stored.length), stored)
  assert.deepEqual(s.projects.slice(stored.length).map(p => p.id), ['tailfin', ...requested, 'commonjam'])
  assert.equal(publicView(s).length, 48)
  s.projects = s.projects.filter(p => p.id !== 'garage')
  const saved = JSON.parse(JSON.stringify(s))
  out.exports.addDecemberEdition(saved)
  assert.deepEqual(saved, s)
})

test('A catalog with the original twelve requests gains the launch picks only once', () => {
  const s = editorialState(false)
  out.exports.addDecemberEdition(s)
  s.projects = s.projects.filter(p => !launch.includes(p.id) && p.id !== 'garage')
  s.helpRequests = true
  const before = structuredClone(s.projects)
  const moderated = structuredClone(s)
  moderated.blocked.push('https://github.com/canbmaj7/openstand')
  moderated.redirects.baipix = 'deep-field'
  moderated.projects.push({ ...deep, id: 'saved-farm', url: 'https://hearthewild.github.io/farm-stories/' })
  out.exports.addDecemberEdition(moderated)
  assert.deepEqual(moderated.projects.slice(before.length + 1).map(p => p.id), ['chip-studio', 'openuhi', 'guestroll'])
  out.exports.addDecemberEdition(s)
  assert.deepEqual(s.projects.slice(0, before.length), before)
  assert.deepEqual(s.projects.slice(before.length).map(p => p.id), launch)
  s.projects.pop()
  const saved = structuredClone(s)
  out.exports.addDecemberEdition(s)
  assert.deepEqual(s, saved)
})

test('An existing catalog adds only Tailfin and respects removals and blocked repositories', () => {
  const s = editorialState(false)
  out.exports.addDecemberEdition(s)
  s.projects = s.projects.filter(p => !['tailfin', 'opencities'].includes(p.id))
  s.githubPicks = true
  const before = structuredClone(s.projects)
  const blocked = structuredClone(s)
  blocked.blocked.push('https://github.com/felixpy/tailfin')
  out.exports.addDecemberEdition(blocked)
  assert.deepEqual(blocked.projects, before)

  out.exports.addDecemberEdition(s)
  const tailfin = s.projects.at(-1)
  assert.equal(tailfin.id, 'tailfin')
  assert.equal(tailfin.maker, 'felixpy')
  assert.equal(tailfin.url, 'https://tailfin.felixpy.com/')
  assert.ok(noCode(s).includes('tailfin'))
  assert.deepEqual(s.projects, [...before, tailfin])
  s.projects.pop()
  out.exports.addDecemberEdition(s)
  assert.deepEqual(s.projects, before)
})

test('Requests respect blocked links, listed URLs and merged projects', () => {
  const s = savedDatabase()
  const issue = 'https://github.com/mugar123/papertok/issues/4'
  s.blocked.push('https://github.com/speakstill/speakstill', 'https://neon.ruhrbin.site/', issue)
  s.redirects.lamplit = 'deep-field'
  s.projects.push({ ...deep, id: 'lamplit', url: 'https://example.org/lamplit' })
  s.projects.push({ ...deep, id: 'other', url: 'https://github.com/teodstr/garage', finder: 'reader' })
  const before = s.projects.length
  out.exports.addDecemberEdition(s)
  assert.deepEqual(s.projects.slice(before).map(p => p.id),
    ['tailfin', ...requested.filter(id => !['speakstill', 'neon-protocol', 'lamplit', 'garage'].includes(id)), 'commonjam'])
  assert.ok(s.projects.find(p => p.id === 'papertok').sources.every(source => source.url !== issue))
})

test('Saved guides say they need no code only while their text is ours', () => {
  const s = savedDatabase()
  const earlier = ['builtbyhumans', 'evening-on-the-nile', 'family-chronicle', 'open-cambridge', 'school-remembers', 'water-vs-concrete']
  assert.deepEqual(noCode(s), earlier)
  assert.ok(!JSON.stringify(s).includes('noCode'))
  const guide = id => s.projects.find(p => p.id === id).sources.find(source => source.role === 'Contribution guide')
  guide('open-cambridge').detail = 'Write a script that imports bus stops.'
  guide('family-chronicle').by = 'levisek'
  assert.deepEqual(noCode(s), earlier.filter(id => !['open-cambridge', 'family-chronicle'].includes(id)))
  assert.equal(publicView(s).find(p => p.id === 'open-cambridge').sources.find(source => source.role === 'Contribution guide').detail,
    'Write a script that imports bus stops.')
  out.exports.addDecemberEdition(s)
  assert.equal(noCode(s).length, 14)
})

test('CommonJam offers an unprivileged, credited no-code task and links to the application source', () => {
  const s = editorialState(false)
  out.exports.addDecemberEdition(s)
  const projects = publicView(s)
  const listing = projects.find(p => p.id === 'commonjam')
  assert.equal(listing.maker, 'jlech42')
  assert.equal(listing.owner, undefined)
  assert.equal(listing.license.name, 'AGPL-3.0-only')
  assert.match(listing.license.url, /commonjam-app\/blob\/[a-f0-9]{40}\/LICENSE$/)
  const live = { ...view, projects }
  assert.ok(select(live, { ...defaults, noCode: true, help: true }, now).some(p => p.id === listing.id))
  const html = renderToStaticMarkup(createElement(out.exports.Site, { initial: live, time: now, path: '/' }))
  assert.match(html, /href="\/project\/commonjam#help">Help build CommonJam/)
  assert.match(html, /href="https:\/\/github.com\/jlech42\/commonjam-app">Source code/)
  const detail = page('/project/commonjam', live, Detail, { p: listing })
  assert.match(detail, /CONTRIBUTING\.md#try-it-on-a-phone/)
  assert.match(detail, /never invent a test result/)
  assert.ok(detail.includes('href="/guide#check"'))
  // The directory's own project gets no exception for rank or missing growth.
  const other = projects.find(p => p.id === 'tailfin')
  const compare = (stars, week) => ({ ...listing, githubStats: { stars, week } })
  const peer = { ...other, githubStats: { stars: 20, week: 3 } }
  const ranked = (self, sort) => select({ ...live, projects: [self, peer] }, { ...defaults, sort }, now).map(p => p.id)
  assert.deepEqual(ranked(compare(1, 0), 'Popular'), ['tailfin', 'commonjam'])
  assert.deepEqual(ranked(compare(30, 0), 'Popular'), ['commonjam', 'tailfin'])
  assert.deepEqual(ranked(compare(30, 0), 'Trending'), ['tailfin'])
})

test('The directory respects its own blocked links, existing entries and removal decisions', () => {
  const repo = 'https://github.com/jlech42/commonjam-app'
  for (const scenario of ['block', 'merge', 'duplicate', 'removed']) {
    const s = editorialState(false)
    Object.assign(s, { december2026: true, githubPicks: true, helpRequests: true })
    if (scenario === 'block') s.blocked.push(repo)
    if (scenario === 'merge') s.redirects.commonjam = 'deep-field'
    if (scenario === 'duplicate') s.projects.push({ ...deep, id: 'other', url: repo })
    if (scenario === 'removed') {
      out.exports.addDecemberEdition(s)
      s.projects = s.projects.filter(p => p.id !== 'commonjam')
    }
    out.exports.addDecemberEdition(s)
    assert.ok(!s.projects.some(p => p.id === 'commonjam'), scenario)
    const html = renderToStaticMarkup(createElement(out.exports.Site, {
      initial: { ...view, projects: publicView(s) }, time: now, path: '/',
    }))
    assert.doesNotMatch(html, /href="\/project\/commonjam#help"/)
  }
})
