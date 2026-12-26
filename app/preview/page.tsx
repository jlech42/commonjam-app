import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { Viewports } from './viewports'

export const dynamic = 'force-dynamic'
export const metadata = {
  title: 'Mobile preview · CommonJam',
  robots: { index: false, follow: false },
}

// A local review surface. The frame uses the same site, session and browser history.
export default async function Preview() {
  const host = (await headers()).get('host') || ''
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/.test(host)) notFound()
  return <Viewports />
}
