import { check, emailAddress } from './checks'
import { githubEnabled, type Store } from './store'

const callback = 'https://commonjam.com/api/auth/github/callback'
const unavailable = 'GitHub sign-in is unavailable. Try email instead.'
const expired = 'This GitHub sign-in expired. Start again.'
const provider = 'GitHub couldn’t sign you in. Try again or use email.'

async function sha256(value: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}

// The browser keeps the random seed in an HttpOnly cookie. Neither the
// verifier nor the OAuth access token is exposed to the page.
export async function startGithub(store: Store, seed: string) {
  check(githubEnabled(store), unavailable, 503)
  const state = crypto.randomUUID()
  const url = new URL('https://github.com/login/oauth/authorize')
  url.search = new URLSearchParams({
    client_id: store.env.JAM_GITHUB_CLIENT_ID!,
    redirect_uri: callback,
    scope: 'user:email',
    state,
    code_challenge: await sha256(await sha256(seed)),
    code_challenge_method: 'S256',
  }).toString()
  await store.db
    .prepare('INSERT INTO jam_oauth(scope,digest,expires) VALUES(?,?,?)')
    .bind(store.scope, await sha256(state + ':' + seed), store.now + 600_000)
    .run()
  return url.href
}

export async function githubEmail(store: Store, seed: string, state: string, code: string) {
  check(githubEnabled(store), unavailable, 503)
  check(
    seed &&
      typeof state === 'string' &&
      /^[a-f0-9-]{36}$/.test(state) &&
      typeof code === 'string' &&
      /^[a-zA-Z0-9_-]{1,256}$/.test(code),
    expired,
    401
  )
  const used = await store.db
    .prepare('DELETE FROM jam_oauth WHERE scope=? AND digest=? AND expires>?')
    .bind(store.scope, await sha256(state + ':' + seed), store.now)
    .run()
  check(used.meta.changes === 1, expired, 401)
  const headers = { Accept: 'application/json', 'User-Agent': 'CommonJam' }
  // The Workers runtime supports manual redirects. Reject every non-2xx response.
  const options = { redirect: 'manual' as const, signal: AbortSignal.timeout(15_000) }
  const response = await fetch('https://github.com/login/oauth/access_token', {
    ...options,
    method: 'POST',
    headers,
    body: new URLSearchParams({
      client_id: store.env.JAM_GITHUB_CLIENT_ID!,
      client_secret: store.env.JAM_GITHUB_CLIENT_SECRET!,
      code,
      code_verifier: await sha256(seed),
      redirect_uri: callback,
    }),
  }).catch(() => null)
  check(response?.ok, provider, 502)
  const token = await response.json<{ access_token?: string }>().catch(() => null)
  check(typeof token?.access_token === 'string' && token.access_token, provider, 401)
  const emails = await fetch('https://api.github.com/user/emails?per_page=100', {
    ...options,
    headers: { ...headers, Authorization: 'Bearer ' + token.access_token },
  }).catch(() => null)
  check(emails?.ok, provider, 502)
  const list = await emails.json<{ email: string; verified: boolean; primary: boolean }[]>().catch(() => null)
  const primary = Array.isArray(list) && list.find((item) => item?.primary === true && item.verified === true)
  check(primary, 'Verify your primary email on GitHub or continue with email.', 403)
  return emailAddress(primary.email)
}
