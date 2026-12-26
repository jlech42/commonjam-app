import { withGithubStats } from './github-stats'
import { env } from 'cloudflare:workers'
import type { Snapshot } from '@/lib/jam'
import { openStore, load, renderSnapshot } from './store'

// This is the only data suitable for the public server-rendered shell.
// A signed-in viewer's private snapshot is fetched separately, without cache.
export async function readPublic(request: Request): Promise<Snapshot> {
  const store = await openStore(request, env)
  const {s}=await load(store)
  return withGithubStats(store, renderSnapshot(store, s, null),s.blocked)
}
