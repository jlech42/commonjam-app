import assert from 'node:assert/strict'

export async function checkStyles(html, get) {
  const styles = new Set(html.match(/\/_next\/static\/css\/[\w-]+\.css/g))
  assert.ok(styles.size, 'Missing website stylesheets')
  for (const path of styles) {
    const response = await get(path)
    assert.equal(response.status, 200, path)
    assert.match(response.headers.get('content-type') || '', /^text\/css\b/, path)
    assert.ok((await response.text()).trim(), 'Empty stylesheet ' + path)
  }

  // A rollout can briefly expose a new URL before an edge has its asset.
  const missing = await get('/_next/static/css/missing-stylesheet.css')
  assert.equal(missing.status, 404)
  assert.match(missing.headers.get('cache-control') || '', /no-store/)
}
