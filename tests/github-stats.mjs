import assert from 'node:assert/strict'
import test from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { build } from 'esbuild'
import { createRequire } from 'node:module'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const bundle = await build({
  stdin: {
    contents: `
      export * from './lib/server/github-stats'
      export { schema } from './lib/server/store'
      export * from './lib/server/github-community'
      export { githubProjects } from './lib/server/github-projects'
      export { Context } from './components/jam/context'
      export { GithubStats } from './components/jam/github-stats'
      export { default as baseline } from './lib/server/github-baseline.json'
    `,
    resolveDir: process.cwd(),
  },
  platform: 'node',
  format: 'cjs',
  packages: 'external',
  write: false,
  bundle: true,
})
const out = { exports: {} }
Function('module', 'require', bundle.outputFiles[0].text)(out, createRequire(import.meta.url))
const { baseline, projectStats, repoName, withGithubStats, Context, GithubStats, githubProjects } =
  out.exports
const now = Date.UTC(2027, 1, 17, 1)
const day = 86400000
const created = now - day * 60
const reading = (ago, stars, start = created) => ({
  repo: 'test/one',
  created: start,
  checked: now - day * ago,
  stars,
})
const display = (githubStats) =>
  renderToStaticMarkup(
    createElement(
      Context.Provider,
      { value: { now } },
      createElement(GithubStats, { p: { githubStats, sources: [] } })
    )
  )

test('Snapshots compare two complete seven-day periods and signal acceleration only on a positive gain', () => {
  const stats = projectStats([reading(7, 60), reading(14, 52), reading(0, 80), reading(1, 77)], now)
  assert.deepEqual(stats, { created, checked: now, stars: 80, week: 20, previousWeek: 8 })
  assert.match(display(stats), /gaining faster than last week/)
  for (const [week, previousWeek] of [
    [3, 3],
    [3, 7],
    [-1, -8],
    [0, -1],
    [12, undefined],
  ]) {
    assert.doesNotMatch(display({ ...stats, week, previousWeek }), /gaining faster/)
  }
  assert.equal(projectStats([reading(7, 83), reading(0, 80)], now).week, -3)
})

test('Missing, stale, future and replaced repository readings never fabricate growth', () => {
  assert.equal(projectStats([reading(-1, 77)], now), undefined)
  for (const history of [
    [reading(0, 9)],
    [reading(6, 8), reading(8, 4), reading(0, 9)],
    [reading(7, 2, created - day), reading(0, 9)],
    [reading(9, 2), reading(2, 9)],
  ]) {
    const data = projectStats(history, now)
    assert.equal(data.stars, 9)
    assert.equal(data.week, undefined)
    assert.doesNotMatch(display(data), /this week/)
  }
  assert.match(display(projectStats([reading(3, 1)], now)), /as of Feb 14, 2027/)
  assert.equal(display(undefined), '')
})

test('Stars for a repository younger than a week all fall within the first window', () => {
  const stats = projectStats([reading(0, 19, now - 6 * day)], now)
  assert.equal(stats.week, 19)
  assert.equal(stats.previousWeek, undefined)
  assert.equal(projectStats([reading(0, 19, now - 7 * day)], now).week, undefined)
  assert.equal(projectStats([reading(0, 0, now - day)], now).week, 0)
})

test('Only approved GitHub sources matching a license receive their public baseline', async () => {
  const [city] = githubProjects()
  const wrong = {
    ...city,
    license: { ...city.license, url: 'https://github.com/other/repo/blob/main/LICENSE' },
  }
  assert.equal(repoName(wrong), '')
  for (const status of ['archived', 'unavailable', 'frozen', 'demo']) {
    assert.equal(repoName({ ...city, [status]: true }), '')
  }
  const project = {
    ...city,
    sources: city.sources.map((s) =>
      s.role === 'Repository' ? { ...s, url: s.url.toUpperCase() + '/tree/main/mapping' } : s
    ),
  }
  assert.equal(repoName(project), 'william-wei-zhu/opencities')
  const store = { env: { JAM_OPEN: '1' }, now: Date.parse(baseline.checkedAt) }
  const view = await withGithubStats(store, { projects: [project, wrong] })
  const row = baseline.repositories.find((r) => r.repo === repoName(project))
  assert.equal(view.projects[0].githubStats.stars, row.stars)
  assert.equal(view.projects[0].githubStats.created, Date.parse(row.createdAt))
  assert.equal(view.projects[1].githubStats, undefined)
})

test('The refresh retries failures without counting stale, redirected, private or invalid responses', async (t) => {
  const { refreshGithubStats } = out.exports
  const projects = githubProjects()
  const repos = projects.map(repoName)
  const seen = []
  const written = new Map()
  const store = {
    scope: 'live',
    env: { JAM_OPEN: '1' },
    now,
    db: {
      prepare(query) {
        return {
          bind(...params) {
            return {
              query,
              params,
              all: () => ({ results: [...written.keys()].map((repo) => ({ repo })) }),
            }
          },
        }
      },
      async batch(writes) {
        for (const { query, params } of writes) {
          if (query.includes('INTO jam_github_stars')) written.set(params[2], params[4])
        }
      },
    },
  }
  let recovering = false
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const repo = new URL(url).pathname.slice('/repos/'.length)
    if (repo.split('/').length > 2) return Response.json([])
    seen.push({ url, repo, redirect: options.redirect })
    const i = repos.indexOf(repo)
    if (!recovering && i === 1) return Response.redirect('https://example.org')
    if (!recovering && i === 2) throw new Error('offline')
    return Response.json({
      full_name: repo,
      private: !recovering && i === 3,
      created_at: new Date(created).toISOString(),
      stargazers_count: !recovering && i === 4 ? -3 : 6,
    })
  })
  await refreshGithubStats({ ...store, readOnly: true }, projects)
  await refreshGithubStats({ ...store, scope: 'beta' }, projects)
  assert.equal(seen.length, 0)
  await refreshGithubStats(store, [...projects, projects[0], { ...projects[0], archived: true }])
  assert.deepEqual([...written.keys()], [repos[0]])
  assert.equal(seen.length, 5)
  recovering = true
  await refreshGithubStats(store, projects)
  await refreshGithubStats(store, projects)
  assert.equal(written.size, 5)
  assert.equal(seen.length, 9)
  assert.ok(
    seen.every(
      (call) => call.redirect === 'manual' && call.url === 'https://api.github.com/repos/' + call.repo
    )
  )
})

test('Surface human changes and unclaimed labeled issues only', () => {
  const commits = ['chore: deps', 'Automated', 'Add park'].map((title, i) => ({
    title,
    type: i === 1 ? 'Bot' : 'User',
    at: new Date(now).toISOString(),
    sha: 'a'.repeat(40),
  }))
  const issues = ['Help Wanted', 'enhancement', 'good first issue'].map((label, i) => ({
    number: i + 1,
    title: 'Fix a link',
    claimed: i === 0,
    labels: [label],
  }))
  const data = out.exports.communityData(now, null, commits, issues, ['AGENTS.md', 'other'])
  assert.equal(data.contributors, undefined)
  assert.equal(data.commit.title, 'Add park')
  assert.deepEqual(data.docs, ['AGENTS.md'])
  assert.deepEqual(data.issues, [{ number: 3, title: 'Fix a link' }])
})

test('Respect blocked links, unavailable featured issues and stale issue lists', async () => {
  const [city] = githubProjects()
  const repo = repoName(city)
  const root = 'https://github.com/' + repo + '/issues/'
  const data = {
    checked: now,
    unavailableIssue: 1,
    issues: [2, 3].map((number) => ({ number, title: 'Test' })),
  }
  const store = {
    now,
    env: { JAM_OPEN: '1' },
    db: {
      prepare(query) {
        const results = query.includes('jam_community')
          ? [{ repo, created, data: JSON.stringify(data) }]
          : [{ repo, created, checked: now, stars: 1 }]
        return { bind: () => ({ all: async () => ({ results }) }) }
      },
    },
  }
  const project = { ...city, sources: [...city.sources, { role: 'Contribution guide', url: root + '1' }] }
  const view = { live: true, projects: [project] }
  await withGithubStats(store, view, [root + '2'])
  assert.ok(!project.sources.some((s) => s.url === root + '1'))
  assert.deepEqual(
    project.community.issues.map((i) => i.number),
    [3]
  )
  store.now += 2 * day
  await withGithubStats(store, view)
  assert.deepEqual(project.community.issues, [])
})

test('Hourly reads, four-hour community checks, partial history and measured weeks use distinct clocks', async t => {
  const sql = new DatabaseSync(':memory:')
  t.after(() => sql.close())
  for (const statement of out.exports.schema) sql.exec(statement)
  const store = {
    scope: 'live', now, env: { JAM_OPEN: '1' },
    db: {
      prepare(query) {
        const statement = sql.prepare(query)
        return { bind: (...params) => ({
          all: () => ({ results: statement.all(...params) }),
          run: () => statement.run(...params),
        }) }
      },
      batch: writes => writes.map(w => w.run()),
    },
  }
  const hour = day / 24
  const project = githubProjects()[0]
  const repo = repoName(project)
  let stars = 2, reads = 0, communityReads = 0, pages = 0
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const path = new URL(url).pathname.split('/')[4]
    if (!path) {
      reads++
      return Response.json({ full_name: repo, private: false, created_at: new Date(created).toISOString(), stargazers_count: stars })
    }
    if (path === 'stargazers') {
      pages++
      assert.equal(opts.headers.get('Accept'), 'application/vnd.github.star+json')
      return Response.json([now - day, now - 9 * day].map(at => ({ starred_at: new Date(at).toISOString() })))
    }
    if (path === 'contributors') {
      communityReads++
      if (communityReads === 2) return new Response(null, { status: 503 })
    }
    return Response.json([])
  })
  async function check(hours) {
    store.now = now + hours * hour
    await out.exports.refreshGithubStats(store, [project])
    const view = await withGithubStats(store, { live: true, projects: [structuredClone(project)] })
    return view.projects[0]
  }
  const first = await check(0)
  assert.equal(first.githubStats.estimated, true)
  assert.equal(first.githubStats.week, 1)
  assert.match(display(first.githubStats), /est\./)
  assert.match(display(first.githubStats), /Updated just now/)
  await check(0.5)
  assert.equal(reads, 1)
  stars = 5
  const next = await check(1)
  assert.equal(reads, 2)
  assert.equal(communityReads, 1)
  assert.equal(next.githubStats.stars, 5)
  assert.equal(next.githubStats.estimated, undefined)
  assert.equal(next.githubStats.since, now)
  assert.equal(next.githubStats.week, 3)
  assert.match(display(next.githubStats), /since Feb 17/)
  assert.equal((await check(4)).community.checked, now)
  assert.equal(communityReads, 2)
  assert.equal((await check(5)).community.checked, now + 5 * hour)
  stars = 12
  const week = await check(168)
  assert.equal(week.githubStats.week, 10)
  assert.equal(week.githubStats.since, undefined)
  assert.equal(week.githubStats.estimated, undefined)
  assert.equal(pages, 4)
  assert.equal((await check(169)).githubStats.week, 7)
})
