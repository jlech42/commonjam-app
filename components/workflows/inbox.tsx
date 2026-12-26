import { JobQueue } from './job-review'
import { extras } from '@/lib/features'
import { useState } from 'react'
import { ArrowLeft, ArrowRight, ChevronDown, Inbox as Tray } from 'lucide-react'
import type { Project, Proposal, Receipt, Snapshot } from '@/lib/jam'
import { CheckedLink, ProjectLink, dateTime, shortDate, useFlow, type Workflow } from './shared'
import { ReviewForm } from './review'
import { Curate } from './curate'

const kinds = {
  project: 'Project',
  source: 'Source',
  claim: 'Maker claim',
  correction: 'Byline correction',
  update: 'Update',
  invitation: 'Invitation',
  report: 'Report',
  merge: 'Merge',
}
const effects: Record<string, string> = {
  resolve: 'Resolved without changing the project',
  published: 'Project published',
  attached: 'Attached to an existing project',
  quarantine: 'Project quarantined',
  freeze: 'Changes frozen while under review',
  unfreeze: 'Changes resumed',
  'remove-link': 'Link removed',
  'restore-link': 'Link restored',
  'remove-comment': 'Comment removed',
  'remove-claim': 'Maker claim revoked and invitations closed',
  'release-votes': 'Held votes released',
  'discard-votes': 'Held votes discarded',
}
const labels = { pending: 'In review', clarify: 'Needs details', approved: 'Approved', declined: 'Declined' }
function heading(data: Proposal, project?: Project) {
  if (data.kind === 'project' || data.kind === 'invitation') return data.title
  if (data.kind === 'report') return data.category + (project ? ' · ' + project.title : '')
  if (data.kind === 'source') return data.label + (project ? ' · ' + project.title : '')
  return project?.title || kinds[data.kind]
}
function revisionWorkflow(receipt: Receipt, project?: Project): Workflow {
  const data = receipt.data
  const kind =
    data.kind === 'project'
      ? 'submit'
      : ['update', 'invitation', 'merge'].includes(data.kind)
        ? 'manage'
        : (data.kind as Workflow['kind'])
  return {
    kind,
    project: project?.id,
    comment: data.kind === 'report' ? data.comment : undefined,
    revises: receipt.id,
  }
}
function lookup(snapshot: Snapshot, id?: string) {
  if (!id) return
  let key = id
  const seen = new Set<string>()
  while (Object.hasOwn(snapshot.redirects, key) && !seen.has(key)) {
    seen.add(key)
    key = snapshot.redirects[key]
  }
  return snapshot.projects.find((p) => p.id === key)
}
function linked(snapshot: Snapshot, receipt: Receipt) {
  return lookup(
    snapshot,
    receipt.destination || ('project' in receipt.data && receipt.data.project) || undefined
  )
}

function Evidence({ data, project }: { data: Proposal; project?: Project }) {
  const { snapshot } = useFlow()
  const other = data.kind === 'merge' && lookup(snapshot, data.target)
  const comment = data.kind === 'report' && project?.comments.find((c) => c.id === data.comment)
  return (
    <div className="wf-stack tight wf-evidence">
      {project && <ProjectLink project={project} />}
      {data.kind === 'project' && (
        <>
          <p>
            <b>{data.maker ? 'Made by ' + data.maker : 'Creator unconfirmed'}</b> · {data.topic} · {data.verb}
            {data.availability && ' · ' + data.availability}
          </p>
          {data.tagline && <p><b>Tagline</b> · {data.tagline}</p>}
          <p>{data.summary}</p>
          {!!data.tools?.length && <p><b>Built with</b> · {data.tools.join(', ')}</p>}
          {data.ai && <p><b>Background</b> · {data.ai}</p>}
          {data.repository && <><b>GitHub repository</b><CheckedLink url={data.repository} /></>}
          {data.source && (
            <>
              <p><b>{data.source.role}</b> · {data.source.label}</p>
              <CheckedLink url={data.source.url} />
            </>
          )}
          {data.cover && <div className="wf-cover" role="img" aria-label="Submitted preview"
            style={{ backgroundImage: 'url(/api/jam?cover=' + data.cover + ')' }} />}
          {data.reason && (
            <p>
              <b>Separate project</b> · {data.reason}
            </p>
          )}
        </>
      )}
      {data.kind === 'update' && <p>{data.body}</p>}
      {data.kind === 'invitation' && (
        <p>
          {data.mode === 'guide' ? 'Open to contributions' : 'Seeking help'} · {data.terms}
        </p>
      )}
      {data.kind === 'source' && (
        <p>
          {data.role} · {data.label}
        </p>
      )}
      {data.kind === 'correction' && <p>Proposed credit · Made by {data.maker}</p>}
      {data.kind === 'merge' && other && other.id !== project?.id && (
        <p>
          Compare with <ProjectLink project={other} />
        </p>
      )}
      {comment && (
        <p className="wf-note">
          <b>{comment.by}</b> · {comment.removed ? 'Comment removed' : comment.body}
        </p>
      )}
      {'detail' in data && data.detail && <p>{data.detail}</p>}
      {'url' in data &&
        data.url &&
        (data.kind === 'report' ? (
          <p className="wf-note">
            <b>Reported URL</b> · {data.url}
          </p>
        ) : (
          <CheckedLink url={data.url} />
        ))}
    </div>
  )
}

function Row({ receipt, staff }: { receipt: Receipt; staff: boolean }) {
  const { snapshot, open } = useFlow()
  const [expanded, expand] = useState(false)
  const { data, by, at, status, id } = receipt
  const project = linked(snapshot, receipt)
  const pending = status === 'pending'
  const restored = !!receipt.restored
  const undo = staff && data.kind === 'merge' && status === 'approved' && !restored
  const priority =
    staff && pending && data.kind === 'report' && ['Harmful link', 'Impersonation'].includes(data.category)
  const revised = snapshot.receipts.some((r) => r.revises === id)
  const statusText = restored
    ? 'Restored'
    : revised
      ? 'Revised'
      : priority
        ? 'Priority'
        : status === 'approved' && data.kind === 'report'
          ? 'Resolved'
          : labels[status]
  const previous = receipt.revises && snapshot.receipts.find((r) => r.id === receipt.revises)
  return (
    <article className="wf-row">
      <button
        className="wf-row-button"
        type="button"
        aria-expanded={expanded}
        onClick={() => expand(!expanded)}
      >
        <span className="wf-row-meta">
          <span className="wf-fine">
            {kinds[data.kind]} · {shortDate(at)}
            {staff && ' · ' + (by || 'No account')}
          </span>
          <span className="wf-row-title">{heading(data, project)}</span>
        </span>
        <span className={'wf-status ' + (priority ? 'urgent' : revised ? 'revised' : status)}>
          {statusText}
        </span>
        <ChevronDown size={18} />
      </button>
      {expanded && (
        <div className="wf-row-body wf-stack">
          <p className="wf-fine">
            Submitted {dateTime(at)} · <span title={id}>#{id.slice(0, 8)}</span>
          </p>
          <Evidence data={data} project={project} />
          {previous && <p className="wf-fine">Revision following a request for details · {previous.note}</p>}
          {receipt.note && (
            <div className="wf-note">
              <b>
                {receipt.effect && Object.hasOwn(effects, receipt.effect)
                  ? effects[receipt.effect]
                  : 'Reviewer’s note'}
              </b>
              <p>{receipt.note}</p>
              <p className="wf-fine">
                {receipt.reviewer}
                {receipt.decided && ' · ' + dateTime(receipt.decided)}
              </p>
            </div>
          )}
          {staff && (pending || undo) && (
            <ReviewForm receipt={receipt} project={project} done={() => expand(false)} />
          )}
          {!staff && (
            <div className="wf-actions">
              {status === 'clarify' && !revised && (
                <button className="wf-primary" onClick={() => open(revisionWorkflow(receipt, project))}>
                  Add details
                  <ArrowRight size={17} />
                </button>
              )}
              {status === 'approved' && project && (
                <ProjectLink className="wf-outline" project={project} text="View project" />
              )}
              {status === 'declined' && (
                <button
                  className="wf-link"
                  onClick={() => open({ kind: 'report', project: project?.id, appeal: id })}
                >
                  Appeal decision
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  )
}

function Metrics({ stats }: { stats: NonNullable<Snapshot['metrics']> }) {
  return (
    <details className="wf-metrics">
      <summary>Discovery in the last 7 UTC days</summary>
      <p>
        Returning discoverers opened original work on two or more days. Clicks can’t confirm that a page
        loaded.
      </p>
      <dl>
        {Object.entries({
          'Original clicks': stats.opens,
          'Returning discoverers': stats.returning,
          Accounts: stats.accounts,
          'Anonymous browsers': stats.anonymous,
          'Tried another project': stats.different,
        }).map(([key, value]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}

export function Inbox({ staff }: { staff: boolean }) {
  const { snapshot, auth, go, open } = useFlow()
  const [history, setHistory] = useState(false)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('')
  const [limit, setLimit] = useState(20)
  const member = snapshot.member
  const all = staff ? snapshot.receipts : snapshot.receipts.filter((r) => r.by === member?.handle)
  const pending = all.filter((r) => r.status === 'pending')
  const group = !staff
    ? all.sort((a, b) => b.at - a.at)
    : history
      ? all.filter((r) => r.status !== 'pending').sort((a, b) => (b.decided || 0) - (a.decided || 0))
      : pending
  const query = search.trim().toLowerCase()
  const visible = group.filter((r) => {
    if (filter && r.data.kind !== filter) return false
    const text = [
      r.id,
      r.by,
      heading(r.data, linked(snapshot, r)),
      r.status,
      r.note,
      ...Object.values(r.data),
    ].join(' ')
    return !query || text.toLowerCase().includes(query)
  })
  function reset() {
    setFilter('')
    setSearch('')
    setLimit(20)
  }
  return (
    <section className="wf-stack wf-inbox">
      <button className="wf-link" type="button" onClick={() => go('/')}>
        <ArrowLeft size={16} />
        Back to projects
      </button>
      <div className="wf-page-title">
        <div>
          <h1>{staff ? 'Review queue' : 'My submissions'}</h1>
          <p>
            {staff
              ? 'Harmful links and impersonation first, then oldest to newest.'
              : 'Check the status of your submissions and reports. Only you and the review team can see this history.'}
          </p>
        </div>
        {!staff && member && (
          <button className="wf-primary" onClick={() => open({ kind: 'submit' })}>
            Share a project
          </button>
        )}
      </div>
      {!member ? (
        <button className="wf-primary" onClick={() => auth(() => {})}>
          Sign in to continue
        </button>
      ) : staff && !member.staff ? (
        <p className="wf-note">Only reviewers have access to this page.</p>
      ) : (
        <>
          {extras && !staff && snapshot.projects.some(p => !p.archived && (p.ideas?.length || p.owner === member.handle)) && (
            <section className="wf-note wf-stack" id="my-ideas">
              <strong>Projects &amp; ideas</strong>
              {snapshot.projects.filter(p => !p.archived && (p.ideas?.length || p.owner === member.handle)).map(p => (
                <button className="wf-link" key={p.id} onClick={() => go('/project/' + encodeURIComponent(p.id) + '#ideas')}>
                  {p.title} · {p.ideas?.length || 0} {p.ideas?.length === 1 ? 'idea' : 'ideas'} <ArrowRight size={14} />
                </button>
              ))}
            </section>
          )}
          {staff && <JobQueue />}
          {staff && member.staff && snapshot.health && (
            <details className="wf-note wf-stack">
              <summary>Catalog checks · {snapshot.health.length} to review</summary>
              {snapshot.health.length === 0 && <p>All scheduled checks are current.</p>}
              {snapshot.health.map((item) => (
                <p key={item.id + item.reason + item.url}>
                  <button className="wf-link" onClick={() => go('/project/' + encodeURIComponent(item.id))}>{item.title}</button>
                  {' · '}<a className="wf-link" href={item.url} rel="noopener noreferrer" target="_blank">{item.reason} ↗</a>
                  {item.checked ? ' · ' + new Date(item.checked).toUTCString() : ' · Awaiting verification'}
                </p>
              ))}
            </details>
          )}
          {staff && snapshot.launch && (
            <section className="wf-note wf-stack">
              <strong>Participation</strong>
              <p>{snapshot.launch.projects} open projects · {snapshot.launch.requests} with an active request</p>
              <p>{snapshot.launch.opens} project opens in the last 7 days · {snapshot.launch.saves} current saves · {snapshot.launch.follows} follows</p>
              <p>{snapshot.launch.ideas} ideas shared · {snapshot.launch.useful} marked useful by a maker</p>
            </section>
          )}
          {staff && snapshot.metrics && <Metrics stats={snapshot.metrics} />}
          {staff && <Curate />}
          {staff && (
            <div className="wf-actions">
              <button
                aria-pressed={!history}
                className="wf-outline"
                onClick={() => {
                  reset()
                  setHistory(false)
                }}
              >
                Pending · {pending.length}
              </button>
              <button
                aria-pressed={history}
                className="wf-outline"
                onClick={() => {
                  reset()
                  setHistory(true)
                }}
              >
                History · {all.length - pending.length}
              </button>
            </div>
          )}
          {group.length > 0 && (staff || group.length > 4) && (
            <div className="wf-tools">
              <input
                aria-label="Search submissions"
                type="search"
                placeholder="Search submissions"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setLimit(20)
                }}
              />
              <select
                aria-label="Submission type"
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value)
                  setLimit(20)
                }}
              >
                <option value="">All types</option>
                {Object.entries(kinds).map(([key, title]) => (
                  <option key={key} value={key}>
                    {title}
                  </option>
                ))}
              </select>
            </div>
          )}
          {visible.length ? (
            <div className="wf-list">
              {visible.slice(0, limit).map((receipt) => (
                <Row key={receipt.id} receipt={receipt} staff={staff} />
              ))}
              {visible.length > limit && (
                <button className="wf-outline" type="button" onClick={() => setLimit(limit + 20)}>
                  Show more
                </button>
              )}
            </div>
          ) : (
            <div className="wf-empty">
              <Tray size={30} />
              <strong>
                {query || filter
                  ? 'Nothing matches.'
                  : staff
                    ? history
                      ? 'No decisions yet.'
                      : 'The queue is clear.'
                    : 'No submissions yet.'}
              </strong>
              {query || filter ? (
                <button className="wf-link" onClick={reset}>
                  Clear filters
                </button>
              ) : (
                !staff && <p>Made or found something worth sharing? Start with a link to the project.</p>
              )}
            </div>
          )}
        </>
      )}
    </section>
  )
}
