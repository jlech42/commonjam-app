import { Star, TrendingUp } from 'lucide-react'
import type { Project } from '@/lib/jam'
import { age, DAY, shortDate } from '@/lib/feed'
import { useJam } from './context'

const month = new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })
const number = new Intl.NumberFormat('en-US')
const delta = new Intl.NumberFormat('en-US', { signDisplay: 'exceptZero' })

export function GithubStats({ p, detail = false, compact = false }: { p: Project; detail?: boolean; compact?: boolean }) {
  const { now, filter } = useJam()
  if (!p.githubStats) return null
  const { created, stars, checked, week, previousWeek, estimated, since } = p.githubStats
  const elapsed = age(checked, now)
  const updated = elapsed === 'now' ? 'Stars checked just now' : 'Stars checked ' + elapsed + ' ago'
  const rising = week !== undefined && week > 0 && previousWeek !== undefined && week > previousWeek
  const start = shortDate(created, true)
  const nested = p.sources.some((s) => s.role === 'Repository' && /\/(tree|blob)\//.test(s.url))
  const count = number.format(stars)
  const title = count + ' GitHub ' + (stars === 1 ? 'star' : 'stars') + ' as of ' + shortDate(checked, true)
  const newest = compact && filter.sort === 'Newest'
  const trending = compact && filter.sort === 'Trending'
  return (
    <div className="github-stats">
      {(!compact || newest) && (
        <time dateTime={new Date(created).toISOString()} title={'GitHub repository created ' + start}>
          {nested ? 'Repo started' : 'Started'}{' '}
          {detail || now - created < 31 * DAY ? start : month.format(created)}
        </time>
      )}
      {!newest && !trending && (
        <span title={title}>
          <Star size={14} fill="var(--butter)" aria-hidden="true" />
          {count}
          <span className="sr"> GitHub {stars === 1 ? 'star' : 'stars'}</span>
        </span>
      )}
      {!compact && !!p.community?.contributors && (
        <span title="Contributors listed by GitHub">
          {number.format(p.community.contributors)}
          {p.community.contributors === 100 ? '+' : ''}{' '}
          {p.community.contributors === 1 ? 'contributor' : 'contributors'}
        </span>
      )}
      {!compact && p.community?.commit && (
        <span title={p.community.commit.title}>Recent commit {shortDate(p.community.commit.at, now - p.community.commit.at > 180 * DAY)}</span>
      )}
      {!newest && now - checked >= 2 * DAY ? (
        <span>as of {shortDate(checked, true)}</span>
      ) : detail && (
        <span title={'GitHub stars checked ' + new Date(checked).toUTCString()}>{updated}</span>
      )}
      {(!compact || trending) && week !== undefined && (week !== 0 || detail) && (
        <span
          className={week > 0 ? 'gain' : undefined}
          title={
            estimated ? 'Estimated from current stargazers. Removed stars are unknown.' :
            since ? 'Net change since tracking started on ' + shortDate(since, true) :
            'Net change in GitHub stars over 7 days' +
            (previousWeek === undefined ? '' : ' · ' + delta.format(previousWeek) + ' the week before')
          }
        >
          {rising && <TrendingUp size={16} strokeWidth={2.4} aria-hidden="true" />}
          {delta.format(week)}
          <span className="sr"> GitHub stars</span>
          {since ? ' since ' + shortDate(since) : ' this week'}
          {estimated && ' (est.)'}
          {rising && <span className="sr">, gaining faster than last week</span>}
        </span>
      )}
    </div>
  )
}
