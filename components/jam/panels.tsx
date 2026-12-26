import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  Plus,
  Search,
  Share2,
  X,
} from 'lucide-react'
import { contactEmail, projectPath, tagline, type Project } from '@/lib/jam'
import { domain, filterPath, select } from '@/lib/feed'
import { Link, useJam, type Panel } from './context'
import { Picture } from './actions'
import { ProjectCard } from './card'


export function Modal({
  close,
  children,
  size = '',
  label = 'panel-title',
}: {
  close: () => void
  children: ReactNode
  size?: string
  label?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const d = ref.current!
    const prev = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    d.showModal()
    const field = d.querySelector<HTMLElement>('[data-focus],input:not([type="hidden"]):not([readonly])')
    field?.focus({ preventScroll: true })
    return () => {
      d.close()
      document.body.style.overflow = overflow
      prev?.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={'modal ' + size}
      aria-labelledby={label}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="modal-content">
        <button className="icon modal-close" onClick={close} aria-label="Close">
          <X size={21} />
        </button>
        {children}
      </div>
    </dialog>
  )
}

export function SearchPanel() {
  const { snapshot, filter, now, go, open, path } = useJam()
  const [q, setQ] = useState(filter.q)
  const [index, setIndex] = useState(-1)
  const phrase = q.trim()
  // A copied CommonJam link should work just like a maker's original URL.
  const localProject = (() => {
    try {
      const url = new URL(phrase)
      if (url.origin !== window.location.origin || !url.pathname.startsWith('/project/')) return
      const id = decodeURIComponent(url.pathname.split('/')[2])
      return snapshot.projects.find((p) => p.id === (snapshot.redirects[id] || id))
    } catch {
      return
    }
  })()
  const next = {
    ...filter,
    sort: filter.sort === 'Popular' || filter.sort === 'Trending' || filter.sort === 'Newest' ? filter.sort : ('Discover' as const),
    open: false,
    help: false,
    noCode: false,
    topic: '',
    count: 20,
    q: phrase,
  }
  const matches = localProject ? [localProject] : select(snapshot, next, now)
  const suggested = matches.slice(0, 5)
  const target = localProject
    ? projectPath(localProject.id)
    : filterPath({
        ...next,
        ...(path.startsWith('/?') && phrase
          ? { open: filter.open, topic: filter.topic, help: filter.help, noCode: filter.noCode }
          : {}),
      })
  return (
    <div className="search-panel">
      <h2 id="panel-title" className="sr">
        Search projects
      </h2>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          go(index >= 0 && suggested[index] ? projectPath(suggested[index].id) : target)
        }}
      >
        <div className="search-box">
          <Search size={22} />
          <input
            data-focus
            aria-label="Search projects"
            type="search"
            value={q}
            placeholder="Try “something about space”"
            onChange={(e) => {
              setQ(e.target.value)
              setIndex(-1)
            }}
            onKeyDown={(e) => {
              if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
                e.preventDefault()
                setIndex((i) =>
                  e.key === 'ArrowDown' ? Math.min(suggested.length - 1, i + 1) : Math.max(-1, i - 1)
                )
              }
            }}
          />
        </div>
        <h3 className="eyebrow" aria-live="polite">
          {phrase
            ? matches.length + ' matching project' + (matches.length === 1 ? '' : 's')
            : 'Explore projects'}
        </h3>
        {suggested.map((p, i) => (
          <Link key={p.id} className={'suggestion' + (index === i ? ' chosen' : '')} href={projectPath(p.id)}>
            <Picture p={p} />
            <div>
              <strong>{p.title}</strong>
              <p>
                {p.demo ? 'CommonJam demo' : p.maker || 'Creator unconfirmed'} · {p.topic}
              </p>
            </div>
            <ArrowUpRight size={17} />
          </Link>
        ))}
        {!matches.length && <p className="quiet">Try a different title, maker, tool or domain.</p>}
        <div className="search-end">
          {matches.length > 0 ? (
            <button type="submit" className="plain">
              {localProject ? 'Open project' : phrase ? 'View all results' : 'Browse projects'}{' '}
              <ArrowRight size={16} />
            </button>
          ) : (
            <button
              type="button"
              className="plain"
              onClick={() => open({ kind: 'submit', url: q.includes('.') ? q : '' })}
            >
              <Plus size={16} />
              Submit a project
            </button>
          )}
        </div>
      </form>
    </div>
  )
}

function SharePanel({ p, request }: { p?: Project; request?: string }) {
  const {
    toast,
    snapshot: { member, collection },
  } = useJam()
  const [copied, copy] = useState(false)
  const [native, setNative] = useState(false)
  const [host, setHost] = useState('')
  const link = useRef<HTMLInputElement>(null)
  const r = p?.invitations.find((i) => i.id === request)
  const path = p ? projectPath(p.id) + (r ? '/request/' + encodeURIComponent(r.id) : '') : '/collection/try'
  const heading = r ? 'Share this request' : p ? 'Share this project' : 'Share this collection'
  const title = r ? r.title : p ? p.title + (p.demo ? ' · CommonJam demo' : '') : collection?.length + ' open source projects'
  useLayoutEffect(() => {
    const id = requestAnimationFrame(() => {
      setHost(location.origin)
      setNative(!!navigator.share)
    })
    return () => cancelAnimationFrame(id)
  }, [])
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(location.origin + path)
      copy(true)
    } catch {
      link.current?.select()
      copy(document.execCommand('copy'))
    }
  }
  return (
    <div className="panel">
      <h2 id="panel-title">{heading}</h2>
      {p && !r ? (
        <ProjectCard p={p} own={!!member && member.handle === p.owner && p.owner === p.maker} />
      ) : (
        <div className="share-preview">
          {p && <Picture p={p} />}
          <div>
            <strong>{title}</strong>
            <p>
              {r
                ? p?.title
                : p
                  ? p.maker
                    ? 'Made by ' + p.maker
                    : 'Creator unconfirmed'
                  : 'Curated by CommonJam'}
            </p>
          </div>
        </div>
      )}
      <div className="form-stack">
        <label>
          Public link
          <input readOnly ref={link} value={host + path} onFocus={(e) => e.target.select()} />
        </label>
      </div>
      {r && <p className="quiet">This link keeps working after the request closes.</p>}
      <div className="flex">
        <button className="solid" onClick={copyLink}>
          {copied ? <Check size={16} /> : <Copy size={16} />}
          {copied ? 'Copied!' : 'Copy link'}
        </button>
        {native && (
          <button
            className="outline"
            onClick={() =>
              navigator.share({ title, text: title, url: host + path }).catch((e) => {
                if (e.name !== 'AbortError') toast('Use Copy link instead.')
              })
            }
          >
            <Share2 size={16} />
            Share via…
          </button>
        )}
      </div>
    </div>
  )
}

function SourcePanel({ p, url, role }: { p: Project; url: string; role?: string }) {
  const { panel, open } = useJam()
  const invite = p.invitations.find((i) => i.url === url)
  const source = p.sources.find((s) => s.url === url)
  return (
    <div className="panel">
      <span className="eyebrow">Preview · {domain(url)}</span>
      <h2 id="panel-title">
        {invite
          ? invite.kind === 'guide'
            ? 'Contribution guide'
            : 'Offer help'
          : source?.label || 'Project source'}
      </h2>
      <p>
        <b>{invite?.title || p.title}</b>
      </p>
      <p>
        {invite?.detail ||
          (source?.role === 'Repository' && p.license ? p.license.name + ' · ' + p.license.scope : p.ai)}
      </p>
      <p className="notice-box">
        {invite
          ? 'On a live project you’d continue directly to the maker’s chosen site. This sample has no recipient and collects no contact details.'
          : 'This source belongs to a fictional project. A published listing links directly to the original work.'}
      </p>
      <div className="form-stack">
        <label>
          Example link
          <input readOnly value={url} onFocus={(e) => e.target.select()} />
        </label>
      </div>
      {role !== 'Offer' && (
        <button className="outline" onClick={() => open({ kind: 'submit', url })}>
          See how link matching works <ArrowRight size={16} />
        </button>
      )}
      {role === 'Offer' && (
        <button className="solid" onClick={() => panel(null)}>
          Back to request
        </button>
      )}
    </div>
  )
}
function DeleteAccount() {
  const {
    snapshot: { member },
    send,
    panel,
    go,
    toast,
  } = useJam()
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, working] = useState(false)
  if (!member) return <h2 id="panel-title">You’re signed out.</h2>
  return (
    <div className="panel">
      <h2 id="panel-title">Delete your account?</h2>
      <p>
        This removes your email address, sign-ins, activity, comments, private ideas, maker updates,
        requests and pending submissions. It can’t be undone.
      </p>
      <p>
        Published projects and sources stay online without your username as finder or source contributor.
        Maker credits can remain. To request removal, email <a className="text-link" href={'mailto:' + contactEmail}>{contactEmail}</a>.
      </p>
      <form
        className="form-stack"
        onSubmit={(e) => {
          e.preventDefault()
          if (busy) return
          working(true)
          setError('')
          send({ type: 'delete-account', confirm: confirm.trim() })
            .then(() => {
              panel(null)
              go('/')
              toast('Your account has been deleted.')
            })
            .catch((e) => setError((e as Error).message))
            .finally(() => working(false))
        }}
      >
        <label>
          Type {member.handle} to confirm
          <input value={confirm} autoComplete="off" autoCapitalize="none" onChange={(e) => setConfirm(e.target.value)} />
        </label>
        <button className="solid" disabled={busy || confirm.trim() !== member.handle}>
          {busy ? 'One moment…' : 'Delete account'}
        </button>
        {error && <p className="form-error" role="alert">{error}</p>}
      </form>
    </div>
  )
}

export function PanelContent({ info }: { info: Exclude<Panel, { kind: 'workflow' }> }) {
  const { snapshot, open } = useJam()
  if (info.kind === 'delete-account') return <DeleteAccount />
  if (info.kind === 'about')
    return (
      <div className="panel about">
        <div className="about-cover">
          <h2 id="panel-title">{tagline}</h2>
        </div>
        <p>Discover open source projects worth sending to a friend. See who made them, try them out and explore the code.</p>
        <p>When a maker welcomes help, we’ll show you where to start. You might test a shortcut, check a translation or fix a bug.</p>
        <p>Made something? Show us what to try first. Found something? Tell us who made it and what caught your eye.</p>
        {(snapshot.live || snapshot.beta) && (
          <p>
            <a href={snapshot.beta ? '/beta-guide' : '/guide'}>
              {snapshot.beta ? 'Beta guide & privacy' : 'Read the CommonJam guide'}
            </a>
          </p>
        )}
        <details>
          <summary>Privacy and participation</summary>
          <p>
            {snapshot.trial
              ? 'Each browser has its own copy. Reports and submissions stay in this browser. Anyone using the same browser profile can see those changes. Clear site storage to start over.'
              : snapshot.beta
                ? 'Anyone can browse. You need an invitation to submit a project. See the beta guide for privacy and cookie details.'
                : 'Browse, report a problem or share a link without signing in. Sign in to submit a project. Your username can appear on approved listings. Your email stays private.'}
          </p>
        </details>
        {snapshot.demo && (
          <p className="quiet">
            {snapshot.trial
              ? 'A credit doesn’t imply the maker has joined. Trial activity stays in this browser.'
              : 'Account activity stays in the local preview database.'}
          </p>
        )}
        <button className="solid" onClick={() => open({ kind: 'submit' })}>
          Share a project <ArrowRight size={17} />
        </button>
      </div>
    )
  const p = snapshot.projects.find((p) => p.id === info.id)
  if (info.kind === 'share') return <SharePanel p={p} request={info.request} />
  if (!p) return <h2 id="panel-title">Project no longer available.</h2>
  return <SourcePanel p={p} url={info.url} role={info.role} />
}
