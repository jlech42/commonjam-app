import { cache } from 'react'
import { headers } from 'next/headers'
import { readPublic } from './public'
import type { Snapshot } from '@/lib/jam'

// Share previews and SSR use the same public projection. Membership and review
// notes are only fetched by the browser in a private no-store response.
export const readSnapshot = cache(async () => {
  const h = await headers()
  const host = h.get('host') || ''
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/.test(host)
  const origin = local
    ? 'http://' + host
    : /^[\w.-]+(:[0-9]{1,5})?$/.test(host)
      ? 'https://' + host
      : 'https://commonjam.invalid'
  let initial: Snapshot | null = null
  try {
    initial = await readPublic(new Request(origin))
  } catch (err) {
    console.error('Unable to load public feed', err instanceof Error ? err.message : 'Database unavailable')
  }
  return { origin, initial, time: Date.now() }
})
