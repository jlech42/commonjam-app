// Repeatable row budget using local D1, synthetic history and no network.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { build } from 'esbuild'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'

const bundle = await build({
  stdin: { contents: `
    export { schema } from './lib/server/store'
    export { githubProjects } from './lib/server/github-projects'
    export { refreshGithubStats, withGithubStats } from './lib/server/github-stats'
  `, resolveDir: process.cwd() },
  platform: 'node', format: 'cjs', packages: 'external', write: false, bundle: true,
})
const out = { exports: {} }
Function('module', 'require', bundle.outputFiles[0].text)(out, createRequire(import.meta.url))
const { schema, githubProjects, refreshGithubStats, withGithubStats } = out.exports
const instance = new Miniflare(convertV4MiniflareOptions({ modules: true, script: 'export default {}', cf: false, d1Databases: ['DB'], d1Persist: false }))
const original = globalThis.fetch
try {
  const db = await instance.getD1Database('DB')
  await db.batch(schema.map(sql => db.prepare(sql)))
  const start = Date.UTC(2027, 1, 17, 0)
  const created = start - 60 * 86400000
  const template = githubProjects()[0]
  const projects = Array.from({ length: 30 }, (_, i) => {
    const id = 'project-' + i, url = 'https://github.com/example/' + id
    return { ...template, id, sources: [{ role: 'Repository', url }],
      license: { ...template.license, url: url + '/blob/main/LICENSE' } }
  })
  const slot = start / 3600000
  const fixture = `WITH RECURSIVE repos(i) AS (SELECT 0 UNION ALL SELECT i+1 FROM repos WHERE i<29),
    hours(h) AS (SELECT ${slot - 384} UNION ALL SELECT h+1 FROM hours WHERE h<${slot - 1})`
  await db.prepare(`${fixture} INSERT INTO jam_github_hourly
    SELECT 'live',h,'example/project-'||i,${created},h-${slot}+500,h*3600000,NULL FROM repos,hours`).run()
  await db.prepare(`INSERT INTO jam_github_stars SELECT scope,hour/24,repo,created,stars,checked
    FROM jam_github_hourly WHERE hour%24=23`).run()
  // Stagger document checks across a six-hour window. Keep one decided
  // source and a larger set of private drafts in the queue.
  const channels = ['readme', 'CONTRIBUTING.md', '.github/CONTRIBUTING.md', 'ROADMAP.md', 'docs/ROADMAP.md', 'issues']
  for (const [index, channel] of channels.entries()) {
    const checked = `(${start} - ((i*12+${index*2})%360)*60000)`
    await db.prepare(`${fixture} INSERT INTO jam_lead_scans
      SELECT 'live','project-'||i,'example/project-'||i,?,${checked},${checked},
      CASE WHEN ? IN ('readme','CONTRIBUTING.md','ROADMAP.md') THEN
        json_array(json_object('id',?||i,'kind','document','url','https://example.org/'||i)) ELSE '[]' END FROM repos`)
      .bind(channel, channel, channel).run()
  }
  await db.prepare(`INSERT INTO jam_lead_reviews SELECT scope,json_extract(data,'$[0].id'),'pending',2,NULL,NULL
    FROM jam_lead_scans WHERE data!='[]'`).run()
  await db.prepare("UPDATE jam_lead_reviews SET status='declined' WHERE id='readme1'").run()
  let reads = 0, writes = 0
  function count(result) {
    reads += result.meta.rows_read
    writes += result.meta.rows_written
    return result
  }
  const store = { now: start, scope: 'live', env: { JAM_OPEN: '1', AI: {} }, db: {
    prepare: sql => ({ bind: (...args) => {
      const statement = db.prepare(sql).bind(...args)
      return { statement, all: async () => count(await statement.all()), run: async () => count(await statement.run()) }
    } }),
    batch: async batch => (await db.batch(batch.map(q => q.statement))).map(count),
  } }
  globalThis.fetch = async url => {
    const [, , owner, name, path] = new URL(url).pathname.split('/')
    if (!path) return Response.json({ full_name: owner + '/' + name, private: false,
      created_at: new Date(created).toISOString(), stargazers_count: 500 })
    if (path === 'readme' || (path === 'contents' && url.endsWith('/LICENSE')))
      return Response.json({ sha: 'a'.repeat(40) })
    if (path === 'contents' && !url.endsWith('/contents')) return new Response(null, { status: 404 })
    return Response.json([])
  }
  const view = () => withGithubStats(store, { live: true, projects: structuredClone(projects) })
  const tick = minute => {
    store.now = start + minute * 60000
    return refreshGithubStats(store, projects)
  }
  for (let m = 0; m < 60; m++) await tick(m)
  reads = writes = 0
  const hours = process.argv.includes('--day') ? 24 : 1
  for (let m = 60; m < (hours + 1) * 60; m++) await tick(m)
  const scheduler = { hours, reads, writes }
  reads = writes = 0
  const feed = await view()
  const first = reads
  for (const p of feed.projects) {
    assert.equal(p.githubStats.stars, 500)
    assert.equal(p.githubStats.week, 168 - hours)
    assert.equal(p.githubStats.previousWeek, 168)
  }
  await view()
  const repeat = reads - first
  // Extrapolate this workload only. Account traffic and unrelated tables
  // are outside the scope of this check.
  const daily = { reads: 24 / hours * scheduler.reads + 2000 * first, writes: 24 / hours * scheduler.writes }
  console.log({ scheduler, first, repeat, daily })
  assert.ok(first > 0 && first <= 10 && repeat === first)
  assert.ok(daily.reads < 100000 && daily.writes < 35000)
} finally {
  globalThis.fetch = original
  await instance.dispose()
}
