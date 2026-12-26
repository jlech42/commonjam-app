import { useState } from 'react'
import { licenses, roles, type Action, type Project, type Proposal, type Receipt } from '@/lib/jam'
import { findMatches } from '@/lib/url'
import { PickProject } from './manage'
import { BusyError, CheckBox, Field, Form, Options, type Kind, useFlow } from './shared'
import { MatchInfo, ProjectFields } from './submit'

type Review = Extract<Action, { type: 'review' }>
const effectLabel = {
  resolve: 'Resolve without changing the project',
  quarantine: 'Quarantine project and its links',
  'remove-comment': 'Remove this comment',
  'remove-link': 'Remove a link',
  'restore-link': 'Restore a verified link',
  'remove-claim': 'Revoke claim and close invitations',
  freeze: 'Freeze edits and hide claim and invitations',
  unfreeze: 'Resume edits and show claim and invitations',
  'release-votes': 'Release held votes',
  'discard-votes': 'Discard held votes',
}
type Effect = keyof typeof effectLabel
function effectsFor(data: Kind<'report'>): Effect[] {
  if (!data.project) return ['resolve']
  if (data.category === 'Vote activity') return ['release-votes', 'discard-votes']
  const options: Effect[] = [
    'resolve',
    'quarantine',
    'remove-link',
    'restore-link',
    'freeze',
    'unfreeze',
    'remove-claim',
  ]
  if (data.comment) options.unshift('remove-comment')
  return options
}
const approvals = {
  project: 'Publish project',
  claim: 'Verify maker',
  source: 'Attach source',
  correction: 'Correct byline',
  update: 'Publish update',
  invitation: 'Publish invitation',
  report: 'Resolve report',
  merge: 'Merge projects',
}
const confirm = {
  project:
    'I checked the repository, maker credit and possible duplicates.',
  source: 'I checked the link and its role on this project.',
  claim: 'I confirmed that the claimant controls an official source. This grants editing access.',
  correction: 'I verified the attribution against the original work.',
  update: 'I checked this change against the linked evidence.',
  invitation: 'I verified the maker, terms and public response route.',
  merge: 'I verified that both pages represent the same work. The earliest listing will keep its address.',
  report: 'I checked the evidence and confirmed this action.',
}
type Decision = 'approved' | 'declined' | 'clarify' | 'restore' | 'attach'
export function ReviewForm({
  receipt,
  project,
  done,
}: {
  receipt: Receipt
  project?: Project
  done: () => void
}) {
  const { snapshot, send, toast } = useFlow()
  const [data, setData] = useState<Proposal>(receipt.data)
  const [editing, setEditing] = useState(false)
  const [target, setTarget] = useState('')
  const [decision, setDecision] = useState<Decision | ''>(receipt.status === 'approved' ? 'restore' : '')
  const [note, setNote] = useState('')
  const [effect, setEffect] = useState<Effect | ''>('')
  const [link, setLink] = useState((data.kind === 'report' && data.url) || '')
  const [licensed, setLicensed] = useState(false)
  const [name, setName] = useState('')
  const [licenseUrl, setLicenseUrl] = useState('')
  const [scope, setScope] = useState('Code only')
  const [error, setError] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const { kind } = data
  const approve = decision === 'approved' || decision === 'attach'
  const restore = decision === 'restore'
  const licenseAllowed = approve && (kind === 'project' || kind === 'source')
  const requireLicense = !!snapshot.archive && decision === 'approved' && kind === 'project'
  const destination =
    decision === 'attach' && target ? snapshot.projects.find((p) => p.id === target) : project
  const matches =
    data.kind === 'project' ? findMatches(snapshot.projects, data.url, data.title, data.maker, data.source?.url, data.repository) : []
  const exact = matches.some((m) => m.exact)
  const verb =
    decision === 'approved'
      ? approvals[kind]
      : decision === 'attach'
        ? 'Attach as source'
        : decision === 'declined'
          ? 'Decline'
          : restore
            ? 'Restore both listings'
            : 'Ask for details'
  const needLink =
    approve && data.kind === 'report' && (effect === 'remove-link' || effect === 'restore-link')
  function reset() {
    setError('')
    setConfirmed(false)
  }
  async function record() {
    if (busy || !decision) return
    const action: Review = {
      type: 'review',
      id: receipt.id,
      note,
      decision: decision === 'attach' ? 'approved' : decision,
    }
    if (approve) {
      if (editing) action.data = data
      if (decision === 'attach') action.target = target
      if (data.kind === 'report') {
        action.effect = effect
        if (needLink) action.data = { ...data, url: link || undefined }
      }
      if (licenseAllowed && licensed) action.license = { name, url: licenseUrl, scope, checked: Date.now() }
    }
    setBusy(true)
    setError('')
    try {
      await send(action)
      toast(restore ? 'The two projects have separate pages again.' : 'Decision recorded.')
      done()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'We couldn’t record this decision. Try again.')
    } finally {
      setBusy(false)
    }
  }
  const ownClaim = data.kind === 'claim' && receipt.by === snapshot.member?.handle
  if (snapshot.readOnly)
    return <p className="wf-note">Review decisions are paused while the site is read-only.</p>
  if (ownClaim) return <p className="wf-note">Another reviewer needs to check your claim.</p>
  return (
    <Form submit={record} className="wf-decision">
      {matches.length > 0 && (
        <div className="wf-stack tight">
          <strong>Check for duplicates</strong>
          {matches.slice(0, 3).map((match) => (
            <MatchInfo key={match.project.id} match={match} />
          ))}
        </div>
      )}
      {!restore && (
        <label className="wf-field">
          <span>Decision</span>
          <select
            required
            value={decision}
            onChange={(e) => {
              setDecision(e.target.value as Decision)
              reset()
            }}
          >
            <option value="" disabled>
              Choose a decision
            </option>
            <option value="approved">{approvals[kind]}</option>
            {kind === 'project' && snapshot.projects.length > 0 && (
              <option value="attach">Attach as a source to an existing project</option>
            )}
            {receipt.by && <option value="clarify">Ask for details</option>}
            {!(kind === 'report' && data.category === 'Vote activity') && (
              <option value="declined">Decline</option>
            )}
          </select>
        </label>
      )}
      {decision === 'attach' && (
        <PickProject
          projects={snapshot.projects}
          id={target}
          setId={(value) => {
            setTarget(value)
            reset()
          }}
          label="Attach to"
        />
      )}
      {approve && (kind === 'project' || kind === 'source') && (
        <CheckBox
          label="Edit listing details before approval"
          checked={editing}
          onChange={(value) => {
            setEditing(value)
            if (!value) setData(receipt.data)
            reset()
          }}
        />
      )}
      {approve && editing && (data.kind === 'project' || data.kind === 'source') && (
        <>
          <Field
            label={data.kind === 'project' ? 'Project link' : 'Source link'}
            type="url"
            value={data.url}
            onChange={(url) => setData(data.kind === 'project' ? { ...data, url, cover: undefined } : { ...data, url })}
          />
          {data.kind === 'project' ? (
            <ProjectFields
              draft={data}
              reasonRequired={decision === 'approved' && exact}
              set={(draft) => setData({ ...draft, topic: draft.topic || data.topic })}
            />
          ) : (
            <>
              <Options
                label="Source type"
                value={data.role}
                onChange={(role) => setData({ ...data, role })}
                items={roles}
              />
              <Field
                label="Source label"
                value={data.label}
                max={80}
                onChange={(label) => setData({ ...data, label })}
              />
            </>
          )}
        </>
      )}
      {decision === 'approved' && data.kind === 'project' && exact && !editing && !data.reason && (
        <p className="wf-note">
          This link is already here. Attach it to the existing project, or edit the details to explain why the
          two projects are separate.
        </p>
      )}
      {approve && data.kind === 'report' && (
        <>
          <label className="wf-field">
            <span>Action</span>
            <select
              required
              value={effect}
              onChange={(e) => {
                setEffect(e.target.value as Effect)
                reset()
              }}
            >
              <option disabled value="">
                Choose an action
              </option>
              {effectsFor(data).map((effect) => (
                <option key={effect} value={effect}>
                  {effectLabel[effect]}
                </option>
              ))}
            </select>
          </label>
          {needLink && (
            <Field
              label="Affected URL"
              value={link}
              onChange={setLink}
              type="url"
              optional
              hint="Leave blank for the primary link."
            />
          )}
        </>
      )}
      {licenseAllowed && (
        <>
          <CheckBox
            required={requireLicense}
            checked={licensed}
            onChange={(value) => {
              setLicensed(value)
              reset()
            }}
            label="I verified that an open-source license covers this project’s code"
          />
          {licensed && (
            <div className="wf-note wf-stack">
              {destination?.license && (
                <p>This will replace the existing {destination.license.name} license record.</p>
              )}
              <Options
                label="License"
                value={name}
                items={licenses}
                onChange={setName}
                placeholder="Select a license"
              />
              <Field
                label="Link to license"
                type="url"
                value={licenseUrl}
                hint={snapshot.archive ? 'Use the GitHub link to the license file in this repository. A permanent link to the reviewed revision is best.' : undefined}
                onChange={setLicenseUrl}
                placeholder="https://"
              />
              <Field label="What it covers" value={scope} onChange={setScope} max={200} />
            </div>
          )}
        </>
      )}
      {decision && (
        <>
          <Field
            label={
              restore
                ? 'Why restore both pages?'
                : decision === 'clarify'
                  ? 'What’s missing?'
                  : 'Reason for decision'
            }
            rows={2}
            value={note}
            max={800}
            onChange={setNote}
            hint={
              receipt.by && !restore
                ? 'The submitter sees this note. Leave private evidence out.'
                : 'Saved in the review record.'
            }
          />
          {(approve || restore) && (
            <CheckBox
              checked={confirmed}
              required
              onChange={setConfirmed}
              label={
                restore
                  ? 'Restore both projects with their original history and sources.'
                  : confirm[kind]
              }
            />
          )}
          <BusyError error={error} />
          <button
            type="submit"
            className={
              'wf-primary' +
              (restore ||
              decision === 'declined' ||
              ['quarantine', 'remove-comment', 'remove-link', 'remove-claim', 'discard-votes'].includes(
                effect
              )
                ? ' danger'
                : '')
            }
            disabled={busy}
          >
            {busy ? 'Saving…' : verb}
          </button>
        </>
      )}
    </Form>
  )
}
