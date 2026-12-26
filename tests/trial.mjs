import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { runInNewContext } from 'node:vm'

const js = await build({
  stdin: { contents: "export * from './lib/trial'; export * from './lib/editorial'", resolveDir: process.cwd() },
  platform: 'browser',
  format: 'iife',
  globalName: 'trial',
  write: false,
  bundle: true,
})

function profile() {
  const items = new Map([['commonjam:trial:v1', 'old walkthrough']])
  const localStorage = {
    getItem: (k) => items.get(k) ?? null,
    setItem: (k, v) => items.set(k, v),
  }
  return runInNewContext(js.outputFiles[0].text + '\ntrial', { localStorage, crypto, structuredClone, URL })
}

test('trial changes survive reloads in one browser and never affect the shared example or another profile', () => {
  const one = profile()
  const two = profile()
  const { projects, collection } = one.editorialState()
  const base = { projects, collection, member: null, trial: true, demo: true }
  const before = JSON.stringify(base)
  assert.equal(one.tryAction(base, { type: 'demo', as: 'reader' }).member.handle, 'jules')
  assert.equal(one.tryAction(base).member.saved.length, 0)
  one.tryAction(base, { type: 'save', project: 'mpump', active: true })
  assert.ok(one.tryAction(base).member.saved.includes('mpump'))
  assert.deepEqual([...one.tryAction(base).collection], [...collection])
  assert.equal(two.tryAction(base).member, null)
  assert.equal(one.tryAction(base, { type: 'demo', as: 'reviewer' }).member.staff, true)
  const vote = { type: 'vote', project: 'mpump', active: true }
  const count = (view) => view.projects.find((p) => p.id === vote.project).votes
  assert.ok(one.tryAction(base, vote).member.voted.includes(vote.project))
  assert.equal(count(one.tryAction(base, vote)), count(base) + 1)
  assert.equal(count(one.tryAction(base, { ...vote, active: false })), count(base))
  assert.equal(one.tryAction(base, { type: 'logout' }).member, null)
  assert.equal(JSON.stringify(base), before)
  assert.throws(() => one.tryAction({ ...base, trial: false }), /unavailable/)
})

test('existing browser copies pick up new finds and demos without losing saves or custom collections', () => {
  const visitor = profile()
  const { projects, collection } = visitor.editorialState()
  const base = { projects, collection, member: null, trial: true, demo: true }
  const older = { ...base, projects: projects.slice(0, 30), collection: collection.slice(3) }
  visitor.tryAction(older, { type: 'demo', as: 'reader' })
  visitor.tryAction(older, { type: 'save', project: 'mpump', active: true })
  const updated = visitor.tryAction(base)
  assert.equal(updated.projects.length, projects.length)
  assert.ok(updated.member.saved.includes('mpump'))
  assert.ok(updated.collection.includes('too-close'))
  assert.ok(updated.projects.some((p) => p.demo === 'water'))
  visitor.tryAction(base, { type: 'demo', as: 'reviewer' })
  visitor.tryAction(base, { type: 'curate', projects: ['mpump'] })
  assert.deepEqual([...visitor.tryAction(base).collection], ['mpump'])
  assert.equal(visitor.tryAction(base).projects.length, projects.length)
})

test('returning visitors get corrected listings and lose withdrawn ones, keeping their own activity', () => {
  const visitor = profile()
  const { projects, collection } = visitor.editorialState()
  const base = { projects, collection, member: null, trial: true, demo: true }
  const act = (action) => visitor.tryAction(base, action)
  act({ type: 'demo', as: 'reader' })
  act({ type: 'save', project: 'mpump', active: true })
  act({ type: 'save', project: 'trails', active: true })
  act({ type: 'comment', project: 'mpump', body: 'Nice kick drum.' })
  const url = 'https://example.org/my-find'
  act({ type: 'submit', data: { kind: 'project', url, title: 'My find', summary: 'A thing.', topic: 'Art', verb: 'Visit', ai: 'Yes.' } })
  act({ type: 'submit', data: { kind: 'source', project: 'mpump', url: 'https://example.org/post', role: 'Article', label: 'A post' } })
  act({ type: 'submit', data: { kind: 'merge', project: 'linjal', target: 'trails', detail: 'Same work.' } })
  act({ type: 'submit', data: { kind: 'correction', project: 'pluck-lab', maker: 'right_name', url, detail: 'Wrong credit.' } })
  for (const { id } of act({ type: 'demo', as: 'reviewer' }).receipts)
    act({ type: 'review', id, decision: 'approved', note: 'Checked.' })
  act({ type: 'demo', as: 'reader' })

  const next = {
    ...base,
    collection: collection.filter((id) => id !== 'trails'),
    projects: projects
      .filter((p) => p.id !== 'trails')
      .map((p) => (p.id === 'mpump' ? { ...p, summary: 'Corrected summary.', maker: 'new_maker', tagline: undefined } : p)),
  }
  const view = visitor.tryAction(next)
  const find = (id) => view.projects.find((p) => p.id === id)
  assert.equal(find('mpump').summary, 'Corrected summary.')
  assert.equal(find('mpump').maker, 'new_maker')
  assert.equal(find('mpump').tagline, undefined)
  assert.equal(find('mpump').comments.length, 1)
  assert.ok(find('mpump').sources.some((s) => s.label === 'A post'))
  assert.equal(find('mpump').sources.length, projects.find((p) => p.id === 'mpump').sources.length + 1)
  assert.equal(find('pluck-lab').maker, 'right_name')
  assert.equal(find('trails'), undefined)
  assert.ok(find('linjal'))
  assert.ok(view.projects.some((p) => p.title === 'My find'))
  assert.deepEqual([...view.member.saved], ['mpump'])
  // The cleaned copy keeps working after the next change is written back.
  assert.ok(visitor.tryAction(next, { type: 'save', project: 'linjal', active: true }).member.saved.includes('linjal'))
})
