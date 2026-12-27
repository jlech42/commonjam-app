import { GithubStats } from './github-stats'
import { useRef, type ReactNode, type RefObject } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  ChevronDown,
  Bell,
  Info,
  LayoutGrid,
  List,
  LockKeyhole,
  Search,
  X,
} from 'lucide-react'
import { contribution, homeDescription, needsNoCode, type Project, projectPath, topics } from '@/lib/jam'
import { select, latest, shortDate } from '@/lib/feed'
import { jobs } from '@/lib/how-to-help'
import { Link, useJam, Person } from './context'
import { Picture, ProjectLink, Share } from './actions'

const discoverySorts = ['Popular', 'Newest', 'Trending'] as const

function FilterBar({ items, discover, search }: {
  items: Project[]
  discover: boolean
  search: RefObject<HTMLInputElement | null>
}) {
  const { filter, change, snapshot, now } = useJam()
  const canFilterNoCode = filter.noCode || items.some((p) => needsNoCode(p, now))
  const allTopics = filter.topic ? select(snapshot, { ...filter, topic: '' }, now) : items
  const available = new Set(allTopics.map((p) => p.topic))
  const sort = filter.sort === 'Discover' ? 'Popular' : filter.sort
  return (
    <div className="directory-tools" role="group" aria-label="Filter projects">
      <h2>
        {discover ? 'Explore projects' : filter.help ? 'Find a task' : filter.sort}
        <sup role="status">
          {items.length}<span className="sr"> {items.length === 1 ? 'project' : 'projects'}</span>
        </sup>
      </h2>
      <div className="directory-search">
        <Search size={18} aria-hidden />
        <input
          ref={search}
          type="search"
          aria-label="Search projects"
          placeholder="Search projects"
          value={filter.q}
          onChange={(e) => change({ q: e.target.value })}
        />
        {filter.q && (
          <button aria-label="Clear search" onClick={() => {
            change({ q: '' })
            search.current?.focus()
          }}>
            <X size={17} />
          </button>
        )}
      </div>
      <label className="directory-select">
        <span className="sr">Topic</span>
        <select value={filter.topic} onChange={(e) => change({ topic: e.target.value })}>
          <option value="">All topics</option>
          {topics.filter((t) => available.has(t) || t === filter.topic).map((topic) => (
            <option key={topic}>{topic}</option>
          ))}
        </select>
        <ChevronDown size={16} aria-hidden />
      </label>
      {(canFilterNoCode || snapshot.projects.some((p) => needsNoCode(p, now))) && (
        <button
          className="pill"
          aria-pressed={filter.noCode}
          disabled={!canFilterNoCode}
          onClick={() => change({ noCode: !filter.noCode })}
        >
          No code
        </button>
      )}
      {discover && (
        <>
          <label className="directory-select">
            <span className="sr">Sort by</span>
            <select value={sort} onChange={(e) => {
              const next = discoverySorts.find((value) => value === e.target.value)
              if (next) change({ sort: next })
            }}>
              {discoverySorts.map((value) => <option key={value}>{value}</option>)}
            </select>
            <ChevronDown size={16} aria-hidden />
          </label>
          <div className="view-switch" role="group" aria-label="Project layout">
            {(['grid', 'list'] as const).map((view) => (
              <button
                key={view}
                aria-label={view === 'grid' ? 'Grid view' : 'List view'}
                aria-pressed={filter.view === view}
                onClick={() => change({ view, count: filter.count })}
              >
                {view === 'grid' ? <LayoutGrid size={18} /> : <List size={20} />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

export function Entry({ p, standalone = false, grid = false }: { p: Project; standalone?: boolean; grid?: boolean }) {
  const { filter, now } = useJam()
  const event = !standalone && filter.sort === 'Following' ? latest(p, now) : undefined
  const tasks = !standalone && filter.help
  const offer = standalone ? undefined : contribution(p, now)
  const invitation = offer && 'title' in offer ? offer : undefined
  const opportunities = standalone ? [] : jobs(p)
  const count = opportunities.length + Number(!!invitation)
  const job = tasks && !invitation ? opportunities.find(j => !filter.noCode || j.noCode) : undefined
  const title = tasks ? invitation?.title || job?.label : undefined
  const project = projectPath(p.id)
  const maker = p.maker && <span>{grid ? 'by' : 'By'} <Person name={p.maker} /></span>
  const noCode = !standalone && needsNoCode(p, now) && <b className="badge no-code">No code</b>
  const ways = !tasks && count > 0 && (
    <Link className="ways-link" href={project + (invitation ? '/request/' + encodeURIComponent(invitation.id) : '#help')}>
      {count} {count === 1 ? 'way' : 'ways'} to help {!grid && <ArrowDown size={13} />}
    </Link>
  )
  return (
    <li className="entry" data-id={p.id}>
      <Link href={project} className="thumb" aria-hidden="true" tabIndex={-1}>
        <Picture p={p} />
      </Link>
      <div className="row-main">
        {grid && (
          <div className="card-credit">
            <span>{p.topic}</span>
            {maker}
            {noCode}
          </div>
        )}
        <h2>
          <Link className="project-title" href={project}>
            {title || p.title}
            {title && <span className="sr"> · {p.title}</span>}
          </Link>
        </h2>
        <p className="project-tagline">
          {title && (
            <>
              <b>{p.title}</b> ·{' '}
            </>
          )}
          {p.tagline || p.summary}
        </p>
        {!grid && (
          <>
            <div className="meta">
              {noCode}
              {maker}
              <span>{p.topic}</span>
              {p.license && <span>{p.license.name}</span>}
              {p.archived && <span>Archived</span>}
              {p.unavailable && <span>Unavailable</span>}
            </div>
            <GithubStats p={p} />
            {ways}
          </>
        )}
        {event && (
          <p className="activity">
            <Link href={project + (event.request ? '/request/' + event.request : '#updates')}>
              <b>{shortDate(event.at)}</b> {event.body}
            </Link>
          </p>
        )}
      </div>
      <div className="row-actions">
        {grid && (
          <>
            <GithubStats p={p} compact />
            {ways}
          </>
        )}
        <ProjectLink p={p} visit={!tasks} />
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
          ? 'Sign in to check what you shared and read replies from reviewers.'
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
  const covers = projects.filter((p) => p.image && !p.unavailable && !p.archived).slice(0, 3)
  const [title, description] = filter.help
    ? ['Ways to contribute', 'Test a keyboard shortcut, check a growing guide or fix a bug. Pick a task to see what you’ll need.']
    : filter.sort === 'Trending'
      ? ['Trending this week.', 'Ranked by GitHub stars gained over the past 7 days. Shorter periods show their start date. Updated every 5 minutes.']
      : filter.sort === 'Newest'
        ? ['Newest projects.', 'Browse by the date each GitHub repository was created.']
        : [<>Open source. Open <span className="invitation">invitation.</span></>, homeDescription]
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
  const search = useRef<HTMLInputElement>(null)
  const { snapshot, filter, change, now, open, ready } = useJam()
  const { sort, topic, q, help, open: code, count } = filter
  const personal = sort === 'Saved' || sort === 'Following'
  const discover = !personal && !help
  const grid = discover && filter.view === 'grid'
  const items = select(snapshot, filter, now)
  const filtered = !!(topic || q || code || filter.noCode)
  const more = items.length - count
  return (
    <div className="wrap directory">
      {!personal ? (
        <Introduction projects={snapshot.projects} />
      ) : (
        <h1 className="sr">{sort} projects on CommonJam</h1>
      )}
      <FilterBar items={items} discover={discover} search={search} />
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
      ) : !items.length && !help && sort === 'Trending' && !filtered ? (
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
                  : help ? 'No tasks here yet.' : 'No projects here yet.'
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
                onClick={() => {
                  change({ open: false, noCode: false, topic: '', q: '' })
                  search.current?.focus()
                }}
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
          <ol className={grid ? 'entries project-grid' : 'entries'}>
            {items.slice(0, count).map((p) => (
              <Entry key={p.id} p={p} grid={grid} />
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
          {made.length > 0 && !made.some((p) => p.owner === handle) && (
            <p>A maker credit doesn’t mean the maker has joined CommonJam.</p>
          )}
          <p>
            {made.length} made · {found.length} found{added.length > 0 && <> · Added sources to {added.length}</>}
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
          copy="Projects appear here after review."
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
