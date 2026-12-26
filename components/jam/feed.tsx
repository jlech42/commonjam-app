import { waysToHelp } from '@/lib/agent-prompt'
import { GithubStats } from './github-stats'
import { AgentPrompt } from './agent-prompt'
import { Fragment, type ReactNode } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  ChevronDown,
  Bell,
  Info,
  LockKeyhole,
  Search,
  X,
} from 'lucide-react'
import { contribution, needsNoCode, type Project, projectPath, topics } from '@/lib/jam'
import { select, latest, shortDate } from '@/lib/feed'
import { Link, useJam, Person } from './context'
import { Picture, ProjectLink, Share } from './actions'

const discoverySorts = ['Popular', 'Newest', 'Trending'] as const

function FilterBar({ count }: { count: number }) {
  const { filter, change, snapshot, now } = useJam()
  const noCode =
    filter.help &&
    (filter.noCode || select(snapshot, filter, now).some((p) => needsNoCode(p, now)))
  const available = new Set(select(snapshot, { ...filter, topic: '' }, now).map((p) => p.topic))
  return (
    <>
      {filter.q && (
        <div className="query-title">
          <Search size={19} />
          <h2>Results for “{filter.q}”</h2>
          <button className="icon" aria-label="Clear search" onClick={() => change({ q: '' })}>
            <X size={18} />
          </button>
        </div>
      )}
      <div className="filters" role="group" aria-label="Filter projects">
        {['', ...topics.filter((t) => available.has(t) || t === filter.topic)].map((topic) => (
          <Fragment key={topic}>
            <button
              className="pill"
              aria-pressed={topic === filter.topic}
              onClick={() => change({ topic })}
            >
              {topic || 'All topics'}
            </button>
            {!topic && noCode && (
              <button
                className="pill"
                aria-pressed={filter.noCode}
                onClick={() => change({ noCode: !filter.noCode })}
              >
                No code
              </button>
            )}
          </Fragment>
        ))}
        <div className="feed-order">
          <span className="result-count" role="status">
            {count} {count === 1 ? 'project' : 'projects'}
          </span>
          {!filter.help && discoverySorts.some((sort) => sort === filter.sort) && (
            <label className="sort-by">
              Sort by
              <select
                value={filter.sort}
                onChange={(event) => {
                  const sort = discoverySorts.find((value) => value === event.target.value)
                  if (sort) change({ sort })
                }}
              >
                {discoverySorts.map((sort) => (
                  <option key={sort} value={sort}>{sort}</option>
                ))}
              </select>
              <ChevronDown size={15} aria-hidden="true" />
            </label>
          )}
        </div>
      </div>
    </>
  )
}

export function Entry({ p, standalone = false }: { p: Project; standalone?: boolean }) {
  const { filter, now } = useJam()
  const event = !standalone && filter.sort === 'Following' ? latest(p, now) : undefined
  // Contribute leads with the job. Everywhere else leads with the project.
  const helping = !standalone && filter.help
  const offer = contribution(p, now)
  const guide = helping ? offer : undefined
  const project = projectPath(p.id)
  const invitation = offer && 'title' in offer && offer
  const idea = !offer && p.openToIdeas
  const first = !helping && !standalone && !idea && !invitation ? waysToHelp(p)[0] : undefined
  return (
    <li className="entry" data-id={p.id}>
      <Link href={project} className="thumb" aria-hidden="true" tabIndex={-1}>
        <Picture p={p} />
      </Link>
      <div className="row-main">
        <h2>
          <Link className="project-title" href={project}>
            {guide ? ('label' in guide ? guide.label : guide.title) : p.title}
            {guide && <span className="sr"> · {p.title}</span>}
          </Link>
        </h2>
        <p className="project-tagline">
          {guide && (
            <>
              <b>{p.title}</b> ·{' '}
            </>
          )}
          {helping && !guide ? 'The maker welcomes ideas.' : p.tagline || p.summary}
        </p>
        {!helping && !standalone && (first || invitation || idea) && (
          <Link className="help-line" href={project + (invitation ? '/request/' + invitation.id : idea ? '#ideas' : '#help')}>
            <strong>{first?.suggested ? 'Idea' : 'Help out'} →</strong>{' '}
            {invitation ? invitation.title : idea ? 'Send the maker an idea' : first?.label}
          </Link>
        )}
        <div className="meta">
          {helping && needsNoCode(p, now) && <b className="badge no-code">No code</b>}
          {p.maker && (
            <span>
              By <Person name={p.maker} />
            </span>
          )}
          <span>{p.topic}</span>
          {p.license && <span>{p.license.name}</span>}
          {p.archived && <span>Archived</span>}
          {p.unavailable && <span>Unavailable</span>}
        </div>
        <GithubStats p={p} />
        {event && (
          <p className="activity">
            <Link href={project + (event.request ? '/request/' + event.request : '#updates')}>
              <b>{shortDate(event.at)}</b> {event.body}
            </Link>
          </p>
        )}
      </div>
      <div className="row-actions">
        <ProjectLink p={p} />
        {helping && !invitation && !idea && <AgentPrompt p={p} compact />}
      </div>
    </li>
  )
}
export function Empty({
  title,
  copy,
  action,
  icon,
}: {
  title: string
  copy: string
  action?: ReactNode
  icon?: ReactNode
}) {
  return (
    <div className="empty">
      {icon || <span className="empty-birds" aria-hidden="true" />}
      <h2>{title}</h2>
      <p>{copy}</p>
      {action}
    </div>
  )
}
export function PrivateWall({ saved = false, history = false }: { saved?: boolean; history?: boolean }) {
  const { auth } = useJam()
  return (
    <Empty
      title={history ? 'Track your submissions.' : saved ? 'Keep a project for later.' : 'See what changed.'}
      copy={
        history
          ? 'Sign in to see your links, decisions and private reviewer notes.'
          : saved
            ? 'Bookmark a project and come back to it here. Only you can see your saved list.'
            : 'Follow a project to catch updates and requests from the maker.'
      }
      icon={
        <span className="empty-icon">
          {saved ? <Bookmark size={27} /> : history ? <LockKeyhole size={27} /> : <Bell size={27} />}
        </span>
      }
      action={
        <button className="solid" onClick={() => auth()}>
          Sign in to continue <ArrowUpRight size={17} />
        </button>
      }
    />
  )
}
function Introduction({ projects }: { projects: Project[] }) {
  const { filter } = useJam()
  const covers = projects.filter((p) => p.image).slice(0, 3)
  const [title, description] = filter.help
    ? ['Ways to contribute', 'Follow a project’s guide or copy a prompt for your coding agent.']
    : filter.sort === 'Trending'
      ? ['Trending this week.', 'Ranked by GitHub stars gained over the past 7 days. Shorter periods show their start date. Updated every 5 minutes.']
      : filter.sort === 'Newest'
        ? ['Newest projects.', 'Browse by the date each GitHub repository was created.']
        : ['Discover something worth building together.', 'Explore open source projects ranked by total GitHub stars.']
  return (
    <section className="introduction" aria-labelledby="intro-title">
      <div className="intro-copy">
        <h1 id="intro-title">{title}</h1>
        <p>{description}</p>
      </div>
      {covers.length === 3 && (
        <div className="project-fan" aria-hidden="true">
          {covers.map((p) => (
            <Picture p={p} key={p.id} />
          ))}
        </div>
      )}
    </section>
  )
}

export function Feed() {
  const { snapshot, filter, change, now, open, ready } = useJam()
  const { sort, topic, q, help, open: code, count } = filter
  const personal = sort === 'Saved' || sort === 'Following'
  const items = select(snapshot, filter, now)
  const filtered = !!(topic || q || help || code)
  const more = items.length - count
  return (
    <div className="wrap">
      {!q && !personal ? (
        <Introduction projects={items} />
      ) : (
        <h1 className="sr">{sort} projects on CommonJam</h1>
      )}
      <FilterBar count={items.length} />
      {personal && snapshot.member && (
        <p className="scope">
          {sort === 'Saved' ? (
            <>
              <LockKeyhole size={16} />
              Your private reading list
            </>
          ) : (
            <>
              <Bell size={16} />
              Latest changes to projects you follow
            </>
          )}
        </p>
      )}
      {personal && !snapshot.member ? (
        ready ? (
          <PrivateWall saved={sort === 'Saved'} />
        ) : (
          <div className="loading">Opening your list…</div>
        )
      ) : !items.length && sort === 'Trending' && !filtered ? (
        <Empty
          title="No rising projects yet."
          copy="Projects appear here when they gain GitHub stars."
          action={<Link className="solid" href="/">Discover projects</Link>}
        />
      ) : !items.length ? (
        <Empty
          title={
            filtered
              ? 'Nothing matched that combination.'
              : sort === 'Saved'
                ? 'No saved projects yet.'
                : sort === 'Following'
                  ? 'Nothing to catch up on yet.'
                  : 'No projects here yet.'
          }
          copy={
            filtered
              ? 'Try a different topic, search or set of filters.'
              : personal
                ? sort === 'Saved'
                  ? 'Use the bookmark on a project page to save it here.'
                  : 'Choose Follow on a project to get updates here.'
                : 'Know an open source project worth sharing? Send us the repository.'
          }
          action={
            filtered ? (
              <button
                className="solid"
                onClick={() => change({ open: false, help: false, noCode: false, topic: '', q: '' })}
              >
                Clear filters
              </button>
            ) : personal ? (
              <Link className="solid" href="/">
                Discover projects
              </Link>
            ) : (
              <button className="solid" onClick={() => open({ kind: 'submit' })}>
                Share a project
              </button>
            )
          }
        />
      ) : (
        <>
          <ol className="entries">
            {items.slice(0, count).map((p) => (
              <Entry key={p.id} p={p} />
            ))}
          </ol>
          {more > 0 && (
            <div className="load-more">
              <button
                className="outline"
                onClick={() => {
                  change({ count: count + 20 }, true)
                  requestAnimationFrame(() =>
                    document
                      .querySelectorAll<HTMLElement>('.project-title')
                      [count]?.focus({ preventScroll: true })
                  )
                }}
              >
                Show {Math.min(20, more)} more <ArrowDown size={16} />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
export function Collection() {
  const { snapshot, back } = useJam()
  const items = (snapshot.collection || [])
    .map((id) => snapshot.projects.find((p) => p.id === id && !p.unavailable))
    .filter((p): p is Project => !!p)
  return (
    <div className="wrap">
      <div className="backline">
        <button className="plain" onClick={back}>
          <ArrowLeft size={17} /> Back to feed
        </button>
        <Share />
      </div>
      <header className="collection-cover">
        <div>
          <b className="eyebrow">Curated by CommonJam</b>
          <h1>Open source picks</h1>
        </div>
      </header>
      <ol className="entries">
        {items.map((p) => (
          <Entry key={p.id} p={p} standalone />
        ))}
      </ol>
    </div>
  )
}
export function Profile({ handle }: { handle: string }) {
  const { snapshot, back } = useJam()
  const { projects } = snapshot
  const made = projects.filter((p) => p.maker === handle)
  const found = projects.filter((p) => p.finder === handle && p.maker !== handle)
  const added = projects.filter((p) => p.sources.some((s) => s.by === handle && s.by !== p.finder))
  return (
    <div className="wrap profile-page">
      <div className="backline">
        <button className="plain" onClick={back}>
          <ArrowLeft size={17} /> Back
        </button>
      </div>
      <header className="profile-header">
        <span className="avatar">{handle[0]?.toUpperCase()}</span>
        <div>
          <h1>{handle}</h1>
          {snapshot.trial && made.length > 0 && !made.some((p) => p.owner === handle) && (
            <p>Public credit from project sources. This profile is unclaimed.</p>
          )}
          <p>
            {made.length} made · {found.length} found · {added.length} enriched
          </p>
        </div>
      </header>
      {[made, found, added].map(
        (list, i) =>
          list.length > 0 && (
            <section key={i}>
              <h2>
                {['Made', 'Found', 'Sources added'][i]} by <Person name={handle} />
              </h2>
              <ol className="entries">
                {list.map((p) => (
                  <Entry key={p.id} p={p} standalone />
                ))}
              </ol>
            </section>
          )
      )}
      {!made.length && !found.length && !added.length && (
        <Empty
          title="No public credits yet."
          copy="Projects appear here after review. Saves and follows are private."
          icon={<Info size={30} />}
          action={
            <Link className="solid" href="/">
              Browse projects
            </Link>
          }
        />
      )}
    </div>
  )
}
