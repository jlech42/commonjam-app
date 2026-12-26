import type { Project, Invitation } from '@/lib/jam'
import { domain } from '@/lib/feed'
import { ArrowUpRight } from 'lucide-react'
import type { ReactNode } from 'react'

export function offerText(i: Invitation) {
  return i.kind === 'guide'
    ? 'Read contribution guide'
    : i.id === 'penn-01'
      ? 'Offer a drawing'
      : i.id === 'beetle-01'
        ? 'Offer a review'
        : 'Offer help'
}
export function InvitationPreview({
  project,
  invitation: i,
  actions,
  closed = false,
}: {
  project: Project
  invitation: Invitation
  actions?: ReactNode
  closed?: boolean
}) {
  return (
    <div className={'request-card' + (closed ? ' closed' : '')}>
      <div className="request-label">
        <span className="badge ask">
          {closed ? 'Request closed' : i.kind === 'help' ? 'Seeking help' : 'Open to contributions'}
        </span>
        <span>
          {i.terms} · From {project.owner || project.maker || 'the maker'}
        </span>
      </div>
      <h3>{i.title}</h3>
      <p>{i.detail}</p>
      <div className="request-actions">
        {actions ?? (
          <span className="solid">
            {offerText(i)} <ArrowUpRight size={17} />
          </span>
        )}
      </div>
      {!closed && <small>Opens {domain(i.url)} · No CommonJam account needed</small>}
    </div>
  )
}
