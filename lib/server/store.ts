import { addDecemberEdition } from './december-edition'
import { discover, withoutUnasked } from './discovery'
import { seed } from '@/lib/seed'
import { editorialState } from '@/lib/editorial'
import { check } from './checks'
import { initial, snapshot, type Actor, type State } from './model'

export interface Bindings {
  DB?: D1Database
  AI?: { run(model: string, inputs: Record<string, unknown>): Promise<unknown> }
  JAM_DISCUSSIONS_TOKEN?: string
  JAM_BETA?: string
  JAM_LIVE?: string
  JAM_OPEN?: string
  JAM_INVITES?: string
  JAM_EMAIL?: SendEmail
  JAM_TRIAL?: string
  JAM_PREVIEW?: string
  JAM_READ_ONLY?: string
  JAM_PAUSE_SUBMISSIONS?: string
  JAM_ANALYTICS?: string
  JAM_REVIEWERS?: string
  JAM_GITHUB_CLIENT_ID?: string
  JAM_GITHUB_CLIENT_SECRET?: string
  JAM_FROM?: string
  JAM_LOGIN_TEMPLATE?: string
  RESEND_API_KEY?: string
}

export interface Store {
  db: D1Database
  scope: 'beta' | 'live' | 'preview' | 'local'
  demo: boolean
  local: boolean
  now: number
  readOnly: boolean
  ingestionPaused: boolean
  env: Bindings
}
type RecordSet = { revision: string; s: State }

export const schema = [
  'CREATE TABLE IF NOT EXISTS jam_directory_cache(scope TEXT, kind TEXT, data TEXT, PRIMARY KEY(scope,kind))',
  'CREATE TABLE IF NOT EXISTS jam_github_summary(scope TEXT, repo TEXT, checked INTEGER, data TEXT, PRIMARY KEY(scope,repo))',
  'CREATE TABLE IF NOT EXISTS jam_lead_scans(scope TEXT, project TEXT, repo TEXT, channel TEXT, checked INTEGER, attempted INTEGER, data TEXT, PRIMARY KEY(scope,project,repo,channel))',
  // A changed candidate wakes the draft selector in the same transaction.
  `CREATE TRIGGER IF NOT EXISTS jam_draft_insert AFTER INSERT ON jam_lead_scans
    WHEN NEW.data!='[]' BEGIN
      DELETE FROM jam_directory_cache WHERE scope=NEW.scope AND kind='draft-idle';
    END`,
  `CREATE TRIGGER IF NOT EXISTS jam_draft_change AFTER UPDATE ON jam_lead_scans
    WHEN NEW.data!='[]' AND NEW.data!=OLD.data BEGIN
      DELETE FROM jam_directory_cache WHERE scope=NEW.scope AND kind='draft-idle';
    END`,
  'CREATE TABLE IF NOT EXISTS jam_lead_reviews(scope TEXT, id TEXT, status TEXT, version INTEGER, copy TEXT, model TEXT, PRIMARY KEY(scope,id))',
  'CREATE TABLE IF NOT EXISTS jam_source_checks(scope TEXT, repo TEXT, url TEXT, status TEXT, attempted INTEGER, checked INTEGER, revision TEXT, PRIMARY KEY(scope,repo,url))',
  "CREATE INDEX IF NOT EXISTS jam_unavailable ON jam_source_checks(scope) WHERE status='unavailable'",
  "CREATE INDEX IF NOT EXISTS jam_files ON jam_source_checks(scope) WHERE url!='https://github.com/'||repo",
  "CREATE INDEX IF NOT EXISTS jam_decisions ON jam_lead_reviews(scope,id) WHERE status!='pending'",
  "CREATE INDEX IF NOT EXISTS jam_candidates ON jam_lead_scans(scope) WHERE data!='[]'",
  'CREATE TABLE IF NOT EXISTS jam_job_versions(scope TEXT, repo TEXT, checked INTEGER, data TEXT, PRIMARY KEY(scope,repo,checked))',
  'CREATE TABLE IF NOT EXISTS jam_github_hourly(scope TEXT, hour INTEGER, repo TEXT, created INTEGER, stars INTEGER, checked INTEGER, recent INTEGER, PRIMARY KEY(scope,hour,repo))',
  'CREATE INDEX IF NOT EXISTS jam_github_history ON jam_github_hourly(scope,repo,hour)',
  'CREATE TABLE IF NOT EXISTS jam_community(scope TEXT, repo TEXT, created INTEGER, data TEXT, PRIMARY KEY(scope,repo))',
  'CREATE TABLE IF NOT EXISTS jam_github_stars(scope TEXT, day INTEGER, repo TEXT, created INTEGER, stars INTEGER, checked INTEGER, PRIMARY KEY(scope,day,repo))',
  'CREATE TABLE IF NOT EXISTS jam_open_counts(scope TEXT, day INTEGER, opens INTEGER, PRIMARY KEY(scope,day))',
  'CREATE TABLE IF NOT EXISTS jam_covers(scope TEXT, id TEXT, by_handle TEXT, url TEXT, jpeg BLOB, added INTEGER, PRIMARY KEY(scope,id))',
  'CREATE TABLE IF NOT EXISTS jam_invites(scope TEXT NOT NULL, digest TEXT NOT NULL, email TEXT NOT NULL, staff INTEGER NOT NULL DEFAULT 0, expires INTEGER NOT NULL, PRIMARY KEY(scope,digest))',
  'CREATE TABLE IF NOT EXISTS jam_head(scope TEXT PRIMARY KEY, revision TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS jam_pages(scope TEXT NOT NULL, n INTEGER NOT NULL, value TEXT NOT NULL, PRIMARY KEY(scope,n))',
  'CREATE TABLE IF NOT EXISTS jam_accounts(scope TEXT NOT NULL, email TEXT NOT NULL, handle TEXT NOT NULL COLLATE NOCASE, PRIMARY KEY(scope,email), UNIQUE(scope,handle))',
  // Kept only so earlier sign-in rows are cleared as they expire.
  'CREATE TABLE IF NOT EXISTS jam_logins(scope TEXT NOT NULL,email TEXT NOT NULL, proof TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, expires INTEGER NOT NULL, PRIMARY KEY(scope,email))',
  // One row per browser challenge, so nobody else can replace or use up a member's code.
  'CREATE TABLE IF NOT EXISTS jam_challenges(scope TEXT NOT NULL, digest TEXT NOT NULL, email TEXT NOT NULL, proof TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, expires INTEGER NOT NULL, PRIMARY KEY(scope,digest))',
  'CREATE TABLE IF NOT EXISTS jam_oauth(scope TEXT NOT NULL, digest TEXT NOT NULL, expires INTEGER NOT NULL, PRIMARY KEY(scope,digest))',
  'CREATE TABLE IF NOT EXISTS jam_signups(scope TEXT NOT NULL, digest TEXT NOT NULL, email TEXT NOT NULL, expires INTEGER NOT NULL, PRIMARY KEY(scope,digest))',
  'CREATE TABLE IF NOT EXISTS jam_sessions(scope TEXT NOT NULL, digest TEXT NOT NULL, handle TEXT NOT NULL, staff INTEGER NOT NULL, expires INTEGER NOT NULL, PRIMARY KEY(scope,digest))',
  'CREATE TABLE IF NOT EXISTS jam_limits(bucket TEXT PRIMARY KEY, tally INTEGER NOT NULL, expires INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS jam_events(scope TEXT NOT NULL, at INTEGER NOT NULL, actor TEXT NOT NULL, session TEXT NOT NULL, identified INTEGER NOT NULL, event TEXT NOT NULL, project TEXT, channel TEXT NOT NULL, surface TEXT NOT NULL, outcome TEXT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS jam_usage ON jam_events(scope,event,at)',
]

const ready = new WeakSet<D1Database>()

export async function openStore(req: Request, env: Bindings): Promise<Store> {
  const db = env.DB
  check(db, 'Connect a CommonJam database to continue.', 503)
  if (!ready.has(db)) {
    await db.batch(schema.map((sql) => db.prepare(sql)))
    ready.add(db)
  }
  const url = new URL(req.url)
  // A proxy may use a loopback host when rendering the HTML shell. Its
  // deployment mode must match the public API, including the local role guard.
  const beta = env.JAM_BETA === '1'
  const live = env.JAM_LIVE === '1'
  check(
    !(beta && live) && (!(beta || live) || (env.JAM_TRIAL !== '1' && env.JAM_PREVIEW !== '1')),
    'Conflicting site configuration.',
    503
  )
  const local = !beta && !live && env.JAM_TRIAL !== '1' && url.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  const demo = local || env.JAM_PREVIEW === '1'
  const scope = beta ? 'beta' : local ? 'local' : demo ? 'preview' : 'live'
  return {
    db,
    scope,
    demo,
    local,
    now: Date.now(),
    env,
    readOnly: env.JAM_READ_ONLY === '1',
    ingestionPaused: env.JAM_PAUSE_SUBMISSIONS === '1',
  }
}

type Token = { revision: string; value: string }
async function retrieve({ db, scope }: Store): Promise<RecordSet | null> {
  const { results } = await db
    .prepare('SELECT revision,value FROM jam_head JOIN jam_pages USING(scope) WHERE scope=? ORDER BY n')
    .bind(scope)
    .all<Token>()
  if (!results.length) return null
  return { revision: results[0].revision, s: JSON.parse(results.map((row) => row.value).join('')) }
}

export async function load(store: Store): Promise<RecordSet> {
  const open = store.env.JAM_OPEN === '1'
  if (store.scope === 'preview' && store.env.JAM_TRIAL === '1') {
    const s = editorialState(!open)
    if (open) addDecemberEdition(s)
    return { s, revision: 'editorial' }
  }
  const found = await retrieve(store)
  if (found) {
    // Incorporate the edition into every snapshot, including the first write.
    // The next normal compare-and-swap saves it without a special write on GET.
    if (open) addDecemberEdition(found.s)
    return found
  }
  const s = open || store.scope === 'beta' || store.env.JAM_LIVE === '1' ? editorialState(false) : initial(store.demo ? seed(store.now) : [], store.local, store.now)
  if (open) addDecemberEdition(s)
  const revision = crypto.randomUUID()
  if (await commit(store, { s, revision: '' }, revision)) return { s, revision }
  const winner = await retrieve(store)
  check(winner, 'The project list is still starting. Try again.', 503)
  if (open) addDecemberEdition(winner.s)
  return winner
}

// Each D1 batch is transactional. Compare the previous revision first.
// Only the winner may replace pages or append the matching analytics event.
// A racing request reloads and reapplies its intent rather than dropping data.
export async function commit(
  { db, scope }: Store,
  { s, revision }: RecordSet,
  next: string,
  ...extra: D1PreparedStatement[]
) {
  const json = JSON.stringify(s)
  check(json.length <= 6_000_000, 'CommonJam has reached its storage limit. Contact an editor.', 503)
  const queries = [
    revision
      ? db.prepare('UPDATE jam_head SET revision=? WHERE scope=? AND revision=?').bind(next, scope, revision)
      : db.prepare('INSERT OR IGNORE INTO jam_head(scope,revision) VALUES(?,?)').bind(scope, next),
    db
      .prepare(
        'DELETE FROM jam_pages WHERE scope=? AND EXISTS (SELECT 1 FROM jam_head WHERE scope=? AND revision=?)'
      )
      .bind(scope, scope, next),
  ]
  // Stay below D1's per-value limit even for long text outside ASCII.
  let n = 0
  for (let start = 0; start < json.length;) {
    let end = Math.min(start + 300_000, json.length)
    if (/[\uD800-\uDBFF]/.test(json[end - 1])) end--
    queries.push(
      db
        .prepare(
          'INSERT INTO jam_pages(scope,n,value) SELECT scope,?,? FROM jam_head WHERE scope=? AND revision=?'
        )
        .bind(n++, json.slice(start, end), scope, next)
    )
    start = end
  }
  queries.push(...extra)
  const [head] = await db.batch(queries)
  return head.meta.changes === 1
}

export function githubEnabled(store: Store) {
  const { JAM_LIVE, JAM_GITHUB_CLIENT_ID, JAM_GITHUB_CLIENT_SECRET } = store.env
  return store.scope === 'live' && JAM_LIVE === '1' && !!JAM_GITHUB_CLIENT_ID && !!JAM_GITHUB_CLIENT_SECRET
}

export function renderSnapshot(store: Store, s: State, actor: Actor | null) {
  const { demo, now, local, readOnly, ingestionPaused } = store
  const view = snapshot(s, actor, demo, now)
  return {
    ...(store.env.JAM_OPEN === '1' ? withoutUnasked(discover(view, s), now) : view),
    local,
    readOnly,
    ingestionPaused,
    beta: store.scope === 'beta',
    live: store.env.JAM_LIVE === '1',
    github: githubEnabled(store),
    linkOnly: store.scope === 'beta' && !(store.env.JAM_FROM && (store.env.JAM_EMAIL || store.env.RESEND_API_KEY)),
    trial: demo && !local && store.env.JAM_TRIAL === '1',
  }
}
