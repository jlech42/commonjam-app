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
  alias: { '@/lib/features': './tests/extras-on.ts' },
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

test('Tailfin has its own initial GitHub reading and contribution docs', async () => {
  const project = githubProjects().find(p => p.id === 'tailfin')
  const store = { env: { JAM_OPEN: '1' }, now: Date.UTC(2026, 11, 26, 19) }
  const earlier = await withGithubStats({ ...store, now: Date.UTC(2026, 11, 26, 18) }, { projects: [{ ...project }] })
  assert.equal(earlier.projects[0].githubStats, undefined)
  const { projects: [p] } = await withGithubStats(store, { projects: [project] })
  assert.equal(repoName(p), 'felixpy/tailfin')
  assert.equal(p.githubStats.stars, 659)
  assert.equal(p.githubStats.week, undefined)
  assert.ok(p.community.docs.includes('CONTRIBUTING.md'))
})

test('The refresh retries failures without counting stale, redirected, private or invalid responses', async (t) => {
  const { refreshGithubStats } = out.exports
  const projects = githubProjects().slice(0, 5)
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
              all: () => ({ results: [...written.keys()].map((repo) => ({ repo, checked: now, created })) }),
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

function localStore(t) {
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
  return store
}

test('Five-minute reads, quarter-hour activity and hourly contributor counts use distinct clocks', async t => {
  const store = localStore(t)
  const hour = day / 24
  const project = githubProjects()[0]
  const repo = repoName(project)
  let stars = 2, reads = 0, contributorReads = 0, commitReads = 0, pages = 0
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
    if (path === 'contributors') contributorReads++
    if (path === 'commits' && ++commitReads === 3) return new Response(null, { status: 503 })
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
  await check(4 / 60)
  assert.equal(reads, 1)
  stars = 5
  const next = await check(5 / 60)
  assert.equal(reads, 2)
  assert.equal(next.githubStats.stars, 5)
  assert.equal(next.githubStats.estimated, undefined)
  assert.equal(next.community.checked, now)
  assert.equal(pages, 1)
  const quarter = await check(0.25)
  assert.equal(quarter.community.checked, now + hour / 4)
  assert.equal(quarter.community.contributorsChecked, now)
  assert.equal(contributorReads, 1)
  assert.equal(commitReads, 2)
  assert.equal((await check(0.5)).community.checked, quarter.community.checked)
  const recovered = await check(31 / 60)
  assert.equal(recovered.community.checked, now + 31 * 60000)
  assert.equal(reads, 4, 'community retry should not re-fetch stars')
  assert.equal(contributorReads, 1)
  assert.equal(pages, 1, 'backfill must not run every five minutes')
  stars = 8
  const hourly = await check(1.5)
  assert.equal(hourly.community.contributorsChecked, now + 1.5 * hour)
  assert.equal(contributorReads, 2)
  assert.equal(hourly.githubStats.since, now + hour / 2)
  assert.equal(hourly.githubStats.week, 3)
  assert.match(display(hourly.githubStats), /since Feb 17/)
  stars = 12
  const week = await check(168)
  assert.equal(week.githubStats.week, 7)
  assert.equal(week.githubStats.since, undefined)
  assert.equal(week.githubStats.estimated, undefined)
  assert.equal(pages, 2)
  assert.equal((await check(169)).githubStats.week, 4)
})

test('A repository too large for contributor counts still publishes commits and guides', async t => {
  let timeout = false
  t.mock.method(globalThis, 'fetch', async url => {
    if (timeout && url.includes('/contributors?')) throw new DOMException('Too slow', 'TimeoutError')
    if (url.includes('/contributors?')) return Response.json({
      message: 'The history or contributor list is too large to list contributors for this repository via the API.',
    }, { status: 403 })
    if (url.endsWith('/contents')) return Response.json([{ name: 'CONTRIBUTING.md' }])
    if (url.includes('/commits?')) return Response.json([{
      sha: 'b'.repeat(40), author: { type: 'User' },
      commit: { author: { date: new Date(now).toISOString() }, message: 'Improve search' },
    }])
    return Response.json([])
  })
  const data = await out.exports.fetchCommunity('public/large', now, new Headers())
  assert.equal(data.contributors, undefined)
  assert.equal(data.commit.title, 'Improve search')
  timeout = true
  const slow = await out.exports.fetchCommunity('public/large', now, new Headers())
  assert.deepEqual(slow, data)
  assert.deepEqual(data.docs, ['CONTRIBUTING.md'])
})

test('All 30 projects refresh in each window within the per-run GitHub request budget', async t => {
  const store = localStore(t)
  const template = githubProjects()[0]
  const projects = Array.from({ length: 30 }, (_, i) => {
    const root = 'https://github.com/example/project-' + i
    return { ...template, id: 'project-' + i, sources: [{ role: 'Repository', url: root }],
      license: { ...template.license, url: root + '/blob/main/LICENSE' } }
  })
  const calls = new Map()
  let requests = 0
  t.mock.method(globalThis, 'fetch', async url => {
    requests++
    const [, , owner, name, kind = 'stars'] = new URL(url).pathname.split('/')
    const key = name + '/' + kind
    calls.set(key, (calls.get(key) ?? 0) + 1)
    if (kind === 'stars') return Response.json({
      full_name: owner + '/' + name, private: false,
      created_at: new Date(now - day).toISOString(), stargazers_count: 1,
    })
    return Response.json([])
  })
  for (let minute = 0; minute < 60; minute++) {
    requests = 0
    store.now = now + minute * 60000
    await out.exports.refreshGithubStats(store, projects)
    assert.ok(requests <= 41)
    if (minute % 5 !== 4) continue
    for (const { id } of projects) {
      assert.equal(calls.get(id + '/stars'), Math.floor(minute / 5) + 1)
      // Five repositories per minute. Check each activity window at its own
      // boundary, since 30 listings need six ticks for the first pass.
      if (minute % 15 !== 14) continue
      for (const endpoint of ['commits', 'issues', 'contents'])
        assert.equal(calls.get(id + '/' + endpoint), Math.floor(minute / 15) + 1)
      assert.equal(calls.get(id + '/contributors'), 1)
    }
  }
})

test('An open pull request that says it covers a request takes it off the list', () => {
  const pull = (body, title = 'A change') => ({ title, body, pull_request: {} })
  const started = (...items) => [...out.exports.startedIssues('mugar123/papertok', items)]
  assert.deepEqual(started(pull('Improves accessibility in search (related to #4):')), [4])
  assert.deepEqual(started(pull('Closes #8. Thanks for the invitation on #15.')), [8])
  assert.deepEqual(started(pull(null, 'Add a guide, fixes: mugar123/papertok#3')), [3])
  assert.deepEqual(started(pull('Resolves https://github.com/mugar123/papertok/issues/45')), [45])
  assert.deepEqual(started(pull('Fixes other/repo#4 and see #5'), { title: 'Closes #6', body: '' }), [])
})
