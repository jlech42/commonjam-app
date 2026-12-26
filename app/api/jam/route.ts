import { decide } from '@/lib/server/job-review'
import { withGithubStats } from '@/lib/server/github-stats'
import { env, waitUntil } from 'cloudflare:workers'
import type { Action, Snapshot } from '@/lib/jam'
import { accountRemoval, auth, current, network, setCookie, throttle } from '@/lib/server/accounts'
import { alertReviewers, pending } from '@/lib/server/alerts'
import { apply, removeMember } from '@/lib/server/actions'
import { coverResponse } from '@/lib/server/inspect'
import { check, identifier, Problem, publicUrl } from '@/lib/server/checks'
import { enforceDiscovery, launchStats } from '@/lib/server/discovery'
import { eventRow, metrics, signal } from '@/lib/server/metrics'
import { commit, load, openStore, renderSnapshot } from '@/lib/server/store'

async function decode(request: Request): Promise<Action> {
  const url = new URL(request.url)
  const origin = request.headers.get('origin')
  check(
    (!origin || origin === url.origin) &&
      !['cross-site', 'same-site'].includes(request.headers.get('sec-fetch-site') || ''),
    'Use this site to make changes.',
    403
  )
  check(
    request.headers.get('Content-Type')?.split(';')[0]?.trim().toLowerCase() === 'application/json',
    'Send a JSON action.'
  )
  const limit = 32_768
  check(
    request.body && Number(request.headers.get('content-length') ?? 0) <= limit,
    'Shorten the submitted details.',
    413
  )
  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let raw = '',
    size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > limit) {
      await reader.cancel()
      throw new Problem('Shorten the submitted details.', 413)
    }
    raw += decoder.decode(value, { stream: true })
  }
  try {
    const body = JSON.parse(raw + decoder.decode())
    if (body && typeof body.type === 'string') return body
  } catch {
    /* Invalid requests all use the same client error below. */
  }
  throw new Problem('Send a valid action.')
}

async function handle(request: Request) {
  const headers = new Headers({
    'Cache-Control': 'private, no-store',
    Vary: 'Cookie',
    'X-Content-Type-Options': 'nosniff',
  })
  try {
    const input = request.method === 'POST' ? await decode(request) : undefined
    const store = await openStore(request, env)
    check(store.env.JAM_TRIAL !== '1' || !input, 'This preview only accepts reads.', 405)
    const { now, demo, db, local } = store
    let actor = await current(request, store)
    let message: string | undefined
    const signIn: Pick<Snapshot, 'githubUrl' | 'loginCode' | 'signup'> = {}
    if (input) {
      const exempt = input.type === 'logout' || input.type === 'event'
      check(!store.readOnly || exempt, 'CommonJam is temporarily read-only. Please try again later.', 503)
      if (store.readOnly && input.type === 'event') return Response.json({ ok: true }, { headers })
      // Beta guests can browse, request a code and sign in. Keep all catalogue
      // writes, including reports, behind the invite gate. Guest reports use email.
      const signingIn = ['email', 'login', 'redeem', 'github-start', 'github-login', 'finish-signup'].includes(
        input.type
      )
      if (store.scope === 'beta' && !actor && !exempt && !signingIn)
        throw new Problem('Sign in with an invited email address to continue.', 403)
      if (store.ingestionPaused && input.type === 'submit' && input.data?.kind !== 'report')
        throw new Problem('New submissions are on hold. Reports are still open.', 503)
      const ip = network(request)
      if (input.type !== 'logout') {
        const group = input.type === 'event' ? 'views' : signingIn ? 'auth' : 'writes'
        await throttle(
          store,
          group + ':' + ip,
          local ? 600 : group === 'views' ? 240 : group === 'auth' ? 15 : 60,
          60_000
        )
        if (!local && input.type === 'submit')
          await throttle(store, 'submissions:' + (actor?.handle || ip), 20, 3600_000)
      }
      if (Math.random() < 0.01) {
        await db.batch(
          ['jam_sessions', 'jam_challenges', 'jam_logins', 'jam_invites', 'jam_limits', 'jam_oauth', 'jam_signups'].map((table) =>
            db.prepare('DELETE FROM ' + table + ' WHERE expires<?').bind(now)
          )
        )
      }
    }
    let currentState = await load(store)
    const cover = new URL(request.url).searchParams.get('cover')
    if (!input && cover) return coverResponse(store, actor, currentState.s, identifier(cover))
    if ((input?.type === 'submit' || input?.type === 'review') && input.data?.kind === 'project' && input.data.cover) {
      const id = identifier(input.data.cover)
      const owner = input.type === 'submit' ? actor?.handle :
        currentState.s.receipts.find((r) => r.id === input.id && r.data.kind === 'project' && r.data.cover === id)?.by
      check(owner && await db.prepare('SELECT 1 FROM jam_covers WHERE scope=? AND id=? AND by_handle=? AND url=?')
        .bind(store.scope, id, owner, publicUrl(input.data.url)).first(), 'Remove the old preview or check the project link again.', 409)
    }
    if (input?.type === 'event') {
      // Cookie-free, site-wide totals. No reader, session, source URL or project identifier.
      if (store.env.JAM_OPEN === '1' && input.event === 'original' && !actor?.staff &&
          request.headers.get('DNT') !== '1' && request.headers.get('Sec-GPC') !== '1' &&
          !/bot|crawler|spider|slurp|preview|headless|curl|wget|monitor/i.test(request.headers.get('user-agent') || '') &&
          renderSnapshot(store, currentState.s, null).projects.some(p => p.id === input.project)) {
        await db.prepare('INSERT INTO jam_open_counts(scope,day,opens) VALUES(?,?,1) ON CONFLICT(scope,day) DO UPDATE SET opens=opens+1')
          .bind(store.scope, Math.floor(now / 86400000)).run()
      }
      const row = await eventRow(store, request, actor, headers, signal(currentState.s, input), input)
      if (row) await row.run()
      return Response.json({ ok: true }, { headers })
    }
    if (input?.type === 'review-job') {
      check(actor?.staff && store.env.JAM_OPEN === '1', 'Reviewer access required.', 403)
      const view = await withGithubStats(store, renderSnapshot(store, currentState.s, actor), currentState.s.blocked)
      await decide(store, view, input)
      message = input.decision === 'approved' ? 'Job approved.' : 'Job declined.'
    } else if (input) {
      const session = await auth(request, store, currentState.s, actor, input, headers)
      if (input.type === 'delete-account') {
        check(actor, 'Sign in to delete your account.', 401)
        check(!actor.staff, 'Reviewer accounts are removed by the site administrator.', 403)
        check(input.confirm === actor.handle, 'Type your handle to confirm.')
        for (let attempt = 0; ; attempt++) {
          removeMember(currentState.s, actor.handle)
          const next = crypto.randomUUID()
          if (await commit(store, currentState, next, ...(await accountRemoval(store, actor.handle, next, currentState.s.projects.flatMap(p => p.cover ? [p.cover] : []))))) break
          check(attempt < 3, 'The feed is busy. Try that change again.', 409)
          currentState = await load(store)
        }
        actor = null
        setCookie(headers, store, 'cj_session', '', 0)
        message = 'Your account has been deleted.'
      } else if (session) {
        actor = session.actor
        signIn.loginCode = session.loginCode
        signIn.githubUrl = session.githubUrl
        signIn.signup = session.signup
      } else {
        for (let attempt = 0; ; attempt++) {
          if (store.env.JAM_OPEN === '1') {
            if (input.type === 'idea' && store.ingestionPaused) throw new Problem('Ideas are on hold. Try again later.', 503)
            enforceDiscovery(input, currentState.s, renderSnapshot(store, currentState.s, null))
          }
          const waiting = pending(currentState.s)
          const change = apply({ s: currentState.s, actor, now, demo }, input)
          message = change.message
          if (!change.event) break
          const next = crypto.randomUUID()
          const event = await eventRow(store, request, actor, headers, change, input, next)
          const extra = event ? [event] : []
          if (input.type === 'submit' && input.data.kind === 'project' && input.data.cover)
            extra.push(db.prepare('UPDATE jam_covers SET added=NULL WHERE scope=? AND id=? AND added IS NOT NULL AND EXISTS (SELECT 1 FROM jam_head WHERE scope=? AND revision=?)')
              .bind(store.scope, input.data.cover, store.scope, next))
          if (await commit(store, currentState, next, ...extra)) {
            // Reviewers don't need an email about their own submissions. The
            // response never waits for this one.
            if (!actor?.staff) waitUntil(alertReviewers(store, waiting, pending(currentState.s)))
            break
          }
          check(attempt < 3, 'The feed is busy. Try that change again.', 409)
          currentState = await load(store)
        }
      }
    }
    const result = await withGithubStats(store, renderSnapshot(store, currentState.s, actor),currentState.s.blocked)
    if (actor?.staff && store.env.JAM_ANALYTICS !== '0') result.metrics = await metrics(store)
    if (actor?.staff && store.env.JAM_OPEN === '1') {
      const opens = await db.prepare('SELECT COALESCE(SUM(opens),0) AS total FROM jam_open_counts WHERE scope=? AND day>=?')
        .bind(store.scope, Math.floor(now / 86400000) - 6).first<number>('total')
      result.launch = { ...launchStats(currentState.s, result, now), opens: opens ?? 0 }
    }
    Object.assign(result, signIn)
    if (message) result.message = message
    return Response.json(result, { headers })
  } catch (error) {
    if (error instanceof Problem)
      return Response.json({ error: error.message }, { status: error.status, headers })
    // Never put request payloads, auth codes or moderation details in logs.
    console.error('CommonJam request failed', error instanceof Error ? error.name : 'unknown error')
    return Response.json(
      { error: 'CommonJam couldn’t reach the database. Please try again.' },
      { status: 503, headers }
    )
  }
}

export async function GET(request: Request) {
  return handle(request)
}
export async function POST(request: Request) {
  return handle(request)
}
