import type { Project } from '../jam'

type Issue = { number: number; title: string; labels: string[]; claimed: boolean }
type Commit = { sha: string; at: string; title: string; type: string }
const clean = (s: string) =>
  s
    .replace(/[\s\u202a-\u202e\u2066-\u2069]+/g, ' ')
    .trim()
    .slice(0, 140)

export function communityData(
  checked: number,
  stats: number | null,
  commits: Commit[] | null,
  issues: Issue[] | null,
  files: string[] | null
) {
  const community: NonNullable<Project['community']> = { checked }
  if (stats && Number.isSafeInteger(stats) && stats > 0) community.contributors = stats
  const latest = commits?.find(
    (c) =>
      c.type !== 'Bot' &&
      /^[a-f0-9]{40}$/.test(c.sha) &&
      Date.parse(c.at) <= checked &&
      c.title.trim() &&
      !/^(merge |chore\b|ci\b|bump |auto-bump|release v?\d|update (package-lock|dependencies))/i.test(c.title)
  )
  if (latest) community.commit = { sha: latest.sha, at: Date.parse(latest.at), title: clean(latest.title) }
  if (files)
    community.docs = ['AGENTS.md', 'CONTRIBUTING.md', 'CLAUDE.md'].filter((name) => files.includes(name))
  if (issues) {
    community.issues = issues
      .filter(
        (i) =>
          Number.isSafeInteger(i.number) &&
          i.number > 0 &&
          !i.claimed &&
          i.labels.some((l) => /^(good first issue|help wanted)$/i.test(l)) &&
          i.title.trim()
      )
      .slice(0, 6)
      .map((i) => ({ number: i.number, title: clean(i.title) }))
  }
  return community
}

type GithubIssue = {
  number: number
  title: string
  state: string
  pull_request?: unknown
  labels: { name: string }[]
  assignees: unknown[]
}
type GithubCommit = {
  sha: string
  author?: { type: string }
  commit: { message: string; author: { date: string } }
}

export async function fetchCommunity(
  repo: string,
  checked: number,
  headers: Headers,
  featured?: number,
  cached?: { contributorsChecked: number; contributors?: number }
) {
  // Only request fixed paths at the already checked public GitHub repository.
  async function get<T>(path: string) {
    try {
      const response = await fetch('https://api.github.com/repos/' + repo + '/' + path, {
        headers,
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
      })
      if (!response.ok) {
        console.warn({ event: 'github-community-request', repo, endpoint: path.split('?')[0], status: response.status })
        await response.body?.cancel()
        return null
      }
      return await response.json<T>()
    } catch (error) {
      console.warn({ event: 'github-community-request', repo, endpoint: path.split('?')[0],
        error: error instanceof Error ? error.name : 'unknown' })
      return null
    }
  }
  const contributors = cached ? null : await get<unknown[]>('contributors?per_page=100')
  const commits = await get<GithubCommit[]>('commits?per_page=8')
  const issues = await get<GithubIssue[]>('issues?state=open&per_page=100')
  const files = await get<{ name: string }[]>('contents')
  // Large histories can time out before GitHub responds with its size limit.
  // Never carry a stale contributor count forward as a new measurement.
  if (![commits, issues, files].every(Array.isArray)) throw new Error('Incomplete GitHub activity')
  const data = communityData(
    checked,
    Array.isArray(contributors) ? contributors.length : null,
    Array.isArray(commits)
      ? commits.map((c) => ({
          sha: c.sha,
          at: c.commit.author.date,
          title: c.commit.message.split('\n')[0],
          type: c.author?.type || '',
        }))
      : null,
    Array.isArray(issues)
      ? issues
          .filter((i) => !i.pull_request && i.state === 'open')
          .map((i) => ({
            number: i.number,
            title: i.title,
            claimed: !!i.assignees?.length,
            labels: i.labels.map((l) => l.name),
          }))
      : null,
    Array.isArray(files) ? files.map((f) => f.name) : null
  )
  data.contributorsChecked = cached?.contributorsChecked ?? checked
  if (cached?.contributors) data.contributors = cached.contributors
  if (featured) {
    const issue =
      (Array.isArray(issues) && issues.find((i) => i.number === featured)) ||
      (await get<GithubIssue>('issues/' + featured))
    if (issue?.number !== featured || issue.state !== 'open' || issue.pull_request || issue.assignees?.length)
      data.unavailableIssue = featured
  }
  return data
}
