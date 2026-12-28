import { batchWrite, cached, editable, query } from './directory-cache'
import type { Project, Snapshot } from '../jam'
import { jobs } from '../how-to-help'
import { sameUrl } from '../url'
import { sourcePlan, type Check } from './source-plan'
import evidence from './catalog-evidence.json'
import type { Store } from './store'

const hour = 3600000
type Evidence = { id: string; checked: number; checks: (Check & { revision?: string })[] }
const reviewed = new Map(Object.entries(evidence) as [string, Evidence][])
type Observation = {
  repo: string
  url: string
  status: string
  attempted: number
  checked: number
  revision: string
}
const key = (repo: string, url: string) => repo + ' ' + url
const interval = (c: Check) => (c.kind === 'license' || !c.path ? 24 : 6) * hour

export async function observations(store: Store) {
  const result = new Map<string, Observation>()
  if (store.db) {
    const files = await cached<Observation[]>(store, 'files')
    if (files) {
      for (const row of files) result.set(key(row.repo, row.url), row)
    }
    // Repository availability changes every five minutes. Successful root
    // checks have no effect on the projection and stay out of the file cache.
    const sql = 'SELECT * FROM jam_source_checks WHERE scope=?' + (files ? " AND status='unavailable'" : '')
    const results = await query<Observation>(store, store.db.prepare(sql).bind(store.scope))
    for (const row of results) result.set(key(row.repo, row.url), row)
  }
  return result
}

function checks(p: Project, repo: string) {
  const record = reviewed.get(repo)
  return sourcePlan(p, repo).map(check => {
    const approved = record?.id === p.id && record.checks.find(c =>
      c.kind === check.kind && c.url === check.url && c.path === check.path)
    return { ...check, approved: !!approved, revision: approved ? approved.revision : undefined }
  })
}

// Only fixed GitHub endpoints may receive auth. External GETs require an exact
// repository, listing and URL match in the reviewed, checked-in catalog.
async function observe(repo: string, check: Check, headers: Headers) {
  const url = check.path ? 'https://api.github.com/repos/' + repo + '/' + check.path : check.url
  const response = await fetch(url, {
    redirect: 'manual', signal: AbortSignal.timeout(8000),
    headers: check.path ? headers : { 'User-Agent': 'CommonJam link check' },
  })
  if (!check.path || !response.ok || check.path.startsWith('issues?')) {
    await response.body?.cancel()
    if (response.ok) return 'available'
    if ([404, 410].includes(response.status)) return 'missing'
    if (response.status >= 300 && response.status < 400) return 'redirect'
    throw new Error('Unavailable')
  }
  const { sha } = await response.json<{ sha: string }>()
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(sha)) throw new Error('Invalid GitHub file')
  return sha
}

export async function refreshSources(store: Store, sources: Map<string, Project>, headers: Headers, blocked: string[], limit = 6) {
  if (store.scope !== 'live' || store.readOnly || store.env.JAM_OPEN !== '1') return
  const { db, now, scope } = store
  const files = await editable<Observation>(store, 'files')
  const rows = files.rows ? new Map(files.rows.map(r => [key(r.repo, r.url), r])) : await observations(store)
  const pending = [...sources].flatMap(([repo, p]) => !repo ? [] :
    checks(p, repo).flatMap(c => {
      if (c.kind === 'issue' || (!c.path && !c.approved) || blocked.some(b => sameUrl(b, c.url))) return []
      const last = rows.get(key(repo, c.url))
      const due = last ? last.attempted + (last.status === 'retry' ? hour / 4 : interval(c)) : 0
      return due <= now ? [{ repo, c, last, due }] : []
    }))
  // Reserve three outbound reads for document discovery and drafting.
  const batch = pending.sort((a, b) => a.due - b.due).slice(0, limit)
  const writes = await Promise.all(batch.map(async ({ repo, c, last }) => {
    const value = await observe(repo, c, headers).catch(() => '')
    const status = !value ? 'retry' : ['missing', 'redirect'].includes(value) ? value : 'ok'
    const checked = value ? now : last?.checked || 0
    const revision = value || last?.revision || ''
    rows.set(key(repo, c.url), { repo, url: c.url, status, attempted: now, checked, revision })
    return db.prepare(
      'INSERT INTO jam_source_checks(scope,repo,url,status,attempted,checked,revision) VALUES(?,?,?,?,?,?,?) ' +
      'ON CONFLICT(scope,repo,url) DO UPDATE SET status=excluded.status,attempted=excluded.attempted,' +
      'checked=excluded.checked,revision=excluded.revision WHERE excluded.attempted>jam_source_checks.attempted'
    ).bind(scope, repo, c.url, status, now, checked, revision)
  }))
  if (Math.floor(now / 60000) % 60 === 0) {
    for (const [id, row] of rows) {
      if (row.attempted < now - 30 * 24 * hour) rows.delete(id)
    }
  }
  if (writes.length || files.rows?.length !== rows.size)
    await batchWrite(store, [...writes, files.commit([...rows.values()])])
}

export function applyChecks(view: Snapshot, p: Project, repo: string, rows: Map<string, Observation>, now: number, blocked: string[]) {
  if (!repo) return false
  function flag(reason: string, url: string, checked?: number) {
    view.health?.push({ id: p.id, title: p.title, reason, url, checked })
  }
  const root = 'https://github.com/' + repo
  const activity = p.community
  if (!p.githubStats || now - p.githubStats.checked > hour / 4) flag('Stars overdue', root, p.githubStats?.checked)
  if (!activity || now - activity.checked > 35 * 60000) flag('Activity overdue', root, activity?.checked)
  if (!activity?.contributorsChecked || now - activity.contributorsChecked > 1.5 * hour)
    flag('Contributors overdue', root, activity?.contributorsChecked)
  else if (!activity.contributors) flag('Contributor count unavailable', root, activity.contributorsChecked)
  const guide = p.sources.find(s => s.role === 'Contribution guide')
  const baseline = reviewed.get(repo)
  const plan = checks(p, repo)
  const repository = rows.get(key(repo, root))
  let pause = repository?.status === 'unavailable'
  let safe = !pause
  if (pause) {
    flag('Repository archived, moved or unavailable', root, repository?.checked)
    if (activity) activity.issues = []
  }
  if (guide && !plan.some(c => c.url === guide.url)) flag('Guide needs manual verification', guide.url)
  for (const c of plan) {
    const isGuide = c.kind === 'guide' || c.kind === 'issue'
    if (blocked.some(b => sameUrl(b, c.url))) {
      if (isGuide || c.kind === 'step') pause = true
      continue
    }
    if (c.kind === 'issue') {
      const number = Number(c.path!.split('/')[1])
      const observed = activity?.featured?.number === number ? activity.featured : undefined
      const checked = observed ? activity?.checked : c.approved ? baseline?.checked : undefined
      const unavailable = activity?.unavailableIssue === number
      const changed = observed && c.revision && observed.revision !== c.revision
      const expired = view.live && checked && now - checked > hour
      if (unavailable || changed || expired) {
        pause = true
        flag(unavailable ? 'Issue unavailable or taken' : changed ? 'Issue changed' : 'Issue check overdue', c.url, activity?.checked || checked)
        if (activity) activity.issues = activity.issues?.filter(i => i.number !== number)
      } else if (checked && checked <= now) p.guideChecked = checked
      if (!c.approved) flag('Issue needs a recorded review', c.url, checked)
      continue
    }
    const row = rows.get(key(repo, c.url))
    const checked = row?.checked || (c.approved && c.path ? baseline?.checked : undefined)
    const expired = view.live && !!checked && now - checked > interval(c) * 2
    const broken = row?.revision === 'missing'
    const changed = !!(c.revision && row?.revision && row.revision !== c.revision)
    const reason = !c.approved ? 'Needs review' : broken ? 'Missing' : row?.revision === 'redirect' ? 'Redirected'
      : changed ? 'Changed' : expired ? 'Overdue' : row?.status === 'retry' ? 'Retrying'
      : !row ? 'First check pending' : ''
    if (reason) flag(reason + ' · ' + c.kind, c.url, checked)
    if (c.kind === 'site' && broken) {
      p.siteDown = true
      if (jobs(p)[0]?.steps.some(step => typeof step !== 'string' && sameUrl(step.link[1], c.url))) pause = true
    }
    if (isGuide && checked && checked <= now) p.guideChecked = checked
    if ((isGuide || c.kind === 'step') && (changed || expired || broken)) pause = true
    if (c.kind === 'license' && (changed || broken)) {
      safe = false
      pause = true
      if (activity) activity.issues = []
    }
  }
  if (pause && guide) {
    p.sources = p.sources.filter(s => s !== guide)
    if (activity) activity.issues = activity.issues?.filter(i => !sameUrl(guide.url, root + '/issues/' + i.number))
    delete p.guideChecked
  }
  return safe
}
