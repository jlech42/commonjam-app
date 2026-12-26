import type { Idea, Member, Project, Receipt, Snapshot, Verb } from '@/lib/jam'
import { check, identifier } from './checks'

export const DAY = 86_400_000
export type Actor = { handle: string; staff: boolean }
export type Activity = {
  by: string
  project: string
  kind: 'vote' | 'follow' | 'save'
  at: number
  held?: boolean
}
export interface State {
  december2026?: boolean
  githubPicks?: boolean | number
  helpRequests?: boolean | number
  commonJamListed?: boolean
  projects: Project[]
  collection?: string[]
  receipts: Receipt[]
  activity: Activity[]
  // Kept apart from public projects. Bind each suggestion to its original
  // recipient so a later ownership change can never transfer an inbox.
  ideas?: (Idea & { project: string; to: string })[]
  redirects: Record<string, string>
  blocked: string[]
  audit: { by: string; at: number; id: string; action: string; reason: string }[]
  outcomes: { project: string; invitation: string; at: number; result: string }[]
}

export function initial(projects: Project[], local: boolean, now: number): State {
  const activity: Activity[] = []
  if (local) {
    for (const project of ['cloud', 'beetle']) activity.push({ by: 'jules', project, kind: 'save', at: now })
    activity.push({ by: 'jules', project: 'penn', kind: 'follow', at: now })
  }
  return {
    projects,
    collection: sampleCollection(projects),
    activity,
    receipts: [],
    redirects: {},
    blocked: [],
    audit: [],
    outcomes: [],
  }
}

// This also initializes older demo databases on read. An explicit empty
// collection is a reviewer decision and must stay empty.
function sampleCollection(projects: Project[]) {
  return projects
    .filter((p) => p.demo)
    .slice(0, 25)
    .map((p) => p.id)
}

// Merge as a projection, never copy or destroy underlying records. Every
// operation reads the union. Removing an edge restores both original IDs.
export function canonical(s: State, id: string): string {
  let current = identifier(id)
  while (Object.hasOwn(s.redirects, current)) current = s.redirects[current]
  return current
}

export function getProject(s: State, id: string): Project {
  const key = canonical(s, id)
  const p = s.projects.find((p) => p.id === key)
  check(p, 'This project is no longer here.', 404)
  return p
}

export function group(s: State, id: string): Project[] {
  const root = getProject(s, id)
  return [root, ...s.projects.filter((p) => p.id !== root.id && canonical(s, p.id) === root.id)]
}

export function conflicts(parts: Project[]) {
  const owners = new Set(parts.flatMap((p) => (p.owner ? [p.owner] : [])))
  const licenses = new Set(parts.flatMap((p) => (p.license ? [p.license.name] : [])))
  const invitations = parts.flatMap((p) =>
    p.invitations.filter((i) => !i.closed && i.added + 30 * DAY > Date.now())
  )
  return { owner: owners.size > 1, license: licenses.size > 1, invitation: invitations.length > 1 }
}

export function self(parts: Project[], by: string) {
  return parts.some((p) => p.finder === by || p.owner === by)
}

const fallbackVerbs: Record<string, Verb> = {
  Demo: 'Try it',
  Video: 'Watch',
  Repository: 'View code',
  Article: 'Read',
  'Project site': 'Visit',
}

// Shared by reads and writes. A maker credit on its own grants no inbox.
export function ideaRecipient(parts: Project[], blocked: Set<string>, clash = conflicts(parts)) {
  if (clash.owner || clash.license || clash.invitation ||
    parts.some((p) => p.frozen || p.unavailable || blocked.has(p.url))) return
  return parts.find((p) => p.owner)?.owner
}

function visible(parts: Project[], blocked: Set<string>, now: number): Project {
  const primary = parts[0]
  const conflict = conflicts(parts)
  const frozen = parts.some((p) => p.frozen) || conflict.owner || conflict.invitation
  const links = parts.flatMap((p) => p.sources)
  const allowed = (url: string) => !blocked.has(url)
  const sources = links.filter((l) => allowed(l.url)).sort((a, b) => a.added - b.added)
  const fallback = sources.find((l) => Object.hasOwn(fallbackVerbs, l.role))
  const original = allowed(primary.url)
  const unavailable = parts.some((p) => p.unavailable) || (!original && !fallback)
  const license = conflict.license ? undefined : parts.find((p) => p.license)?.license
  const updates = parts
    .flatMap((p) => p.updates)
    .filter((u) => allowed(u.url))
    .sort((a, b) => b.added - a.added)
  const invitations = parts
    .flatMap((p) => p.invitations)
    .filter((i) => allowed(i.url))
    .sort((a, b) => b.added - a.added)
  const comments = parts
    .flatMap((p) => p.comments)
    .sort((a, b) => a.added - b.added)
    .map((c) => (c.removed ? { ...c, body: '' } : c))
  // Demo counts describe a sample population separate from active accounts.
  // Real listings always start at zero. Their votes are counted below.
  return {
    ...primary,
    ideas: undefined,
    openToIdeas: !!primary.openToIdeas && !!ideaRecipient(parts, blocked, conflict),
    unavailable,
    frozen,
    comments,
    owner: frozen ? undefined : parts.find((p) => p.owner)?.owner,
    sources: unavailable ? [] : sources,
    url: unavailable ? '' : original ? primary.url : fallback!.url,
    verb: original ? primary.verb : (fallbackVerbs[fallback?.role ?? ''] ?? 'Visit'),
    cover: original && !unavailable ? primary.cover : undefined,
    demo: original && !unavailable ? primary.demo : undefined,
    availability: unavailable ? 'Unavailable' : original ? primary.availability : 'Alternative destination',
    license: license && !unavailable && allowed(license.url) ? license : undefined,
    code: conflict.license ? 'License unclear' : primary.code,
    updates: unavailable ? [] : updates,
    invitations: frozen || unavailable ? [] : invitations,
    votes: parts.reduce((n, p) => n + p.votes, 0),
    votesDay: parts.reduce((n, p) => n + (p.listed + DAY > now ? p.votesDay : 0), 0),
    votesWeek: parts.reduce((n, p) => n + (p.listed + 7 * DAY > now ? p.votesWeek : 0), 0),
  }
}

export function snapshot(s: State, actor: Actor | null, demo: boolean, now: number): Snapshot {
  const member: Member | null = actor && { ...actor, saved: [], followed: [], voted: [] }
  const index = new Map<string, Project[]>()
  for (const p of s.projects) if (!Object.hasOwn(s.redirects, p.id)) index.set(p.id, [p])
  for (const p of s.projects) if (!index.has(p.id)) index.get(canonical(s, p.id))!.push(p)
  const blocked = new Set(s.blocked)
  const projects = [...index.values()].map((parts) => visible(parts, blocked, now))
  const byId = new Map(projects.map((p) => [p.id, p]))
  if (actor && s.ideas?.length) {
    const recipients = new Map([...index].map(([id, parts]) => [id, ideaRecipient(parts, blocked)]))
    for (const { project, to, ...idea } of s.ideas) {
      if (actor.handle !== to && actor.handle !== idea.by) continue
      const id = canonical(s, project)
      const p = byId.get(id)
      if (!p || recipients.get(id) !== to) continue
      p.ideas ??= []
      p.ideas.push(idea)
    }
  }
  const counted = new Set<string>()
  for (const a of s.activity) {
    const id = canonical(s, a.project)
    const p = byId.get(id)
    if (!p || a.held) continue
    if (a.kind === 'vote') {
      const key = id + ':' + a.by
      if (counted.has(key) || self(index.get(id)!, a.by)) continue
      // Activity is append-only except when removing an active intent, so
      // the first matching vote is always the earliest still-active vote.
      counted.add(key)
      p.votes++
      if (a.at + DAY > now) p.votesDay++
      if (a.at + 7 * DAY > now) p.votesWeek++
    }
    if (member?.handle === a.by) {
      const list = a.kind === 'vote' ? member.voted : a.kind === 'save' ? member.saved : member.followed
      if (!list.includes(id)) list.push(id)
    }
  }
  const priority = (r: Receipt) =>
    r.data.kind === 'report' && ['Harmful link', 'Impersonation'].includes(r.data.category) ? 0 : 1
  const receipts = actor
    ? s.receipts
        .filter((r) => actor.staff || r.by === actor.handle)
        .sort((a, b) => (actor.staff ? priority(a) - priority(b) || a.at - b.at : b.at - a.at))
    : []
  // Shared links can point to any earlier ID in a chain of merges.
  const redirects = Object.fromEntries(Object.keys(s.redirects).map((id) => [id, canonical(s, id)]))
  // Resolve ordered picks only for display. Undoing a merge or a quarantine
  // brings each original project back in its original position.
  const selected = s.collection ?? (demo ? sampleCollection(s.projects) : [])
  const collection = [...new Set(selected.map((id) => canonical(s, id)))].filter((id) => {
    const p = byId.get(id)
    return p && !p.unavailable
  })
  return { projects, member, receipts, redirects, demo, collection }
}
