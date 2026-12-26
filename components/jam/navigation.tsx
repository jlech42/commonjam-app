import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  CircleUserRound,
  ClipboardCheck,
  Flag,
  FolderHeart,
  GitPullRequest,
  Bell,
  Info,
  LogIn,
  LogOut,
  UserX,
  Mail,
  Menu,
  Plus,
  Search,
  Send,
  User,
  X,
} from 'lucide-react'
import { sourceRepository } from '@/lib/jam'
import { extras } from '@/lib/features'
import { Link, profile, useJam } from './context'

function HelpBuild({ menu = false }: { menu?: boolean }) {
  const { snapshot: { projects } } = useJam()
  if (!sourceRepository) return null
  const listing = projects.find(p => p.id === 'commonjam' && !p.frozen && !p.unavailable &&
    p.sources.some(s => s.role === 'Repository' && s.url === sourceRepository))
  if (!listing) return null
  return (
    <Link href="/project/commonjam#help">
      {menu && <GitPullRequest aria-hidden />}Help build CommonJam
    </Link>
  )
}

export function Header({ onSearch }: { onSearch: () => void }) {
  const {
    snapshot: { member, demo, local, trial, receipts, collection, projects },
    open,
    auth,
    path,
    filter,
    send,
    toast,
    go,
    panel,
  } = useJam()
  const [menu, expand] = useState(false)
  const ref = useRef<HTMLDivElement>(null),
    button = useRef<HTMLButtonElement>(null)
  const inFeed = path.split(/[?#]/)[0] === '/'
  useEffect(() => {
    if (!menu) return
    function dismiss(e: Event) {
      if (!ref.current?.contains(e.target as Node)) expand(false)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        expand(false)
        button.current?.focus()
      }
    }
    document.addEventListener('keydown', escape)
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    return () => {
      document.removeEventListener('keydown', escape)
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
    }
  }, [menu])
  const pending = receipts.filter((s) => s.status === 'pending').length
  const unread = extras && member ? projects.filter(p => p.owner === member.handle).reduce((n, p) => n + (p.ideas?.filter(i => i.status === 'sent').length ?? 0), 0) : 0
  return (
    <header className="mast">
      <div className="wrap bar">
        <Link href="/" className="signature" aria-label="CommonJam home">
          <Image
            unoptimized
            loading="eager"
            src="/art/signature-primary.svg"
            alt="CommonJam"
            width="1002"
            height="140"
          />
        </Link>
        {extras && (
          <nav aria-label="Project feeds" className="tabs">
            <Link
              href="/"
              aria-current={inFeed && !filter.help && filter.sort !== 'Saved' && filter.sort !== 'Following' ? 'page' : undefined}
            >
              Discover
            </Link>
            <Link href="/?help=1" aria-current={inFeed && filter.help ? 'page' : undefined}>Contribute</Link>
          </nav>
        )}
        <div className="utilities">
          <button
            className="icon search-trigger"
            title="Search projects (/)"
            aria-label="Search projects"
            aria-keyshortcuts="/"
            onClick={onSearch}
          >
            <Search size={19} strokeWidth={2.2} />
          </button>
          <button className="solid submit" aria-label="Share a project" onClick={() => open({ kind: 'submit' })}>
            <Plus strokeWidth={2.4} size={17} />
            <span>Share<span className="share-suffix"> a project</span></span>
          </button>
          <div ref={ref} className="user-area">
            <button
              className="icon menu-trigger"
              ref={button}
              aria-label={member ? 'Account menu, ' + member.handle + (unread ? ', new ideas' : '') : 'Account and menu'}
              aria-expanded={menu}
              onClick={() => expand(!menu)}
            >
              {member ? (
                <span className="avatar">{member.handle[0].toUpperCase()}{unread > 0 && <i className="idea-dot" />}</span>
              ) : menu ? (
                <X size={21} />
              ) : (
                <>
                  <Menu className="compact" size={22} />
                  <CircleUserRound className="fullsize" size={24} strokeWidth={1.8} />
                </>
              )}
            </button>
            {menu && (
              <div
                className="flyout main-menu"
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest('a,button')) expand(false)
                }}
              >
                {member ? (
                  <Link href={profile(member.handle)}>
                    <User />
                    {member.handle}
                  </Link>
                ) : (
                  <button onClick={() => auth()}>
                    <LogIn />
                    Sign in <ArrowRight className="end" />
                  </button>
                )}
                {extras && (
                  <>
                    <Link href="/?sort=saved">
                      <Bookmark />
                      Saved projects
                    </Link>
                    <Link href="/?sort=following"><Bell /> Following</Link>
                  </>
                )}
                <Link href="/submissions">
                  <Send />
                  My submissions
                </Link>
                {extras && member && projects.some(p => !p.archived && (p.ideas?.length || p.owner === member.handle)) && (
                  <Link href="/submissions#my-ideas">
                    <Mail /> Projects &amp; ideas {unread > 0 && <b className="end">{unread} new</b>}
                  </Link>
                )}
                {member?.staff && (
                  <Link href="/review">
                    <ClipboardCheck />
                    Review queue <b className="end">{pending}</b>
                  </Link>
                )}
                <hr />
                {!!collection?.length && (
                  <Link href="/collection/try">
                    <FolderHeart />
                    Curated collection
                  </Link>
                )}
                <button onClick={() => panel({ kind: 'about' })}>
                  <Info />
                  About CommonJam
                </button>
                <HelpBuild menu />
                <button onClick={() => open({ kind: 'report' })}>
                  <Flag />
                  Report or appeal
                </button>
                {member && (
                  <>
                    <hr />
                    {(local || trial) && (
                      <button onClick={() => auth()}>
                        <CircleUserRound />
                        Switch demo role
                      </button>
                    )}
                    <button
                      onClick={() =>
                        send({ type: 'logout' })
                          .then(() => {
                            go('/')
                            toast('Signed out')
                          })
                          .catch((e) => toast(e.message))
                      }
                    >
                      <LogOut />
                      Sign out
                    </button>
                    {!local && !trial && !member.staff && (
                      <button onClick={() => panel({ kind: 'delete-account' })}>
                        <UserX />
                        Delete account
                      </button>
                    )}
                  </>
                )}
                {demo && (
                  <p className="sample-note">
                    {trial
                      ? 'Preview · Changes stay in this browser.'
                      : 'Preview with fictional projects and activity.'}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
export function Footer() {
  const {
    panel,
    open,
    snapshot: { demo, trial, beta, live, member, collection },
    auth,
  } = useJam()
  return (
    <footer className="footer">
      <div className="wrap footer-inner">
        <div>
          <Link href="/" className="footer-logo">
            <Image
              unoptimized
              loading="eager"
              src="/art/signature-primary.svg"
              width="188"
              height="26"
              alt="CommonJam"
            />
          </Link>
          <p>Open source worth sharing.</p>
        </div>
        <nav aria-label="More about CommonJam">
          <button onClick={() => panel({ kind: 'about' })}>About</button>
          <HelpBuild />
          {sourceRepository && <a href={sourceRepository}>Source code <ArrowUpRight aria-hidden size={15} /></a>}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- The guide lives outside the feed router. */}
          {beta && <a href="/beta-guide">Beta guide &amp; privacy</a>}
          {live && ['Guide', 'Terms', 'Privacy'].map((name) => (
            <a key={name} href={'/' + name.toLowerCase()}>{name}</a>
          ))}
          {!!collection?.length && <Link href="/collection/try">Curated collection</Link>}
          <button onClick={() => open({ kind: 'report' })}>Report or appeal</button>
          {member ? (
            <Link href="/submissions">My submissions</Link>
          ) : (
            <button onClick={() => auth()}>Sign in</button>
          )}
          <button onClick={() => open({ kind: 'submit' })}>
            Share a project <ArrowUpRight size={16} />
          </button>
        </nav>
        {demo && (
          <p className="sample-note">
            {trial
              ? 'Curated by CommonJam · Preview activity stays in this browser.'
              : 'Local preview · Account activity stays in this database.'}
          </p>
        )}
      </div>
    </footer>
  )
}
