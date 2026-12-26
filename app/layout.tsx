import type { Metadata } from 'next'
import { homeDescription, homeTitle } from '@/lib/jam'
import './globals.css'
import '../components/jam/explore.css'
import '../components/jam/ideas.css'
import '../components/workflows/workflows.css'
import './identity.css'

export const metadata: Metadata = {
  metadataBase: new URL('https://commonjam.com'),
  title: homeTitle,
  description: homeDescription,
  icons: { icon: '/favicon.svg?v=4', apple: '/art/touch.png?v=4' },
  openGraph: {
    title: homeTitle,
    description: homeDescription,
    images: [{ url: '/art/share.png?v=5', width: 1200, height: 630, alt: 'CommonJam. Open source worth sharing.' }],
  },
}
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link
          rel="preload"
          as="font"
          href="/fonts/DMSans-Variable.woff2"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link rel="preload" as="font" href="/fonts/BricolageGrotesque-Variable.woff2" type="font/woff2" crossOrigin="anonymous" />
        <meta name="theme-color" content="#fffaef" />
      </head>
      <body>
        <script async data-sites="commonjam.com" src="/visits.js"></script>
        {children}
      </body>
    </html>
  )
}
