import { activeInvite, illustration, type Action, type Project, type Proposal, type Receipt } from '@/lib/jam'
import { openCatalog } from '@/lib/open-catalog'
import { sameUrl } from '@/lib/url'
import { check, identifier, license, oneOf, proposal, text } from './checks'
import { canonical, conflicts, DAY, getProject, group, ideaRecipient, self, type Actor, type State } from './model'

export type Change = { event: string; project?: string; outcome: string; message?: string }
type Review = Extract<Action, { type: 'review' }>
type Report = Extract<Proposal, { kind: 'report' }>
type Context = { s: State; actor: Actor | null; now: number; demo: boolean }

// Editorial overrides live outside D1. Match the reviewed listing exactly
// before accepting the extra demo or license as a moderation target.
function reviewed(p: Project) {
  const entry = Object.hasOwn(openCatalog, p.id) ? openCatalog[p.id] : undefined
  if (entry && p.url === entry.url &&
    p.sources.some((source) => source.role === 'Repository' && sameUrl(source.url, entry.repository))) return entry
}

function hasLink(p: Project, url: string) {
  const demo = reviewed(p)?.demo
  return sameUrl(p.url, url) || (!!demo && sameUrl(demo, url)) || p.sources.some((src) => sameUrl(src.url, url))
}

function moderation(s: State, p: Project | undefined, data: Report, effect: string) {
  if (effect === 'resolve') return
  check(p, 'Choose a project before taking action.')
  const parts = group(s, p.id)
  switch (effect) {
    case 'freeze':
      p.frozen = true
      break
    case 'remove-claim':
      s.ideas = s.ideas?.filter((idea) => canonical(s, idea.project) !== p.id)
      for (const part of parts) {
        delete part.openToIdeas
        delete part.owner
        part.frozen = false
        for (const invite of part.invitations) if (!invite.closed) invite.closed = Date.now()
      }
      break
    case 'unfreeze':
      check(!conflicts(parts).owner && !conflicts(parts).invitation, 'Restore the conflicting merge first.')
      for (const part of parts) part.frozen = false
      break
    case 'quarantine':
      p.unavailable = true
      break
    case 'restore-link':
    case 'remove-link': {
      const primary = reviewed(p)?.demo || p.url
      const url = data.url || primary
      check(
        parts.some((item) => {
          const entry = reviewed(item)
          return item.url === url || item.license?.url === url ||
            entry?.demo === url || entry?.license.url === url ||
            [...item.sources, ...item.updates, ...item.invitations].some((src) => src.url === url)
        }),
        'Choose a link on this project.'
      )
      if (effect === 'restore-link') {
        if (p.url === url || primary === url) for (const part of parts) part.unavailable = false
        s.blocked = s.blocked.filter((link) => link !== url)
      } else if (!s.blocked.includes(url)) s.blocked.push(url)
      break
    }
    case 'remove-comment': {
      const comment = parts.flatMap((item) => item.comments).find((c) => c.id === data.comment)
      check(comment, 'Choose a comment on this project.')
      comment.removed = true
      break
    }
    case 'release-votes':
    case 'discard-votes':
      check(data.category === 'Vote activity', 'Choose a vote review.')
      s.activity = s.activity.filter((a) => {
        if (!a.held || canonical(s, a.project) !== p.id) return true
        if (effect === 'discard-votes') return false
        delete a.held
        return true
      })
      break
    default:
      check(false, 'Choose a moderation action.')
  }
}

function canChange(s: State, p: Project, actor: Actor, editorial = false) {
  const parts = group(s, p.id)
  const clash = conflicts(parts)
  check(
    !parts.some((item) => item.frozen || item.unavailable) && !clash.owner && !clash.invitation,
    'Changes are paused while this project is under review.',
    409
  )
  check(
    (editorial && actor.staff) || parts.some((item) => item.owner === actor.handle),
    'Only a verified maker can do this.',
    403
  )
}

function queue(s: State, data: Proposal, at: number, by?: string, revises?: string): Receipt {
  const item: Receipt = { id: crypto.randomUUID(), at, by, data, status: 'pending', revises }
  s.receipts.push(item)
  return item
}

function valid(s: State, data: Proposal, actor: Actor | null, demo: boolean, attachProject = false) {
  if (data.kind === 'report') {
    check(!['Vote activity', 'Merge conflict'].includes(data.category), 'Choose a report type.')
    if (data.project) {
      const parts = group(s, data.project)
      if (data.comment)
        check(
          parts.some((p) => p.comments.some((c) => c.id === data.comment)),
          'Choose a comment on this project.'
        )
    }
    return
  }
  check(actor, 'Sign in to submit a find.', 401)
  if ('url' in data && !demo)
    check(!/\.(example|test)$/.test(new URL(data.url).hostname), 'Choose a public destination.')
  if (data.kind === 'project') {
    const links = data.source ? [data.url, data.source.url] : [data.url]
    if (data.repository) links.push(data.repository)
    if (!demo) check(links.every((url) => !/\.(example|test)$/.test(new URL(url).hostname)), 'Choose public links.')
    if (!attachProject && !data.reason)
      check(
        !s.projects.some((p) => links.some((url) => hasLink(p, url))),
        'This link is already listed. Add it as a source or explain why this is a separate project.',
        409
      )
    return
  }
  const p = getProject(s, data.project)
  const parts = group(s, p.id)
  switch (data.kind) {
    case 'merge':
      check(getProject(s, data.target) !== p, 'These projects are already linked.', 409)
      break
    case 'claim':
      check(
        !parts.some((item) => item.owner || item.frozen),
        'This claim needs a review. Report the credit to request a transfer.',
        409
      )
      break
    case 'source':
      check(
        !parts.some((item) => hasLink(item, data.url)),
        'This source is already on the project.',
        409
      )
      break
    case 'invitation':
      canChange(s, p, actor)
      if (data.invitation)
        check(
          parts.some((item) => item.invitations.some((i) => i.id === data.invitation)),
          'This request is no longer available.'
        )
      check(
        !parts.some((item) => activeInvite(item) && activeInvite(item)?.id !== data.invitation),
        'There is already an active invitation. Edit or close it first.',
        409
      )
      break
    case 'update':
      canChange(s, p, actor, true)
      break
    case 'correction':
      check(!parts.some((item) => item.frozen), 'Credit changes are on hold pending review.', 409)
      break
  }
}

function attach(
  s: State,
  p: Project,
  data: Extract<Proposal, { kind: 'source' | 'project' }>,
  by: string,
  now: number,
  checked?: Project['license']
) {
  const source = data.kind === 'source'
  const role = source
    ? data.role
    : data.verb === 'View code' || (data.repository && sameUrl(data.repository, data.url))
      ? 'Repository'
      : data.verb === 'Watch'
        ? 'Video'
        : 'Project site'
  const label = source ? data.label : new URL(data.url).hostname.replace(/^www\./, '')
  const already = group(s, p.id).some((item) => {
    const demo = reviewed(item)?.demo
    return (demo && sameUrl(demo, data.url)) || item.sources.some((src) => sameUrl(src.url, data.url))
  })
  if (!already)
    p.sources.push({ id: crypto.randomUUID(), url: data.url, role, label, by, added: now })
  if (checked) p.license = checked
  if (role === 'Repository' && !p.license) p.code = 'Code visible'
}

function publish(ctx: Context, action: Review, item: Receipt, data: Proposal): Change {
  const { s, now, demo } = ctx
  const by = item.by
  const p = 'project' in data && data.project ? getProject(s, data.project) : undefined
  if (data.kind === 'report') {
    const effect = action.effect || 'resolve'
    moderation(s, p, data, effect)
    item.destination = p?.id
    return { event: 'report', project: p?.id, outcome: effect }
  }
  check(by, 'A member account is required.')
  // Verify the contributor's current rights again at publication. Only a
  // reviewer who submitted an editorial update can use this override.
  const contributor = {
    handle: by,
    staff: !!s.audit.find((a) => a.action === 'editorial' && a.id === item.id),
  }
  valid(s, data, contributor, demo, !!action.target)
  const checked = data.kind === 'project' || data.kind === 'source' ? license(action.license) : undefined
  if (checked && !demo)
    check(!/\.(example|test)$/.test(new URL(checked.url).hostname), 'Choose a public license link.')
  if (data.kind === 'project') {
    const target = action.target ? getProject(s, action.target) : undefined
    const dest: Project = target ?? {
      id: crypto.randomUUID(),
      listed: now,
      title: data.title,
      tagline: data.tagline,
      image: illustration(s.projects, data.topic),
      cover: data.cover,
      summary: data.summary,
      maker: data.maker,
      finder: by,
      topic: data.topic,
      ai: data.ai,
      tools: data.tools ?? [],
      url: data.url,
      verb: data.verb,
      availability: data.availability,
      sources: [],
      invitations: [],
      updates: [],
      comments: [],
      votes: 0,
      votesDay: 0,
      votesWeek: 0,
    }
    if (!target) s.projects.push(dest)
    attach(s, dest, data, by, now, checked)
    if (data.repository)
      attach(s, dest, { kind: 'source', project: dest.id, role: 'Repository', label: 'GitHub repository', url: data.repository }, by, now)
    if (data.source)
      attach(s, dest, { kind: 'source', project: dest.id, ...data.source }, by, now)
    item.destination = dest.id
    return { event: 'submission', project: dest.id, outcome: target ? 'attached' : 'published' }
  }
  check(p, 'Project missing.')
  item.destination = p.id
  switch (data.kind) {
    case 'claim':
      delete p.openToIdeas
      p.owner = by
      break
    case 'source':
      attach(s, p, data, by, now, checked)
      break
    case 'correction':
      delete p.openToIdeas
      p.maker = data.maker
      p.sources.push({
        id: crypto.randomUUID(),
        label: 'Maker credit',
        role: 'Maker post',
        url: data.url,
        added: now,
        by,
      })
      break
    case 'update':
      p.updates.unshift({
        id: crypto.randomUUID(),
        body: data.body,
        url: data.url,
        by,
        added: now,
        editorial: contributor.staff,
      })
      break
    case 'invitation': {
      const prev = group(s, p.id)
        .flatMap((item) => item.invitations)
        .find((i) => i.id === data.invitation)
      // Never reopen a request from a stale proposal after a closure. An
      // intentional renewal after closing keeps the original request address.
      check(
        !prev?.closed || prev.closed < item.at,
        'This request closed during review. Ask for a new proposal.',
        409
      )
      const next = {
        id: prev?.id || crypto.randomUUID(),
        kind: data.mode,
        title: data.title,
        detail: data.detail,
        terms: data.terms,
        url: data.url,
        added: now,
      }
      if (prev) {
        Object.assign(prev, next)
        delete prev.closed
      } else p.invitations.unshift(next)
      break
    }
    case 'merge': {
      const pair = [p, getProject(s, data.target)].sort(
        (a, b) => a.listed - b.listed || a.id.localeCompare(b.id)
      )
      const [keep, alias] = pair
      // The combined listing needs fresh consent from its verified maker.
      delete keep.openToIdeas
      delete alias.openToIdeas
      s.redirects[alias.id] = keep.id
      item.destination = keep.id
      // Remember the exact edge for undo even if another merge happens later.
      s.audit.push({ id: item.id, by: ctx.actor!.handle, at: now, action: 'alias', reason: alias.id })
      const clash = conflicts(group(s, keep.id))
      if (clash.owner || clash.license || clash.invitation) {
        queue(
          s,
          {
            kind: 'report',
            category: 'Merge conflict',
            project: keep.id,
            detail:
              'The merged listings disagree on ' +
              [clash.owner && 'ownership', clash.license && 'licensing', clash.invitation && 'invitations']
                .filter(Boolean)
                .join(', ') +
              '. Restore the merge to resolve the conflict.',
          },
          now
        )
      }
      break
    }
  }
  return { event: data.kind, project: item.destination, outcome: 'approved' }
}

function review(ctx: Context, action: Review): Change {
  const { s, actor, now } = ctx
  check(actor?.staff, 'The review queue is private.', 403)
  const item = s.receipts.find((item) => item.id === identifier(action.id))
  check(item, 'This receipt no longer exists.', 404)
  const decision = oneOf(action.decision, ['approved', 'declined', 'clarify', 'restore'] as const)
  const note = text(action.note, 800, 'a reason for the decision')
  if (decision === 'restore') {
    const edge = s.audit.find((a) => a.id === item.id && a.action === 'alias')
    check(
      edge && item.status === 'approved' && item.data.kind === 'merge' && !item.restored,
      'This merge cannot be restored.',
      409
    )
    delete getProject(s, edge.reason).openToIdeas
    delete s.redirects[edge.reason]
    item.restored = true
    s.audit.push({ by: actor.handle, id: item.id, at: now, action: 'restore', reason: note })
    return { event: 'merge', project: item.destination, outcome: 'restore' }
  }
  check(item.status === 'pending', 'This item has already been reviewed.', 409)
  const data = action.data ? proposal(action.data) : item.data
  check(
    data.kind === item.data.kind &&
      (!('project' in data) || ('project' in item.data && item.data.project === data.project)),
    'The submission changed. Reload the queue.'
  )
  if (data.kind === 'claim' && data.project) {
    check(item.by !== actor.handle, 'A second reviewer must verify this claim.', 403)
  }
  const result: Change =
    decision === 'approved'
      ? publish(ctx, action, item, data)
      : { event: data.kind, project: 'project' in data ? data.project : undefined, outcome: decision }
  if (decision === 'approved') item.effect = result.outcome
  s.audit.push({ by: actor.handle, id: item.id, at: now, action: result.outcome, reason: note })
  Object.assign(item, { status: decision, note, reviewer: actor.handle, decided: now })
  return result
}

// Remove what a member wrote or chose. Listings that reviewers published stay,
// without the member's name, because other people discuss and save them.
export function removeMember(s: State, handle: string) {
  s.activity = s.activity.filter((a) => a.by !== handle)
  s.ideas = s.ideas?.filter((idea) => idea.by !== handle && idea.to !== handle)
  const closed = new Set<string>()
  for (const p of s.projects) {
    for (const c of p.comments) if (c.by === handle) Object.assign(c, { by: 'deleted', body: '', removed: true })
    p.updates = p.updates.filter((u) => u.by !== handle)
    for (const source of p.sources) if (source.by === handle) delete source.by
    if (p.finder === handle) p.finder = ''
    if (p.owner !== handle) continue
    delete getProject(s, p.id).openToIdeas
    delete p.owner
    for (const i of p.invitations) closed.add(i.id)
    p.invitations = []
  }
  s.outcomes = s.outcomes.filter((o) => !closed.has(o.invitation))
  // An approved merge has to stay so that a reviewer can still undo it.
  s.receipts = s.receipts.filter(
    (r) => r.by !== handle || (r.data.kind === 'merge' && r.status === 'approved')
  )
  for (const r of s.receipts)
    if (r.by === handle && r.data.kind === 'merge') {
      delete r.by
      r.data.detail = 'Submitted from a deleted account.'
    }
}

export function apply(ctx: Context, action: Action): Change {
  const { s, actor, now, demo } = ctx
  if (action.type === 'submit') {
    const data = proposal(action.data)
    valid(s, data, actor, demo)
    if (action.revises) {
      const prev = s.receipts.find((r) => r.id === identifier(action.revises))
      check(
        actor &&
          prev?.by === actor.handle &&
          prev?.status === 'clarify' &&
          prev.data.kind === data.kind &&
          !s.receipts.some((r) => r.revises === prev.id),
        'This receipt cannot be revised.',
        409
      )
    }
    const item = queue(s, data, now, actor?.handle, action.revises)
    if (actor?.staff && data.kind === 'update')
      s.audit.push({
        by: actor.handle,
        id: item.id,
        at: now,
        action: 'editorial',
        reason: 'Editorial update submitted',
      })
    return { event: 'submission', project: 'project' in data ? data.project : undefined, outcome: data.kind }
  }
  check(actor, 'Sign in to continue.', 401)
  if (action.type === 'review') return review(ctx, action)
  if (action.type === 'curate') {
    check(actor.staff, 'Only reviewers can change the collection.', 403)
    check(Array.isArray(action.projects) && action.projects.length <= 25, 'Choose up to 25 projects.')
    const selected = [...new Set(action.projects.map(identifier))]
    const existing = new Set(s.projects.map((p) => p.id))
    check(
      selected.every((id) => existing.has(id)),
      'A selected project no longer exists. Refresh the collection.',
      409
    )
    s.collection = selected
    s.audit.push({ by: actor.handle, at: now, id: 'try', action: 'curate', reason: JSON.stringify(selected) })
    return { event: 'collection', outcome: selected.length ? 'published' : 'withdrawn' }
  }
  check('project' in action && typeof action.project === 'string', 'Choose a project.')
  const by = actor.handle
  const p = getProject(s, action.project)
  const parts = group(s, p.id)
  const project = p.id
  const match = (a: { by: string; kind: string; project: string }) =>
    a.by === by && a.kind === action.type && canonical(s, a.project) === project
  switch (action.type) {
    case 'idea-settings':
    case 'idea':
    case 'idea-status': {
      const recipient = ideaRecipient(parts, new Set(s.blocked))
      check(recipient, 'Ideas are unavailable for this project.', 409)
      if (action.type === 'idea') {
        check(p.openToIdeas && action.maker === recipient, 'The invitation has changed. Reload the project.', 409)
        check(by !== recipient, 'You already manage this project.', 403)
        const body = text(action.body, 500, 'an idea').replace(/^what if[.…\s]+/iu, '').trim()
        check(/[\p{L}\p{N}]/u.test(body), 'Finish the sentence with your idea.')
        const history = (s.ideas || []).filter((idea) => idea.by === by && idea.added > now - DAY)
        const recent = history.filter((idea) => canonical(s, idea.project) === project)
        check(!recent.some((idea) => idea.body.toLowerCase() === body.toLowerCase()), 'You already sent this idea.', 409)
        check(recent.length < 3 && history.length < 8, 'You’ve sent several ideas today. Try again tomorrow.', 429)
        const pending = (s.ideas || []).filter((idea) => idea.to === recipient &&
          idea.status === 'sent' && canonical(s, idea.project) === project)
        check(pending.length < 50, 'The maker’s inbox is full. Try again later.', 429)
        s.ideas ??= []
        s.ideas.unshift({ id: crypto.randomUUID(), project, by, to: recipient, added: now, body, status: 'sent' })
        return { event: 'idea', project, outcome: 'sent' }
      }
      check(by === recipient, 'Only the verified maker can manage ideas.', 403)
      if (action.type === 'idea-settings') {
        check(typeof action.active === 'boolean', 'Choose whether to welcome ideas.')
        if (action.active === !!p.openToIdeas) return { event: '', project, outcome: 'unchanged' }
        p.openToIdeas = action.active
        return { event: 'idea-settings', project, outcome: action.active ? 'opened' : 'paused' }
      }
      const id = identifier(action.idea)
      const idea = s.ideas?.find((item) => item.id === id && item.to === by && canonical(s, item.project) === project)
      check(idea, 'This idea is unavailable.', 404)
      const status = oneOf(action.status, ['seen', 'useful'] as const)
      if (idea.status === status) return { event: '', project, outcome: 'unchanged' }
      check(idea.status !== 'useful', 'You already marked this idea as useful.', 409)
      idea.status = status
      return { event: 'idea', project, outcome: status }
    }
    case 'vote':
    case 'follow':
    case 'save': {
      check(typeof action.active === 'boolean', 'Choose add or remove.')
      if (action.active && action.type === 'vote') {
        check(!self(parts, by), 'You can’t vote on your own listing.', 403)
        check(!parts.some((i) => i.unavailable), 'This project is unavailable.', 409)
      }
      if (s.activity.some(match) === action.active) return { event: '', project, outcome: 'unchanged' }
      let held = false
      if (action.active) {
        if (action.type === 'vote') {
          const burst = s.activity.filter(
            (a) => a.kind === 'vote' && a.at > now - 60_000 && canonical(s, a.project) === project
          )
          held = burst.length >= 12
          if (
            held &&
            !s.receipts.some(
              (r) =>
                r.status === 'pending' &&
                r.data.kind === 'report' &&
                r.data.category === 'Vote activity' &&
                r.data.project === project
            )
          ) {
            queue(
              s,
              {
                kind: 'report',
                category: 'Vote activity',
                detail: 'Unusual voting activity in the past minute. Additional votes are held for review.',
                project,
              },
              now
            )
          }
        }
        s.activity.push({ kind: action.type, by, project, at: now, held })
      } else s.activity = s.activity.filter((a) => !match(a))
      return {
        event: action.type,
        project,
        outcome: held ? 'held' : action.active ? 'added' : 'removed',
        message: held ? 'Your vote is held for review.' : undefined,
      }
    }
    case 'comment': {
      const body = text(action.body, 2000, 'a comment')
      const parent = action.parent ? identifier(action.parent) : undefined
      const dest = parent ? parts.find((part) => part.comments.some((c) => c.id === parent && !c.parent)) : p
      check(dest, 'Choose a top-level comment to reply to.')
      dest.comments.push({ id: crypto.randomUUID(), body, parent, added: now, by })
      return { event: 'comment', project, outcome: parent ? 'reply' : 'posted' }
    }
    case 'delete': {
      const comment = parts.flatMap((part) => part.comments).find((c) => c.id === identifier(action.comment))
      check(comment && comment.by === by, 'Only the author can delete this comment.', 403)
      comment.removed = true
      comment.body = ''
      return { event: 'comment', project, outcome: 'removed' }
    }
    case 'close': {
      canChange(s, p, actor)
      const invite = parts
        .flatMap((item) => item.invitations)
        .find((i) => i.id === identifier(action.invitation))
      check(invite && !invite.closed, 'This request is already closed.', 409)
      invite.closed = now
      if (action.outcome)
        s.outcomes.push({
          project,
          at: now,
          invitation: invite.id,
          result: text(action.outcome, 500, 'the outcome'),
        })
      return { event: 'invitation', project, outcome: action.outcome ? 'outcome-recorded' : 'closed' }
    }
    default:
      check(false, 'Choose a valid action.')
  }
}
