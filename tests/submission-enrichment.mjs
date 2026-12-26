import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { build } from 'esbuild'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const bundle = await build({
  stdin: {
    contents: `
      export { apply } from './lib/server/actions'
      export { initial, snapshot } from './lib/server/model'
      export { topics, illustration } from './lib/jam'
      export { Workflows } from './components/workflows/index'
    `,
    resolveDir: process.cwd(),
  },
  platform: 'node',
  packages: 'external',
  bundle: true,
  format: 'cjs',
  write: false,
})
const mod = { exports: {} }
Function('module', 'require', bundle.outputFiles[0].text)(mod, createRequire(import.meta.url))
const { apply, initial, snapshot, topics, illustration, Workflows } = mod.exports
const now = Date.UTC(2026, 11, 23)
const finder = { handle: 'reader', staff: false }
const editor = { handle: 'editor', staff: true }
const project = {
  kind: 'project',
  url: 'https://studio.org/ripple',
  topic: 'Music',
  title: 'Ripple',
  tagline: '  Draw sounds on water  ',
  summary: 'Sketch patterns to play them back.',
  tools: ['Claude Code', ' Web Audio ', 'CLAUDE  CODE', 'Three.js'],
  ai: 'The maker used Claude Code for the interface.',
  verb: 'Try it',
}
function submit(s, data) {
  apply({ s, actor: finder, now, demo: false }, { type: 'submit', data })
  return s.receipts.at(-1)
}
function review(s, id, extra = {}) {
  return apply({ s, actor: editor, now, demo: false }, {
    type: 'review', id, decision: 'approved', note: 'Checked with the maker.', ...extra,
  })
}

test('Enrichment follows approval and never grants credits or rewrites a source target', () => {
  const s = initial([], false, now)
  const { id, data } = submit(s, {
    ...project, image: 'https://example.org/cover', owner: 'reader', license: { name: 'MIT' },
  })
  assert.equal(snapshot(s, null, false, now).projects.length, 0)
  assert.equal(data.tagline, 'Draw sounds on water')
  assert.deepEqual(data.tools, ['Claude Code', 'Web Audio', 'Three.js'])
  assert.equal(data.image, undefined)
  assert.throws(() => review(s, id, { data: { ...data, tools: [{ name: 'Test' }] } }))
  review(s, id, { data: { ...data, tagline: 'Play a pool', tools: ['Web Audio'] } })
  const p = snapshot(s, null, false, now).projects[0]
  assert.equal(p.tagline, 'Play a pool')
  assert.deepEqual(p.tools, ['Web Audio'])
  assert.equal(p.image, illustration([], project.topic))
  assert.equal(p.ai, project.ai)
  assert.equal(p.owner, undefined)
  assert.equal(p.license, undefined)
  assert.equal(p.finder, finder.handle)
  const source = submit(s, { ...project, url: 'https://studio.org/notes' })
  review(s, source.id, { target: p.id })
  const updated = snapshot(s, null, false, now).projects[0]
  assert.equal(updated.sources.length, 2)
  assert.deepEqual({ ...updated, sources: p.sources }, p)
})

test('Limits are checked server-side. Earlier submissions without enrichment still publish.', () => {
  const s = initial([], false, now)
  for (const fields of [
    { tagline: 'a'.repeat(91) }, { tools: 'tool' }, { tools: ['a'.repeat(41)] },
    { tools: Array(7).fill('tool') }, { tools: ['one,two'] }, { tools: ['\u202eabc'] }, { ai: 'x'.repeat(1601) },
  ]) assert.throws(() => submit(s, { ...project, ...fields }))
  assert.equal(s.receipts.length, 0)
  const receipt = submit(s, { ...project, tools: undefined, tagline: undefined, ai: undefined })
  delete receipt.data.tools
  review(s, receipt.id)
  assert.deepEqual(s.projects[0].tools, [])
  for (const topic of topics) {
    const image = illustration([], topic)
    assert.match(image, /^([0-9]|1[0-9]|2[0-4])$/)
    assert.notEqual(illustration([{ image, listed: now }], topic), image)
  }
})

test('A clarification displays editable fields and a safely escaped feed preview', () => {
  const s = initial([], false, now)
  const { id } = submit(s, { ...project, tagline: 'A <b>water</b> instrument' })
  review(s, id, { decision: 'clarify' })
  const html = renderToStaticMarkup(createElement(Workflows, {
    flow: { kind: 'submit', revises: id },
    snapshot: snapshot(s, finder, false, now),
  }))
  assert.match(html, /Tagline/)
  assert.match(html, /Feed preview/)
  assert.doesNotMatch(html, /How AI helped|Check link/)
  assert.match(html, /A &lt;b&gt;water&lt;\/b&gt; instrument/)
  assert.doesNotMatch(html, /<b>water<\/b>/)
})

test('One review publishes the destination and original post together, without granting ownership', () => {
  const s = initial([], false, now)
  const source = {
    url: 'https://x.com/rippledev/status/123456?I9=tracking&s=20',
    role: 'Maker post', label: 'Original post', by: 'imposter', id: 'fake',
  }
  const entry = submit(s, { ...project, source, maker: 'rippledev' })
  assert.deepEqual(entry.data.source, {
    url: 'https://x.com/rippledev/status/123456', role: 'Maker post', label: 'Original post',
  })
  const pending = renderToStaticMarkup(createElement(Workflows, {
    flow: { kind: 'review' }, snapshot: snapshot(s, editor, false, now),
  }))
  assert.ok(pending.includes('Ripple'))
  assert.equal(snapshot(s, null, false, now).projects.length, 0)
  review(s, entry.id)
  const [p] = snapshot(s, null, false, now).projects
  assert.equal(p.url, project.url)
  assert.equal(p.maker, 'rippledev')
  assert.equal(p.owner, undefined)
  assert.equal(p.finder, finder.handle)
  assert.deepEqual(p.sources.map((a) => [a.url, a.role, a.by]), [
    [project.url, 'Project site', finder.handle],
    ['https://x.com/rippledev/status/123456', 'Maker post', finder.handle],
  ])
  const samePost = 'https://twitter.com/alias/status/123456?s=20'
  assert.throws(() => submit(s, { ...project, url: samePost }), /already listed/)
  assert.throws(() => submit(s, { ...project, url: 'https://another.org', source: { ...source, url: samePost } }), /already listed/)
  const next = submit(s, { ...project, url: 'https://another.org', source, reason: 'Different part of the release.' })
  review(s, next.id, { target: p.id })
  assert.equal(s.projects.length, 1)
  assert.equal(s.projects[0].sources.length, 3)
  assert.equal(s.projects[0].url, project.url)
})

test('Paired links are validated again on review, including late duplicates', () => {
  const s = initial([], false, now)
  const source = { role: 'Discussion', label: 'From Reddit', url: 'https://redd.it/abcdef' }
  for (const bad of [{ role: 'fake' }, { url: project.url }, { url: 'https://127.0.0.1/' }, { label: '' }])
    assert.throws(() => submit(s, { ...project, source: { ...source, ...bad } }))
  const first = submit(s, { ...project, source })
  const other = submit(s, { ...project, source, url: 'https://other.org' })
  review(s, first.id)
  assert.throws(() => review(s, other.id), /already listed/)
  review(s, other.id, { data: { ...other.data, source: undefined } })
  assert.equal(s.projects[1].sources.length, 1)
})
