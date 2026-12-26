import { useState, type ReactNode } from 'react'
import { ArrowUpRight, Bookmark, Check, Plus, Share2 } from 'lucide-react'
import { type Project, contribution, projectPath } from '@/lib/jam'
import { domain } from '@/lib/feed'
import { extras } from '@/lib/features'
import { jobs } from '@/lib/how-to-help'
import { licenseForRepo } from '@/lib/url'
import { useJam, Link } from './context'
import { tile } from './artwork'

export function Picture({
  p,
  alt = false,
}: {
  p: Pick<Project, 'id' | 'title' | 'image' | 'cover'>
  alt?: boolean
}) {
  const { size: sheet, cell, name } = tile(p.image)
  if (p.cover)
    return (
      <span
        className="artwork"
        aria-hidden={!alt}
        role={alt ? 'img' : undefined}
        aria-label={alt ? p.title : undefined}
        style={{ background: 'url(/api/jam?cover=' + p.cover + ') center / cover' }}
      />
    )
  return (
    <span
      className={'artwork' + (p.image ? name : ' abstract a' + (p.id.length % 4))}
      aria-hidden={!alt}
      role={alt ? 'img' : undefined}
      aria-label={alt ? p.title : undefined}
    >
      {p.image ? (
        <span
          style={{
            width: sheet * 100 + '%',
            height: sheet * 100 + '%',
            left: -(cell % sheet) * 100 + '%',
            top: -Math.floor(cell / sheet) * 100 + '%',
          }}
        />
      ) : (
        <span>{p.title.slice(0, 1)}</span>
      )}
    </span>
  )
}

export function External({
  p,
  url,
  children,
  label,
  role,
  className,
}: {
  p: Project
  url: string
  children: ReactNode
  label?: string
  role?: string
  className?: string
}) {
  const { track, panel } = useJam()
  const click = () => {
    if (role === 'Offer') track('help', p)
    else if (role === 'Repository' || url === p.url) track('original', p)
  }
  if (domain(url).endsWith('.commonjam.example'))
    return (
      <button
        className={className}
        onClick={() => {
          click()
          panel({ kind: 'source', id: p.id, url, role })
        }}
      >
        {children}
      </button>
    )
  return (
    <a
      aria-label={label}
      className={className}
      href={url}
      rel="noopener noreferrer"
      target="_blank"
      onClick={click}
    >
      {children}
    </a>
  )
}
export function ProjectLink({ p, code = false, visit = false }: { p: Project; code?: boolean; visit?: boolean }) {
  const { now } = useJam()
  const guide = !code && contribution(p, now)
  // The project page explains the job, so nobody lands on GitHub without knowing what to do.
  if (!visit && !code && (guide || (!p.archived && jobs(p).length)))
    return (
      <Link
        href={projectPath(p.id) + (guide && 'title' in guide ? '/request/' + encodeURIComponent(guide.id) : '#help')}
        className="directory-link contribute"
        aria-label={'Contribute · ' + p.title}
      >
        Contribute
      </Link>
    )
  if (extras && !visit && !code && p.openToIdeas && !p.archived && !p.frozen && !p.unavailable)
    return (
      <Link href={projectPath(p.id) + '#ideas'} className="directory-link contribute" aria-label={'Share an idea · ' + p.title}>
        Share an idea
      </Link>
    )
  const source =
    p.sources.find((s) => s.role === 'Repository' && p.license && licenseForRepo(p.license.url, s.url)) ||
    p.sources.find((s) => s.role === 'Repository')
  if (!source || p.unavailable) return null
  if (visit && !p.siteDown && p.url && p.url !== source.url && p.verb !== 'View code')
    return (
      <External p={p} url={p.url} className="directory-link contribute" label={'Try it · ' + p.title + ' (new tab)'}>
        Try it <ArrowUpRight size={16} />
      </External>
    )
  return (
    <External
      p={p}
      url={source.url}
      role="Repository"
      className="directory-link"
      label={'View code · ' + p.title + ' (new tab)'}
    >
      View code <ArrowUpRight size={16} />
    </External>
  )
}

export function Share({ p, request }: { p?: Project; request?: string }) {
  const { panel } = useJam()
  return (
    <button className="plain" onClick={() => panel({ kind: 'share', id: p?.id, request })}>
      <Share2 size={17} />
      {request ? 'Share request' : 'Share'}
    </button>
  )
}
export function Toggle({ p, type }: { p: Project; type: 'save' | 'follow' }) {
  const {
    snapshot: { member, readOnly },
    auth,
    send,
    toast,
  } = useJam()
  const [pending, setPending] = useState(false)
  const active = !!member?.[type === 'save' ? 'saved' : 'followed'].includes(p.id)
  const text = type === 'save' ? (active ? 'Saved' : 'Save') : active ? 'Following' : 'Follow'
  const hint = active ? (type === 'save' ? 'Remove from saved' : 'Unfollow') : text
  async function apply() {
    setPending(true)
    try {
      await send({ type, project: p.id, active: !active })
      if (type === 'save') toast(active ? 'Removed from Saved' : 'Saved to your private list')
      if (type === 'follow') toast(active ? 'Unfollowed project' : 'Following this project')
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setPending(false)
    }
  }
  return (
    <button
      aria-label={hint + ' · ' + p.title}
      title={hint}
      className={'plain ' + type}
      disabled={pending || readOnly}
      aria-pressed={active}
      onClick={() => {
        if (member) void apply()
        else auth(apply, type === 'follow' ? 'follow this project' : 'save this project')
      }}
    >
      {type === 'save' ? (
        <Bookmark size={18} fill={active ? 'currentColor' : 'none'} />
      ) : active ? (
        <Check size={16} />
      ) : (
        <Plus size={16} />
      )}
      {text}
    </button>
  )
}
