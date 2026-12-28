import { batchWrite, cached, editable, publish, query, reportUsage } from './directory-cache'
import { applyChecks, observations, refreshSources } from './source-checks'
import { readLeads, refreshLeads, writeScan } from './job-review'
import type { Candidate } from './leads'
import { recipeVersion } from '../how-to-help'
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

type SnapshotRow = { repo: string; createdAt: string; stars: number; checkedAt?: string }
const initial: Reading[] = [baseline, launch].flatMap(batch =>
  batch.repositories.map((row: SnapshotRow) => ({
    repo: row.repo,
    created: Date.parse(row.createdAt),
    checked: Date.parse(row.checkedAt ?? batch.checkedAt),
    stars: row.stars,
  }))
)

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
type Activity = { repo: string; created: number; data: Community }
type Summary = { repo: string; stats: NonNullable<Project['githubStats']> }
const seedCommunity = new Map<string, Community>(Object.entries(communityBaseline))

function byRepo(rows: Reading[]) {
  const history = new Map<string, Reading[]>()
  for (const row of rows) {
    const group = history.get(row.repo) ?? []
    group.push(row)
    history.set(row.repo, group)
  }
  return history
}
const seeds = byRepo(initial)

function summarize(rows: Reading[], now: number) {
  const stats = projectStats(rows, now)
  if (stats && stats.week === undefined && now - stats.checked < 2 * DAY) {
    // During startup, use only a real, shorter observation and name its start date.
    const first = rows.filter(r => r.created === stats.created && r.checked > stats.checked - 7 * DAY &&
      r.checked <= stats.checked - HOUR).sort((a, b) => a.checked - b.checked)[0]
    if (first) {
      stats.since = first.checked
      stats.week = stats.stars - first.stars
    }
  }
  return stats
}

function writeSummary(store: Store, summary: Summary) {
  return store.db.prepare(
    `INSERT INTO jam_github_summary(scope,repo,checked,data) VALUES(?,?,?,?)
      ON CONFLICT(scope,repo) DO UPDATE SET checked=excluded.checked,data=excluded.data
      WHERE excluded.checked>jam_github_summary.checked`
  ).bind(store.scope, summary.repo, summary.stats.checked, JSON.stringify(summary))
}

// The five-minute refreshes in a UTC hour use the same closed hours. Seek to
// the week boundaries and the first available shorter window for each repo.
async function comparisons(store: Store, slot: number, repos: string[]) {
  const saved = await cached<{ slot: number; rows: Reading[]; closedDays?: Reading[] }>(store, 'basis')
  if (saved?.slot === slot) return byRepo([...saved.rows, ...(saved.closedDays ?? [])])
  const { db, scope } = store
  // Daily fallback readings for closed UTC days are fixed until midnight.
  // For the current day we have the more precise hourly observations.
  const today = day(store.now)
  const reuse = saved && Math.floor(saved.slot / 24) === today && saved.closedDays
  const daily = reuse || await query<Reading>(store, db.prepare(
    `SELECT d.repo,coalesce(h.created,d.created) AS created,coalesce(h.checked,d.checked) AS checked,
        coalesce(h.stars,d.stars) AS stars
      FROM jam_github_stars d LEFT JOIN jam_github_hourly h
      ON h.scope=d.scope AND h.repo=d.repo AND h.hour=CAST(d.checked/3600000 AS INTEGER)
      WHERE d.scope=? AND d.day>=?`
  ).bind(scope, day(store.now) - 16))
  const targets = repos.map(repo => ({ repo, slot }))
  // On upgrade include the last successful observation for each repository.
  // A failed GitHub request must not erase previously published measurements.
  if (!saved) {
    for (const [repo, rows] of byRepo(daily)) {
      const last = hour(Math.max(...rows.map(r => r.checked)))
      if (last !== slot) targets.push({ repo, slot: last })
    }
  }
  const results = await query<Reading>(store, db.prepare(
    `WITH targets AS MATERIALIZED (
       SELECT json_extract(value,'$.repo') AS name,json_extract(value,'$.slot') AS slot FROM json_each(?)
     )
     SELECT h.repo,h.created,h.checked,h.stars,h.recent
       FROM targets t CROSS JOIN jam_github_hourly h INDEXED BY jam_github_history
       WHERE h.scope=? AND h.repo=t.name AND h.hour IN (t.slot,t.slot-168,t.slot-336,(
         SELECT MIN(hour) FROM jam_github_hourly WHERE scope=? AND repo=t.name AND hour>t.slot-168 AND hour<t.slot))`
  ).bind(JSON.stringify(targets), scope, scope))
  const closedDays = reuse || daily.filter(row => day(row.checked) < today)
  const rows = [...results, ...closedDays]
  const history = byRepo(rows)
  const writes = [db.prepare('INSERT OR REPLACE INTO jam_directory_cache(scope,kind,data) VALUES(?,?,?)')
    .bind(scope, 'basis', JSON.stringify({ slot, rows: results, closedDays }))]
  if (!saved) {
    const summaries: Summary[] = []
    for (const [repo, readings] of byRepo([...results, ...daily])) {
      const stats = summarize([...readings, ...(seeds.get(repo) ?? [])], store.now)
      if (stats) summaries.push({ repo, stats })
    }
    writes.push(...summaries.map(summary => writeSummary(store, summary)),
      publish(store, 'stars'), publish(store, 'community'), publish(store, 'files'))
  }
  await batchWrite(store, writes)
  return history
}

export async function withGithubStats(
  store: Store,
  view: Snapshot,
  blocked: string[] = []
): Promise<Snapshot> {
  if (store.env.JAM_OPEN !== '1') return view
  const summaries = new Map<string, Summary['stats']>()
  const activity = new Map<string, Activity>()
  if (view.live) {
    try {
      const stars = await cached<Summary[]>(store, 'stars')
      for (const { repo, stats } of stars ?? []) {
        if (stats.checked > store.now || day(stats.checked) < day(store.now) - 16) continue
        const { created, checked, stars } = stats
        summaries.set(repo, store.now - checked >= 2 * DAY ? { created, checked, stars } : stats)
      }
      for (const row of await cached<Activity[]>(store, 'community') ?? []) activity.set(row.repo, row)
    } catch {
      // A missing optional projection must not take down the directory or a successful write.
      console.warn('GitHub activity summary unavailable')
    }
  }
  const checks = await observations(store).catch(() => {
    console.warn('Source checks unavailable')
    return new Map()
  })
  if (view.member?.staff) view.health = []
  const eligible = new Map<string, Project>()
  for (const p of view.projects) {
    const repo = repoName(p)
    const seed = seeds.get(repo)
    const summary = summaries.get(repo)
    if (summary) p.githubStats = summary
    else if (seed) p.githubStats = summarize(seed, store.now)
    const current = activity.get(repo)
    const info = current
      ? current.created === p.githubStats?.created
        ? current.data
        : undefined
      : seedCommunity.get(repo)
    if (!info || info.checked > store.now) {
      applyChecks(view, p, repo, checks, store.now, blocked)
      continue
    }
    const root = 'https://github.com/' + repo
    const allowed = (url: string) => !blocked.some((b) => sameUrl(b, url))
    const fresh = store.now - info.checked < HOUR
    p.community = {
      ...info,
      issues: fresh ? info.issues?.filter((i) => allowed(root + '/issues/' + i.number)) : [],
      docs: info.docs?.filter(
        (name) => allowed(root + '/blob/HEAD/' + name) && allowed(root + '/blob/main/' + name)
      ),
      commit: info.commit && allowed(root + '/commit/' + info.commit.sha) ? info.commit : undefined,
    }
    if (applyChecks(view, p, repo, checks, store.now, blocked)) eligible.set(repo, p)
    if (info.unavailableIssue)
      p.sources = p.sources.filter(s =>
        s.role !== 'Contribution guide' || !sameUrl(s.url, root + '/issues/' + info.unavailableIssue))
  }
  await readLeads(store, view, eligible, blocked).catch(() => console.warn('Job review queue unavailable'))
  reportUsage(store, view.member?.staff ? 'review' : 'feed')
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
    if ([301, 302, 307, 308, 404, 410].includes(res.status)) return 'unavailable'
    return
  }
  const data = await res.json<{
    full_name: string
    private: boolean
    archived?: boolean
    disabled?: boolean
    created_at: string
    stargazers_count: number
  }>()
  if (data.archived || data.disabled || data.private) return 'unavailable'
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

export async function refreshGithubStats(store: Store, projects: Project[], blocked: string[] = []) {
  if (store.scope !== 'live' || store.readOnly || store.env.JAM_OPEN !== '1') return
  const { db, scope, now } = store
  const slot = hour(now)
  const headers = githubHeaders(store)
  const sources = new Map(projects.map((p) => [repoName(p), p]))
  const repos = [...sources.keys()].filter(Boolean).sort()
  const minute = Math.floor(now / 60000)
  const starWindow = Math.floor(minute / 5) * 300000
  const activityWindow = Math.floor(minute / 15) * 900000
  const basis = await comparisons(store, slot, repos)
  const stars = await editable<Summary>(store, 'stars')
  const latest = new Map(stars.rows?.map(row => [row.repo, row]))
  const current = new Map<string, Reading>()
  for (const { repo, stats } of latest.values()) {
    if (hour(stats.checked) === slot) current.set(repo, {
      repo, created: stats.created, checked: stats.checked, stars: stats.stars,
      recent: stats.estimated ? stats.week : null,
    })
  }
  // Stagger the work inside each window and rotate failed repositories behind the others.
  const offset = (minute % 5) * 8 % (repos.length || 1)
  const ordered = [...repos.slice(offset), ...repos.slice(0, offset)]
  const pending = ordered.filter(repo => (latest.get(repo)?.stats.checked ?? 0) < starWindow).slice(0, 8)
  const activity = await editable<Activity>(store, 'community')
  const previous = new Map(activity.rows?.map(r => [r.repo, r]))
  const writes: D1PreparedStatement[] = []
  // Eight metadata requests, up to 25 community requests and eight backfill pages.
  let pages = 8
  const failures: string[] = []
  async function updateCommunity(repo: string, created: number) {
    const last = previous.get(repo)
    const old = last?.created === created ? last.data : undefined
    const cached = old?.contributorsChecked && hour(old.contributorsChecked) === slot
      ? { contributorsChecked: old.contributorsChecked, contributors: old.contributors ?? undefined }
      : undefined
    const guide = sources.get(repo)?.sources.find(s => s.role === 'Contribution guide')
    const issue = guide?.url.match(/^https:\/\/github\.com\/([\w-]+\/[\w.-]+)\/issues\/(\d+)$/i)
    const featured = issue?.[1].toLowerCase() === repo ? Number(issue[2]) : undefined
    const project = sources.get(repo)!
    const discovery = { project: project.id, items: [] as Candidate[] }
    const community = await fetchCommunity(repo, now, headers, featured, cached, fetch, discovery).catch(() => undefined)
    if (community) {
      previous.set(repo, { repo, created, data: community })
      writes.push(writeScan(store, project, repo, 'issues', discovery.items))
      writes.push(db.prepare(
        `INSERT INTO jam_community(scope,repo,created,data) VALUES(?,?,?,?)
          ON CONFLICT(scope,repo) DO UPDATE SET created=excluded.created,data=excluded.data
          WHERE json_extract(excluded.data,'$.checked')>json_extract(jam_community.data,'$.checked')`
      ).bind(scope, repo, created, JSON.stringify(community)))
      const data = JSON.stringify({ created, recipeVersion, guide: guide?.url, featured: community.featured,
        unavailable: community.unavailableIssue, issues: community.issues, docs: community.docs })
      writes.push(db.prepare(
        'INSERT OR IGNORE INTO jam_job_versions(scope,repo,checked,data) SELECT ?,?,?,? ' +
        'WHERE NOT EXISTS (SELECT 1 FROM (SELECT checked,data FROM jam_job_versions WHERE scope=? AND repo=? ORDER BY checked DESC LIMIT 1) WHERE checked>=? OR data=?)'
      ).bind(scope, repo, now, data, scope, repo, now, data))
    } else failures.push(repo + ':community')
  }
  const healthy: string[] = []
  for (const repo of pending) {
    const row = await readRepository(repo, store, headers).catch(() => undefined)
    if (row === 'unavailable') {
      // A slow failure must not undo a newer successful metadata check.
      writes.push(db.prepare(
        `INSERT INTO jam_source_checks(scope,repo,url,status,attempted,checked,revision)
          SELECT ?,?,?,'unavailable',?,?,''
          WHERE NOT EXISTS (SELECT 1 FROM jam_github_summary WHERE scope=? AND repo=? AND checked>=?)
          ON CONFLICT(scope,repo,url) DO UPDATE SET status=excluded.status,attempted=excluded.attempted,
          checked=excluded.checked,revision=excluded.revision WHERE excluded.attempted>jam_source_checks.attempted`
      ).bind(scope, repo, 'https://github.com/' + repo, now, now, scope, repo, now))
    }
    if (!row || row === 'unavailable') {
      current.delete(repo)
      failures.push(repo + ':stars')
      continue
    }
    healthy.push(repo)
    const needed = Math.ceil(row.stars / 100)
    const last = current.get(repo)
    const sameRepo = last && last.created === row.created
    let recent = sameRepo && last.stars === row.stars ? last.recent ?? null : null
    const history = basis.get(repo) ?? []
    const week = history.some(r => hour(r.checked) === slot - 168 && r.created === row.created)
    if (!sameRepo && !week && row.created <= now - 7 * DAY && needed <= pages) {
      pages -= needed
      recent = await recentStars(row, headers).catch(() => null)
      if (recent === null) console.warn({ event: 'github-backfill-unavailable', repo })
    }
    current.set(repo, row)
    const stats = summarize([{ ...row, recent }, ...history, ...(seeds.get(repo) ?? [])], now)
    if (stats) {
      const summary = { repo, stats }
      latest.set(repo, summary)
      writes.push(writeSummary(store, summary))
    }
    writes.push(
      db.prepare(`INSERT INTO jam_github_hourly(scope,hour,repo,created,stars,checked,recent) VALUES(?,?,?,?,?,?,?)
        ON CONFLICT(scope,hour,repo) DO UPDATE SET created=excluded.created,stars=excluded.stars,
        checked=excluded.checked,recent=excluded.recent WHERE excluded.checked>jam_github_hourly.checked`)
        .bind(scope, slot, repo, row.created, row.stars, now, recent)
    )
    // Hourly history always keeps the exact last check. Refresh the daily
    // fallback on the first reading of an hour and whenever the count changes.
    if (!sameRepo || last.stars !== row.stars) writes.push(
      db.prepare(`INSERT INTO jam_github_stars(scope,day,repo,created,stars,checked) VALUES(?,?,?,?,?,?)
        ON CONFLICT(scope,day,repo) DO UPDATE SET created=excluded.created, stars=excluded.stars,
        checked=excluded.checked WHERE excluded.checked>jam_github_stars.checked`)
        .bind(scope, day(now), repo, row.created, row.stars, now)
    )
  }
  if (writes.length) {
    // The summary timestamps successful GitHub checks. Touch the separate
    // availability flag only on recovery, using the partial index.
    if (healthy.length) writes.push(db.prepare(
      `UPDATE jam_source_checks INDEXED BY jam_unavailable SET status='ok',attempted=?,checked=?
        WHERE scope=? AND status='unavailable' AND attempted<? AND url='https://github.com/'||repo
          AND repo IN (${healthy.map(() => '?').join(',')})`
    ).bind(now, now, scope, now, ...healthy))
    if (minute % 60 === 0) {
      writes.push(db.prepare(
        "DELETE FROM jam_lead_reviews WHERE scope=? AND id NOT IN (SELECT json_extract(j.value,'$.id') FROM jam_lead_scans s,json_each(s.data) j WHERE s.scope=? AND s.data!='[]')"
      ).bind(scope, scope))
      writes.push(db.prepare('DELETE FROM jam_lead_scans WHERE scope=? AND attempted<?').bind(scope, now - 30 * DAY))
      writes.push(db.prepare('DELETE FROM jam_job_versions WHERE scope=? AND checked<?').bind(scope, now - 30 * DAY))
      writes.push(db.prepare('DELETE FROM jam_source_checks WHERE scope=? AND attempted<?').bind(scope, now - 30 * DAY))
      for (const [repo, row] of latest) {
        if (day(row.stats.checked) < day(now) - 16) latest.delete(repo)
      }
      writes.push(db.prepare('DELETE FROM jam_github_summary WHERE scope=? AND checked<?').bind(scope, (day(now) - 16) * DAY))
      writes.push(db.prepare('DELETE FROM jam_github_stars WHERE scope=? AND day<?').bind(scope, day(now) - 16))
      writes.push(db.prepare('DELETE FROM jam_github_hourly WHERE scope=? AND hour<?').bind(scope, slot - 384))
    }
    // Publish stars before any slow contributor or issue lookups.
    await batchWrite(store, [...writes, stars.commit([...latest.values()])])
    writes.length = 0
  }
  const due = ordered.filter(repo => {
    const row = current.get(repo)
    const old = previous.get(repo)
    if (!row || (old && old.data.checked >= now)) return false
    return old?.created !== row.created || old.data.checked < activityWindow || !old.data.contributorsChecked
  }).slice(0, 5)
  for (const repo of due) await updateCommunity(repo, current.get(repo)!.created)
  if (writes.length) await batchWrite(store, [...writes, activity.commit([...previous.values()])])
  // Only check source files after a successful public repository lookup.
  const verified = new Map([...sources].filter(([repo]) => current.has(repo)))
  await refreshSources(store, verified, headers, blocked, 3)
  await refreshLeads(store, verified, headers, blocked).catch(() => console.warn('Job discovery unavailable'))
  reportUsage(store, 'refresh')
  if (failures.length) console.error({ event: 'github-refresh', failures, attempted: pending.length + due.length })
}
