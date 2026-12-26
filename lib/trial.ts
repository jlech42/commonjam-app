import type { Action, Project, Snapshot } from './jam'
import { apply } from './server/actions'
import { initial, snapshot, type Actor, type State } from './server/model'

// A trial role is a local view over a private copy, never an authenticated
// session. No mutation, account detail or reviewer permission crosses the network.
const roles: Record<string, Actor> = {
  reader: { handle: 'jules', staff: false },
  maker: { handle: 'northlamp', staff: false },
  reviewer: { handle: 'editor', staff: true },
}
// Keep the fictional walkthrough's saved state separate from real finds.
const key = 'commonjam:trial:editorial:v1'
type Trial = { s: State; actor: Actor | null }

// Every catalogue listing is credited to this finder. The handle is not a trial
// role, so a project submitted inside the trial never carries it.
const curator = 'CommonJam'

// Listing copy belongs to the catalogue. Discussion, sources, ownership and
// moderation added in this browser belong to the visitor.
function refresh(old: Project, latest: Project, keepMaker: boolean): Project {
  const added = old.sources.filter((source) => source.by)
  return {
    ...structuredClone(latest),
    maker: keepMaker ? old.maker : latest.maker,
    sources: [...structuredClone(latest.sources), ...added],
    license: latest.license ?? old.license,
    code: latest.code ?? old.code,
    comments: old.comments,
    updates: old.updates,
    invitations: old.invitations,
    owner: old.owner,
    frozen: old.frozen,
    unavailable: latest.unavailable || old.unavailable,
  }
}

function sync(s: State, base: Snapshot) {
  const latest = new Map(base.projects.map((p) => [p.id, p]))
  const corrected = new Set(
    s.receipts
      .filter((r) => r.status === 'approved' && r.data.kind === 'correction')
      .map((r) => r.destination)
  )
  const withdrawn = new Set(
    s.projects.filter((p) => p.finder === curator && !latest.has(p.id)).map((p) => p.id)
  )
  s.projects = s.projects
    .filter((p) => !withdrawn.has(p.id))
    .map((p) => {
      const current = latest.get(p.id)
      return current ? refresh(p, current, corrected.has(p.id)) : p
    })
  const existing = new Set(s.projects.map((p) => p.id))
  for (const p of base.projects) if (!existing.has(p.id)) s.projects.push(structuredClone(p))
  // A merge pointing at a withdrawn listing would leave its other half unreachable.
  for (const [from, to] of Object.entries(s.redirects))
    if (withdrawn.has(from) || withdrawn.has(to)) delete s.redirects[from]
  s.activity = s.activity.filter((a) => !withdrawn.has(a.project))
  if (s.audit.some((entry) => entry.action === 'curate'))
    s.collection = s.collection?.filter((id) => !withdrawn.has(id))
  else s.collection = base.collection?.slice()
}

export function tryAction(base: Snapshot, action?: Action): Snapshot {
  if (!base.trial || !base.demo) throw new Error('This preview is unavailable.')
  const now = Date.now()
  let raw: string | null = null
  try {
    raw = localStorage.getItem(key)
  } catch {
    /* Browsing still works without storage. */
  }
  if (!raw && !action) return base
  const state: Trial = raw
    ? JSON.parse(raw)
    : {
        s: {
          ...initial(structuredClone(base.projects), false, now),
          collection: base.collection?.slice(),
        },
        actor: null,
      }
  // A returning visitor's copy can predate new, corrected or withdrawn listings.
  // Keep their activity and any collection they curated themselves.
  if (raw) sync(state.s, base)
  let message: string | undefined
  if (action) {
    if (action.type === 'demo') state.actor = roles[action.as]
    else if (action.type === 'logout') state.actor = null
    else message = apply({ ...state, demo: true, now }, action).message
    try {
      localStorage.setItem(key, JSON.stringify(state))
    } catch {
      throw new Error('Enable storage for this site to try a demo role.')
    }
  }
  return { ...snapshot(state.s, state.actor, true, now), trial: true, message }
}
