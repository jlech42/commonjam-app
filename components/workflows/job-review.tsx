import { useState } from 'react'
import type { Lead } from '@/lib/jam'
import { dateTime, useFlow } from './shared'

function JobReview({ lead }: { lead: Lead }) {
  const { send, snapshot } = useFlow()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [label, setLabel] = useState(lead.label)
  const [detail, setDetail] = useState(lead.detail)
  const [noCode, setNoCode] = useState(lead.noCode)
  const project = snapshot.projects.find(p => p.id === lead.project)
  if (!project) return null

  async function decide(decision: 'approved' | 'declined') {
    setBusy(true)
    setError('')
    try {
      await send({ type: 'review-job', id: lead.id, version: lead.version, decision,
        copy: decision === 'approved' ? { label, detail, noCode } : undefined })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Refresh the queue and try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <details>
      <summary>{project.title} · {lead.kind} · {lead.label}</summary>
      <form className="wf-stack" onSubmit={e => { e.preventDefault(); void decide('approved') }}>
        <p>{lead.model ? 'AI-assisted' : 'Manual review'} · Checked {dateTime(lead.checked)}</p>
        <p>{lead.evidence}</p>
        <a href={lead.url} className="wf-link" target="_blank" rel="noopener noreferrer">Read original source ↗</a>
        <p>Check the source for an explicit invitation, current availability and a place to share the result. Check for duplicate jobs.</p>
        <label className="wf-field"><span>Job title</span>
          <input value={label} onChange={e => setLabel(e.target.value)} required minLength={4} maxLength={96} />
        </label>
        <label className="wf-field"><span>What to do and where to share it</span>
          <textarea value={detail} onChange={e => setDetail(e.target.value)} required minLength={15} maxLength={420} />
        </label>
        <label><input type="checkbox" checked={noCode} onChange={e => setNoCode(e.target.checked)} /> Can be completed without programming</label>
        {error && <p role="alert">{error}</p>}
        <div className="wf-actions">
          <button disabled={busy || snapshot.readOnly} className="wf-primary" type="submit">
            {lead.status === 'approved' ? 'Save changes' : 'Approve and publish'}
          </button>
          {lead.status !== 'declined' && (
            <button disabled={busy || snapshot.readOnly} className="wf-outline" type="button" onClick={() => decide('declined')}>
              {lead.status === 'approved' ? 'Withdraw' : 'Decline'}
            </button>
          )}
        </div>
      </form>
    </details>
  )
}

export function JobQueue() {
  const { snapshot: { discovery, leads, member } } = useFlow()
  const [filter, setFilter] = useState<Lead['status']>('pending')
  if (!member?.staff || !discovery || !leads) return null
  return (
    <details className="wf-note wf-stack">
      <summary>Contribution drafts · {leads.filter(l => l.status === 'pending').length} pending</summary>
      <p>AI drafting {discovery.ai ? 'enabled' : 'off'} · Discussions {discovery.discussions ? 'enabled' : 'off'} · {discovery.overdue} source checks pending or overdue</p>
      <p>Only approved descriptions appear publicly. Declining an issue also hides its automatic listing for this revision.</p>
      <div className="wf-actions">
        {(['pending', 'approved', 'declined'] as const).map(status => (
          <button type="button" key={status} className="wf-outline" aria-pressed={status === filter} onClick={() => setFilter(status)}>
            {status} · {leads.filter(l => l.status === status).length}
          </button>
        ))}
      </div>
      {leads.filter(l => l.status === filter).map(lead => <JobReview key={lead.id + lead.version} lead={lead} />)}
    </details>
  )
}
