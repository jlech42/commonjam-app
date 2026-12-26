import { sourceRepository } from '../lib/jam'
import { refreshGithubStats } from '../lib/server/github-stats'
import { load, openStore, renderSnapshot, type Bindings } from '../lib/server/store'
import { preview } from './preview'
import handler from 'vinext/server/fetch-handler'

const worker = {
  async scheduled(controller: ScheduledController, env: Bindings) {
    if (controller.cron !== '* * * * *') return
    if (env.JAM_LIVE !== '1' || env.JAM_OPEN !== '1' || env.JAM_READ_ONLY === '1') return
    const store = await openStore(new Request('https://commonjam.com/'), env)
    const { s } = await load(store)
    const view = renderSnapshot(store, s, null)
    await refreshGithubStats(store, view.projects, s.blocked)
  },
  fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext) {
    if (!sourceRepository && new URL(request.url).pathname === '/art/share/commonjam.jpg')
      return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } })
    const render = () => handler.fetch(request, env, ctx)
    const hosted = env as Cloudflare.Env & { JAM_BETA?: string; JAM_LIVE?: string; JAM_TRIAL?: string; ASSETS: Fetcher }
    if (hosted.JAM_BETA === '1') return preview(request, hosted.ASSETS, render, 'beta')
    if (hosted.JAM_LIVE === '1') return preview(request, hosted.ASSETS, render, 'live')
    return hosted.JAM_TRIAL === '1' ? preview(request, hosted.ASSETS, render, 'trial') : render()
  },
}

export default worker
