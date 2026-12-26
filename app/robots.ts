import type { MetadataRoute } from 'next'

// The trial and beta stay out of search through their noindex headers, which
// crawlers can only see if they may fetch the page.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', disallow: ['/api/', '/review', '/submissions'] },
    sitemap: 'https://commonjam.com/sitemap.xml',
  }
}
