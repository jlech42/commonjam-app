import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'

const bundle = await build({
  stdin: {
    contents: `
      export { addDecemberEdition } from './lib/server/december-edition'
      export { editorialState } from './lib/editorial'
      export { openCatalog } from './lib/open-catalog'
      export { licenses } from './lib/jam'
      export { githubRoot, normalizeUrl } from './lib/url'
      export { snapshot } from './lib/server/model'
      export { discover, withoutUnasked } from './lib/server/discovery'
    `,
    resolveDir: process.cwd(),
  },
  platform: 'node',
  format: 'esm',
  write: false,
  bundle: true,
})
const { addDecemberEdition, editorialState, openCatalog, licenses, githubRoot, normalizeUrl, snapshot, discover, withoutUnasked } =
  await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

test('Launch reviews point to the listed repository and revision-specific license evidence', () => {
  const listings = editorialState(false).projects
  const demos = new Set()
  for (const [id, entry] of Object.entries(openCatalog)) {
    const project = listings.find(p => p.id === id)
    assert.equal(project?.url, entry.url, id)
    assert.ok(project.sources.some(s => s.role === 'Repository' && s.url === entry.repository), id)
    assert.ok(githubRoot(entry.repository), id)
    assert.equal(githubRoot(entry.license.url), githubRoot(entry.repository), id)
    assert.match(entry.license.url, /\/blob\/[\da-f]{40}\/(?:[^/]+\/)*LICENSE$/, id)
    assert.ok(licenses.includes(entry.license.name), id)
    assert.ok(entry.license.scope.trim() && entry.license.scope.length <= 200, id)
    assert.ok(Number.isSafeInteger(entry.license.checked) && entry.license.checked > 0, id)
    assert.ok(entry.how.trim() && entry.how.length <= 600, id)
    const demo = entry.demo ?? entry.url
    assert.equal(normalizeUrl(demo), demo, id)
    assert.equal(githubRoot(demo), '', id)
    assert.ok(!demos.has(demo), id)
    demos.add(demo)
  }
})

test('Discovery exposes the reviewed demos without inventing maker activity or changing the source records', () => {
  const state = editorialState(false)
  const before = structuredClone(state)
  const result = discover(snapshot(state, null, false, Date.now()), state)
  assert.deepEqual(result.projects.map(p => p.id).sort(), Object.keys(openCatalog).sort())
  assert.ok(result.projects.length)
  for (const p of result.projects) {
    const review = openCatalog[p.id]
    assert.equal(p.ai, review.how)
    assert.equal(p.url, review.demo || review.url)
    assert.deepEqual(p.license, review.license)
    assert.ok(p.sources.some(s => s.url === p.url))
    assert.equal(p.owner, undefined)
    assert.ok(!p.openToIdeas)
    assert.deepEqual(p.invitations, [])
  }
  assert.deepEqual(state, before)
})

test('Projects whose makers never asked for help stay out of discovery until they do', () => {
  const now = Date.now()
  const state = editorialState(false)
  const all = discover(snapshot(state, null, false, now), state)
  const id = 'deep-field'
  const edit = (change) => ({ ...all, projects: all.projects.map(p => p.id === id ? { ...p, ...change(p) } : p) })
  const listed = (view) => withoutUnasked(view, now).projects.map(p => p.id)

  const result = withoutUnasked(all, now)
  assert.deepEqual(result.projects, [])
  assert.deepEqual(result.collection, [])
  assert.equal(result.archive.length, all.archive.length + all.projects.length)
  assert.ok(result.archive.every(p => p.archived))

  const guide = { id: 'guide', role: 'Contribution guide', label: 'Help', url: 'https://github.com/w00l23/deep-field/issues', added: now }
  assert.deepEqual(listed(edit(p => ({ sources: [...p.sources, guide] }))), [id])
  assert.deepEqual(listed(edit(() => ({ openToIdeas: true }))), [id])
  const request = { id: 'ask', title: 'Check an orbit', added: now }
  assert.deepEqual(listed(edit(() => ({ invitations: [request] }))), [id])
  assert.deepEqual(listed(edit(() => ({ invitations: [{ ...request, closed: now }] }))), [])
  // Other listings are never hidden for lacking a guide.
  assert.deepEqual(listed({ ...all, projects: [{ ...all.projects[0], id: 'new-find' }] }), ['new-find'])
})

test('Private builds preserve Tailfin without seeding or exposing CommonJam, including after rollback', () => {
  const state = editorialState(false)
  addDecemberEdition(state)
  assert.ok(state.projects.some(p => p.id === 'tailfin'))
  assert.ok(!state.projects.some(p => p.id === 'commonjam'))
  assert.equal(state.commonJamListed, undefined, 'Keep the one-time addition available for publication')
  // Simulate a database saved by a preview while the source links were enabled.
  const prior = structuredClone(state.projects.find(p => p.id === 'tailfin'))
  prior.id = 'commonjam'
  prior.sources[0].id = 'commonjam-repo'
  state.projects.push(prior)
  state.commonJamListed = true
  state.collection = ['tailfin', 'commonjam']
  const view = discover(snapshot(state, null, false, Date.now()), state)
  assert.ok(![...view.projects, ...view.archive].some(p => p.id === 'commonjam'))
  assert.deepEqual(view.collection, ['tailfin'])
  assert.ok(state.projects.some(p => p.id === 'commonjam'), 'Rollback must preserve stored records')
})
