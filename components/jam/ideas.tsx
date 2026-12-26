import { useState } from 'react'
import { Check, Lightbulb, LockKeyhole, Send } from 'lucide-react'
import type { Action, Project } from '@/lib/jam'
import { shortDate } from '@/lib/feed'
import { useJam } from './context'

type IdeaAction = Extract<Action, { type: 'idea' | 'idea-settings' | 'idea-status' }>

export function Ideas({ p }: { p: Project }) {
  const { snapshot: { member, readOnly, ingestionPaused, trial }, send, auth, open, toast } = useJam()
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [limit, setLimit] = useState(5)
  const maker = p.owner
  const owner = member?.handle === maker
  const ideas = p.ideas || []
  const pending = ideas.filter((idea) => idea.status === 'sent').length
  if (trial || p.archived || !maker || p.unavailable || p.frozen || (!owner && !p.openToIdeas && !ideas.length))
    return null

  async function act(action: IdeaAction) {
    if (busy || readOnly) return
    setError('')
    setBusy(true)
    try {
      await send(action)
      if (action.type === 'idea') {
        setBody('')
        toast('Your note went to @' + maker + '. Check back here for a response.')
      } else if (action.type === 'idea-settings') {
        toast(action.active ? 'You’re open to ideas.' : 'New ideas are paused.')
      } else {
        toast('The contributor can see your response.')
      }
    } catch (e) {
      setError((action.type === 'idea' ? 'We couldn’t confirm delivery to @' + maker + '. Your note is still here. ' : '') + (e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section id="ideas" className="idea-box" aria-labelledby="ideas-title" tabIndex={-1}>
      <div className="idea-heading">
        <h2 id="ideas-title">
          <Lightbulb aria-hidden size={22} />
          {owner ? 'Ideas for your project' : p.openToIdeas ? 'What if…' : 'Your ideas'}
        </h2>
        {owner && pending > 0 && <span>{pending} new</span>}
      </div>
      {owner ? (
        <>
          <p>
            {p.openToIdeas
              ? 'People can send you ideas here. Pause at any time and keep your inbox.'
              : 'Invite people to finish “What if…” with an idea for your project. Only you and the sender can see it.'}
          </p>
          <button
            type="button"
            className={p.openToIdeas ? 'outline' : 'solid'}
            disabled={busy || readOnly}
            onClick={() => act({ type: 'idea-settings', project: p.id, active: !p.openToIdeas })}
          >
            {p.openToIdeas ? 'Pause new ideas' : 'Welcome ideas'}
          </button>
        </>
      ) : p.openToIdeas ? (
        <>
          <p id="idea-prompt">Finish the sentence with one change you’d love to see. Your note goes to @{maker}.</p>
          {readOnly || ingestionPaused ? (
            <p className="quiet">New ideas are temporarily paused.</p>
          ) : !member ? (
            <button className="solid" onClick={() => auth(undefined, 'send a private idea')}>
              Sign in to send an idea
            </button>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (body.trim()) void act({ type: 'idea', project: p.id, maker, body })
              }}
            >
              <textarea
                aria-labelledby="ideas-title"
                aria-describedby="idea-prompt idea-privacy"
                placeholder="you could…"
                value={body}
                rows={3}
                maxLength={500}
                required
                disabled={busy}
                onChange={(e) => setBody(e.target.value)}
              />
              <div className="idea-foot">
                <small id="idea-privacy">
                  <LockKeyhole size={14} aria-hidden />
                  <span>Only you and @{maker} can see your idea. The maker will see your handle.</span>
                </small>
                <button className="solid" disabled={busy || !body.trim()}>
                  <Send aria-hidden size={16} />
                  {busy ? 'Sending…' : 'Send idea'}
                </button>
              </div>
            </form>
          )}
        </>
      ) : <p className="quiet">The maker has paused new ideas.</p>}
      {error && <p role="alert" className="form-error">{error}</p>}
      {ideas.length > 0 && (
        <div className="idea-history">
          <h3>{owner ? 'Private inbox' : 'Sent to @' + maker}</h3>
          <p className="quiet">
            {owner
              ? 'Acknowledge an idea or let the contributor know it helped. They can see your response here.'
              : 'Return to this project to see when the maker acknowledges your idea or marks it useful.'}
          </p>
          <ol>
            {ideas.slice(0, limit).map((idea) => (
              <li key={idea.id}>
                <div className="idea-byline">
                  {owner && <strong>@{idea.by}</strong>}
                  <span>{shortDate(idea.added, true)}</span>
                  <span className={'idea-state ' + idea.status}>
                    {idea.status === 'useful' ? 'Marked useful' : idea.status === 'seen' ? 'Acknowledged' : owner ? 'New' : 'Sent'}
                  </span>
                </div>
                <p>What if {idea.body}</p>
                {owner && idea.status !== 'useful' && (
                  <div className="idea-controls">
                    {idea.status === 'sent' && (
                      <button
                        className="plain"
                        disabled={busy || readOnly}
                        onClick={() => act({ type: 'idea-status', project: p.id, idea: idea.id, status: 'seen' })}
                      >
                        <Check size={16} aria-hidden /> Acknowledge
                      </button>
                    )}
                    <button
                      className="text-link"
                      disabled={busy || readOnly}
                      onClick={() => act({ type: 'idea-status', project: p.id, idea: idea.id, status: 'useful' })}
                    >
                      Mark useful
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ol>
          <div className="idea-controls">
            {ideas.length > limit && (
              <button className="plain" onClick={() => setLimit(limit + 5)}>Show earlier ideas</button>
            )}
            {owner && (
              <button className="plain" onClick={() => open({ kind: 'report', project: p.id })}>Report abuse</button>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
