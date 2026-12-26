import { activeInvite, contribution, sourceRepository, type Action, type Project, type Snapshot } from '@/lib/jam'
import { openCatalog } from '@/lib/open-catalog'
import { withCorrections, withGuide } from './december-edition'
import { githubRoot, licenseForRepo, sameUrl } from '@/lib/url'
import { check, proposal } from './checks'
import { canonical, type State } from './model'

export function repository(p: Project) {
  return p.sources.find(s => s.role === 'Repository' && p.license && licenseForRepo(p.license.url, s.url))
}

// Read-time overlay on the current database. Never reseed or rewrite a user's
// record. Only supplement the exact reviewed pair and honor moderation first.
export function discover(view: Snapshot, state: State): Snapshot {
  const projects: Project[] = [], archive: Project[] = []
  const blocked = (url: string) => state.blocked.some(b => sameUrl(b, url))
  for (const original of view.projects) {
    // A previously seeded preview must stay private on rollback, even in the archive.
    if (!sourceRepository && original.id === 'commonjam' && original.sources.some(s => s.id === 'commonjam-repo')) continue
    const p = { ...withCorrections(original), sources: original.sources.map(withGuide), votes: 0, votesDay: 0, votesWeek: 0, comments: [] }
    const entry = Object.hasOwn(openCatalog, p.id) ? openCatalog[p.id] : undefined
    if (entry && !p.unavailable && !p.frozen && p.url === entry.url &&
        p.code !== 'License unclear' && !blocked(entry.license.url) && !blocked(entry.repository) &&
        p.sources.some(s => s.role === 'Repository' && sameUrl(s.url, entry.repository))) {
      p.license ??= entry.license
      p.ai = entry.how
      if (p.id === 'pluck-lab') p.availability = 'Touch or keyboard'
      if (entry.demo && !blocked(entry.demo)) {
        p.url = entry.demo
        p.verb = 'Play'
        p.availability = 'Computer keyboard or MIDI keyboard'
        p.summary = 'Follow falling notes with your computer keyboard or a MIDI piano. The builder’s daughter tested the timing and suggested a beat toggle.'
        p.sources = [{ id: p.id + '-demo', role: 'Demo', url: entry.demo, label: 'Browser demo', added: p.listed }, ...p.sources]
      }
    }
    if (p.license && !blocked(p.license.url) && repository(p) && p.maker && !p.unavailable &&
        !(entry?.demo && original.url === entry.url && blocked(entry.demo)) &&
        !p.frozen && !p.demo &&
        p.availability !== 'Alternative destination' && !blocked(p.url)) {
      projects.push(p)
    } else {
      archive.push({ ...p, archived: true, openToIdeas: false, ideas: undefined })
    }
  }
  const ids = new Set(projects.map(p => p.id))
  return { ...view, projects, archive, collection: view.collection?.filter(id => ids.has(id)),
    member: view.member && { ...view.member, voted: [] } }
}

// CommonJam wrote the only suggested task for each of these. Their makers haven't
// asked for help, so they stay out of discovery until one does. A contribution
// guide or an active request brings the project back.
const unasked = new Set([
  'mpump', 'pluck-lab', 'pianofun', 'dichroic-glass', 'quest-ai', 'too-close', 'deep-field', 'opendraft',
  'howthebayworks', 'right-by-mistake', 'balloon-ride', 'codevember-2026', 'calibre', 'tangshi-gpt',
  'economics-atlas', 'lamplight', 'sophies-adventures', 'earthset',
])

export function withoutUnasked(view: Snapshot, now: number): Snapshot {
  const hidden = view.projects.filter(p => unasked.has(p.id) && !p.openToIdeas && !contribution(p, now))
  const ids = new Set(hidden.map(p => p.id))
  return {
    ...view,
    projects: view.projects.filter(p => !ids.has(p.id)),
    archive: [...(view.archive || []), ...hidden.map(p => ({ ...p, archived: true, ideas: undefined }))],
    collection: view.collection?.filter(id => !ids.has(id)),
  }
}

export function enforceDiscovery(action: Action, state: State, view: Snapshot) {
  check(action.type !== 'vote' && action.type !== 'comment', 'Voting and public discussions have closed.', 410)
  if (action.type === 'idea' || action.type === 'idea-status' || action.type === 'idea-settings') {
    const id = canonical(state, action.project)
    check(view.projects.some(p => p.id === id), 'This project isn’t accepting ideas.', 409)
  }
  if (action.type === 'curate' && Array.isArray(action.projects))
    check(action.projects.every(id => view.projects.some(p => p.id === id)), 'Select projects from the open collection.')
  const approve = action.type === 'review' && action.decision === 'approved'
  const data = action.type === 'submit' ? action.data : approve
    ? action.data || state.receipts.find(r => r.id === action.id)?.data : undefined
  if (approve && action.license && (data?.kind === 'source' || (data?.kind === 'project' && action.target))) {
    const id = canonical(state, data.kind === 'source' ? data.project : action.target!)
    const current = [...view.projects, ...(view.archive || [])].find(p => p.id === id)
    const repositories = current?.sources.filter(s => s.role === 'Repository').map(s => s.url) || []
    if (data.kind === 'source' && data.role === 'Repository') repositories.push(data.url)
    if (data.kind === 'project' && data.verb === 'View code') repositories.push(data.url)
    if (data.kind === 'project' && data.repository) repositories.push(data.repository)
    if (data.kind === 'project' && data.source?.role === 'Repository') repositories.push(data.source.url)
    const url = action.license.url
    check(repositories.some(repo => licenseForRepo(url, repo)), 'Link to a license file in a repository for this project.')
    check(!state.blocked.some(block => sameUrl(block, url)), 'Choose an available license link.')
  }
  if (data?.kind !== 'project' || (approve && action.target)) return
  const item = proposal(data)
  if (item.kind !== 'project') return
  const repo = (item.verb === 'View code' && item.url) || item.repository || (item.source?.role === 'Repository' && item.source.url) || ''
  check(githubRoot(repo), 'Add the public GitHub repository so we can check its license.')
  check(item.maker, 'Credit the maker by their public handle.')
  if (approve) {
    check(action.license, 'Verify an open-source license before publishing.')
    check(licenseForRepo(action.license.url, repo), 'Link to the license file in this GitHub repository.')
    check(!state.blocked.some(url => sameUrl(url, action.license!.url)), 'Choose an available license link.')
  }
}

export function launchStats(state: State, view: Snapshot, now: number) {
  const active = new Set(view.projects.map(p => p.id))
  const current = state.activity.filter(a => active.has(canonical(state, a.project)))
  const ideas = (state.ideas ?? []).filter(a => active.has(canonical(state, a.project)))
  return {
    ideas: ideas.length, useful: ideas.filter(a => a.status === 'useful').length,
    projects: active.size,
    requests: view.projects.filter(p => activeInvite(p, now)).length,
    follows: current.filter(a => a.kind === 'follow').length,
    saves: current.filter(a => a.kind === 'save').length,
  }
}
