import type { Store } from './store'

// Rebuild each derived data set in the same D1 transaction as the writes that
// change it. No sessions, review evidence or rendered snapshots in these rows.
const projections = {
  schedule: `SELECT json_group_array(json_object('project',project,'repo',repo,'channel',channel,'attempted',attempted,'checked',checked))
    FROM jam_lead_scans WHERE scope=? AND channel!='issues'`,
  // Retain a source key while its decision exists, even if a scan temporarily
  // misses it. A key alone never publishes a job. Reads check the live revision.
  decided: `WITH target AS (SELECT ? AS scope), keys AS (
      SELECT s.project,s.repo,s.channel,json_extract(j.value,'$.id') AS id
        FROM jam_lead_scans s, json_each(s.data) j
        WHERE s.scope=(SELECT scope FROM target) AND s.data!='[]'
      UNION
      SELECT json_extract(k.value,'$.project'),json_extract(k.value,'$.repo'),
        json_extract(k.value,'$.channel'),json_extract(k.value,'$.id')
        FROM jam_directory_cache d, json_each(d.data) k
        WHERE d.scope=(SELECT scope FROM target) AND d.kind='decided'
    )
    SELECT json_group_array(json_object('project',project,'repo',repo,'channel',channel,'id',keys.id))
      FROM keys JOIN jam_lead_reviews r ON r.id=keys.id
      WHERE r.scope=(SELECT scope FROM target) AND r.status!='pending'`,
  stars: 'SELECT json_group_array(json(data)) FROM jam_github_summary WHERE scope=?',
  community: `SELECT json_group_array(json_object('repo',repo,'created',created,'data',json(data)))
    FROM jam_community WHERE scope=?`,
  files: `SELECT json_group_array(json_object('repo',repo,'url',url,'status',status,
    'attempted',attempted,'checked',checked,'revision',revision)) FROM jam_source_checks
    WHERE scope=? AND url!='https://github.com/'||repo`,
}

export function publish(store: Store, kind: keyof typeof projections) {
  return store.db.prepare(`INSERT OR REPLACE INTO jam_directory_cache(scope,kind,data)
    VALUES(?,?,(${projections[kind]}))`).bind(store.scope, kind, store.scope)
}

type CacheKind = keyof typeof projections | 'basis' | 'draft-idle'

async function rawCache(store: Store, kind: CacheKind) {
  const results = await query<{ data: string }>(store, store.db
    .prepare('SELECT data FROM jam_directory_cache WHERE scope=? AND kind=?').bind(store.scope, kind))
  return results[0]?.data
}

export async function cached<T>(store: Store, kind: CacheKind): Promise<T | undefined> {
  const raw = await rawCache(store, kind)
  return raw === undefined ? undefined : JSON.parse(raw)
}

// Reuse the rows the scheduler already needs. Compare the exact serialized
// value inside the write batch. If another run won the race, rebuild from the
// authoritative rows after the timestamp-guarded writes instead of losing data.
export async function editable<T>(store: Store, kind: Exclude<keyof typeof projections, 'decided'>) {
  const raw = await rawCache(store, kind)
  const rows: T[] | undefined = raw === undefined ? undefined : JSON.parse(raw)
  return {
    rows,
    commit(next: T[]) {
      if (raw === undefined) return publish(store, kind)
      return store.db.prepare(`UPDATE jam_directory_cache
        SET data=CASE WHEN data=? THEN ? ELSE (${projections[kind]}) END
        WHERE scope=? AND kind=?`).bind(raw, JSON.stringify(next), store.scope, store.scope, kind)
    },
  }
}

// Per-request counters only. Never log SQL, parameters, identities or results.
const usage = new WeakMap<Store, { reads: number; writes: number }>()
function record(store: Store, result: D1Result) {
  const count = usage.get(store) ?? { reads: 0, writes: 0 }
  count.reads += result.meta?.rows_read ?? 0
  count.writes += result.meta?.rows_written ?? 0
  usage.set(store, count)
}

export async function query<T>(store: Store, statement: D1PreparedStatement) {
  const result = await statement.all<T>()
  record(store, result)
  return result.results
}

export async function batchWrite(store: Store, statements: D1PreparedStatement[]) {
  const results = await store.db.batch(statements)
  for (const result of results) record(store, result)
  return results
}

export function reportUsage(store: Store, operation: 'feed' | 'review' | 'refresh') {
  const count = usage.get(store)
  usage.delete(store)
  if (!count || store.env.JAM_LIVE !== '1') return
  const entry = { event: 'directory-d1', operation, ...count }
  if (count.reads >= (operation === 'feed' ? 100 : 5000)) console.warn(entry)
  else if (operation === 'refresh' || Math.random() < 0.01) console.info(entry)
}
