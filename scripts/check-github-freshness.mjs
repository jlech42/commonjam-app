// Only read the public feed. A stopped scheduler cannot report its own failure.
const response = await fetch('https://commonjam.com/api/jam', { signal: AbortSignal.timeout(20000) })
if (!response.ok) throw new Error('Feed HTTP ' + response.status)
const { projects, live } = await response.json()
if (!live) throw new Error('Live directory unavailable')
const eligible = projects.filter(p => !p.unavailable && !p.archived && !p.frozen && !p.demo && p.license &&
  p.sources.some(s => s.role === 'Repository' && /^https:\/\/github\.com\//i.test(s.url)))
if (!eligible.length) throw new Error('No GitHub listings in live directory')
const now = Date.now()
for (const [field, hours] of [['githubStats', 2], ['community', 6]]) {
  const stale = eligible.filter(p => {
    const checked = p[field]?.checked
    return !Number.isFinite(checked) || checked > now + 60000 || now - checked > hours * 3600000
  })
  console.log(field, eligible.length - stale.length, 'of', eligible.length, 'current')
  if (stale.length) {
    console.error('Missing or stale ' + field, JSON.stringify(stale.map(p => p.id)))
    process.exitCode = 1
  }
}
