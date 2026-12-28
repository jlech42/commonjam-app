import { batchWrite, cached, editable, publish, query } from './directory-cache'
import type { Action, JobCopy, Lead, Project, Snapshot } from '../jam'
import { sameUrl } from '../url'
import { check, Problem } from './checks'
import { channels, draft, model, scan, validateCopy, type Candidate } from './leads'
import type { Store } from './store'

const hour = 3600000
type Row = { project: string; repo: string; channel: string; checked: number; attempted: number; data: string }
type Schedule = Pick<Row, 'project' | 'repo' | 'channel' | 'attempted' | 'checked'>
type Review = { id: string; status: Lead['status']; version: number; copy: string | null; model?: string }

export function writeScan(store: Store, p: Project, repo: string, channel: string, items: Candidate[]) {
  return store.db.prepare(
    'INSERT INTO jam_lead_scans(scope,project,repo,channel,checked,attempted,data) VALUES(?,?,?,?,?,?,?) ' +
    'ON CONFLICT(scope,project,repo,channel) DO UPDATE SET checked=excluded.checked,attempted=excluded.attempted,data=excluded.data ' +
    'WHERE excluded.checked>jam_lead_scans.checked'
  ).bind(store.scope, p.id, repo, channel, store.now, store.now, JSON.stringify(items))
}

const enabled = (store: Store) => channels.filter(c => c !== 'discussions' || store.env.JAM_DISCUSSIONS_TOKEN)
const ttl = (channel: string) => channel === 'issues' ? hour : 12 * hour

async function scans(store: Store, candidatesOnly = false) {
  return query<Row>(store, store.db.prepare('SELECT project,repo,channel,checked,attempted,data FROM jam_lead_scans WHERE scope=?' +
    (candidatesOnly ? " AND data!='[]'" : ''))
    .bind(store.scope))
}

async function decidedScans(store: Store) {
  const keys = await cached<Pick<Row, 'project' | 'repo' | 'channel'>[]>(store, 'decided')
  // Existing installations may have decisions from before the first refresh.
  if (!keys) return scans(store, true)
  if (!keys.length) return []
  return query<Row>(store, store.db.prepare(
    `SELECT s.project,s.repo,s.channel,s.checked,s.attempted,s.data
      FROM (SELECT DISTINCT json_extract(value,'$.project') AS project,
        json_extract(value,'$.repo') AS repo,json_extract(value,'$.channel') AS channel FROM json_each(?)) k
      CROSS JOIN jam_lead_scans s
      WHERE s.scope=? AND s.project=k.project AND s.repo=k.repo AND s.channel=k.channel`
  ).bind(JSON.stringify(keys), store.scope))
}

function eligible(store: Store, sources: Map<string, Project>, row: Row, blocked: string[]) {
  const p = sources.get(row.repo)
  if (!p || p.id !== row.project || row.checked > store.now || store.now - row.checked >= ttl(row.channel) ||
      (row.channel === 'discussions' && !store.env.JAM_DISCUSSIONS_TOKEN)) return []
  return filterCandidates(p, JSON.parse(row.data), blocked)
}

export function filterCandidates(p: Project, items: Candidate[], blocked: string[]) {
  return items.filter(item => {
    const url = item.url
    const matches = (other: string) => {
      const base = other.split('#')[0]
      return sameUrl(base, url) || sameUrl(base, url.replace('/blob/HEAD/', '/blob/main/'))
    }
    return !blocked.some(matches) && !p.sources.some(s => s.role === 'Contribution guide' && matches(s.url))
  })
}

// One decision applies only to this exact project, source and revision. An
// older browser or a slow model cannot overwrite a more recent review.
async function save(store: Store, id: string, version: number, status: Lead['status'], copy: JobCopy | null, ai?: string, nextVersion = version + 1) {
  const statement = store.db.prepare(
    'INSERT INTO jam_lead_reviews(scope,id,status,version,copy,model) ' +
    'SELECT ?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM jam_lead_scans s,json_each(s.data) j ' +
    "WHERE s.scope=? AND json_extract(j.value,'$.id')=? AND s.checked>CASE WHEN s.channel='issues' THEN ? ELSE ? END) " +
    'ON CONFLICT(scope,id) DO UPDATE SET status=excluded.status,version=excluded.version,copy=excluded.copy,model=excluded.model ' +
    "WHERE jam_lead_reviews.version=? AND (excluded.status!='pending' OR jam_lead_reviews.status='pending')"
  ).bind(store.scope, id, status, nextVersion, copy ? JSON.stringify(copy) : null, ai || null,
    store.scope, id, store.now - hour, store.now - 12 * hour, version)
  const [result] = await batchWrite(store, status === 'pending' ? [statement] : [statement, publish(store, 'decided')])
  return result.meta.changes === 1
}

export async function decide(store: Store, view: Snapshot, action: Extract<Action, { type: 'review-job' }>) {
  check(view.member?.staff && !store.readOnly, 'Reviewer access required.', 403)
  const item = view.leads?.find(l => l.id === action.id)
  check(item && item.version === action.version, 'This draft changed. Refresh the queue.', 409)
  check(['approved', 'declined'].includes(action.decision), 'Choose a review decision.')
  const copy = action.decision === 'approved' ? validateCopy(action.copy) : null
  check(await save(store, item.id, item.version, action.decision, copy, item.model), 'This draft changed. Refresh the queue.', 409)
}

export async function readLeads(store: Store, view: Snapshot, sources: Map<string, Project>, blocked: string[]) {
  if (!store.db || !view.live) return
  const staff = !!view.member?.staff
  const results = await query<Review>(store, store.db.prepare(
    'SELECT id,status,version,copy,model FROM jam_lead_reviews WHERE scope=?' + (staff ? '' : " AND status!='pending'")
  ).bind(store.scope))
  if (!staff && !results.length) return
  const rows = staff ? await scans(store) : await decidedScans(store)
  const decisions = new Map(results.map(d => [d.id, d]))
  const leads: Lead[] = []
  const current = new Set<string>()
  for (const row of rows) {
    const p = sources.get(row.repo)
    if (!p || p.id !== row.project) continue
    if (store.now - row.checked < ttl(row.channel)) current.add(row.repo + ':' + row.channel)
    for (const item of eligible(store, sources, row, blocked)) {
      const review = decisions.get(item.id)
      if (!staff && !review) continue
      const copy: JobCopy = review?.copy ? JSON.parse(review.copy) : { label: item.label, detail: '', noCode: false }
      const job = { ...copy, url: item.url, kind: item.kind, checked: row.checked }
      if (staff) leads.push({ ...job, id: item.id, project: p.id, evidence: item.evidence, status: review?.status || 'pending',
        version: review?.version || 0, model: review?.model })
      if (review?.status === 'approved') (p.reviewedJobs ??= []).push(job)
      if (review && review.status !== 'pending' && item.kind === 'issue' && p.community)
        p.community.issues = p.community.issues?.filter(i => !item.url.endsWith('/issues/' + i.number))
    }
  }
  for (const p of sources.values()) p.reviewedJobs?.sort((a, b) => a.url.localeCompare(b.url))
  if (staff) {
    view.leads = leads.sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending') || a.id.localeCompare(b.id))
    const overdue = [...sources.keys()].reduce((n, repo) =>
      n + [...enabled(store), 'issues'].filter(c => !current.has(repo + ':' + c)).length, 0)
    view.discovery = { ai: !!store.env.AI, discussions: !!store.env.JAM_DISCUSSIONS_TOKEN, overdue }
  }
}

export async function reserveDraft(store: Store) {
  const day = 24 * hour
  const index = Math.floor(store.now / day)
  const [result] = await batchWrite(store, [store.db.prepare(
    'INSERT INTO jam_limits(bucket,tally,expires) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET tally=tally+1 WHERE tally<50'
  ).bind('draft:' + store.scope + ':' + index, (index + 1) * day)])
  return result.meta.changes === 1
}

export async function refreshLeads(store: Store, sources: Map<string, Project>, headers: Headers, blocked: string[]) {
  if (store.scope !== 'live' || store.readOnly || store.env.JAM_OPEN !== '1' || !sources.size) return
  const schedule = await editable<Schedule>(store, 'schedule')
  const key = (project: string, repo: string, channel: string) => JSON.stringify([project, repo, channel])
  // The first run after upgrading an older schedule also loads project IDs.
  const previousSchedule = schedule.rows?.every(r => r.project) ? schedule.rows : await scans(store)
  const times = new Map(previousSchedule.filter(r => r.channel !== 'issues').map(({ project, repo, channel, checked, attempted }) =>
    [key(project, repo, channel), { project, repo, channel, checked, attempted }]))
  const due = (project: string, repo: string, channel: string) => {
    const r = times.get(key(project, repo, channel))
    if (!r) return 0
    return r.attempted > r.checked ? r.attempted + hour / 4 : r.checked + 6 * hour
  }
  const pending = [...sources].flatMap(([repo, p]) => enabled(store).map(channel =>
    ({ repo, p, channel, at: due(p.id, repo, channel) })))
    .filter(r => store.now >= r.at)
  // Rotate ties so that a pair of bad endpoints cannot starve the catalog.
  const offset = Math.floor(store.now / 60000) % (pending.length || 1)
  const batch = [...pending.slice(offset), ...pending.slice(0, offset)].sort((a,b) => a.at - b.at).slice(0, 2)
  const writes: D1PreparedStatement[] = []
  for (const { repo, p, channel } of batch) {
    const id = key(p.id, repo, channel)
    const time = { project: p.id, repo, channel, checked: store.now, attempted: store.now }
    try {
      const found = await scan(p.id, repo, channel, headers, store.env.JAM_DISCUSSIONS_TOKEN)
      writes.push(writeScan(store, p, repo, channel, found))
    } catch {
      time.checked = times.get(id)?.checked ?? 0
      writes.push(store.db.prepare(
        "INSERT INTO jam_lead_scans(scope,project,repo,channel,checked,attempted,data) VALUES(?,?,?,?,0,?,'[]') " +
        'ON CONFLICT(scope,project,repo,channel) DO UPDATE SET attempted=excluded.attempted WHERE excluded.attempted>jam_lead_scans.attempted'
      ).bind(store.scope, p.id, repo, channel, store.now))
      console.warn({ event: 'job-source-unavailable', repo, channel })
    }
    times.set(id, time)
  }
  const minute = Math.floor(store.now / 60000)
  if (minute % 60 === 0) {
    for (const [id, time] of times) {
      if (time.attempted < store.now - 30 * 24 * hour) times.delete(id)
    }
  }
  if (writes.length || previousSchedule !== schedule.rows || times.size !== previousSchedule.length)
    writes.push(schedule.commit([...times.values()]))
  if (!schedule.rows || minute % 1440 === 0) writes.push(publish(store, 'decided'))
  if (writes.length) await batchWrite(store, writes)
  if (!store.env.AI || minute % 5 !== 0) return
  // Recheck eligibility hourly even without new input (e.g. an unblocked
  // source). A scan change clears this marker. Set it before reading the
  // queue so a concurrent scan cannot be hidden by a late idle write.
  const idle = await cached<number>(store, 'draft-idle')
  // Reconcile at :05, when every repository has had its first hourly
  // verification slot. At :00 the scheduler has only verified its first batch.
  const window = (ms: number) => Math.floor((ms - 5 * 60000) / hour)
  if (idle && window(idle) === window(store.now)) return
  await batchWrite(store, [store.db.prepare(
    "INSERT OR REPLACE INTO jam_directory_cache(scope,kind,data) VALUES(?,'draft-idle',?)"
  ).bind(store.scope, String(store.now))])
  const rows = await scans(store, true)
  const reviews = await query<Review>(store, store.db.prepare(
    "SELECT id,version,status,model FROM jam_lead_reviews WHERE scope=?"
  ).bind(store.scope))
  const seen = new Map(reviews.map(r => [r.id, r]))
  const next = rows.flatMap(r => eligible(store, sources, r, blocked)).find(i => {
    const old = seen.get(i.id)
    // Give empty legacy drafts one attempt with structured output.
    return !old || (old.status === 'pending' && !old.model && old.version === 1)
  })
  if (!next) return
  if (!await reserveDraft(store)) return
  await batchWrite(store, [store.db.prepare(
    "DELETE FROM jam_directory_cache WHERE scope=? AND kind='draft-idle'"
  ).bind(store.scope)])
  let copy: JobCopy | null = null
  try {
    copy = await draft(store.env.AI, next)
  } catch (error) {
    const reason = error instanceof SyntaxError ? 'json' : error instanceof Problem ? 'validation' : 'inference'
    console.warn({ event: 'job-draft-unavailable', reason })
  }
  // Version two separates structured attempts from legacy empty drafts.
  const previous = seen.get(next.id)
  await save(store, next.id, previous?.version ?? 0, 'pending', copy, copy ? model : undefined, 2)
}
