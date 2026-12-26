import { FeedLink, InfoHeader } from '@/components/info-page'

// This fallback is serialized even on successful pages. Keep it independent of the catalog.
export default function NotFound() {
  return (
    <>
      <InfoHeader />
      <main className="empty">
        <span className="empty-birds" aria-hidden="true" />
        <h1>We couldn’t find this page.</h1>
        <p>It may have moved or been taken down.</p>
        <FeedLink href="/" className="solid">Discover projects</FeedLink>
      </main>
    </>
  )
}
