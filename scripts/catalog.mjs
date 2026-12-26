import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { createRequire } from 'node:module'

const { outputFiles } = await build({
  stdin: { resolveDir: process.cwd(), contents: `
    import { editorialState } from './lib/editorial'
    import { snapshot } from './lib/server/model'
    import { addDecemberEdition } from './lib/server/december-edition'
    import { discover, withoutUnasked } from './lib/server/discovery'
    export { scan, channels } from './lib/server/leads'
    export { filterCandidates } from './lib/server/job-review'
    export { fetchCommunity } from './lib/server/github-community'
    export { applyChecks } from './lib/server/source-checks'
    export { repoName } from './lib/server/github-stats'
    export { sourcePlan, issueRevision } from './lib/server/source-plan'
    export { jobs, recipeVersion } from './lib/how-to-help'
    const state = editorialState(false)
    addDecemberEdition(state)
    const at = Date.UTC(2026, 11, 26, 18)
    export const projects = withoutUnasked(discover(snapshot(state, null, false, at), state), at).projects
  ` },
  platform: 'node', format: 'cjs', bundle: true, write: false,
  define: { __COMMONJAM_SOURCE_PUBLIC__: 'false' },
})
const out = {}
Function('module', 'require', outputFiles[0].text)(out, createRequire(import.meta.url))
const { projects, jobs, repoName, sourcePlan, issueRevision, recipeVersion } = out.exports
const file = 'lib/server/catalog-evidence.json'
const saved = JSON.parse(readFileSync(file, 'utf8'))
const communityFile = 'lib/server/community-baseline.json'
const starsFile = 'lib/server/github-launch.json'
const community = JSON.parse(readFileSync(communityFile, 'utf8'))
const stars = JSON.parse(readFileSync(starsFile, 'utf8'))
const mode = process.argv[2]
const refresh = mode === '--refresh'
async function github(path) {
  const fields = path.endsWith('/contents') ? 'map({name})'
    : path.includes('/commits?') ? 'map({sha, author: {type: .author.type}, commit: {message: .commit.message, author: {date: .commit.author.date}}})'
      : path.includes('/contributors?') ? 'map({})'
        : path.includes('/issues?state=open&per_page=100') ? 'map({number,title,body,state,pull_request,labels,assignees})' : ''
  const args = ['api', path, ...(fields ? ['--jq', fields] : [])]
  for (let attempt = 1; ; attempt++) {
    try {
      const { stdout } = await promisify(execFile)('gh', args, { maxBuffer: 16 * 1024 * 1024, timeout: 45000 })
      return JSON.parse(stdout)
    } catch (error) {
      if (attempt === 3 || error.message.includes('HTTP 404')) throw error
      await new Promise(resolve => setTimeout(resolve, 1000 * attempt))
    }
  }
}
const fingerprint = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const selected = mode === '--discover' ? undefined : process.argv[3]
const actual = {}
const queue = []
for (const p of projects.toSorted((a,b) => a.id.localeCompare(b.id, 'en'))) {
  const repo = repoName(p)
  const plans = jobs(p)
  assert.ok(repo && !actual[repo], 'Missing or duplicate repository for ' + p.id)
  const checks = sourcePlan(p, repo)
  assert.ok(checks.some(c => c.kind === 'license'), p.id + ' needs license evidence')
  assert.ok(!plans.length || checks.some(c => c.url === plans[0].url), p.id + ' needs job evidence')
  const recipe = fingerprint(plans)
  const prior = saved[repo]
  if (selected && selected !== p.id) {
    assert.equal(prior?.recipe, recipe, 'Also review ' + p.id)
  }
  const record = { id: p.id, recipeVersion, recipe, checks, checked: prior?.checked,
    ...(prior?.snapshot && { snapshot: prior.snapshot }) }
  actual[repo] = record
  for (const check of checks) {
    if (!check.path) continue
    if (!refresh || (selected && p.id !== selected)) {
      assert.ok(Number.isSafeInteger(prior?.checked), 'Missing verification time for ' + p.id)
      check.revision = prior?.checks.find(c => c.path === check.path && c.url === check.url)?.revision
      assert.ok(check.revision, 'Missing evidence for ' + check.url)
      continue
    }
    queue.push(async () => {
      const item = await github('repos/' + repo + '/' + check.path)
      if (check.kind === 'issue') {
        assert.ok(item.state === 'open' && !item.pull_request && !item.assignees.length, check.url + ' is unavailable')
        check.revision = await issueRevision(item)
      } else if (Array.isArray(item) && check.path.startsWith('issues?')) check.revision = 'available'
      else {
        assert.match(item.sha, /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/, check.url)
        check.revision = item.sha
      }
      if (prior?.checks.find(c => c.url === check.url)?.revision !== check.revision) console.log('Review', check.url)
    })
  }
}
if (refresh) {
  assert.ok(queue.length, 'Select a listed project ID')
  const errors = []
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (queue.length) await queue.shift()().catch(error => errors.push(error.message.slice(0, 240)))
  }))
  if (errors.length) throw new Error(errors.join('\n'))
  for (const row of Object.values(actual)) if (!selected || row.id === selected) row.checked = Date.now()
  writeFileSync(file, JSON.stringify(actual, null, 2) + '\n')
  console.log('Inspect the diff and review changed sources before committing.')
} else if (mode === '--rebuild') {
  // Only permit existing evidence to be reused for an editorial change.
  for (const [repo, row] of Object.entries(actual)) {
    for (const check of row.checks) assert.ok(saved[repo].checks.some(c =>
      c.url === check.url && c.path === check.path && c.kind === check.kind && c.revision === check.revision))
  }
  await snapshot(false, true)
  writeFileSync(file, JSON.stringify(actual, null, 2) + '\n')
} else {
  assert.deepEqual(actual, saved, 'Catalog or instructions changed. Review the diff and refresh the affected records.')
  console.log('Replayed ' + projects.length + ' projects and their reviewed job plans.')
  if (mode === '--discover') await discoverJobs(process.argv.slice(3))
  else if (['--snapshot', '--replay', '--seed'].includes(mode)) await snapshot(mode === '--snapshot')
  else await snapshot(false, true)
}

// Capture public facts locally. The same normalizer and job builder run in the
// Worker. Replaying never contacts GitHub or writes production data.
async function snapshot(capture, baseline = false) {
  const output = 'work/catalog-snapshot.json'
  const rows = capture || baseline ? {} : JSON.parse(readFileSync(output, 'utf8'))
  if (baseline) {
    for (const repo of Object.keys(saved)) {
      const row = stars.repositories.find(r => r.repo === repo)
      assert.ok(row && community[repo], 'Missing activity for ' + repo)
      rows[repo] = {
        community: community[repo], fingerprint: saved[repo].snapshot,
        githubStats: { created: Date.parse(row.createdAt), stars: row.stars, checked: Date.parse(row.checkedAt || stars.checkedAt) },
      }
    }
  }
  const pending = projects.filter(p => capture ? !selected || p.id === selected : Object.hasOwn(rows, repoName(p)))
  assert.ok(pending.length, 'No matching projects')
  const count = pending.length
  let total = 0
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (pending.length) {
      const p = pending.shift()
      const repo = repoName(p)
      if (capture) {
        const meta = await github('repos/' + repo)
        assert.ok(meta.private === false && !meta.archived && meta.full_name.toLowerCase() === repo, repo)
        const issue = saved[repo].checks.find(c => c.kind === 'issue')
        const checked = Date.now()
        const community = await out.exports.fetchCommunity(repo, checked, new Headers(),
          issue && Number(issue.path.split('/')[1]), undefined, async url => {
            assert.ok(url.startsWith('https://api.github.com/repos/' + repo + '/'))
            return Response.json(await github(url.slice('https://api.github.com/'.length)))
          })
        rows[repo] = { community, githubStats: { created: Date.parse(meta.created_at), stars: meta.stargazers_count, checked } }
      }
      const input = rows[repo]
      const project = { ...p, ...structuredClone(input) }
      const view = { projects: [project], health: [] }
      out.exports.applyChecks(view, project, repo, new Map(), input.community.checked, [])
      const plans = jobs(project)
      const hash = fingerprint(plans)
      if (mode === '--rebuild') actual[repo].snapshot = hash
      else if (capture) input.fingerprint = hash
      else assert.equal(hash, input.fingerprint, 'Job instructions drifted for ' + repo)
      total += plans.length
      const warnings = view.health.filter(h => !h.reason.startsWith('First check pending'))
      if (!baseline) console.log(p.id, plans.length, warnings.map(h => h.reason).join(', '))
    }
  }))
  assert.equal(Object.keys(rows).length, count)
  if (capture) {
    mkdirSync('work', { recursive: true })
    writeFileSync(output, JSON.stringify(rows, null, 2) + '\n')
  }
  if (mode === '--seed') {
    assert.equal(count, projects.length, 'Capture the complete catalog first')
    const readings = new Map(stars.repositories.map(r => [r.repo, r]))
    for (const [repo, facts] of Object.entries(rows)) {
      saved[repo].snapshot = facts.fingerprint
      community[repo] = facts.community
      const { created, checked, stars } = facts.githubStats
      readings.set(repo, { repo, createdAt: new Date(created).toISOString(), stars, checkedAt: new Date(checked).toISOString() })
    }
    const lines = [...readings.keys()].sort().map(key => '    ' + JSON.stringify(readings.get(key))
      .replaceAll('":', '": ').replaceAll(',"', ', "'))
    writeFileSync(starsFile, '{\n  "checkedAt": "' + stars.checkedAt + '",\n  "repositories": [\n' +
      lines.join(',\n') + '\n  ]\n}\n')
    writeFileSync(file, JSON.stringify(saved, null, 2) + '\n')
    writeFileSync(communityFile, JSON.stringify(community, null, 2) + '\n')
  }
  console.log(capture ? 'Captured' : 'Replayed', total, 'jobs across', count, 'projects.')
}

// Read-only preview using the local GitHub CLI. No inference or review writes.
async function discoverJobs(ids) {
  const pending = projects.filter(p => !ids.length || ids.includes(p.id))
  assert.ok(pending.length && ids.every(id => pending.some(p => p.id === id)), 'Use published project IDs')
  const results = {}
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (pending.length) {
      const p = pending.shift()
      const repo = repoName(p)
      const meta = await github('repos/' + repo)
      assert.ok(meta.private === false && !meta.archived && meta.full_name.toLowerCase() === repo, repo)
      const read = async (url, init) => {
        if (url === 'https://api.github.com/graphql') {
          const { query, variables } = JSON.parse(init.body)
          const { stdout } = await promisify(execFile)('gh', ['api', 'graphql', '-f', 'query=' + query,
            '-f', 'owner=' + variables.owner, '-f', 'repo=' + variables.repo], { maxBuffer: 8 * 1024 * 1024, timeout: 30000 })
          return Response.json(JSON.parse(stdout))
        }
        assert.ok(url.startsWith('https://api.github.com/repos/' + repo + '/'))
        try {
          return Response.json(await github(url.slice('https://api.github.com/'.length)))
        } catch (error) {
          if (error.message.includes('HTTP 404')) return new Response(null, { status: 404 })
          throw error
        }
      }
      const items = []
      const issue = saved[repo].checks.find(c => c.kind === 'issue')
      await out.exports.fetchCommunity(repo, Date.now(), new Headers(), issue && Number(issue.path.split('/')[1]),
        undefined, read, { project: p.id, items })
      const failures = []
      for (const channel of out.exports.channels) {
        if (channel === 'discussions' && !meta.has_discussions) continue
        try {
          items.push(...await out.exports.scan(p.id, repo, channel, new Headers(), 'local-cli', read))
        } catch {
          failures.push(channel)
        }
      }
      const candidates = out.exports.filterCandidates(p, items, [])
      results[p.id] = { repo, candidates, failures }
      console.log(p.id, candidates.length, 'candidates', failures.length ? 'unavailable ' + failures.join(', ') : '')
    }
  }))
  mkdirSync('work', { recursive: true })
  const sorted = Object.fromEntries(Object.keys(results).sort().map(k => [k, results[k]]))
  writeFileSync('work/contribution-leads.json', JSON.stringify(sorted, null, 2) + '\n')
}
