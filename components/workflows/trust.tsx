import { useState } from 'react'
import { projectPath, siteOrigin, type Project } from '@/lib/jam'
import { Actions, ContactLink, Field, Form, Heading, Options, handle, mailto, makerProps, useFlow } from './shared'

export function Credit({ project, claim }: { project: Project; claim: boolean }) {
  const { flow, snapshot, submit, revision } = useFlow()
  const prev = revision?.data
  const existing = prev?.kind === 'claim' || prev?.kind === 'correction' ? prev : undefined
  const [url, setUrl] = useState(existing?.url || flow.url || '')
  const [detail, setDetail] = useState(existing?.detail || '')
  const [maker, setMaker] = useState(existing?.kind === 'correction' ? existing.maker : '')
  const proof = snapshot.member
    ? 'For example, add “CommonJam @' +
      snapshot.member.handle +
      '” to the project README or website and link it here.'
    : 'For example, add your CommonJam handle to the project website or README and link it here.'
  return (
    <Form
      submit={() =>
        submit(
          claim
            ? { kind: 'claim', project: project.id, url, detail }
            : { kind: 'correction', project: project.id, url, detail, maker: handle(maker) }
        )
      }
    >
      <Heading label={claim ? 'Claim this project' : 'Correct a credit'} intro={project.title}>
        {claim ? 'Show us it’s yours.' : 'Who made this?'}
      </Heading>
      {claim ? (
        <p className="wf-note">{proof}</p>
      ) : (
        <Field
          label="Correct maker"
          value={maker}
          onChange={setMaker}
          {...makerProps}
          hint={
            project.maker
              ? 'The current credit is ' + project.maker + '.'
              : 'The maker hasn’t been confirmed.'
          }
        />
      )}
      <Field
        label={claim ? 'Public proof of control' : 'Link to the original credit'}
        type="url"
        placeholder="https://"
        value={url}
        onChange={setUrl}
      />
      <Field
        label={claim ? 'Where can a reviewer find your proof?' : 'What should change?'}
        rows={3}
        value={detail}
        onChange={setDetail}
      />
      <p className="wf-fine">
        {snapshot.trial ? (
          <>
            Preview only. This stays in your browser and isn’t sent to us. To change the real listing, email{' '}
            <ContactLink subject={(claim ? 'Claim: ' : 'Credit correction: ') + project.title} />.
          </>
        ) : claim
          ? 'Only reviewers see this proof. Never send a password, private key or sign-in code. You’ll get editing access after approval.'
          : 'A reviewer checks the source before changing a byline. A credit alone doesn’t grant editing access.'}
      </p>
      <Actions
        label={
          !snapshot.member ? 'Sign in and submit' : claim ? 'Request verification' : 'Suggest correction'
        }
      />
    </Form>
  )
}

export function ContactReport({ project }: { project?: Project }) {
  const { close, snapshot } = useFlow()
  const subject = project ? 'Report: ' + project.title : 'CommonJam report'
  const body = project
    ? 'Project: ' + (siteOrigin(snapshot) ?? 'https://commonjam.com') + projectPath(project.id) + '\n\nWhat needs a look?\n'
    : 'What needs a look?\n'
  return (
    <div className="wf-stack">
      <Heading label="Report a problem" intro={project?.title}>
        Email us about it.
      </Heading>
      <p>
        For a removal request, wrong credit, broken link or anything else, write to{' '}
        <ContactLink subject={subject} body={body} />. Include the project and what should change.
      </p>
      <div className="wf-actions">
        <a className="wf-primary" href={mailto(subject, body)}>
          Write an email
        </a>
        <button type="button" className="wf-link" onClick={close}>
          Close
        </button>
      </div>
    </div>
  )
}

const reasons = [
  'Harmful link',
  'Impersonation',
  'Incorrect credit',
  'Broken link',
  'Abusive idea or message',
  'Spam',
  'Removal request',
  'Appeal',
  'Other',
]
export function Report({ project }: { project?: Project }) {
  const { flow, revision, open, submit, snapshot } = useFlow()
  const previous = revision?.data.kind === 'report' ? revision.data : undefined
  const [category, setCategory] = useState(
    previous?.category || (flow.appeal ? 'Appeal' : flow.comment ? 'Abusive comment' : '')
  )
  const [url, setUrl] = useState(previous?.url || flow.url || '')
  const [detail, setDetail] = useState(
    previous?.detail || (flow.appeal ? 'Please review decision ' + flow.appeal + '. ' : '')
  )
  const comment = project?.comments.find((c) => c.id === flow.comment)
  const issue = category === 'Harmful link' || category === 'Broken link'
  return (
    <Form
      submit={() =>
        submit({
          kind: 'report',
          project: project?.id,
          category,
          comment: flow.comment,
          detail,
          url: url || undefined,
        })
      }
    >
      <Heading
        label={category === 'Appeal' ? 'Appeal a decision' : 'Report a problem'}
        intro={comment ? 'Comment by ' + comment.by + ' on ' + project?.title : project?.title}
      >
        {category === 'Appeal' ? 'What did we miss?' : 'What needs a look?'}
      </Heading>
      <Options
        label="Reason"
        value={category}
        items={reasons}
        onChange={(value) => {
          setCategory(value)
          if (!url && project && ['Harmful link', 'Broken link'].includes(value)) setUrl(project.url)
        }}
        placeholder="Choose a reason"
      />
      {project && category === 'Incorrect credit' && !previous && (
        <p className="wf-note">
          Know the maker? You can also{' '}
          <button
            type="button"
            className="wf-inline"
            onClick={() => open({ kind: 'correction', project: project.id, url })}
          >
            suggest a corrected byline
          </button>
          .
        </p>
      )}
      <Field
        label={issue ? 'Affected link' : 'Supporting link'}
        type="url"
        value={url}
        onChange={setUrl}
        placeholder="https://"
        optional
      />
      <Field
        label={category === 'Appeal' ? 'Which decision and why?' : 'What happened?'}
        rows={4}
        value={detail}
        onChange={setDetail}
        placeholder="Give a reviewer enough detail to check it."
      />
      <p className="wf-fine">
        {snapshot.trial
          ? 'Preview only. This stays in your browser and isn’t sent to us.'
          : 'Your report goes to the review team. Keep passwords and private contact details out of it.'}
      </p>
      <Actions label={category === 'Appeal' ? 'Send appeal' : 'Send report'} />
    </Form>
  )
}
