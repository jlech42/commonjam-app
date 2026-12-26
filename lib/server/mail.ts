import type { Bindings } from './store'

type Message = {
  to: string[]
  subject: string
  text: string
  template?: { id: string; variables: Record<string, string> }
}

export function mailConfigured(env: Bindings) {
  return !!(env.JAM_FROM && (env.RESEND_API_KEY || env.JAM_EMAIL))
}

// Resolves to whether the provider accepted the message.
export async function deliver(env: Bindings, kind: 'signin' | 'review', { template, ...message }: Message) {
  const from = env.JAM_FROM
  if (!from) return false
  if (env.RESEND_API_KEY) {
    const body = JSON.stringify(template ? { from, to: message.to, template } : { from, ...message })
    // A fresh ID for each message. Never derive it from an address, sign-in
    // challenge or code, or log those values during a retry.
    const headers = {
      Authorization: 'Bearer ' + env.RESEND_API_KEY,
      'Content-Type': 'application/json',
      'Idempotency-Key': kind + '/' + crypto.randomUUID(),
      'User-Agent': 'CommonJam/1.0 (https://commonjam.com)',
    }
    const deadline = Date.now() + 14_000
    for (let attempt = 0; attempt < 3; attempt++) {
      const remaining = deadline - Date.now()
      if (remaining < 500) return false
      const response = await fetch('https://api.resend.com/emails', {
        // The pinned Workers runtime rejects redirect: 'error' before sending.
        // Never forward Authorization. The non-2xx handling below rejects redirects.
        method: 'POST', redirect: 'manual', headers, body,
        signal: AbortSignal.timeout(Math.min(4500, remaining)),
      }).catch(() => undefined)
      if (response?.ok) {
        const result = await response.json<{ id?: string }>().catch(() => null)
        if (!result?.id) {
          console.error('CommonJam mail response missing ID')
          return false
        }
        console.info('Resend accepted CommonJam ' + kind, result.id)
        return true
      }
      // Avoid logging request bodies, credentials or provider messages containing personal data.
      const error = await response?.json<{ name?: string }>().catch(() => null)
      const category = error?.name && /^[a-z_]{3,64}$/.test(error.name) ? error.name : 'unknown'
      console.error('CommonJam mail failure', response?.status ?? 'network', category)
      if (response && response.status !== 429 && response.status < 500) return false
      if (attempt === 2) return false
      const retry = response?.headers.get('retry-after')
      const minimum = retry && /^\d+$/.test(retry) ? Number(retry) * 1000 : Date.parse(retry || '') - Date.now()
      const delay = Math.max(300 * 2 ** attempt, minimum || 0)
      if (Date.now() + delay >= deadline) return false
      await new Promise((resolve) => setTimeout(resolve, delay))
    }
    return false
  }
  for (const to of message.to) {
    const sent = await env.JAM_EMAIL?.send({ from, to, subject: message.subject, text: message.text })
    if (!sent?.messageId) return false
  }
  return true
}
