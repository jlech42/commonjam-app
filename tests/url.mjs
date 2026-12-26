import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeUrl, findMatches, sameUrl } from '../lib/url.ts'

test('public links keep IDs, encoded values and fragment routes, stripping only known tracking fields', () => {
  assert.equal(
    normalizeUrl(' ExAmple.com/item?x=a%20b&fbclid=43&ID=7&x=z&utm_source=news#/play '),
    'https://example.com/item?x=a%20b&ID=7&x=z#/play'
  )
  assert.equal(normalizeUrl('https://example.com/ä'), 'https://example.com/%C3%A4')
  assert.equal(
    normalizeUrl('https://www.youtube.com/watch?v=ABC&si=temp&t=7'),
    'https://www.youtube.com/watch?v=ABC&t=7'
  )
  assert.equal(
    normalizeUrl('https://github.com/a/b/blob/main/foo.md#usage'),
    'https://github.com/a/b/blob/main/foo.md#usage'
  )
})

test('malformed links, credentials, IP literals and local addresses are refused', () => {
  for (const address of [
    '',
    null,
    'https://',
    'https://staff',
    'mailto:test@example.com',
    'http://news.ycombinator.com',
    'https://localhost.',
    'https://box.local',
    'host.lan',
    'https://127.0.0.1',
    '10.1.2.3',
    'https://[::1]',
    'https://user@example.com',
    'https://hello world.com',
    '//example.com',
  ]) {
    assert.equal(normalizeUrl(address), '', String(address))
  }
})

test('compare known aliases and explain related links without conflating them', () => {
  assert.ok(sameUrl('twitter.com/maker/status/789', 'x.com/maker/status/789?s=20'))
  assert.ok(sameUrl('old.reddit.com/r/test/comments/abc/post/', 'redd.it/abc'))
  assert.ok(!sameUrl('reddit.com/r/test/comments/abc/post/xyz', 'redd.it/abc'))
  assert.ok(sameUrl('youtu.be/aB3', 'youtube.com/watch?v=aB3'))
  assert.ok(!sameUrl('example.com/?id=1', 'example.com/?id=2'))
  assert.ok(!sameUrl('example.com/#/one', 'example.com/#/two'))
  assert.ok(!sameUrl('', ''))
  const projects = [
    {
      title: 'Walking through Penn Station',
      maker: 'northlamp',
      url: 'https://station.example.com',
      sources: [{ url: 'https://github.com/NorthLamp/Station' }],
    },
  ]
  assert.equal(findMatches(projects, 'github.com/northlamp/station.git')[0].exact, true)
  assert.equal(findMatches(projects, 'github.com/northlamp/station/docs')[0].exact, false)
  assert.equal(
    findMatches(projects, 'example.com', 'Walking through old Penn Station')[0].reason,
    'Similar title'
  )
  assert.equal(findMatches(projects, 'example.com', '', '@northlamp')[0].reason, 'Same maker')
  assert.equal(findMatches(projects, 'example.com').length, 0)
})
