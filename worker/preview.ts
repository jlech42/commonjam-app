// Share transport, asset and content protections across the hosted targets.
export type Target = 'trial' | 'beta' | 'live'
export async function preview(request: Request, assets: Fetcher, render: () => Promise<Response>, target: Target) {
  const beta = target === 'beta'
  const url = new URL(request.url)
  if (beta) {
    if (url.hostname !== 'beta.commonjam.com') return new Response('Unknown host', { status: 421 })
    if (url.protocol !== 'https:') {
      url.protocol = 'https:'
      return Response.redirect(url, 308)
    }
  } else if (
    url.hostname === 'www.commonjam.com' ||
    (url.hostname === 'commonjam.com' && url.protocol !== 'https:')
  ) {
    url.protocol = 'https:'
    url.host = 'commonjam.com'
    url.port = ''
    return new Response(null, {
      status: 308,
      headers: {
        Location: url.href,
        'Strict-Transport-Security': 'max-age=31536000',
      },
    })
  }
  if (!beta && url.hostname !== 'commonjam.com') return new Response('Unknown host', { status: 421 })
  if (['GET', 'HEAD'].includes(request.method)) {
    if (target === 'live' && /^\/beta-guide\/?$/.test(url.pathname))
      return Response.redirect(new URL('/guide', url), 302)
    // The beta uses invitations and analytics cookies, unlike the public site.
    if (beta && /^\/privacy\/?$/.test(url.pathname))
      return Response.redirect(new URL('/beta-guide#privacy', url), 302)
    if (beta && /^\/guide\/?$/.test(url.pathname))
      return Response.redirect(new URL('/beta-guide', url), 302)
  }
  const apiWrite = target !== 'trial' && url.pathname === '/api/jam' && request.method === 'POST'
  if (!apiWrite && !['GET', 'HEAD'].includes(request.method)) {
    return new Response('Method not allowed.', { status: 405, headers: { Allow: 'GET, HEAD' } })
  }
  const file = /^\/(art\/|fonts\/|_next\/static\/|favicon\.svg$|visits\.js$)/.test(url.pathname)
  const source = file ? await assets.fetch(request) : await render()
  let response = new Response(source.body, source)
  const h = response.headers
  h.set('Strict-Transport-Security', 'max-age=31536000')
  if (!h.has('Referrer-Policy')) h.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  h.set('X-Content-Type-Options', 'nosniff')
  h.set('X-Frame-Options', 'DENY')
  if (target !== 'live') h.set('X-Robots-Tag', 'noindex, nofollow')
  h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()')
  if (!file || !response.ok) h.set('Cache-Control', 'private, no-store')
  else if (url.pathname.startsWith('/_next/static/'))
    h.set('Cache-Control', 'public, max-age=31536000, immutable')
  if (h.get('content-type')?.includes('text/html')) {
    const nonce = crypto.randomUUID().replaceAll('-', '')
    h.set(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        beta ? "connect-src 'self'" : "connect-src 'self' https://jlech.com/visit",
        "script-src 'self' 'nonce-" + nonce + "'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:",
        "media-src 'self' data: blob:",
        "worker-src 'self' blob:",
        "object-src 'none'",
        "base-uri 'none'",
        "frame-src 'none'",
        "frame-ancestors 'none'",
        "form-action 'self'",
        'upgrade-insecure-requests',
      ].join('; ')
    )
    if (request.method !== 'HEAD')
      response = new HTMLRewriter()
        .on('script', {
          element(el) {
            el.setAttribute('nonce', nonce)
          },
        })
        .transform(response)
  }
  return response
}
