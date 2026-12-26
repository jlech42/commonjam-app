import { createContext, useContext, type AnchorHTMLAttributes } from 'react'
import type { Project, Snapshot, Action } from '@/lib/jam'
import type { Workflow } from '../workflows'
import type { Filter } from '@/lib/feed'
export type Panel =
  | { kind: 'share'; id?: string; request?: string }
  | { kind: 'about' }
  | { kind: 'delete-account' }
  | { kind: 'source'; id: string; url: string; role?: string }
  | { kind: 'workflow'; flow: Workflow }
export type JamContext = {
  snapshot: Snapshot
  now: number
  ready: boolean
  path: string
  filter: Filter
  go: (href: string, replace?: boolean, keepScroll?: boolean) => void
  back: () => void
  panel: (p: Panel | null) => void
  open: (f: Workflow) => void
  send: (a: Action) => Promise<Snapshot>
  auth: (fn?: () => void, reason?: string) => void
  toast: (s: string) => void
  change: (patch: Partial<Filter>, replace?: boolean) => void
  track: (event: string, p?: Project) => void
}
export const Context = createContext<JamContext | null>(null)
export function useJam() {
  const ctx = useContext(Context)
  if (!ctx) throw new Error('Missing CommonJam context')
  return ctx
}
export function Link({
  href,
  children,
  onClick,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const { go } = useJam()
  return (
    <a
      {...rest}
      href={href}
      onClick={(e) => {
        onClick?.(e)
        if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
        e.preventDefault()
        go(href)
      }}
    >
      {children}
    </a>
  )
}
export const profile = (handle: string) => '/people/' + encodeURIComponent(handle)
export const demoPath = '/?sort=new&q=CommonJam+demo&n=25'
export function Person({ name }: { name: string }) {
  return (
    <Link href={profile(name)} className="person">
      {name}
    </Link>
  )
}
export function Credit({ p, verified }: { p: Project; verified?: React.ReactNode }) {
  if (p.demo && p.maker === 'CommonJam')
    return <Link className="badge jam-demo" href={demoPath}>CommonJam demo</Link>
  return (
    <>
      <span>
        {p.maker ? (
          <>
            Made by <Person name={p.maker} />
            {verified}
          </>
        ) : (
          'Creator unconfirmed'
        )}
      </span>
      {p.finder && p.finder !== p.maker && (
        <span>
          Found by <Person name={p.finder} />
        </span>
      )}
    </>
  )
}
export function decode(v: string) {
  try {
    return decodeURIComponent(v)
  } catch {
    return v
  }
}
