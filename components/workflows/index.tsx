'use client'

import { useRef, useState } from 'react'
import type { Action, Proposal, Project } from '@/lib/jam'
import { Context, Done, Heading, type Props, useFlow } from './shared'
import { SubmitProject, SourceForm } from './submit'
import { ContactReport, Credit, Report } from './trust'
import { Manage } from './manage'
import { Inbox } from './inbox'

export type { Workflow } from './shared'

function Content({ project }: { project?: Project }) {
  const { flow, snapshot, close } = useFlow()
  if (flow.kind === 'submissions' || flow.kind === 'review') return <Inbox staff={flow.kind === 'review'} />
  if (snapshot.readOnly)
    return (
      <div className="wf-stack">
        <Heading label="CommonJam" intro="All changes are temporarily paused. Please try again later.">
          Read-only for now.
        </Heading>
        <button type="button" className="wf-link" onClick={close}>
          Back to browsing
        </button>
      </div>
    )
  if (flow.kind === 'report') {
    // Comments and decisions in the trial exist only in this browser. Anything
    // else is about a real listing and has to reach a person.
    const walkthrough = flow.comment || flow.appeal || flow.revises
    return (snapshot.trial && !walkthrough) || (snapshot.beta && !snapshot.member) ? <ContactReport project={project} /> : <Report project={project} />
  }
  if (flow.kind === 'submit') return <SubmitProject />
  if (!project)
    return (
      <div className="wf-stack">
        <Heading label="CommonJam">We couldn’t find this project.</Heading>
        <button type="button" className="wf-link" onClick={close}>
          Go back
        </button>
      </div>
    )
  if (flow.kind === 'source') return <SourceForm project={project} initial={flow.url} />
  if (flow.kind === 'manage') {
    if (snapshot.member && (snapshot.member.staff || snapshot.member.handle === project.owner))
      return <Manage project={project} />
    return (
      <div className="wf-stack">
        <Heading
          label="Manage project"
          intro="A reviewer needs to confirm that you manage this work before you can make changes."
        >
          Verified makers only.
        </Heading>
        <button type="button" className="wf-link" onClick={close}>
          Back to project
        </button>
      </div>
    )
  }
  return <Credit project={project} claim={flow.kind === 'claim'} />
}

function Session(props: Props) {
  const { flow, snapshot, send, auth } = props
  const [error, setError] = useState('')
  const [done, setDone] = useState<Proposal | 'closed'>()
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const revision = snapshot.receipts.find((r) => r.id === flow.revises && r.status === 'clarify')
  const project = snapshot.projects.find((p) => p.id === flow.project)
  const page = flow.kind === 'review' || flow.kind === 'submissions'
  async function persist(action: Extract<Action, { type: 'submit' | 'close' }>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await send(action)
      setDone(action.type === 'close' ? 'closed' : action.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'We couldn’t save this. Please try again.')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  function submit(data: Proposal) {
    if (snapshot.ingestionPaused && data.kind !== 'report') {
      setError('New submissions are on hold. Please try again later.')
      return
    }
    const save = () => {
      void persist({ type: 'submit', data, revises: revision?.id })
    }
    if (snapshot.member || data.kind === 'report') save()
    else auth(save)
  }
  return (
    <Context.Provider
      value={{
        ...props,
        revision: done ? undefined : revision,
        busy,
        error,
        clear: () => setError(''),
        submit,
        closeInvite: (project, invitation, outcome) => {
          void persist({ type: 'close', project, invitation, outcome })
        },
      }}
    >
      <div className={page ? 'wf wf-page' : 'wf wf-dialog'}>
        {!done && !page && !snapshot.readOnly && snapshot.ingestionPaused && flow.kind !== 'report' && (
          <p className="wf-paused">
            New submissions are on hold. Reports and request closures are still open.
          </p>
        )}
        {done ? (
          <Done proposal={done === 'closed' ? undefined : done} closed={done === 'closed'} />
        ) : (
          <Content project={project} />
        )}
      </div>
    </Context.Provider>
  )
}

export function Workflows(props: Props) {
  const { flow } = props
  return (
    <Session {...props} key={[flow.kind, flow.project, flow.comment, flow.revises, flow.appeal].join(':')} />
  )
}
