import { projectRepo } from '@/lib/agent-prompt'
import { GithubStats } from './github-stats'
import { AgentPrompt } from './agent-prompt'
import { useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  ChevronDown,
  CircleAlert,
  Flag,
  Link2,
  Lightbulb,
  Pencil,
  Plus,
  ShieldCheck,
} from 'lucide-react'
import { activeInvite, contribution, contactEmail, projectPath, type Project, type Invitation } from '@/lib/jam'
import { domain, shortDate } from '@/lib/feed'
import { Credit, Link, Person, useJam } from './context'
import { External, Picture, ProjectLink, Share, Toggle } from './actions'
import { Ideas } from './ideas'
import { InvitationPreview, offerText } from '../invitation'

function Requests({ p, request }: { p: Project; request?: string }) {
  const { now } = useJam()
  const current = activeInvite(p, now)
  const shown = request ? p.invitations.find((r) => r.id === request) : current || p.invitations[0]
  const others = p.invitations.filter((r) => r !== shown)
  function card(i: Invitation) {
    const closed = i.id !== current?.id
    return (
      <InvitationPreview
        key={i.id}
        project={p}
        invitation={i}
        closed={closed}
        actions={
          <>
            {closed ? (
              <p className="quiet">
                {i.closed ? 'Closed' : 'Expired'} {shortDate(i.closed || i.added + 30 * 86400000, true)}. This
                request no longer accepts offers.
              </p>
            ) : (
              <External className={request ? 'solid' : 'outline'} p={p} url={i.url} role="Offer">
                {offerText(i)} <ArrowUpRight size={17} />
              </External>
            )}
            <Share p={p} request={i.id} />
          </>
        }
      />
    )
  }
  if (!request && !shown) return null
  return (
    <section id="request" className="requests" tabIndex={-1}>
      <h2 className="sr">Maker invitations</h2>
      {shown ? (
        card(shown)
      ) : (
        <p className="notice-box">This request isn’t available. Check the project for current invitations.</p>
      )}
      {others.length > 0 && (
        <details>
          <summary>Other requests ({others.length})</summary>
          {others.map(card)}
        </details>
      )}
    </section>
  )
}
function Updates({ p }: { p: Project }) {
  const [more, setMore] = useState(false)
  const n = p.updates.length
  if (!n) return null
  return (
    <section className="detail-part" id="updates" tabIndex={-1}>
      <h2>Latest update</h2>
      {p.updates.slice(0, more ? n : 1).map((u) => (
        <div className="update" key={u.id}>
          <p>{u.body}</p>
          <div className="update-info">
            <span>{shortDate(u.added, true)}</span>
            <span>
              {u.editorial ? 'Editor' : 'By'} <Person name={u.by} />
            </span>
            <External role="Update" url={u.url} p={p}>
              Source <ArrowUpRight size={14} />
            </External>
          </div>
        </div>
      ))}
      {n > 1 && (
        <button className="plain history" aria-expanded={more} onClick={() => setMore(!more)}>
          {more ? 'Hide older updates' : 'Show ' + (n - 1) + ' earlier update' + (n === 2 ? '' : 's')}{' '}
          <ChevronDown size={16} />
        </button>
      )}
    </section>
  )
}
function Evidence({ p }: { p: Project }) {
  const { open, snapshot, now } = useJam()
  const guide = contribution(p, now)
  const repo = projectRepo(p)
  const { commit, docs } = p.community || {}
  const others = p.related
    ?.map(({ id, reason }) => ({
      project: snapshot.projects.find((t) => !t.unavailable && t.id === id),
      reason,
    }))
    .filter((item) => !!item.project)
  return (
    <aside className="details-side">
      {repo && (commit || !!docs?.length) && (
        <section className="repo-news">
          {commit && (
            <>
              <h2>Latest change</h2>
              <External p={p} url={repo + '/commit/' + commit.sha}>
                {commit.title} ↗
              </External>
              <p>{shortDate(commit.at, true)} on GitHub</p>
            </>
          )}
          {!!docs?.length && (
            <div className="repo-files">
              {docs.map((file) => (
                <External key={file} p={p} url={repo + '/blob/HEAD/' + file}>
                  {file} ↗
                </External>
              ))}
            </div>
          )}
        </section>
      )}
      {snapshot.trial && p.demo ? (
        <section id="sources">
          <h2>CommonJam demo</h2>
          <p>This interactive example was created for CommonJam. The project story is fictional.</p>
        </section>
      ) : (
        <section id="sources" tabIndex={-1}>
          <h2>Sources</h2>
          {/* The contribution box already links the current guide. */}
          {p.sources
            .filter((s) => s !== guide)
            .map((s) => (
              <div className="source" key={s.id}>
                <External className="source-row" p={p} url={s.url} role={s.role}>
                  <span>{s.role}</span>
                  <strong>
                    {s.label || domain(s.url)} <ArrowUpRight size={15} />
                  </strong>
                </External>
                {s.by && s.by !== p.finder && (
                  <p>
                    Added by <Person name={s.by} />
                  </p>
                )}
              </div>
            ))}
          {p.license ? (
            <div className="license">
              <span className="badge code">Open source</span>
              <External p={p} url={p.license.url}>
                {p.license.name} <ArrowUpRight size={14} />
              </External>
              <p>
                {p.license.scope} · Checked {shortDate(p.license.checked, true)}
              </p>
            </div>
          ) : p.code ? (
            <p className="license">{p.code}</p>
          ) : null}
          {p.license && !p.demo && (snapshot.live || snapshot.local) && (
            <p className="quiet">
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- The guide lives outside the feed router. */}
              <a href="/guide#check">How to check this listing</a>
            </p>
          )}
          <button className="plain source-btn" onClick={() => open({ kind: 'source', project: p.id })}>
            <Plus size={16} />
            Suggest a source
          </button>
        </section>
      )}
      {!!others?.length && (
        <section>
          <h2>Related projects</h2>
          {others.map(
            ({ project: t, reason }) =>
              t && (
                <Link key={t.id} href={projectPath(t.id)} className="related">
                  <Picture p={t} />
                  <div>
                    <strong>{t.title}</strong>
                    <p>{reason}</p>
                  </div>
                </Link>
              )
          )}
        </section>
      )}
      <section className="trust">
        <Toggle p={p} type="follow" />
        {p.archived && !p.owner && !p.frozen && (
          <button onClick={() => open({ kind: 'claim', project: p.id })}>
            <ShieldCheck size={16} />
            Claim this project
          </button>
        )}
        {!p.frozen && (
          <button onClick={() => open({ kind: 'correction', project: p.id })}>
            <Pencil size={16} />
            Suggest a correction
          </button>
        )}
        <button onClick={() => open({ kind: 'report', project: p.id })}>
          <Flag size={16} />
          Report a problem
        </button>
        {snapshot.demo && !snapshot.trial && p.demo && (
          <p className="quiet">Fictional project and credits for the CommonJam preview.</p>
        )}
        {snapshot.trial && (
          <p className="quiet">
            Preview only. Claims and corrections stay in this browser. To reach us, email{' '}
            <a href={'mailto:' + contactEmail}>{contactEmail}</a>.
          </p>
        )}
      </section>
    </aside>
  )
}
function Unclaimed({ p }: { p: Project }) {
  const { open, snapshot } = useJam()
  if (p.owner || p.frozen || p.archived || (snapshot.trial && p.demo)) return null
  return (
    <section className="unclaimed">
      <div>
        <h2>Did you make this?</h2>
        <p>Claim it to post updates, ask for help or let people send you ideas.</p>
      </div>
      <button className="outline" onClick={() => open({ kind: 'claim', project: p.id })}>
        <ShieldCheck size={16} />
        Claim this project
      </button>
    </section>
  )
}
export function Detail({ p, request }: { p: Project; request?: string }) {
  const {
    snapshot: { member, trial },
    back,
    now,
    open,
  } = useJam()
  const guide = contribution(p, now)
  const control = member && (member.staff || p.owner === member.handle)
  const owner = !!member && p.owner === member.handle
  const showIdeas = !trial && !p.archived && !p.frozen && !p.unavailable && p.owner && (owner || p.openToIdeas || p.ideas?.length)
  return (
    <div className="wrap project-page">
      <div className="backline">
        <button className="plain" onClick={back}>
          <ArrowLeft size={17} /> Back to projects
        </button>
        {control && (!p.frozen || member.staff) && (
          <button className="outline" onClick={() => open({ kind: 'manage', project: p.id })}>
            <Pencil size={15} />
            Manage project
          </button>
        )}
      </div>
      <header className="intro">
        <Picture p={p} />
        <div>
          <h1>{p.title}</h1>
          <div className="meta detail-meta">
            <Credit
              p={p}
              verified={
                p.owner && p.owner === p.maker ? (
                  <span className="verified" title="Verified maker" aria-label="Verified maker" role="img">
                    <BadgeCheck size={16} />
                  </span>
                ) : null
              }
            />
            {!!showIdeas && (
              <Link href={projectPath(p.id) + '#ideas'}>
                <Lightbulb size={15} />
                {owner ? 'Manage ideas' : p.openToIdeas ? 'Open to ideas' : 'Your ideas'}
              </Link>
            )}
          </div>
          <GithubStats p={p} detail />
        </div>
      </header>
      {request && !p.frozen && <Requests p={p} request={request} />}
      {p.frozen && (
        <div className="notice-box">
          <CircleAlert size={17} /> This listing is under review. Creator changes are paused.
        </div>
      )}
      {p.unavailable && (
        <>
          <div className="unavailable">
            <CircleAlert />
            Unavailable
          </div>
          <p className="notice-box">
            The original is unavailable. Have another link? Suggest a source below.
          </p>
        </>
      )}
      <div className={'project-actions' + (guide ? '' : ' code-first')}>
        {guide ? guide.id !== request && <ProjectLink p={p} /> : <ProjectLink p={p} code />}
        {!p.unavailable && !p.sources.some((s) => s.role === 'Repository' && s.url === p.url) && (
          <External p={p} url={p.url} className="directory-link">Project site <ArrowUpRight size={16} /></External>
        )}
        {guide && <ProjectLink p={p} code />}
        <Share p={p} />
        <Toggle p={p} type="save" />
        {p.unavailable && (
          <button className="plain" onClick={() => open({ kind: 'source', project: p.id })}>
            <Link2 size={16} />
            Suggest a source
          </button>
        )}
      </div>
      <div className="project-body">
        <div className="project-main">
          <div>
            {p.tagline && <p className="lede">{p.tagline}</p>}
            <p className="summary">{p.summary}</p>
          </div>
          <AgentPrompt p={p} key={p.id} />
          {(!request || p.frozen) && <Requests p={p} />}
          <Ideas key={JSON.stringify([p.id, p.owner, member?.handle])} p={p} />
          <Unclaimed p={p} />
          <Updates p={p} />
        </div>
        <Evidence p={p} />
      </div>
      <Link href="/" className="plain end-link">
        Browse more projects <ArrowRight size={16} />
      </Link>
    </div>
  )
}
