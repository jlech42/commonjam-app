import test from 'node:test'
import assert from 'node:assert/strict'
import { catalogue, discover, fromGitHub, fromHN, parseList, rank, toCSV } from '../scripts/source.mjs'

test('compare the destination and evidence with curated work, keeping related projects distinct', async () => {
  const projects = await catalogue()
  assert.ok(projects.every((p) => !p.demo))
  const rows = parseList([
    'mpump.live/?utm_medium=social',
    'studio.example.org\thttps://github.com/GDAMDAM/mpump.git',
    'studio.example.org/app\thttps://github.com/gdamdam/mpump/blob/main/docs.md\tOther work',
  ].join('\n'))
  const { queue, listed } = rank(rows, projects)
  assert.deepEqual(listed.map((l) => l.project), ['mpump', 'mpump'])
  assert.equal(queue.length, 1)
  assert.equal(queue[0].title, 'Other work')
  assert.ok(queue[0].related.some((s) => s.includes('Same repository')))
})

test('prioritize contribution opportunities, retain alternate links, and flag related titles instead of discarding them', () => {
  const rows = parseList([
    'example.org/draw?utm_medium=social\tx.com/author/status/321',
    'example.org/draw\tgithub.com/author/tool\tArt studio\tauthor\tDrawing app, contributions welcome',
    'example.org/draft\t\tArt studio',
    'example.org/draft#/gallery',
    'twitter.com/author/status/321',
  ].join('\n'))
  const { queue } = rank(rows, [{ title: 'Art studio', url: 'example.net', sources: [] }])
  assert.equal(queue.length, 3)
  assert.equal(queue[0].url, 'https://example.org/draw')
  assert.deepEqual(queue[0].sources, ['https://github.com/author/tool', 'https://x.com/author/status/321'])
  assert.deepEqual(queue[0].related, ['Same title — Art studio'])
  assert.ok(queue[0].reasons.includes('Contribution request'))
})

test('safe CSV with no spreadsheet formulas and no private URLs', () => {
  assert.throws(() => parseList('https://localhost'), /line 1/)
  assert.throws(() => parseList('# note\nexample.org\thttp://private.local'), /line 2/)
  const csv = toCSV(rank(parseList('example.org\t\t=1+1\t@person\t"Hello", world'), []))
  assert.ok(csv.includes('"\'=1+1"'))
  assert.ok(csv.includes('"\'@person"'))
  assert.ok(csv.includes('"""Hello"", world"'))
})

test('discovery only requests fixed public providers and tolerates partial failure', async () => {
  const calls = []
  const { results, warnings } = await discover({ hackerNews: true, gitHub: true, limit: 3 }, async (url, init) => {
    calls.push(url.hostname)
    assert.equal(init.redirect, 'error')
    if (url.hostname === 'api.github.com') {
      if (url.searchParams.get('q').includes('creative-coding')) return new Response('', { status: 429 })
      return Response.json({ items: [
        { html_url: 'https://github.com/a/b', homepage: 'http://localhost', owner: { login: 'a' } },
      ] })
    }
    assert.equal(url.hostname, 'hacker-news.firebaseio.com')
    if (url.pathname.endsWith('/showstories.json')) return Response.json([99, 'https://example.org', 2, 3, 4])
    if (url.pathname.endsWith('/99.json')) return Response.json({
      type: 'story', id: 99, title: 'Show HN: Playground', text: '<p>Open source drawing tool</p>',
      url: 'https://example.org/?utm_medium=social',
    })
    return Response.json(null)
  })
  assert.equal(calls.length, 6)
  assert.equal(warnings.length, 1)
  assert.match(warnings[0], /429/)
  assert.equal(results.length, 2)
  assert.equal(results[0].url, 'https://github.com/a/b')
  assert.equal(results[1].url, 'https://example.org/')
  assert.equal(results[1].evidence, 'https://news.ycombinator.com/item?id=99')
  assert.equal(results[1].note, 'Open source drawing tool')
  assert.equal(fromHN({ id: 1, type: 'story', title: 'Unrelated' }), undefined)
  assert.equal(fromGitHub({ html_url: 'github.com/a/b', fork: true }), undefined)
})
