import { useState } from 'react'
import { Picture } from '@/components/jam/actions'
import { ArrowRight, ChevronRight, Mail } from 'lucide-react'
import {
  contactEmail,
  illustration,
  roles,
  topics,
  type SourceLink,
  type Project,
  type SourceRole,
  type Topic,
} from '@/lib/jam'
import { githubRoot, findMatches, normalizeUrl, sameUrl, type Match } from '@/lib/url'
import {
  Actions,
  CheckedLink,
  Field,
  Form,
  Heading,
  Options,
  ProjectLink,
  handle,
  mailto,
  makerProps,
  useFlow,
  type Kind,
} from './shared'

function sourceRole(url: string): SourceRole {
  const host = new URL(url).hostname.replace(/^www\./, '')
  if (['github.com', 'gitlab.com', 'codeberg.org'].includes(host)) return 'Repository'
  if (['youtube.com', 'youtu.be', 'vimeo.com'].includes(host)) return 'Video'
  return 'Project site'
}

export function SourceForm({
  project,
  initial = '',
  suggested,
  back,
}: {
  project: Project
  initial?: string
  suggested?: SourceLink
  back?: () => void
}) {
  const { submit, revision, open, snapshot } = useFlow()
  const old = revision?.data.kind === 'source' ? revision.data : undefined
  const [url, setUrl] = useState(old?.url || initial)
  const [label, setLabel] = useState(old?.label || suggested?.label || '')
  const [role, setRole] = useState<SourceRole | null>(old?.role || suggested?.role || null)
  const [detail, setDetail] = useState(old?.detail || '')
  const safe = normalizeUrl(url)
  const chosen = role || (safe ? sourceRole(safe) : 'Project site')
  const exists =
    !!safe && [project.url, ...project.sources.map((s) => s.url)].some((link) => sameUrl(link, safe))
  return (
    <Form
      submit={() => {
        if (!exists) submit({ kind: 'source', project: project.id, url: safe, role: chosen, label, detail })
      }}
    >
      <Heading label="Suggest a source" intro={project.title}>
        What did we miss?
      </Heading>
      <Field label="New source link" type="url" placeholder="https://" value={url} onChange={setUrl} />
      {exists && (
        <p role="status" className="wf-note">
          That link is on the project already. Add a different source or{' '}
          <button
            type="button"
            className="wf-inline"
            onClick={() => open({ kind: 'correction', project: project.id, url: safe })}
          >
            correct a credit
          </button>
          .
        </p>
      )}
      <div className="wf-pair">
        <Options label="Source type" items={roles} value={chosen} onChange={setRole} />
        <Field
          label="Link label"
          placeholder="Contribution guide"
          value={label}
          max={80}
          onChange={setLabel}
        />
      </div>
      <Field label="What does this show?" optional rows={2} value={detail} onChange={setDetail} />
      <p className="wf-fine">
        If accepted, this link will show your handle as its contributor. The original maker and finder keep
        their credits.
      </p>
      <Actions
        back={back}
        label={snapshot.member ? 'Send for review' : 'Sign in and submit'}
        disabled={exists}
      >
        {!back && (
          <button
            type="button"
            className="wf-link"
            onClick={() => open({ kind: 'correction', project: project.id, url })}
          >
            Correct a credit
          </button>
        )}
      </Actions>
    </Form>
  )
}

export function MatchInfo({ match, choose }: { match: Match; choose?: () => void }) {
  const { project, reason } = match
  return (
    <article className="wf-match">
      <div className="wf-comparison">
        <Picture p={project} />
        <div>
          <p className="wf-label">{match.exact ? 'Exact match' : reason}</p>
          <ProjectLink project={project} className="wf-match-title" />
          <p className="wf-fine">{project.maker ? 'Made by ' + project.maker : 'Creator unconfirmed'}</p>
        </div>
      </div>
      {choose && (
        <button className="wf-outline" type="button" onClick={choose}>
          Add to this project
          <ChevronRight size={16} />
        </button>
      )}
    </article>
  )
}

export type ProjectDraft = Omit<Kind<'project'>, 'topic'> & { topic: Topic | '' }
export function ProjectFields({
  draft,
  set,
  reasonRequired,
}: {
  draft: ProjectDraft
  set: (next: ProjectDraft) => void
  reasonRequired?: boolean
}) {
  const { snapshot } = useFlow()
  const patch = (changes: Partial<ProjectDraft>) => set({ ...draft, ...changes })
  return (
    <>
      {reasonRequired && (
        <Field
          label="How is this a separate project?"
          rows={2}
          max={500}
          value={draft.reason || ''}
          onChange={(reason) => patch({ reason })}
        />
      )}
      {draft.repository && draft.verb !== 'View code' && (
        <Field
          label="GitHub repository"
          type="url"
          value={draft.repository}
          onChange={(repository) => patch({ repository })}
        />
      )}
      <Field label="Project title" max={140} value={draft.title} onChange={(title) => patch({ title })} />
      {draft.tagline !== undefined && (
        <Field label="Tagline" max={90} value={draft.tagline} onChange={(tagline) => patch({ tagline })} />
      )}
      <Field
        label="What makes it interesting?"
        placeholder="What does it do, and who might enjoy it?"
        max={600}
        rows={3}
        value={draft.summary}
        onChange={(summary) => patch({ summary })}
      />
      <div className="wf-pair">
        <Options
          label="Topic"
          items={topics}
          value={draft.topic}
          placeholder="Choose a topic"
          onChange={(topic) => patch({ topic })}
        />
        <Field
          label="Made by"
          value={draft.maker || ''}
          {...makerProps}
          name="maker"
          onChange={(maker) => patch({ maker })}
        />
      </div>
      {draft.source && draft.source.role !== 'Contribution guide' ? (
        <Field
          label={draft.source.label}
          type="url"
          value={draft.source.url}
          onChange={(url) => patch({ source: { ...draft.source!, url } })}
        />
      ) : (
        <Field
          label="Contribution guide"
          type="url"
          optional
          placeholder="https://"
          hint="Where does the maintainer explain how to help?"
          value={draft.source?.url || ''}
          onChange={(url) =>
            patch({
              source: url ? { url, role: 'Contribution guide', label: 'How to contribute' } : undefined,
            })
          }
        />
      )}
      {draft.topic && draft.title.trim() && (
        <div className="wf-note wf-comparison">
          <Picture
            p={{ id: 'preview', title: draft.title, image: illustration(snapshot.projects, draft.topic) }}
          />
          <div>
            <p className="wf-label">Feed preview</p>
            <strong>{draft.title}</strong>
            <p>{draft.tagline || draft.summary}</p>
          </div>
        </div>
      )}
    </>
  )
}

export function SubmitProject() {
  const { snapshot, flow, revision, submit, go } = useFlow()
  const old = revision?.data.kind === 'project' ? revision.data : undefined
  const [url, setUrl] = useState(old?.url || flow.url || '')
  const [draft, setDraft] = useState<ProjectDraft | undefined>(old)
  const [editingLink, setEditingLink] = useState(!old)
  const [existing, setExisting] = useState<Project>()
  const [error, setError] = useState('')
  function checkLink() {
    const safe = normalizeUrl(url)
    if (!safe) {
      setError('Enter a public GitHub repository link.')
      return
    }
    const repo = new URL(safe)
    const localId = repo.origin === window.location.origin && repo.pathname.match(/^\/project\/([\w-]+)/)?.[1]
    const match = localId
      ? snapshot.projects.find((p) => p.id === (snapshot.redirects[localId] || localId))
      : findMatches(snapshot.projects, safe).find((m) => m.exact)?.project
    if (match) {
      setExisting(match)
      return
    }
    const parts = repo.pathname.split('/').filter(Boolean)
    if (!githubRoot(safe) || parts.length !== 2) {
      setError('Paste the repository address, for example https://github.com/owner/project.')
      return
    }
    setEditingLink(false)
    setDraft({
      kind: 'project',
      topic: '',
      summary: '',
      ai: '',
      maker: parts[0],
      title: parts
        .at(-1)!
        .replace(/\.git$/i, '')
        .replace(/[-_]+/g, ' ')
        .slice(0, 140),
      ...draft,
      url: githubRoot(safe),
      verb: 'View code',
      repository: undefined,
      cover: undefined,
    })
  }
  if (existing)
    return (
      <div className="wf-stack">
        <Heading label="Share a project">This project is already here.</Heading>
        <ProjectLink project={existing} className="wf-primary" />
        <button className="wf-link" onClick={() => setExisting(undefined)}>
          Check another link
        </button>
      </div>
    )
  if (editingLink || !draft)
    return (
      <Form submit={checkLink}>
        <Heading
          label="Share a project"
          intro="Share your own project or someone else’s. Start with its public GitHub repository."
        >
          What did you make or find?
        </Heading>
        <Field
          label="Repository link"
          type="url"
          name="url"
          placeholder="https://github.com/owner/project"
          value={url}
          onChange={(next) => {
            setUrl(next)
            setError('')
          }}
        />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <Actions
          label={
            <>
              Continue <ArrowRight size={18} />
            </>
          }
        />
        <p className="wf-fine">We check the code license before listing a project.</p>
        {snapshot.member && !snapshot.trial && (
          <button type="button" className="wf-link" onClick={() => go('/submissions')}>
            My submissions <ChevronRight size={16} />
          </button>
        )}
      </Form>
    )
  const edit = () => setEditingLink(true)
  if (snapshot.trial || (snapshot.beta && !snapshot.member))
    return (
      <div className="wf-stack">
        <Heading label="Share a project" intro="Include a sentence about what caught your eye.">
          Send it to CommonJam
        </Heading>
        <CheckedLink url={draft.url} onEdit={edit} />
        <a className="wf-primary" href={mailto('Project suggestion', draft.url + '\n\n')}>
          <Mail size={17} /> Open email draft
        </a>
        <p className="wf-fine">Send the link to {contactEmail} for review. Nothing is sent automatically.</p>
      </div>
    )
  return (
    <Form
      submit={() => {
        if (draft.topic)
          submit({
            ...draft,
            topic: draft.topic,
            maker: handle(draft.maker || '') || undefined,
          })
      }}
    >
      <Heading label="Share a project">Tell us about it.</Heading>
      <CheckedLink url={draft.url} onEdit={edit} />
      <ProjectFields draft={draft} set={setDraft} reasonRequired={!!old?.reason} />
      <Actions label={snapshot.member ? 'Send for review' : 'Sign in and submit'} back={edit} />
    </Form>
  )
}
