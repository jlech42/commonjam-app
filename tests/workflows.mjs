import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { build } from 'esbuild'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const bundle = await build({
  bundle: true,
  entryPoints: ['components/workflows/index.tsx'],
  packages: 'external',
  format: 'cjs',
  platform: 'node',
  write: false,
})
const output = { exports: {} }
Function('module', 'require', bundle.outputFiles[0].text)(output, createRequire(import.meta.url))
const { Workflows } = output.exports
const time = Date.UTC(2026, 11, 23, 12)
const project = {
  id: 'sample',
  title: 'Example instrument',
  owner: 'artist',
  invitations: [],
  sources: [],
  updates: [],
  comments: [],
  url: 'https://studio.example/pool',
}
const member = { handle: 'reader', staff: false }
const receipts = [
  {
    id: 'first',
    at: time,
    by: 'reader',
    data: { kind: 'source', project: project.id, label: 'Test source' },
    status: 'clarify',
    note: 'Can you add a link?',
  },
  {
    id: 'second',
    at: time,
    by: 'artist',
    data: { kind: 'report', project: project.id, category: 'Impersonation', detail: 'Restricted evidence' },
    status: 'pending',
  },
]
function view(kind, options = {}, extra = {}) {
  const snapshot = { member: null, receipts: [], redirects: {}, demo: false, projects: [project], ...options }
  return renderToStaticMarkup(
    createElement(Workflows, { flow: { kind, project: project.id, ...extra }, snapshot })
  )
}

test('A guest can start with a link and report a problem without an account', () => {
  const form = view('submit')
  assert.match(form, /What did you make or find\?/)
  assert.match(form, /your own project or someone else’s/)
  assert.match(form, /Repository link/)
  assert.doesNotMatch(form, /working demo|made with AI|Check link/)
  assert.doesNotMatch(form, /Use example link|Try a demo account/)
  assert.match(view('report'), /Send report/)
  assert.match(view('report', { ingestionPaused: true }), /Send report/)
  assert.match(view('report', { readOnly: true }), /Read-only/)
  assert.doesNotMatch(view('report', { readOnly: true }), /Send report/)
})

test('Member history, clarification, reporting evidence and staff triage have separate audiences', () => {
  const historyView = view('submissions', { member, receipts })
  assert.match(historyView, /Test source/)
  assert.match(historyView, /Needs details/)
  assert.doesNotMatch(historyView, /Impersonation|Restricted evidence/)
  assert.doesNotMatch(view('review', { member, receipts }), /Impersonation/)
  const staff = view('review', { member: { handle: 'editor', staff: true }, receipts })
  assert.match(staff, /Impersonation/)
  assert.match(staff, /Priority/)
  assert.doesNotMatch(staff, /Restricted evidence/)
  assert.match(view('source', { member, receipts }, { revises: 'first' }), /Can you add a link/)
})

test('Only a verified maker can open an invitation and staff tools stay separate', () => {
  assert.doesNotMatch(view('manage', { member }), /Invite help|Propose a merge/)
  const owner = view('manage', { member: { handle: 'artist', staff: false } })
  assert.match(owner, /Invite help/)
  assert.match(owner, /Share an update/)
  assert.doesNotMatch(owner, /Add editorial update/)
  const staff = view('manage', { member: { handle: 'editor', staff: true } })
  assert.doesNotMatch(staff, /Invite help/)
  assert.match(staff, /Add editorial update/)
})

test('The UI treats proposed credits and descriptions as text', () => {
  const title = 'Map <b>series</b> & “Field notes”'
  const html = view('claim', { projects: [{ ...project, owner: undefined, title }] })
  assert.match(html, /Map &lt;b&gt;series&lt;\/b&gt; &amp; /)
  assert.doesNotMatch(html, /<b>series<\/b>/)
})

test('Collection curation lives only in the staff queue, with the public link only when published', () => {
  const staff = { handle: 'editor', staff: true }
  assert.doesNotMatch(view('review', { member }), /Curate the browser collection/)
  assert.doesNotMatch(view('submissions', { member: staff }), /Curate the browser collection/)
  const empty = view('review', { member: staff })
  assert.match(empty, /Publish collection/)
  assert.doesNotMatch(empty, /View public collection/)
  const live = view('review', { member: staff, collection: ['sample'] })
  assert.match(live, /href="\/collection\/try"/)
  assert.match(live, /Remove Example instrument/)
  assert.match(live, /Save changes/)
})

test('The hosted trial sends reports to a real inbox and never claims to have received one', () => {
  const trial = { trial: true, demo: true }
  const html = view('report', trial)
  assert.match(html, /mailto:hello@commonjam\.com\?subject=Report%3A%20Example%20instrument/)
  assert.match(html, /project%2Fsample/)
  assert.doesNotMatch(html, /Send report|review team/)
  for (const kind of ['claim', 'correction']) {
    const form = view(kind, { ...trial, projects: [{ ...project, owner: undefined }] })
    assert.match(form, /isn’t sent to us/)
    assert.match(form, /mailto:hello@commonjam\.com/)
  }
  assert.doesNotMatch(view('report'), /mailto:/)
})

test('Beta guests contact the team directly, signed-in reports enter the queue', () => {
  const email = view('report', { beta: true })
  assert.match(email, /mailto:hello@commonjam.com/)
  assert.match(email, /beta.commonjam.com/)
  assert.doesNotMatch(email, /Send report/)
  assert.match(view('report', { beta: true, member }), /Send report/)
})
