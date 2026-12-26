import type { Project, Snapshot } from '@/lib/jam'
import communityBaseline from './community-baseline.json'
import { fetchCommunity } from './github-community'
import { githubRoot, sameUrl } from '@/lib/url'
import { repository } from './discovery'
import baseline from './github-baseline.json'
import launch from './github-launch.json'
import { DAY } from './model'
import type { Store } from './store'

type Reading = { repo: string; created: number; checked: number; stars: number; recent?: number | null }
const HOUR = DAY / 24
const hour = (ms: number) => Math.floor(ms / HOUR)
const day = (ms: number) => Math.floor(ms / DAY)

// Only public listings and the GitHub repository matching their reviewed license.
// A directory such as arcade/tree/main/too-close uses the whole repository's stats.
export function repoName(p: Project) {
  if (p.unavailable || p.archived || p.frozen || p.demo) return ''
  const source = repository(p)
  return source ? githubRoot(source.url).slice('https://github.com/'.length).toLowerCase() : ''
}

const initial: Reading[] = [baseline, launch].flatMap(batch => batch.repositories.map(({ repo, createdAt, stars }) => ({
  repo,
  created: Date.parse(createdAt),
  checked: Date.parse(batch.checkedAt),
  stars,
})))

export function projectStats(history: Reading[], now: number): Project['githubStats'] {
  const latest = history.filter((r) => r.checked <= now).sort((a, b) => b.checked - a.checked)[0]
  if (!latest) return
  const { created, stars, checked } = latest
  const stats: NonNullable<Project['githubStats']> = { created, stars, checked }
  if (now - checked >= 2 * DAY) return stats

  // Match UTC hours one week apart. A missed check or a new repository at an old
  // URL must never turn a partial observation into a week of growth.
  const ago = (days: number) =>
    created > checked - days * DAY
      ? 0
      : history.find((r) => r.created === created && hour(r.checked) === hour(checked) - days * 24)?.stars
  const prior = ago(7)
  if (prior === undefined) {
    if (latest.recent != null) {
      stats.week = latest.recent
      stats.estimated = true
    }
    return stats
  }
  stats.week = stars - prior
  const previous = ago(14)
  if (previous !== undefined && created <= checked - 14 * DAY) stats.previousWeek = prior - previous
  return stats
}

type Community = NonNullable<Project['community']>
const seedCommunity = new Map<string, Community>(Object.entries(communityBaseline))
export async function withGithubStats(
  store: Store,
  view: Snapshot,
  blocked: string[] = []
): Promise<Snapshot> {
  if (store.env.JAM_OPEN !== '1') return view
  const history = new Map<string, Reading[]>()
  const add = (row: Reading) => {
    const readings = history.get(row.repo) ?? []
    readings.push(row)
    history.set(row.repo, readings)
  }
  const activity = new Map<string, { created: number; data: Community }>()
  if (view.live) {
    try {
      const { results } = await store.db
        .prepare(
          `WITH latest AS (
            SELECT repo, CAST(MAX(checked)/3600000 AS INTEGER) AS slot FROM jam_github_stars
            WHERE scope=?1 AND day>=?2 GROUP BY repo
          )
          SELECT h.repo,h.created,h.checked,h.stars,h.recent FROM latest l
          JOIN jam_github_hourly h ON h.scope=?1 AND h.repo=l.repo
            AND h.hour IN (l.slot,l.slot-168,l.slot-336,(
              SELECT MIN(r.hour) FROM jam_github_hourly r
              WHERE r.scope=?1 AND r.repo=l.repo AND r.hour>l.slot-168
            ))
          UNION ALL
          SELECT repo,created,checked,stars,NULL FROM jam_github_stars
          WHERE scope=?1 AND day>=?2`
        )
        .bind(store.scope, day(store.now) - 16)
        .all<Reading>()
      results.forEach(add)
      const rows = await store.db
        .prepare('SELECT repo,created,data FROM jam_community WHERE scope=?')
        .bind(store.scope)
        .all<{ repo: string; created: number; data: string }>()
      for (const row of rows.results)
        activity.set(row.repo, { created: row.created, data: JSON.parse(row.data) })
    } catch {
      // An optional stats read must not take down the directory or a successful write.
      console.warn('GitHub activity history unavailable')
    }
  }
  initial.forEach(add)
  for (const p of view.projects) {
    const repo = repoName(p)
    const rows = history.get(repo)
    if (rows) {
      const stats = projectStats(rows, store.now)
      if (stats && stats.week === undefined && store.now - stats.checked < 2 * DAY) {
        // During startup, use only a real, shorter observation and name its start date.
        const first = rows.filter(r => r.created === stats.created && r.checked > stats.checked - 7 * DAY &&
          r.checked <= stats.checked - HOUR).sort((a, b) => a.checked - b.checked)[0]
        if (first) {
          stats.since = first.checked
          stats.week = stats.stars - first.stars
        }
      }
      p.githubStats = stats
    }
    const current = activity.get(repo)
    const info = current
      ? current.created === p.githubStats?.created
        ? current.data
        : undefined
      : seedCommunity.get(repo)
    if (!info || info.checked > store.now) continue
    const root = 'https://github.com/' + repo
    const allowed = (url: string) => !blocked.some((b) => sameUrl(b, url))
    const fresh = store.now - info.checked < 2 * DAY
    p.community = {
      ...info,
      issues: fresh ? info.issues?.filter((i) => allowed(root + '/issues/' + i.number)) : [],
      docs: info.docs?.filter(
        (name) => allowed(root + '/blob/HEAD/' + name) && allowed(root + '/blob/main/' + name)
      ),
      commit: info.commit && allowed(root + '/commit/' + info.commit.sha) ? info.commit : undefined,
    }
    if (info.unavailableIssue)
      p.sources = p.sources.filter(
        (s) => s.role !== 'Contribution guide' || !sameUrl(s.url, root + '/issues/' + info.unavailableIssue)
      )
  }
  return view
}

function githubHeaders(store: Store) {
  const { JAM_GITHUB_CLIENT_ID: id, JAM_GITHUB_CLIENT_SECRET: secret } = store.env
  const headers = new Headers({ Accept: 'application/vnd.github+json', 'User-Agent': 'CommonJam' })
  // GitHub supports app authentication for public metadata. Never use a member's token.
  if (id && secret) headers.set('Authorization', 'Basic ' + btoa(id + ':' + secret))
  return headers
}

async function readRepository(repo: string, store: Store, headers: Headers) {
  const res = await fetch('https://api.github.com/repos/' + repo, {
    headers,
    redirect: 'manual',
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) {
    await res.body?.cancel()
    return
  }
  const data = await res.json<{
    full_name: string
    private: boolean
    created_at: string
    stargazers_count: number
  }>()
  const created = Date.parse(data.created_at)
  const stars = data.stargazers_count
  if (
    data.private !== false ||
    data.full_name.toLowerCase() !== repo ||
    !Number.isFinite(created) ||
    created > store.now ||
    !Number.isSafeInteger(stars) ||
    stars < 0
  )
    return
  return { repo, created, stars, checked: store.now }
}

// GitHub only lists current stargazers. Keep a count, never their identities.
// Reject missing pages and changes in the total while paging.
async function recentStars(row: Reading, headers: Headers) {
  let recent = 0
  const accept = new Headers(headers)
  accept.set('Accept', 'application/vnd.github.star+json')
  for (let offset = 0; offset < row.stars; offset += 100) {
    const page = offset / 100 + 1
    const response = await fetch(
      'https://api.github.com/repos/' + row.repo + '/stargazers?per_page=100&page=' + page,
      { headers: accept, redirect: 'manual', signal: AbortSignal.timeout(8000) }
    )
    if (!response.ok) {
      await response.body?.cancel()
      return null
    }
    const entries = await response.json<{ starred_at: string }[]>()
    if (!Array.isArray(entries) || entries.length !== Math.min(100, row.stars - offset)) return null
    for (const entry of entries) {
      const at = Date.parse(entry.starred_at)
      if (!Number.isFinite(at) || at < row.created || at > row.checked) return null
      if (at > row.checked - 7 * DAY) recent++
    }
  }
  return recent
}

export async function refreshGithubStats(store: Store, projects: Project[]) {
  if (store.scope !== 'live' || store.readOnly || store.env.JAM_OPEN !== '1') return
  const { db, scope, now } = store
  const slot = hour(now)
  const headers = githubHeaders(store)
  const sources = new Map(projects.map((p) => [repoName(p), p]))
  const repos = [...sources.keys()].filter(Boolean).sort()
  const { results } = await db.prepare(
    'SELECT repo FROM jam_github_hourly WHERE scope=? AND hour=?'
  ).bind(scope, slot).all<{ repo: string }>()
  const done = new Set(results.map(r => r.repo))
  // Rotate failures behind unchecked projects. 30 passes per hour, five repos per pass.
  const offset = Math.floor((now % HOUR) / 120000) * 5 % (repos.length || 1)
  const pending = [...repos.slice(offset), ...repos.slice(0, offset)].filter(repo => !done.has(repo)).slice(0, 5)
  if (!pending.length) return
  const prior = await db.prepare(
    'SELECT repo,created FROM jam_github_hourly WHERE scope=? AND hour=?'
  ).bind(scope, slot - 168).all<{ repo: string; created: number }>()
  const history = new Map(prior.results.map(r => [r.repo, r.created]))
  const activity = await db.prepare(
    "SELECT repo,created FROM jam_community WHERE scope=? AND json_extract(data,'$.checked')>?"
  ).bind(scope, now - 4 * HOUR).all<{ repo: string; created: number }>()
  const fresh = new Map(activity.results.map(r => [r.repo, r.created]))
  const writes: D1PreparedStatement[] = []
  // Five metadata reads, up to 25 community reads and ten backfill pages.
  let pages = 10
  const failures: string[] = []
  for (const repo of pending) {
    const row = await readRepository(repo, store, headers).catch(() => undefined)
    if (!row) {
      failures.push(repo + ':stars')
      continue
    }
    const needed = Math.ceil(row.stars / 100)
    let recent: number | null = null
    if (history.get(repo) !== row.created && row.created <= now - 7 * DAY && needed <= pages) {
      pages -= needed
      recent = await recentStars(row, headers).catch(() => null)
      if (recent === null) console.warn({ event: 'github-backfill-unavailable', repo })
    }
    if (fresh.get(repo) !== row.created) {
      const guide = sources.get(repo)?.sources.find(s => s.role === 'Contribution guide')
      const issue = guide?.url.match(/^https:\/\/github\.com\/([\w-]+\/[\w.-]+)\/issues\/(\d+)$/i)
      const featured = issue?.[1].toLowerCase() === repo ? Number(issue[2]) : undefined
      const community = await fetchCommunity(repo, now, headers, featured).catch(() => undefined)
      if (community) {
        writes.push(db.prepare(
          'INSERT OR REPLACE INTO jam_community(scope,repo,created,data) VALUES(?,?,?,?)'
        ).bind(scope, repo, row.created, JSON.stringify(community)))
      } else failures.push(repo + ':community')
    }
    writes.push(
      db.prepare('INSERT OR REPLACE INTO jam_github_hourly(scope,hour,repo,created,stars,checked,recent) VALUES(?,?,?,?,?,?,?)')
        .bind(scope, slot, repo, row.created, row.stars, now, recent),
      db.prepare(`INSERT INTO jam_github_stars(scope,day,repo,created,stars,checked) VALUES(?,?,?,?,?,?)
        ON CONFLICT(scope,day,repo) DO UPDATE SET created=excluded.created, stars=excluded.stars,
        checked=excluded.checked WHERE excluded.checked>jam_github_stars.checked`)
        .bind(scope, day(now), repo, row.created, row.stars, now)
    )
  }
  writes.push(db.prepare('DELETE FROM jam_github_stars WHERE scope=? AND day<?').bind(scope, day(now) - 16))
  writes.push(db.prepare('DELETE FROM jam_github_hourly WHERE scope=? AND hour<?').bind(scope, slot - 384))
  await db.batch(writes)
  if (failures.length) console.error({ event: 'github-refresh', failures, attempted: pending.length })
}
