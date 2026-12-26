import type { Action } from '@/lib/jam'
import { check, emailAddress, handle, oneOf } from './checks'
import { DAY, type Actor, type State } from './model'
import { deliver, mailConfigured } from './mail'
import { githubEmail, startGithub } from './github-auth'
import type { Store } from './store'

// Together these bound guesses at one member's codes to 24 per ten-minute window,
// however many browsers or networks take part.
const CODE_ATTEMPTS = 3
const MAIL_PER_NETWORK = 3
const MAIL_PER_ADDRESS = 8
// Stops one network from sending codes to a long list of other people.
const MAIL_PER_NETWORK_HOURLY = 20

const localProfiles: Record<string, Actor> = {
  reader: { handle: 'jules', staff: false },
  maker: { handle: 'northlamp', staff: false },
  reviewer: { handle: 'editor', staff: true },
}

export function cookie(req: Request, key: string): string {
  const raw = req.headers.get('Cookie') ?? ''
  const value = raw
    .split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(key + '='))
    ?.slice(key.length + 1)
  return value && /^[a-f0-9-]{36}$/.test(value) ? value : ''
}

export function setCookie(headers: Headers, store: Store, name: string, token: string, seconds: number) {
  headers.append(
    'Set-Cookie',
    name +
      '=' +
      token +
      '; HttpOnly; SameSite=Lax; Path=/; Max-Age=' +
      seconds +
      (store.local ? '' : '; Secure')
  )
}

export async function digest(value: string) {
  const data = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return [...new Uint8Array(data)].map((n) => n.toString(16).padStart(2, '0')).join('')
}

// One IPv6 customer usually holds a whole /64, so count it as a single address.
export function network(req: Request) {
  const ip = req.headers.get('cf-connecting-ip') || 'development'
  if (!ip.includes(':') || ip.includes('.')) return ip
  const [head, tail] = ip.toLowerCase().split('::')
  const start = head ? head.split(':') : []
  const end = tail ? tail.split(':') : []
  const gap = tail === undefined ? 0 : 8 - start.length - end.length
  return [...start, ...Array<string>(Math.max(0, gap)).fill('0'), ...end]
    .slice(0, 4)
    .map((part) => part.replace(/^0+(?=.)/, ''))
    .join(':')
}

export async function throttle(store: Store, key: string, count: number, window: number) {
  const { db, scope, now } = store
  const bucket = await digest(scope + ':' + key + ':' + Math.floor(now / window))
  const hits = await db
    .prepare(
      'INSERT INTO jam_limits(bucket,tally,expires) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET tally=tally+1 RETURNING tally'
    )
    .bind(bucket, now + window)
    .first<number>('tally')
  check(hits && hits <= count, 'You’ve made a few requests in a row. Wait a moment before trying again.', 429)
}

export async function current(req: Request, store: Store): Promise<Actor | null> {
  const token = cookie(req, 'cj_session')
  if (!token) return null
  const session = await digest(token)
  const user = await store.db
    .prepare(
      'SELECT handle,staff,email FROM jam_sessions LEFT JOIN jam_accounts USING(scope,handle) WHERE scope=? AND digest=? AND expires>?'
    )
    .bind(store.scope, session, store.now)
    .first<{ handle: string; staff: number; email: string | null }>()
  if (!user || (!user.email && !store.local)) return null
  if (user.email && !invited(store, user.email)) {
    await store.db
      .prepare('DELETE FROM jam_sessions WHERE scope=? AND handle=?')
      .bind(store.scope, user.handle)
      .run()
    return null
  }
  // Removing an address from the allowlist takes effect on its next request.
  // Granting access always needs a fresh sign-in with the approved address.
  const staff = !!user.staff && (store.local || (!!user.email && reviewer(store, user.email)))
  if (user.staff && !staff) {
    await store.db
      .prepare('UPDATE jam_sessions SET staff=0 WHERE scope=? AND handle=?')
      .bind(store.scope, user.handle)
      .run()
  }
  return { handle: user.handle, staff }
}

function includesEmail(list: string | undefined, email: string) {
  return !!email && !!list?.split(',').some((value) => value.trim().toLowerCase() === email)
}

function reviewer(store: Store, email: string) {
  return !store.local && includesEmail(store.env.JAM_REVIEWERS, email)
}

// Check at issuance, redemption, and on every authenticated request. A missing
// or empty invite list never grants beta access to ordinary accounts.
function invited(store: Store, email: string) {
  return store.scope !== 'beta' || reviewer(store, email) || includesEmail(store.env.JAM_INVITES, email)
}

function generateCode() {
  const ints = new Uint32Array(1)
  do {
    crypto.getRandomValues(ints)
  } while (ints[0] >= 4_294_000_000)
  return (ints[0] % 1_000_000).toString().padStart(6, '0')
}

async function deliverCode(env: Store['env'], email: string, code: string) {
  return deliver(env, 'signin', {
    to: [email],
    subject: 'Your CommonJam sign-in code',
    text:
      'Enter ' +
      code +
      ' in CommonJam to sign in. Your code expires in ten minutes. If you didn’t request this code, ignore this email.',
    template: env.JAM_LOGIN_TEMPLATE ? { id: env.JAM_LOGIN_TEMPLATE, variables: { CODE: code } } : undefined,
  })
}

async function sendCode(req: Request, store: Store, email: string, headers: Headers) {
  const { env, scope, now, db, local } = store
  check(local || mailConfigured(env), 'Email sign-in is not configured on this site yet.', 503)
  // The per-network limit is lower than the per-address one, so one stranger
  // asking for codes can't stop the member from getting theirs.
  await throttle(store, 'mail:' + email + ':' + network(req), local ? 25 : MAIL_PER_NETWORK, 10 * 60_000)
  await throttle(store, 'mail-network:' + network(req), local ? 600 : MAIL_PER_NETWORK_HOURLY, 3600_000)
  await throttle(store, 'mail:' + email, local ? 25 : MAIL_PER_ADDRESS, 10 * 60_000)
  const challenge = crypto.randomUUID()
  // Use the usual cookie and response for non-members without sending mail
  // or storing their addresses in the login table.
  if (!invited(store, email)) {
    setCookie(headers, store, 'cj_challenge', challenge, 600)
    return
  }
  const code = generateCode()
  const proof = await digest(email + ':' + challenge + ':' + code)
  const key = await digest(challenge)
  // A new request retires this browser's earlier code. Codes requested from
  // other browsers stay valid.
  await db.batch([
    db
      .prepare('DELETE FROM jam_challenges WHERE scope=? AND digest=?')
      .bind(scope, await digest(cookie(req, 'cj_challenge'))),
    db
      .prepare('INSERT INTO jam_challenges(scope,digest,email,proof,attempts,expires) VALUES(?,?,?,?,0,?)')
      .bind(scope, key, email, proof, now + 600_000),
  ])
  if (!local && env.JAM_FROM) {
    const sent = await deliverCode(env, email, code).catch(() => {
      console.error('CommonJam mail transport error')
      return false
    })
    if (!sent) {
      await db
        .prepare('DELETE FROM jam_challenges WHERE scope=? AND digest=?')
        .bind(scope, key)
        .run()
      check(false, 'We couldn’t send a code. Try again in a few minutes.', 503)
    }
  }
  setCookie(headers, store, 'cj_challenge', challenge, 600)
  return local ? code : undefined
}

function chosenHandle(s: State, requested: string | undefined) {
  check(requested === undefined || typeof requested === 'string', 'Choose a valid handle.')
  const name = requested?.trim()
    ? handle(requested).toLowerCase()
    : 'reader_' + crypto.randomUUID().slice(0, 8)
  const reserved = ['admin', 'staff', 'deleted', 'editor', 'commonjam', 'moderator', 'northlamp', 'jules']
  for (const p of s.projects) {
    reserved.push(
      p.finder,
      p.maker ?? '',
      p.owner ?? '',
      ...p.comments.map((c) => c.by),
      ...p.sources.map((l) => l.by || '')
    )
  }
  check(
    !reserved.some((v) => v.toLowerCase() === name),
    'That username is already credited. Choose another.',
    409
  )
  return name
}

async function accountHandle(store: Store, s: State, email: string, requested?: string) {
  const { db, scope } = store
  const saved = await db
    .prepare('SELECT handle FROM jam_accounts WHERE scope=? AND email=?')
    .bind(scope, email)
    .first<string>('handle')
  if (saved) return { name: saved, saved: true }
  const name = chosenHandle(s, requested)
  const unavailable = await db
    .prepare('SELECT 1 FROM jam_accounts WHERE scope=? AND handle=?')
    .bind(scope, name)
    .first()
  check(!unavailable, 'That username is already taken. Choose another.', 409)
  return { name, saved: false }
}

async function redeem(store: Store, s: State, action: Extract<Action, { type: 'redeem' }>): Promise<Actor> {
  const { db, scope, now } = store
  check(scope === 'beta', 'Invitations are only available in the private beta.', 403)
  const invalid = 'This invitation has expired or is no longer valid.'
  check(typeof action.token === 'string' && /^[a-f0-9]{64}$/.test(action.token), invalid, 401)
  const key = await digest(action.token)
  const grant = await db
    .prepare('SELECT email,staff FROM jam_invites WHERE scope=? AND digest=? AND expires>?')
    .bind(scope, key, now)
    .first<{ email: string; staff: number }>()
  check(grant && invited(store, grant.email), invalid, 401)
  const { name } = await accountHandle(store, s, grant.email, action.handle)
  // Recheck the exact grant inside one transaction. A racing redemption can't
  // create another account, and a handle conflict doesn't burn the invitation.
  const match = 'scope=? AND digest=? AND email=? AND staff=? AND expires>?'
  const values = [scope, key, grant.email, grant.staff, now]
  const [, consumed] = await db.batch([
    db
      .prepare(
        'INSERT OR IGNORE INTO jam_accounts(scope,email,handle) SELECT scope,email,? FROM jam_invites WHERE ' +
          match
      )
      .bind(name, ...values),
    db
      .prepare(
        'DELETE FROM jam_invites WHERE ' + match +
          ' AND EXISTS (SELECT 1 FROM jam_accounts WHERE scope=? AND email=? AND handle=?)'
      )
      .bind(...values, scope, grant.email, name),
  ])
  check(consumed.meta.changes === 1, invalid, 401)
  return { handle: name, staff: grant.staff === 1 && reviewer(store, grant.email) }
}

async function verify(
  req: Request,
  store: Store,
  s: State,
  action: Extract<Action, { type: 'login' }>
) {
  const { db, scope, now } = store
  check(store.local || mailConfigured(store.env), 'Email sign-in is not configured on this site yet.', 503)
  const email = emailAddress(action.email)
  const challenge = cookie(req, 'cj_challenge')
  check(
    challenge && typeof action.code === 'string' && /^\d{6}$/.test(action.code),
    'Enter your six-digit code in the browser that requested it.',
    401
  )
  const proof = await digest(email + ':' + challenge + ':' + action.code)
  const key = await digest(challenge)
  // Check proof before checking account existence or name availability.
  const challengeError = 'This code is incorrect or has expired. Try again or request a new code.'
  const accepted = await db
    .prepare(
      'UPDATE jam_challenges SET attempts=attempts+(proof<>?) WHERE scope=? AND digest=? AND email=? AND expires>? AND attempts<? RETURNING proof=? AS matched'
    )
    .bind(proof, scope, key, email, now, CODE_ATTEMPTS, proof)
    .first<number>('matched')
  check(accepted && invited(store, email), challengeError, 401)
  const account = await accountHandle(store, s, email, action.handle)
  // Exactly one attempt can consume a matching code, even if two requests
  // reach the name check concurrently.
  const used = await db
    .prepare('DELETE FROM jam_challenges WHERE scope=? AND digest=? AND proof=? AND expires>? AND attempts<?')
    .bind(scope, key, proof, now, CODE_ATTEMPTS)
    .run()
  check(used.meta.changes === 1, challengeError, 401)
  return { email, ...account }
}

// A new email has a short-lived, browser-bound registration until its owner
// chooses a handle or skips. A handle is the permanent key on all activity.
async function beginSignup(store: Store, email: string, headers: Headers) {
  const token = crypto.randomUUID()
  const signup = crypto.randomUUID()
  await store.db
    .prepare('INSERT INTO jam_signups(scope,digest,email,expires) VALUES(?,?,?,?)')
    .bind(store.scope, await digest(token + ':' + signup), email, store.now + 600_000)
    .run()
  setCookie(headers, store, 'cj_signup', token, 600)
  return signup
}

async function finishSignup(
  req: Request,
  store: Store,
  s: State,
  action: Extract<Action, { type: 'finish-signup' }>
) {
  const { db, scope, now } = store
  const token = cookie(req, 'cj_signup')
  const expired = 'Your sign-in expired. Start again.'
  check(token && typeof action.signup === 'string' && /^[a-f0-9-]{36}$/.test(action.signup), expired, 401)
  const key = await digest(token + ':' + action.signup)
  const email = await db
    .prepare('SELECT email FROM jam_signups WHERE scope=? AND digest=? AND expires>?')
    .bind(scope, key, now)
    .first<string>('email')
  check(email && invited(store, email), expired, 401)
  const { name } = await accountHandle(store, s, email, action.handle)
  // A handle collision keeps the verified registration available for a retry.
  const [, consumed] = await db.batch([
    db
      .prepare(
        'INSERT OR IGNORE INTO jam_accounts(scope,email,handle) SELECT scope,email,? FROM jam_signups WHERE scope=? AND digest=? AND expires>?'
      )
      .bind(name, scope, key, now),
    db
      .prepare(
        'DELETE FROM jam_signups WHERE scope=? AND digest=? AND expires>? AND EXISTS (SELECT 1 FROM jam_accounts WHERE scope=? AND email=? AND handle=?)'
      )
      .bind(scope, key, now, scope, email, name),
  ])
  check(consumed.meta.changes === 1, 'That username was just taken. Try another.', 409)
  return { handle: name, staff: reviewer(store, email) }
}

export async function auth(
  req: Request,
  store: Store,
  s: State,
  actor: Actor | null,
  action: Action,
  headers: Headers
) {
  const { db, scope, now } = store
  if (action.type === 'email')
    return { actor, loginCode: await sendCode(req, store, emailAddress(action.email), headers) }
  if (action.type === 'github-start') {
    const seed = crypto.randomUUID()
    const githubUrl = await startGithub(store, seed)
    setCookie(headers, store, '__Host-cj_github', seed, 600)
    return { actor, githubUrl }
  }
  if (action.type === 'demo') {
    check(store.local, 'Demo accounts run only on this computer.', 403)
    actor = localProfiles[oneOf(action.as, ['reader', 'maker', 'reviewer'])]
  } else if (action.type === 'login' || action.type === 'github-login') {
    let account
    if (action.type === 'login') {
      account = await verify(req, store, s, action)
      setCookie(headers, store, 'cj_challenge', '', 0)
    } else {
      const email = await githubEmail(store, cookie(req, '__Host-cj_github'), action.state, action.code)
      account = { email, ...(await accountHandle(store, s, email)) }
      setCookie(headers, store, '__Host-cj_github', '', 0)
    }
    const { name, email, saved } = account
    if (!saved) {
      if (action.type === 'github-login' || action.onboard === true)
        return { actor, signup: await beginSignup(store, email, headers) }
      // Keep already-open email forms and older clients working.
      const created = await db
        .prepare('INSERT OR IGNORE INTO jam_accounts(scope,email,handle) VALUES(?,?,?)')
        .bind(scope, email, name)
        .run()
      check(created.meta.changes === 1, 'Request a fresh code and try another username.', 409)
    }
    actor = { handle: name, staff: reviewer(store, email) }
  } else if (action.type === 'finish-signup') {
    actor = await finishSignup(req, store, s, action)
  } else if (action.type === 'redeem') {
    actor = await redeem(store, s, action)
  } else if (action.type === 'logout') {
    actor = null
  } else return
  await db
    .prepare('DELETE FROM jam_sessions WHERE scope=? AND digest=?')
    .bind(scope, await digest(cookie(req, 'cj_session')))
    .run()
  if (action.type !== 'login') setCookie(headers, store, 'cj_challenge', '', 0)
  if (action.type !== 'github-login' && cookie(req, '__Host-cj_github'))
    setCookie(headers, store, '__Host-cj_github', '', 0)
  if (cookie(req, 'cj_signup')) setCookie(headers, store, 'cj_signup', '', 0)
  const days = actor && !actor.staff && scope === 'live' ? 90 : 14
  const token = actor ? crypto.randomUUID() : ''
  if (actor) {
    await db
      .prepare('INSERT INTO jam_sessions(scope,digest,handle,staff,expires) VALUES(?,?,?,?,?)')
      .bind(scope, await digest(token), actor.handle, Number(actor.staff), now + days * DAY)
      .run()
  }
  setCookie(headers, store, 'cj_session', token, actor ? days * 86400 : 0)
  return { actor }
}

// Everything outside the catalogue that identifies a member. Each statement
// runs only if the matching catalogue change won, in the same transaction.
export async function accountRemoval(
  store: Store,
  member: string,
  revision: string,
  published: string[] = []
) {
  const { db, scope } = store
  const won = ' AND EXISTS (SELECT 1 FROM jam_head WHERE scope=? AND revision=?)'
  const address = '(SELECT email FROM jam_accounts WHERE scope=? AND handle=?)'
  const byEmail = ['jam_challenges', 'jam_logins', 'jam_invites', 'jam_signups'].map((table) =>
    db
      .prepare('DELETE FROM ' + table + ' WHERE scope=? AND email=' + address + won)
      .bind(scope, scope, member, scope, revision)
  )
  const byHandle = ['jam_sessions', 'jam_accounts'].map((table) =>
    db
      .prepare('DELETE FROM ' + table + ' WHERE scope=? AND handle=?' + won)
      .bind(scope, member, scope, revision)
  )
  const events = db
    .prepare('DELETE FROM jam_events WHERE scope=? AND actor=?' + won)
    .bind(scope, await accountKey(scope, member), scope, revision)
  const drafts = db
    .prepare(
      'DELETE FROM jam_covers WHERE scope=? AND by_handle=? AND id NOT IN (SELECT value FROM json_each(?))' +
        won
    )
    .bind(scope, member, JSON.stringify(published), scope, revision)
  const covers = db
    .prepare('UPDATE jam_covers SET by_handle=NULL WHERE scope=? AND by_handle=?' + won)
    .bind(scope, member, scope, revision)
  return [...byEmail, events, drafts, covers, ...byHandle]
}

// Measurement refers to members only by this digest.
export function accountKey(scope: string, member: string) {
  return digest(scope + '/account/' + member)
}
