// The sign-in window has no opener. Only the original tab listens on this
// random channel, so its current project, draft and pending action stay intact.
// The server independently checks the state, browser cookie and PKCE proof.
export function GET() {
  return new Response(
    `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>GitHub sign-in · CommonJam</title></head>
<body style="font:1rem/1.5 system-ui;text-align:center;padding:12vh 16px;background:#fffaf3">
<h1>CommonJam</h1><p>Return to the tab where you started signing in.</p>
<script>
  const params = new URLSearchParams(location.search)
  history.replaceState(null, '', location.pathname)
  const state = params.get('state')
  if (/^[a-f0-9-]{36}$/.test(state)) {
    const channel = new BroadcastChannel('cj-github-' + state)
    channel.postMessage({code: params.get('code')})
    channel.close()
    window.close()
  }
</script></body></html>`,
    {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    }
  )
}
