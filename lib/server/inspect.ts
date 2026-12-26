import { canonical, group, type Actor, type State } from './model'
import type { Store } from './store'

// Existing approved covers and private drafts still use the original access checks.
export async function coverResponse(store: Store, actor: Actor | null, s: State, id: string) {
  const row = await store.db.prepare('SELECT by_handle,url,jpeg FROM jam_covers WHERE scope=? AND id=?')
    .bind(store.scope, id).first<{ by_handle: string; url: string; jpeg: ArrayBuffer | number[] }>()
  if (!row || (!actor?.staff && row.by_handle !== actor?.handle &&
    (s.blocked.includes(row.url) || !s.projects.some((p) => p.cover === id && p.url === row.url &&
      canonical(s, p.id) === p.id && !group(s, p.id).some((part) => part.unavailable)))))
    return new Response(null, { status: 404 })
  return new Response(new Uint8Array(row.jpeg), { headers: {
    'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store',
    'Cross-Origin-Resource-Policy': 'same-origin',
  } })
}
