import type { MetadataRoute } from 'next'
import { projectPath, siteOrigin } from '@/lib/jam'
import { readSnapshot } from '@/lib/server/page'

export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { initial } = await readSnapshot()
  const origin = initial?.live && siteOrigin(initial)
  if (!origin) return []
  return [
    { url: origin + '/' },
    ...(initial.collection?.length ? [{ url: origin + '/collection/try' }] : []),
    { url: origin + '/guide' },
    { url: origin + '/terms' },
    { url: origin + '/privacy' },
    ...initial.projects
      .filter((p) => !p.unavailable)
      .map((p) => ({ url: origin + projectPath(p.id), lastModified: new Date(p.updates[0]?.added ?? p.listed) })),
  ]
}
