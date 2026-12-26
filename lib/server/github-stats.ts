import type { Project, Snapshot } from '@/lib/jam'
import communityBaseline from './community-baseline.json'
import { fetchCommunity } from './github-community'
import { githubRoot, sameUrl } from '@/lib/url'
import { repository } from './discovery'
import baseline from './github-baseline.json'
import { DAY } from './model'
import type { Store } from './store'

type Reading = { repo: string; created: number; checked: number; stars: number }
const day = (ms: number) => Math.floor(ms / DAY)

// Only public listings and the GitHub repository matching their reviewed license.
// A directory such as arcade/tree/main/too-close uses the whole repository's stats.
export function repoName(p: Project) {
  if (p.unavailable || p.archived || p.frozen || p.demo) return ''
  const source = repository(p)
  return source ? githubRoot(source.url).slice('https://github.com/'.length).toLowerCase() : ''
}

const initial: Reading[] = baseline.repositories.map(({ repo, createdAt, stars }) => ({
  repo,
  created: Date.parse(createdAt),
  checked: Date.parse(baseline.checkedAt),
  stars,
}))

export function projectStats(history: Reading[], now: number): Project['githubStats'] {
  const latest = history.filter((r) => r.checked <= now).sort((a, b) => b.checked - a.checked)[0]
  if (!latest) return
  const { created, stars, checked } = latest
  const stats: NonNullable<Project['githubStats']> = { created, stars, checked }
  if (now - checked >= 2 * DAY) return stats

  // Equal UTC dates one week apart. A missed day or a new repository at an old
  // URL must never turn a partial observation into a week of growth.
  const ago = (days: number) =>
    created > checked - days * DAY
      ? 0
      : history.find((r) => r.created === created && day(r.checked) === day(checked) - days)?.stars
  const prior = ago(7)
  if (prior === undefined) return stats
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
          'SELECT repo,created,checked,stars FROM jam_github_stars WHERE scope=? AND day>=? ORDER BY day DESC'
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
    if (rows) p.githubStats = projectStats(rows, store.now)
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

async function readRepository(repo: string, store: Store, featured?: number) {
  const { JAM_GITHUB_CLIENT_ID: id, JAM_GITHUB_CLIENT_SECRET: secret } = store.env
  const headers = new Headers({ Accept: 'application/vnd.github+json', 'User-Agent': 'CommonJam' })
  // GitHub supports app authentication for public metadata. Never use a member's token.
  if (id && secret) headers.set('Authorization', 'Basic ' + btoa(id + ':' + secret))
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
  const community = await fetchCommunity(repo, store.now, headers, featured).catch(() => undefined)
  return { repo, created, stars, checked: store.now, community }
}

// Each hourly run takes one small batch. Successes are skipped for the rest of
// the UTC day. Rotate the starting point so unreachable repositories can't block others.
export async function refreshGithubStats(store: Store, projects: Project[]) {
  if (store.scope !== 'live' || store.readOnly || store.env.JAM_OPEN !== '1') return
  const { db, scope, now } = store
  const today = day(now)
  const { results } = await db
    .prepare('SELECT repo FROM jam_github_stars WHERE scope=? AND day=?')
    .bind(scope, today)
    .all<{ repo: string }>()
  const done = new Set(results.map((r) => r.repo))
  const sources = new Map(projects.map((p) => [repoName(p), p]))
  const repos = [...sources.keys()].filter(Boolean).sort()
  // At most six public GitHub requests per project, plus D1.
  const batchSize = 5
  const offset = (new Date(now).getUTCHours() * batchSize) % (repos.length || 1)
  const pending = [...repos.slice(offset), ...repos.slice(0, offset)]
    .filter((repo) => !done.has(repo))
    .slice(0, batchSize)
  if (!pending.length) return
  const writes: D1PreparedStatement[] = []
  let refreshed = 0
  for (const repo of pending) {
    const guide = sources.get(repo)?.sources.find((s) => s.role === 'Contribution guide')
    const issue = guide?.url.match(/^https:\/\/github\.com\/([\w-]+\/[\w.-]+)\/issues\/(\d+)$/i)
    const featured = issue?.[1].toLowerCase() === repo ? Number(issue[2]) : undefined
    const row = await readRepository(repo, store, featured).catch(() => undefined)
    if (!row) continue
    refreshed++
    if (row.community)
      writes.push(
        db
          .prepare('INSERT OR REPLACE INTO jam_community(scope,repo,created,data) VALUES(?,?,?,?)')
          .bind(scope, repo, row.created, JSON.stringify(row.community))
      )
    writes.push(
      db
        .prepare(
          'INSERT OR IGNORE INTO jam_github_stars(scope,day,repo,created,stars,checked) VALUES(?,?,?,?,?,?)'
        )
        .bind(scope, today, row.repo, row.created, row.stars, row.checked)
    )
  }
  writes.push(db.prepare('DELETE FROM jam_github_stars WHERE scope=? AND day<?').bind(scope, today - 16))
  await db.batch(writes)
  if (refreshed !== pending.length)
    console.warn({ event: 'github-refresh', refreshed, attempted: pending.length })
}
