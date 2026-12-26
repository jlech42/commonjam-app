import { test } from 'node:test'
import assert from 'node:assert/strict'
import { access, readFile, readdir } from 'node:fs/promises'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: { contents: "export * from './components/jam/artwork'", resolveDir: process.cwd() },
  bundle: true,
  format: 'esm',
  write: false,
})
const { cardVersion } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64')
)

test('every recorded share card has an image, and edits to a listing retire its card', async () => {
  const cards = JSON.parse(await readFile('lib/share-cards.json', 'utf8'))
  for (const id of Object.keys(cards)) await access('public/art/share/' + id + '.jpg')
  assert.equal((await readdir('public/art/share')).length, Object.keys(cards).length)
  const listing = { title: 'Water', maker: 'mina', finder: 'CommonJam', image: '3' }
  assert.equal(cardVersion(listing), cardVersion({ ...listing, summary: 'Ignored' }))
  for (const change of [{ title: 'Fire' }, { maker: 'eva' }, { image: '4' }])
    assert.notEqual(cardVersion(listing), cardVersion({ ...listing, ...change }))
})

test('Bird logos share the same wordmark and respect reduced motion', async () => {
  const svg = name => readFile('public/art/' + name + '.svg', 'utf8')
  const primary = await svg('signature-primary')
  const reverse = await svg('signature-reverse')
  const ink = await svg('signature-ink')
  const wordmark = logo => [...logo.matchAll(/fill-rule="evenodd" d="([^"]+)"/g)].map(match => match[1])
  assert.ok(wordmark(primary).length > 0)
  for (const logo of [primary, reverse, ink]) {
    assert.deepEqual(wordmark(logo), wordmark(primary))
    assert.match(logo, /viewBox="-23 0 1002 140"/)
  }
  for (const logo of [primary, reverse, await svg('lookout-primary')]) {
    assert.match(logo, /#ff533d/)
    assert.match(logo, /prefers-reduced-motion:reduce[^}]+animation:none/)
  }
  assert.doesNotMatch(ink, /#ff533d|animation:/)
  const icon = await readFile('public/favicon.svg', 'utf8')
  assert.equal(icon, await svg('favicon'))
  assert.match(icon, /prefers-color-scheme:dark/)
  assert.doesNotMatch(icon, /<line|animation:/)
})
