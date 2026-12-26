import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const read = file => readFileSync(file, 'utf8')

test('Contributor documentation, screenshots and local links are present', () => {
  for (const file of [
    'README.md', 'CONTRIBUTING.md', 'GOVERNANCE.md', 'AGENTS.md', 'CODE_OF_CONDUCT.md',
    'SECURITY.md', 'NOTICES.md', 'ROADMAP.md', 'MANIFESTO.md', 'BRAND.md', 'PRODUCT.md',
    'VERIFY.md', 'ARCHITECTURE.md', 'CHANGELOG.md', 'CONTRIBUTORS.md',
    ...readdirSync('docs').filter(f => f.endsWith('.md')).map(f => 'docs/' + f),
  ]) {
    for (const [, target] of read(file).matchAll(/\]\(([^)]+)\)/g)) {
      if (/^[a-z]+:/i.test(target)) continue
      const [path, anchor] = target.split('#')
      const dest = path ? resolve(dirname(file), path) : file
      assert.ok(existsSync(dest), file + ' links to a missing path ' + target)
      if (anchor && dest.endsWith('.md')) {
        const headings = [...read(dest).matchAll(/^#+ (.+)$/gm)].map(([, h]) =>
          h.toLowerCase().replace(/[^\w -]/g, '').replaceAll(' ', '-'))
        assert.ok(headings.includes(anchor), file + ' links to a missing heading ' + target)
      }
    }
  }
})

test('The published phone task, license and checks have matching destinations', () => {
  const pkg = JSON.parse(read('package.json'))
  assert.equal(pkg.license, 'AGPL-3.0-only')
  assert.match(read('LICENSE'), /GNU AFFERO GENERAL PUBLIC LICENSE\s+Version 3, 19 November 2007/)
  assert.match(read('CONTRIBUTING.md'), /^## Try it on a phone$/m)
  const policy = JSON.parse(read('.github/branch-protection.json'))
  const workflow = read('.github/workflows/check.yml')
  for (const check of policy.required_status_checks.checks) {
    assert.ok(workflow.includes('name: ' + check.context + '\n'))
  }
  const dryRun = './node_modules/.bin/wrangler deploy --config dist/server/wrangler.json --dry-run'
  assert.ok(workflow.includes('run: ' + dryRun + '\n'))
  assert.doesNotMatch(workflow.replace(dryRun, ''), /pull_request_target|secrets\.|wrangler (deploy|versions)/)
  assert.match(workflow, /permissions:\s+contents: read/)
})
