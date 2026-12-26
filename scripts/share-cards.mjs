// Draws the link preview for every hosted listing with the Share panel's own
// card code, then records which version of each listing was drawn.
import { build } from 'esbuild'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'
import { projectRoot } from './sites-env.mjs'

let chromium
try {
  ;({ chromium } = createRequire(import.meta.url)('playwright'))
} catch {
  throw new Error('Install Playwright with Chromium to draw share cards.')
}

const { outputFiles } = await build({
  stdin: {
    contents:
      "export { addDecemberEdition } from './lib/server/december-edition'; export { paint } from './components/jam/card'; export { cardVersion } from './components/jam/artwork'; export { editorialState } from './lib/editorial'; export { tagline, homeDescription } from './lib/jam'",
    resolveDir: projectRoot,
  },
  bundle: true,
  define: { __COMMONJAM_SOURCE_PUBLIC__: 'true', 'process.env.NODE_ENV': '"production"' },
  format: 'iife',
  globalName: 'cards',
  jsx: 'automatic',
  platform: 'browser',
  write: false,
})

const font = "@font-face{font-family:'Bricolage Grotesque';src:url(/fonts/BricolageGrotesque-Variable.woff2);font-weight:200 800}@font-face{font-family:'DM Sans';src:url(/fonts/DMSans-Variable.woff2);font-weight:100 1000}"
const types = { '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' }
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.route('**/*', async (route) => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: `<style>${font}</style>` })
    const body = await readFile(path.join(projectRoot, 'public', pathname)).catch(() => null)
    return body
      ? route.fulfill({ contentType: types[path.extname(pathname)], body })
      : route.fulfill({ status: 404 })
  })
  await page.goto('http://cards.test/')
  await page.addScriptTag({ content: outputFiles[0].text })
  await page.setViewportSize({ width: 1200, height: 630 })
  await page.addStyleTag({ content: `
    body { margin: 48px 54px; background: #ff533d; color: #1b1817 }
    h1 { margin: 86px 0 32px; width: 640px; font: 800 88px/1 "Bricolage Grotesque";
         font-variation-settings: 'opsz' 96; letter-spacing: -.01em }
    p { margin: 0; width: 570px; font: 600 36px/1.15 "DM Sans"; text-wrap: balance }
    aside { position: absolute; width: 478px; right: 54px; top: 120px }
  ` })
  await page.evaluate(async () => {
    document.body.innerHTML = '<img src="/art/signature-ink.svg" width="334"><h1></h1><p></p><aside><img src="/art/lookout-ink.svg" width="478"></aside>'
    document.querySelector('h1').textContent = window.cards.tagline
    document.querySelector('p').textContent = window.cards.homeDescription
    await Promise.all([...document.images].map(img => img.decode()))
    await document.fonts.ready
  })
  await page.screenshot({ path: path.join(projectRoot, 'public/art/share.png') })
  if (process.argv.includes('--site-only')) {
    console.log('Drew the general CommonJam card.')
  } else {
    await drawListings(page)
  }
} finally {
  await browser.close()
}

async function drawListings(page) {
  const ids = await page.evaluate(() => {
    const state = window.cards.editorialState()
    window.cards.addDecemberEdition(state)
    window.listings = state.projects
    return window.listings.map((p) => p.id)
  })
  const folder = path.join(projectRoot, 'public/art/share')
  await mkdir(folder, { recursive: true })
  const versions = {}
  for (const id of ids) {
    const { data, version } = await page.evaluate(async (id) => {
      const p = window.listings.find((p) => p.id === id)
      const canvas = Object.assign(document.createElement('canvas'), { width: 1200, height: 630 })
      await window.cards.paint(canvas, p, false)
      return { data: canvas.toDataURL('image/jpeg', 0.86), version: window.cards.cardVersion(p) }
    }, id)
    await writeFile(path.join(folder, id + '.jpg'), Buffer.from(data.split(',')[1], 'base64'))
    versions[id] = version
  }
  for (const file of await readdir(folder)) if (!versions[path.parse(file).name]) await rm(path.join(folder, file))
  await writeFile(path.join(projectRoot, 'lib/share-cards.json'), JSON.stringify(versions, null, 2) + '\n')
  console.log('Drew ' + ids.length + ' share cards.')
}
