import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { readSnapshot } from '@/lib/server/page'
import CommonJam from '@/components/jam/site'
import { cardVersion } from '@/components/jam/artwork'
import shareCards from '@/lib/share-cards.json'
import { activeInvite, homeDescription, homeTitle, shareImage, siteOrigin, tagline, type Snapshot } from '@/lib/jam'

export const dynamic = 'force-dynamic'
type Props = {
  params: Promise<{ path?: string[] }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { origin, initial, time } = await readSnapshot()
  const [route, id, part, request] = (await params).path || []
  const item = route === 'project' && initial && [...initial.projects, ...(initial.archive || [])].find((p) => p.id === (initial.redirects[id] || id))
  const site = (initial && siteOrigin(initial)) ?? origin
  let title = homeTitle
  let description = homeDescription
  let image = shareImage
  if (item) {
    const invite = part === 'request' && item.invitations.find((i) => i.id === request)
    title = (invite ? invite.title : item.title) + (item.demo ? ' · CommonJam demo' : ' · CommonJam')
    description = invite
      ? (activeInvite(item, time)?.id === invite.id ? invite.terms : 'Request closed') +
        ' · ' +
        item.title +
        ' · ' +
        invite.detail
      : item.summary
    // A listing without a current card keeps the general CommonJam image.
    const version = (shareCards as Record<string, string>)[item.id]
    if (initial && siteOrigin(initial) && !invite && version === cardVersion(item))
      image = '/art/share/' + item.id + '.jpg?v=birds-' + version
  } else if (route === 'collection' && initial?.collection?.length) {
    title = initial.collection.length + ' open source projects · CommonJam'
    description = 'Explore a collection of open source projects picked by CommonJam and meet the people who made them.'
  } else if (route === 'people' && id) {
    title = decoded(id) + ' · CommonJam'
    description = 'See public credits for making projects, sharing finds and adding sources on CommonJam.'
  } else if (route === 'submissions' || route === 'review') {
    title = (route === 'submissions' ? 'My submissions' : 'Review queue') + ' · CommonJam'
    description = 'Sign in to CommonJam to continue.'
  } else if (!route && (await searchParams).help !== undefined) {
    title = 'Ways to contribute · CommonJam'
    description = 'Find ways to help open source projects, with or without code. See what you’ll need and where to start.'
  } else if (route && initial && !exists(initial, [route, id])) {
    title = 'Page not found · CommonJam'
    description = 'This page may have moved or been taken down.'
  }
  // The hosted render may receive a loopback host from the Worker proxy.
  const url = site + image
  const hidden =
    !!initial?.demo || !!initial?.beta || !!(item && item.archived) ||
    route === 'submissions' ||
    route === 'review' ||
    (route === 'people' && !credited(initial, decoded(id))) ||
    (!!route && !item && route !== 'people' && route !== 'collection')
  return {
    title,
    description,
    robots: hidden ? { index: false, follow: false } : undefined,
    openGraph: {
      title,
      description,
      siteName: 'CommonJam',
      images: [{ url, width: 1200, height: 630, alt: image === shareImage ? tagline : title }],
    },
    twitter: { card: 'summary_large_image', title, description, images: [url] },
  }
}

function decoded(segment = '') {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

// Only list profiles of people with public work, not every address someone tries.
function credited(initial: Snapshot | null, name: string) {
  return !!initial?.projects.some((p) => [p.maker, p.finder, p.owner].includes(name))
}

// Decide on the server so that unknown addresses return a real 404.
function exists({ projects, redirects, collection, trial, archive }: Snapshot, [route, id]: string[]) {
  // Trial visitors can hold projects that only their own browser knows about.
  if (trial || !route || route === 'review' || route === 'submissions') return true
  if (route === 'project') return [...projects, ...(archive || [])].some((p) => p.id === (Object.hasOwn(redirects, id) ? redirects[id] : id))
  if (route === 'people') return !!id
  return route === 'collection' && id === 'try' && !!collection?.length
}

export default async function Page({ params, searchParams }: Props) {
  const [{ initial, time }, segments, query] = await Promise.all([readSnapshot(), params, searchParams])
  if (initial && !exists(initial, segments.path || [])) notFound()
  const q = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) if (typeof value === 'string') q.set(key, value)
  const path = '/' + (segments.path || []).map(encodeURIComponent).join('/')
  return <CommonJam initial={initial} path={path + (q.size ? '?' + q : '')} time={time} />
}
