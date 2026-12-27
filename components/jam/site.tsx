'use client'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowUp, WifiOff } from 'lucide-react'
import { Workflows, type Workflow } from '../workflows'
import { homeTitle, projectPath, type Action, type Project, type Snapshot } from '@/lib/jam'
import { filterPath, parseFilter, type Filter } from '@/lib/feed'
import { Context, decode, type Panel } from './context'
import { Feed, Empty, Profile, Collection, PrivateWall } from './feed'
import { Detail } from './detail'
import { Header, Footer } from './navigation'
import { Auth } from './auth'
import { Modal, PanelContent, SearchPanel } from './panels'

const blank: Snapshot = { projects: [], receipts: [], redirects: {}, demo: false, member: null }
async function request(base: Snapshot | null, action?: Action): Promise<Snapshot> {
  if (base?.trial) return (await import('@/lib/trial')).tryAction(base, action)
  let res: Response
  try {
    res = await fetch('/api/jam', {
      cache: 'no-store',
      signal: AbortSignal.timeout(22000),
      ...(action && {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action),
      }),
    })
  } catch {
    throw new Error('Couldn’t reach CommonJam. Check your connection and try again.')
  }
  const result = (await res.json().catch(() => null)) as (Snapshot & { error?: string }) | null
  if (!res.ok || !result?.projects)
    throw new Error(result?.error || 'CommonJam couldn’t load. Please try again.')
  return result
}

type AuthState = { token?: string; resume?: () => void; reason?: string }
function noteEvent(event: string, project?: Project) {
  if (navigator.doNotTrack === '1' || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return
  const u = new URL(location.href)
  const surface = u.pathname.startsWith('/project/')
    ? u.pathname.includes('/request/')
      ? 'invitation'
      : 'project'
    : u.pathname.startsWith('/people/')
      ? 'profile'
      : u.pathname.includes('collection')
        ? 'collection'
        : u.searchParams.has('q')
          ? 'search'
          : u.searchParams.get('sort') || 'feed'
  const channel = u.searchParams.has('utm_campaign')
    ? 'campaign'
    : u.searchParams.get('via') === 'invite'
      ? 'invited'
      : 'organic'
  void fetch('/api/jam', {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'event', event, project: project?.id, surface, channel }),
  }).catch(() => {})
}
function address() {
  return location.pathname + location.search + location.hash
}
function pathParts(path: string) {
  const [pathname, query] = path.split('#')[0].split('?')
  const [, route, slug, action, id] = pathname.split('/')
  return { route, slug: decode(slug || ''), action, id: decode(id || ''), params: new URLSearchParams(query) }
}

export default function CommonJam({
  initial,
  path: initialPath,
  time,
}: {
  initial: Snapshot | null
  path: string
  time: number
}) {
  const [snapshot, setSnapshot] = useState(initial || blank)
  const [ready, setReady] = useState(false)
  const [failure, setFailure] = useState('')
  const [now, setNow] = useState(time)
  const [path, setPath] = useState(initialPath)
  const [overlay, panel] = useState<Panel | null>(null)
  const [search, setSearch] = useState(false)
  const [login, setLogin] = useState<AuthState | null>(null)
  const [notice, setNotice] = useState('')
  const [top, showTop] = useState(false)
  const seq = useRef(0),
    writing = useRef(0),
    queue = useRef(Promise.resolve()),
    timer = useRef(0)
  const logged = useRef('')
  const pendingScroll = useRef<{ y: number; anchor?: string; target?: string } | null>(null)
  const { route, slug, action, id, params } = pathParts(path)
  const filter = parseFilter(params)
  if (filter.sort === 'New' || filter.sort === 'Top') filter.sort = filter.help ? 'Discover' : 'Popular'
  let canonical = slug
  while (Object.hasOwn(snapshot.redirects, canonical)) canonical = snapshot.redirects[canonical]
  const project = route === 'project' ? snapshot.projects.find((p) => p.id === canonical) ?? snapshot.archive?.find(p => p.id === canonical) : undefined

  const refresh = useCallback(async () => {
    if (writing.current) return
    const rev = ++seq.current
    try {
      const state = await request(initial)
      if (seq.current === rev) {
        setSnapshot(state)
        setNow(Date.now())
        setFailure('')
      }
    } catch (e) {
      if (seq.current === rev) setFailure((e as Error).message)
    } finally {
      if (seq.current === rev) setReady(true)
    }
  }, [initial])
  const send = useCallback(
    (a: Action) => {
      ++seq.current
      writing.current++
      const next = queue.current.then(async () => {
        try {
          const state = await request(initial, a)
          setSnapshot(state)
          setFailure('')
          setReady(true)
          return state
        } finally {
          writing.current--
        }
      })
      queue.current = next.then(
        () => {},
        () => {}
      )
      return next
    },
    [initial]
  )
  const toast = useCallback((text: string) => {
    clearTimeout(timer.current)
    setNotice(text)
    timer.current = window.setTimeout(() => setNotice(''), 3200)
  }, [])
  const dismiss = useCallback(() => {
    panel(null)
    setLogin(null)
    setSearch(false)
  }, [])
  const go = useCallback(
    (href: string, replace = false, keepScroll = false) => {
      const dest = new URL(href, location.origin)
      if (dest.origin !== location.origin) return
      const target = dest.pathname + dest.search + dest.hash
      const current = history.state || {}
      const same = target === address()
      // Changing sections within a project should not bury the feed in history.
      const withinProject =
        dest.pathname.startsWith('/project/') &&
        dest.pathname.split('/').slice(0, 3).join('/') === location.pathname.split('/').slice(0, 3).join('/')
      const swap = replace || withinProject
      const state = {
        ...current,
        cjY: keepScroll ? scrollY : 0,
        cjTarget: '',
        cjPrevious: swap ? current.cjPrevious : address(),
      }
      if (!same) {
        if (swap) history.replaceState(state, '', target)
        else {
          // Only a push needs to save a return position on the previous entry.
          const active = document.activeElement?.closest<HTMLElement>('li[data-id]')
          history.replaceState({ ...current, cjY: scrollY, cjTarget: active?.dataset.id }, '', location.href)
          history.pushState(state, '', target)
        }
      }
      dismiss()
      if (keepScroll) {
        pendingScroll.current = null
      } else if (same) {
        const el = document.getElementById(dest.hash.slice(1))
        if (el) el.scrollIntoView()
        else scrollTo(0, 0)
      } else
        pendingScroll.current = {
          y: 0,
          anchor: dest.hash.slice(1) || (dest.pathname.includes('/request/') ? 'request' : ''),
        }
      setPath(target)
    },
    [dismiss]
  )
  const back = useCallback(() => {
    if (history.state?.cjPrevious) history.back()
    else go('/')
  }, [go])
  const auth = useCallback((resume?: () => void, reason?: string) => setLogin({ resume, reason }), [])
  const open = useCallback(
    (flow: Workflow) => {
      setSearch(false)
      if (snapshot.beta && !snapshot.member && !['report', 'submissions', 'review'].includes(flow.kind)) {
        auth(() => panel({ kind: 'workflow', flow }), 'contribute')
        return
      }
      if (flow.kind === 'submissions' || flow.kind === 'review') go('/' + flow.kind)
      else panel({ kind: 'workflow', flow })
    },
    [auth, go, snapshot.beta, snapshot.member]
  )
  function change(patch: Partial<Filter>, replace = false) {
    const f = { ...filter, count: 20, ...patch }
    // Filtering in place keeps the search caret and keyboard focus in the toolbar.
    go(filterPath(f), replace || !patch.sort, true)
  }
  useEffect(() => {
    const onPop = () => {
      dismiss()
      pendingScroll.current = { y: history.state?.cjY || 0, target: history.state?.cjTarget }
      setPath(address())
    }
    const onKey = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        document.querySelector('dialog[open]') ||
        /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement)?.tagName)
      )
        return
      if (e.key === '/' || ((e.ctrlKey || e.metaKey) && e.key === 'k')) {
        e.preventDefault()
        setSearch(true)
      }
    }
    const onScroll = () => showTop(scrollY > 900)
    const check = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    const start = window.setTimeout(() => {
      void refresh()
      // The credential never enters the query string, page state, or analytics.
      // A deliberate click, not a link scanner, redeems it.
      if (initial?.beta && location.hash.startsWith('#invite=')) {
        const token = location.hash.slice(8)
        history.replaceState(history.state, '', location.pathname + location.search)
        setLogin({ token })
        return
      }
      if (location.hash || location.pathname.includes('/request/')) {
        if (location.hash) {
          pendingScroll.current = { anchor: location.hash.slice(1), y: 0 }
          setPath(address())
        } else {
          document.getElementById('request')?.focus({ preventScroll: true })
        }
      }
    }, 0)
    const update = window.setInterval(check, 60000)
    const initialRestore = history.scrollRestoration
    history.scrollRestoration = 'manual'
    window.addEventListener('popstate', onPop)
    window.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('online', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearTimeout(start)
      clearInterval(update)
      clearTimeout(timer.current)
      history.scrollRestoration = initialRestore
      window.removeEventListener('popstate', onPop)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('online', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [refresh, dismiss, initial?.beta])
  useLayoutEffect(() => {
    const scroll = pendingScroll.current
    if (!scroll) return
    pendingScroll.current = null
    const anchor = scroll.anchor && document.getElementById(scroll.anchor)
    if (anchor) {
      anchor.scrollIntoView({ block: scroll.anchor === 'request' ? 'nearest' : 'start' })
      anchor.focus({ preventScroll: true })
    } else {
      window.scrollTo(0, scroll.y)
      const active =
        scroll.target &&
        document.querySelector<HTMLElement>('[data-id="' + CSS.escape(scroll.target) + '"] .project-title')
      if (active) active.focus({ preventScroll: true })
      else document.getElementById('content')?.focus({ preventScroll: true })
    }
  }, [path])
  useEffect(() => {
    if (project && slug !== project.id)
      history.replaceState(
        history.state,
        '',
        projectPath(project.id) +
          (action === 'request' ? '/request/' + encodeURIComponent(id) : '') +
          location.hash
      )
    const title =
      project?.title ||
      (
        {
          people: slug,
          collection: 'Open source projects',
          review: 'Review queue',
          submissions: 'My submissions',
        } as Record<string, string>
      )[route] ||
      (!route ? filter.sort : 'Page not found')
    document.title = !route && (filter.sort === 'Discover' || filter.sort === 'Popular')
      ? (filter.help ? 'Ways to contribute · CommonJam' : homeTitle)
      : title + (project?.demo ? ' · CommonJam demo' : ' · CommonJam')
    const key = route === 'project' ? project?.id + (action === 'request' ? id : '') : route || 'home'
    if (ready && !snapshot.trial && key !== logged.current) {
      logged.current = key
      if (!route) noteEvent('feed')
      if (project) noteEvent(action === 'request' ? 'invitation' : 'project', project)
    }
  }, [ready, route, project, slug, action, id, go, filter.sort, filter.help, snapshot.trial])

  const shared = { snapshot: snapshot.archive ? { ...snapshot, projects: [...snapshot.projects, ...snapshot.archive] } : snapshot, send, go, open, toast, auth, close: () => panel(null) }
  function page() {
    if (!snapshot.projects.length && failure)
      return (
        <Empty
          title="The feed couldn’t load."
          copy={failure}
          action={
            <button className="solid" onClick={refresh}>
              Try again
            </button>
          }
          icon={<WifiOff />}
        />
      )
    if (!initial && !ready) return <div className="loading">Opening CommonJam…</div>
    if (!route) return <Feed />
    if (project)
      return <>
        {project.archived && <p className="wrap archive-note">From the archive · This project is outside the current open-source collection.</p>}
        <Detail key={project.id} p={project} request={action === 'request' ? id : undefined} />
      </>
    if (route === 'people' && slug) return <Profile handle={slug} />
    if (route === 'collection' && slug === 'try' && snapshot.collection?.length) return <Collection />
    if (['review', 'submissions'].includes(route)) {
      if (!ready) return <div className="loading">Opening your account…</div>
      if (!snapshot.member) return <PrivateWall history />
      if (route === 'submissions' || snapshot.member.staff)
        return <Workflows {...shared} flow={{ kind: route as 'submissions' | 'review' }} close={back} />
    }
    return (
      <Empty
        title="We couldn’t find this page."
        copy="It may have moved or been taken down."
        action={
          <button className="solid" onClick={() => go('/')}>
            Discover projects
          </button>
        }
      />
    )
  }
  return (
    <Context.Provider
      value={{
        snapshot: project?.archived || (filter.sort === 'Saved' || filter.sort === 'Following') ? shared.snapshot : snapshot,
        send,
        go,
        auth,
        toast,
        open,
        panel,
        now,
        path,
        ready,
        filter,
        back,
        change,
        track: snapshot.trial ? () => {} : noteEvent,
      }}
    >
      <a href="#content" className="skip">
        Skip to content
      </a>
      <Header onSearch={() => setSearch(true)} />
      {failure && snapshot.projects.length > 0 && (
        <div className="warning" role="alert">
          {failure} <button onClick={refresh}>Retry</button>
        </div>
      )}
      {snapshot.readOnly && (
        <div className="warning">CommonJam is temporarily read-only. You can still explore projects.</div>
      )}
      <main id="content" tabIndex={-1}>
        {page()}
      </main>
      <Footer />
      {top && (
        <button
          className="to-top"
          aria-label="Back to top"
          onClick={() => {
            scrollTo(0, 0)
            document.getElementById('content')?.focus({ preventScroll: true })
          }}
        >
          <ArrowUp size={20} />
        </button>
      )}
      {overlay && (
        <Modal
          key={overlay.kind}
          size={overlay.kind === 'workflow' ? 'form' : ''}
          close={() => panel(null)}
          label={overlay.kind === 'workflow' ? 'wf-title' : 'panel-title'}
        >
          {overlay.kind === 'workflow' ? (
            <Workflows {...shared} flow={overlay.flow} />
          ) : (
            <PanelContent info={overlay} />
          )}
        </Modal>
      )}
      {search && (
        <Modal close={() => setSearch(false)} size="search">
          <SearchPanel />
        </Modal>
      )}
      {login && (
        <Modal close={() => setLogin(null)}>
          <Auth
            token={login.token}
            reason={login.reason}
            done={() => {
              setLogin(null)
              login.resume?.()
            }}
          />
        </Modal>
      )}
      <div role="status" aria-live="polite" className={'notification' + (notice ? ' visible' : '')}>
        {notice}
      </div>
    </Context.Provider>
  )
}
