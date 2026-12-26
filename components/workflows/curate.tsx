import { useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpRight, Plus } from 'lucide-react'
import { Picture } from '@/components/jam/actions'
import { projectPath, type Project } from '@/lib/jam'
import { BusyError, useFlow } from './shared'

function Identity({ project }: { project: Project }) {
  return (
    <a href={projectPath(project.id)} target="_blank" rel="noopener" className="wf-pick-title">
      <Picture p={project} />
      <span>
        <strong>{project.title}</strong>
        <small>
          {project.verb} · {project.maker || 'Creator unconfirmed'}
        </small>
      </span>
    </a>
  )
}

const limit = 25

export function Curate() {
  const { snapshot, send, toast } = useFlow()
  const [draft, setDraft] = useState<{ base: string; ids: string[] }>()
  const [search, setSearch] = useState('')
  const [message, announce] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLOListElement>(null)
  const saved = snapshot.collection || []
  const base = saved.join(',')
  const ids = draft?.ids || saved
  const dirty = ids.join(',') !== base
  const stale = dirty && draft?.base !== base
  const locked = !!snapshot.readOnly || busy || stale
  const projects = new Map(snapshot.projects.filter((p) => !p.unavailable && !p.archived).map((p) => [p.id, p]))
  const selected = new Set(ids)
  const query = search.trim().toLowerCase().replace(/^@/, '')
  const matches = Array.from(projects.values()).filter(
    (p) => !selected.has(p.id) && [p.title, p.maker, p.topic, p.url].join(' ').toLowerCase().includes(query)
  )
  const title = !ids.length ? 'Remove collection' : saved.length ? 'Save changes' : 'Publish collection'
  const count = ids.length + (ids.length === 1 ? ' project' : ' projects')
  function change(next: string[], text: string) {
    setDraft(next.join(',') === base ? undefined : { base, ids: next })
    announce(text)
    setError('')
    setConfirm(false)
  }
  function add(p: Project) {
    if (locked || ids.length >= limit || selected.has(p.id)) return
    change([...ids, p.id], p.title + ' added at position ' + (ids.length + 1) + '.')
    setSearch('')
    input.current?.focus()
  }
  function edit(p: Project, i: number, offset: -1 | 0 | 1) {
    const next = ids.slice()
    next.splice(i, 1)
    if (offset) next.splice(i + offset, 0, p.id)
    const position = Math.min(i + offset, next.length - 1)
    change(next, p.title + (offset ? ' moved to position ' + (position + 1) + '.' : ' removed.'))
    requestAnimationFrame(() => {
      const row = list.current?.children[position]
      const buttons = row?.querySelectorAll('button')
      const button = buttons?.[offset === -1 ? 0 : offset === 1 ? 1 : 2]
      const focus =
        button && !button.disabled ? button : row?.querySelector('button:enabled') || input.current
      if (focus instanceof HTMLElement) focus.focus()
    })
  }
  async function save() {
    if (!dirty || locked) return
    if (!ids.length && !confirm) {
      setConfirm(true)
      return
    }
    setBusy(true)
    setError('')
    try {
      await send({ type: 'curate', projects: ids })
      announce('')
      setConfirm(false)
      setDraft(undefined)
      setSearch('')
      toast(
        !ids.length ? 'Collection removed.' : saved.length ? 'Collection updated.' : 'Collection published.'
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t save the collection. Try again.')
    } finally {
      setBusy(false)
    }
  }
  if (!snapshot.member?.staff) return null
  return (
    <details className="wf-curate">
      <summary>
        Curate the browser collection{' '}
        <span>
          · {count}
          {dirty ? ' · Unsaved' : ''}
        </span>
      </summary>
      <div className="wf-stack">
        <div>
          <p>
            Aim for 25 distinct projects people can try in a browser. Check each one on mobile and desktop.
            Shorter lists are welcome.
          </p>
          {saved.length > 0 && (
            <a className="wf-link" href="/collection/try" target="_blank" rel="noopener">
              View public collection <ArrowUpRight size={16} />
            </a>
          )}
        </div>
        {snapshot.readOnly && <p>Collection editing is paused while the site is read-only.</p>}
        {stale && (
          <p role="alert">The published list changed. Discard your draft to load the latest version.</p>
        )}
        <div className="wf-stack tight">
          <label className="wf-field">
            <span>Add a project</span>
            <input
              type="search"
              placeholder="Search by title, maker, topic or URL"
              value={search}
              ref={input}
              disabled={locked || ids.length >= limit}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          {ids.length >= limit ? (
            <p className="wf-fine">All 25 places are filled. Remove a project to add another.</p>
          ) : query && !matches.length ? (
            <p role="status">No more matching projects. Try a different search.</p>
          ) : (
            query && (
              <ul aria-label="Projects to add">
                {matches.slice(0, 5).map((p) => (
                  <li key={p.id}>
                    <Identity project={p} />
                    <button
                      type="button"
                      disabled={locked}
                      className="wf-link"
                      onClick={() => add(p)}
                      aria-label={'Add ' + p.title}
                    >
                      <Plus size={16} />
                      Add
                    </button>
                  </li>
                ))}
              </ul>
            )
          )}
        </div>
        <div className="wf-actions">
          {confirm ? (
            <>
              <p>The collection will leave the site. Each project will keep its own page.</p>
              <button type="button" className="wf-primary danger" disabled={locked} onClick={save}>
                Confirm removal
              </button>
              <button type="button" className="wf-link" disabled={busy} onClick={() => setConfirm(false)}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className={'wf-primary' + (!ids.length && dirty ? ' danger' : '')}
                disabled={!dirty || locked}
                onClick={save}
              >
                {busy ? 'Saving…' : !saved.length && !ids.length ? 'Publish collection' : title}
              </button>
              {dirty && (
                <button
                  type="button"
                  className="wf-link"
                  disabled={busy}
                  onClick={() => change(saved, 'Draft discarded.')}
                >
                  Discard changes
                </button>
              )}
              {!!ids.length && (
                <button
                  type="button"
                  className="wf-link"
                  disabled={locked}
                  onClick={() => change([], 'List cleared. Changes are unsaved.')}
                >
                  Clear list
                </button>
              )}
            </>
          )}
        </div>
        <BusyError error={error} />
        <div className="wf-stack tight">
          <strong>Display order · {count}</strong>
          <span className="sr" role="status">
            {message}
          </span>
          <ol ref={list} aria-label="Collection display order" tabIndex={ids.length ? 0 : undefined}>
            {ids.map((id, i) => {
              const p = projects.get(id)
              return (
                p && (
                  <li key={id}>
                    <span className="wf-fine" aria-hidden>
                      {i + 1}
                    </span>
                    <Identity project={p} />
                    <div>
                      <button
                        type="button"
                        onClick={() => edit(p, i, -1)}
                        disabled={locked || i === 0}
                        aria-label={'Move ' + p.title + ' up'}
                      >
                        <ArrowUp size={18} />
                      </button>
                      <button
                        type="button"
                        onClick={() => edit(p, i, 1)}
                        disabled={locked || i === ids.length - 1}
                        aria-label={'Move ' + p.title + ' down'}
                      >
                        <ArrowDown size={18} />
                      </button>
                      <button
                        type="button"
                        className="wf-link"
                        onClick={() => edit(p, i, 0)}
                        disabled={locked}
                        aria-label={'Remove ' + p.title}
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                )
              )
            })}
          </ol>
        </div>
      </div>
    </details>
  )
}
