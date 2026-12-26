import type { Action, Snapshot } from '@/lib/jam'
import { accountKey, cookie, digest, setCookie } from './accounts'
import { canonical, DAY, type Actor, type State } from './model'
import type { Store } from './store'
import type { Change } from './actions'

const publicEvents = ['feed', 'project', 'original', 'invitation', 'help']
export function signal(s: State, input: Extract<Action, { type: 'event' }>): Change | undefined {
  if (!publicEvents.includes(input.event)) return
  if (input.event === 'feed') return { event: 'feed', outcome: 'viewed' }
  const raw = input.project && s.projects.find((p) => p.id === input.project)
  if (!raw) return
  const id = canonical(s, raw.id)
  const project = s.projects.find((p) => p.id === id)
  if (!project || project.unavailable) return
  return {
    event: input.event,
    project: id,
    outcome: input.event === 'original' || input.event === 'help' ? 'opened' : 'viewed',
  }
}

const surfaces = [
  'feed',
  'trending',
  'newest',
  'popular',
  'new',
  'top',
  'project',
  'profile',
  'collection',
  'following',
  'saved',
  'search',
  'invite',
  'invitation',
  'updates',
  'review',
  'submissions',
  'other',
]
const channels = ['organic', 'campaign', 'invited']
function choose(value: string | undefined, allowed: string[], fallback: string) {
  return value && allowed.includes(value) ? value : fallback
}

// Keep attribution during client-side navigation. Only low-cardinality
// category names reach the database, never the referrer or its query text.
function attribution(req: Request, action: Action) {
  let surface = 'other'
  let channel = action.type === 'event' ? action.channel : undefined
  try {
    const page = new URL(req.headers.get('referer') || '')
    if (page.origin === new URL(req.url).origin) {
      const path = page.pathname.split('/')[1]
      const q = page.searchParams
      surface = !path
        ? q.has('q')
          ? 'search'
          : q.get('sort') || 'feed'
        : path === 'people'
          ? 'profile'
          : page.pathname.includes('/request/')
            ? 'invitation'
            : path
      if (q.has('utm_campaign')) channel = 'campaign'
      if (q.get('via') === 'invite') channel = 'invited'
    }
  } catch {
    /* Referrer policy can omit this header. */
  }
  if (action.type === 'event') surface = action.surface || surface
  const previous = req.headers.get('cookie')?.match(/(?:^|;\s*)cj_channel=(campaign|invited)(?:;|$)/)?.[1]
  return {
    surface: choose(surface, surfaces, 'other'),
    channel: choose(!channel || channel === 'organic' ? previous : channel, channels, 'organic'),
  }
}

export async function eventRow(
  store: Store,
  req: Request,
  actor: Actor | null,
  headers: Headers,
  change: Change | undefined,
  action: Action,
  revision?: string
) {
  // Reviews are publication outcomes. A reviewer opening a project must
  // never count as a discoverer.
  if (
    !change?.event ||
    (actor?.staff && action.type !== 'review') ||
    store.readOnly ||
    store.env.JAM_ANALYTICS === '0' ||
    (!store.local && store.env.JAM_ANALYTICS !== '1') ||
    req.headers.get('DNT') === '1' ||
    req.headers.get('Sec-GPC') === '1' ||
    /bot|crawler|spider|slurp|preview|headless|curl|wget|monitor/i.test(req.headers.get('user-agent') || '')
  )
    return
  const { scope, db, now } = store
  const account = actor?.handle
  const existing = cookie(req, 'cj_reader')
  const reader = existing || crypto.randomUUID()
  if (!existing && !account) setCookie(headers, store, 'cj_reader', reader, 90 * 86400)
  const session = cookie(req, 'cj_visit') || crypto.randomUUID()
  setCookie(headers, store, 'cj_visit', session, 30 * 60)
  const key = account ? await accountKey(scope, account) : await digest(scope + '/anon/' + reader)
  const { surface, channel } = attribution(req, action)
  if (channel !== 'organic') setCookie(headers, store, 'cj_channel', channel, 30 * 60)
  const params = [
    scope,
    now,
    key,
    await digest(session),
    Number(!!account),
    change.event,
    change.project ?? null,
    channel,
    surface,
    change.outcome,
  ]
  const statement =
    'INSERT INTO jam_events(scope,at,actor,session,identified,event,project,channel,surface,outcome) SELECT ?,?,?,?,?,?,?,?,?,?'
  return revision
    ? db.prepare(statement + ' FROM jam_head WHERE scope=? AND revision=?').bind(...params, scope, revision)
    : db.prepare(statement).bind(...params)
}

// Distinct UTC days, including today. Count distinct returning account IDs
// separately from anonymous browser IDs. Exclude every non-original event.
export async function metrics(store: Store): Promise<Snapshot['metrics']> {
  const start = (Math.floor(store.now / DAY) - 6) * DAY
  const result = await store.db
    .prepare(
      `WITH opens AS (
      SELECT actor, identified, project, CAST(at/86400000 AS INTEGER) AS day
      FROM jam_events WHERE scope=? AND event='original' AND at>=? AND at<=?
    ), readers AS (
      SELECT actor, identified, COUNT(DISTINCT day) AS days, COUNT(*) AS total
      FROM opens GROUP BY actor, identified
    ), novel AS (
      SELECT actor FROM (SELECT actor, project, MIN(day) AS first_seen FROM opens GROUP BY actor, project)
      GROUP BY actor HAVING MAX(first_seen)>MIN(first_seen)
    )
    SELECT COUNT(CASE WHEN days>1 THEN 1 END) AS returning_count,
    COUNT(CASE WHEN days>1 AND identified THEN 1 END) AS accounts,
    COUNT(CASE WHEN days>1 AND NOT identified THEN 1 END) AS anonymous,
    (SELECT COUNT(*) FROM novel) AS different,
    COALESCE(SUM(total),0) AS opens FROM readers`
    )
    .bind(store.scope, start, store.now)
    .first<{
      returning_count: number
      accounts: number
      anonymous: number
      different: number
      opens: number
    }>()
  return result
    ? {
        returning: result.returning_count,
        accounts: result.accounts,
        anonymous: result.anonymous,
        different: result.different,
        opens: result.opens,
      }
    : undefined
}
