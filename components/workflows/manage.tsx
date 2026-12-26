import { useState, type ReactNode } from 'react'
import { ArrowRight, ChevronRight, FilePenLine, GitMerge, HandHeart, Flag, UserRoundPen } from 'lucide-react'
import { activeInvite, type Invitation, type Project } from '@/lib/jam'
import { normalizeUrl } from '@/lib/url'
import { InvitationPreview } from '@/components/invitation'
import { Actions, CheckBox, Field, Form, Heading, Options, shortDate, useFlow } from './shared'

export function PickProject({
  projects,
  id,
  setId,
  label = 'Project',
}: {
  projects: Project[]
  id: string
  setId: (id: string) => void
  label?: string
}) {
  return (
    <label className="wf-field">
      <span>{label}</span>
      <select value={id} required onChange={(e) => setId(e.target.value)}>
        <option value="" disabled>
          Choose a project
        </option>
        {projects
          .slice()
          .sort((a, b) => a.title.localeCompare(b.title))
          .map((p) => (
            <option key={p.id} value={p.id}>
              {p.title} · {p.maker || 'Creator unconfirmed'}
            </option>
          ))}
      </select>
    </label>
  )
}

type Mode = 'home' | 'merge' | 'update' | 'invitation' | 'close'
function Choice({ icon, children, onClick }: { icon: ReactNode; children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" className="wf-choice" onClick={onClick}>
      {icon}
      <span>{children}</span>
      <ChevronRight size={18} />
    </button>
  )
}

export function Manage({ project }: { project: Project }) {
  const { flow, revision, snapshot, open, clear, submit, closeInvite } = useFlow()
  const previous = revision?.data
  const revisionKind = previous?.kind
  const [mode, setMode] = useState<Mode>(
    revisionKind === 'invitation' || revisionKind === 'update' || revisionKind === 'merge'
      ? revisionKind
      : 'home'
  )
  const [body, setBody] = useState(previous?.kind === 'update' ? previous.body : '')
  const [url, setUrl] = useState(previous?.kind === 'update' ? previous.url : '')
  const [target, setTarget] = useState(previous?.kind === 'merge' ? previous.target : '')
  const [detail, setDetail] = useState(previous?.kind === 'merge' ? previous.detail : '')
  const [outcome, setOutcome] = useState('')
  const [result, setResult] = useState('')
  const [newRequest, setNewRequest] = useState(false)
  const live = activeInvite(project)
  const last = live || project.invitations[0]
  const maker = project.owner === snapshot.member?.handle
  const staff = snapshot.member?.staff
  const paused = project.frozen || project.unavailable
  const projectId = project.id
  const back = flow.revises
    ? undefined
    : () => {
        clear()
        setMode('home')
      }

  if (mode === 'update')
    return (
      <Form submit={() => submit({ kind: 'update', project: projectId, body, url })}>
        <Heading label={staff ? 'Editorial update' : 'Project update'} intro={project.title}>
          What changed?
        </Heading>
        <Field
          label="Update for followers"
          rows={4}
          value={body}
          onChange={setBody}
          max={2000}
          placeholder="A new version, demo or release…"
        />
        <Field label="Link to the change" type="url" value={url} onChange={setUrl} placeholder="https://" />
        <p className="wf-fine">
          Once reviewed, this appears in Following and the project history under your{' '}
          {staff ? 'editorial byline' : 'name'}.
        </p>
        <Actions back={back} />
      </Form>
    )
  if (mode === 'merge')
    return (
      <Form submit={() => submit({ kind: 'merge', project: projectId, target, detail })}>
        <Heading label="Propose a merge" intro={'Compare with “' + project.title + '”.'}>
          One project, two pages?
        </Heading>
        <PickProject
          projects={snapshot.projects.filter((p) => p.id !== projectId)}
          id={target}
          setId={setTarget}
          label="Second listing"
        />
        <Field label="Evidence that these are the same work" value={detail} onChange={setDetail} rows={3} />
        <p className="wf-fine">
          A reviewer will check the evidence. If merged, the oldest listing keeps its date and all sources and
          updates stay accessible. Independently built versions stay separate.
        </p>
        <Actions back={back} label="Propose merge" />
      </Form>
    )
  if (mode === 'close' && live)
    return (
      <Form submit={() => closeInvite(project.id, live.id, [outcome, result].filter(Boolean).join(' · '))}>
        <Heading label="Close request" intro={live.title}>
          Finished looking for help?
        </Heading>
        <p>
          The offer link will disappear immediately. Anyone with the shared address will see that this request
          is closed.
        </p>
        <Options
          label="Did someone make a useful offer?"
          items={['Prefer not to say', 'Yes', 'No', 'Too early to tell']}
          value={outcome || 'Prefer not to say'}
          onChange={(value) => setOutcome(value === 'Prefer not to say' ? '' : value)}
        />
        <Field
          label="What changed?"
          value={result}
          onChange={setResult}
          optional
          max={460}
          rows={2}
          hint="Only the team sees this feedback."
        />
        <Actions label="Close request now" danger back={back} />
      </Form>
    )
  if (mode === 'invitation')
    return <InvitationForm project={project} current={newRequest ? undefined : last} back={back} />

  return (
    <div className="wf-stack">
      <Heading label={staff ? 'Editorial tools' : 'Manage project'}>{project.title}</Heading>
      {paused && (
        <p className="wf-note">Updates and invitations are paused while this listing is under review.</p>
      )}
      {maker && last && !paused && (
        <section className="wf-note wf-stack tight">
          <p className="wf-label">
            {live
              ? 'Open until ' + shortDate(last.added + 30 * 86400000)
              : last.closed
                ? 'Closed'
                : 'Expired'}
          </p>
          <strong>{last.title}</strong>
          <div className="wf-actions">
            <button
              className="wf-outline"
              onClick={() => {
                setNewRequest(false)
                setMode('invitation')
              }}
            >
              {live ? 'Edit or renew' : 'Renew request'}
            </button>
            {live && (
              <button className="wf-link" onClick={() => setMode('close')}>
                Close request
              </button>
            )}
          </div>
        </section>
      )}
      <div className="wf-choices">
        {maker && !live && !paused && (
          <Choice
            icon={<HandHeart size={20} />}
            onClick={() => {
              setNewRequest(true)
              setMode('invitation')
            }}
          >
            Invite help
          </Choice>
        )}
        {!paused && (
          <Choice icon={<FilePenLine size={20} />} onClick={() => setMode('update')}>
            {staff ? 'Add editorial update' : 'Share an update'}
          </Choice>
        )}
        {!paused && (
          <Choice
            icon={<UserRoundPen size={20} />}
            onClick={() => open({ kind: 'correction', project: project.id })}
          >
            Correct a credit
          </Choice>
        )}
        {staff && snapshot.projects.length > 1 && (
          <Choice icon={<GitMerge size={20} />} onClick={() => setMode('merge')}>
            Propose a merge
          </Choice>
        )}
        <Choice icon={<Flag size={20} />} onClick={() => open({ kind: 'report', project: project.id })}>
          {staff ? 'Open a moderation case' : 'Report a problem'}
        </Choice>
      </div>
    </div>
  )
}

function InvitationForm({
  project,
  current,
  back,
}: {
  project: Project
  current?: Invitation
  back?: () => void
}) {
  const { submit, revision } = useFlow()
  const old = revision?.data.kind === 'invitation' ? revision.data : undefined
  const previous = old || current
  const [mode, setMode] = useState(old?.mode || current?.kind || 'help')
  const [title, setTitle] = useState(previous?.title || '')
  const [detail, setDetail] = useState(previous?.detail || '')
  const [terms, setTerms] = useState(previous?.terms || 'Volunteer')
  const [url, setUrl] = useState(previous?.url || '')
  const [preview, setPreview] = useState(false)
  const [agree, setAgree] = useState(false)
  const guide = mode === 'guide'
  const paid = /^paid/i.test(terms)
  const invitation = old ? old.invitation : current?.id
  function send() {
    submit({ kind: 'invitation', project: project.id, mode, invitation, title, detail, terms, url })
  }

  if (preview)
    return (
      <Form submit={send}>
        <Heading label="Request preview" intro="This is what a visitor will see after review.">
          Ready to invite people?
        </Heading>
        <div className="wf-preview">
          <InvitationPreview
            project={project}
            invitation={{
              id: invitation || 'preview',
              kind: mode,
              title,
              detail,
              terms,
              url: normalizeUrl(url),
              added: current?.added || 0,
            }}
          />
        </div>
        <CheckBox
          label="I checked the response link and terms."
          required
          checked={agree}
          onChange={setAgree}
        />
        <p className="wf-fine">
          The invitation stays open for 30 days from approval. You can close it at any time.
        </p>
        <Actions
          back={() => {
            setAgree(false)
            setPreview(false)
          }}
          label={invitation ? 'Send renewal for review' : 'Send for review'}
        />
      </Form>
    )
  return (
    <Form submit={() => setPreview(true)}>
      <Heading label={invitation ? 'Edit or renew' : 'Invite help'} intro={project.title}>
        What would help?
      </Heading>
      <Options
        label="Invitation"
        items={['Seeking help', 'Open to contributions']}
        value={guide ? 'Open to contributions' : 'Seeking help'}
        onChange={(value) => setMode(value === 'Seeking help' ? 'help' : 'guide')}
      />
      <Field
        label={guide ? 'What can people contribute?' : 'Skill or resource needed'}
        value={title}
        max={140}
        onChange={setTitle}
        placeholder="A drawing of the west trusses"
      />
      <Field
        label="What will it make possible?"
        value={detail}
        onChange={setDetail}
        rows={3}
        placeholder="Explain what needs doing and why."
      />
      <Options
        label="Terms"
        value={paid ? 'Paid' : 'Volunteer'}
        items={['Volunteer', 'Paid']}
        onChange={setTerms}
      />
      {paid && (
        <Field
          label="Payment details"
          value={terms.slice(4).replace(/^ · /, '')}
          onChange={(value) => setTerms(value ? 'Paid · ' + value : 'Paid')}
          max={113}
          placeholder="Budget or rate"
          optional
        />
      )}
      <Field
        label={guide ? 'Link to the contribution guide' : 'Public link to respond'}
        type="url"
        value={url}
        onChange={setUrl}
        placeholder="https://"
        hint="Use a public guide, issue or form. Leave private contact details out."
      />
      <Actions
        label={
          <>
            Preview invitation
            <ArrowRight size={18} />
          </>
        }
        back={back}
      />
    </Form>
  )
}
