import { contribution, activeInvite, needsNoCode, type Project, type Snapshot } from './jam'
import { projectMatcher } from './explore'
import { extras } from '@/lib/features'
import { jobs, rank } from './how-to-help'
export const sorts = ['Discover', 'Trending', 'Newest', 'Popular', 'New', 'Top', 'Following', 'Saved'] as const
export type Sort = (typeof sorts)[number]
export type Filter = {
  sort: Sort
  view: 'grid' | 'list'
  topic: string
  open: boolean
  help: boolean
  noCode: boolean
  window: string
  q: string
  count: number
}
export const week = 604800000
const day = week / 7
export function age(time: number, now: number) {
  const d = (now - time) / 1000
  return d < 60
    ? 'now'
    : d < 3600
      ? Math.floor(d / 60) + 'm'
      : d < 86400
        ? Math.floor(d / 3600) + 'h'
        : d < (week * 4) / 1000
          ? Math.floor(d / 86400) + 'd'
          : shortDate(time)
}
export function shortDate(ms: number, year = false) {
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(year ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  })
}
export function domain(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}
export const countComments = (p: Project) => p.comments.filter((c) => !c.removed).length
export function latest(p: Project, now: number) {
  const r = activeInvite(p, now),
    u = p.updates[0]
  if (r && r.added > (u?.added || 0))
    return { at: r.added, body: r.title, by: p.owner || p.maker, request: r.id }
  if (u) return { at: u.added, body: u.body, by: u.by }
  return { at: p.listed, body: 'Added to CommonJam', by: p.finder }
}
export function parseFilter(q: URLSearchParams): Filter {
  const sort = sorts.find((s) => (extras || ['Popular', 'Trending', 'Newest'].includes(s)) &&
    s.toLowerCase() === q.get('sort')) || 'Discover'
  return {
    sort,
    view: q.get('view') === 'list' ? 'list' : 'grid',
    topic: q.get('topic') || '',
    open: q.has('open'),
    help: q.has('help'),
    noCode: q.has('nocode'),
    window: q.get('period') || 'week',
    q: q.get('q') || '',
    count: Math.max(20, Number(q.get('n')) || 20),
  }
}
export function filterPath(f: Filter) {
  const q = new URLSearchParams()
  if (f.sort !== 'Discover') q.set('sort', f.sort.toLowerCase())
  if (f.view === 'list') q.set('view', 'list')
  if (f.topic) q.set('topic', f.topic)
  if (f.open) q.set('open', '1')
  if (f.help) q.set('help', '1')
  if (f.noCode) q.set('nocode', '1')
  if (f.q) q.set('q', f.q)
  if (f.sort === 'Top' && f.window !== 'week') q.set('period', f.window)
  if (f.count > 20) q.set('n', String(f.count))
  return q.size ? '/?' + q : '/'
}
export function score(p: Project, window: string) {
  return window === 'day' ? p.votesDay : window === 'all' ? p.votes : p.votesWeek
}
export function select(snapshot: Snapshot, f: Filter, now: number) {
  const { projects, member } = snapshot
  const matches = projectMatcher(f.q, now)
  const result = projects.filter((p) => {
    if (f.sort === 'Saved') {
      if (!member?.saved.includes(p.id)) return false
    } else if (f.sort === 'Following') {
      if (!member?.followed.includes(p.id)) return false
    } else if (p.unavailable || p.archived) return false
    if (f.sort === 'Trending' && (p.githubStats?.week ?? 0) <= 0) return false
    if (f.topic && p.topic !== f.topic) return false
    if (f.open && !p.license) return false
    if (f.help && (p.archived || p.unavailable || p.frozen || !(contribution(p, now) || jobs(p).length || (extras && p.openToIdeas)))) return false
    if (f.noCode && !needsNoCode(p, now)) return false
    return matches(p)
  })
  const rating = (p: Project) => {
    switch (f.sort) {
      case 'Trending':
        return p.githubStats?.week ?? 0
      case 'Newest':
        return p.githubStats?.created ?? 0
      case 'Popular':
        return p.githubStats?.stars ?? -1
      case 'Top':
        return score(p, f.window)
      case 'Following':
        return latest(p, now).at
      case 'Saved':
        return member!.saved.indexOf(p.id)
      case 'New':
        return p.listed
      default:
        // Lead with what makers asked for, then the most starred.
        return (f.help ? rank(p, now) * 1e9 : 0) + (p.githubStats?.stars ?? 0)
    }
  }
  return result.sort((a, b) => {
    // Keep the hosted examples below independent work, except in personal lists.
    if (snapshot.trial && f.sort !== 'Saved' && f.sort !== 'Following' && !!a.demo !== !!b.demo)
      return a.demo ? 1 : -1
    return rating(b) - rating(a) || b.listed - a.listed || a.id.localeCompare(b.id)
  })
}
export const DAY = day
