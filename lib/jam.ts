// Set at build time for both server and browser. An unset flag keeps the
// repository out of hosted pages and the directory until publication.
declare const __COMMONJAM_SOURCE_PUBLIC__: boolean
export const sourceRepository =
  typeof __COMMONJAM_SOURCE_PUBLIC__ !== 'undefined' && __COMMONJAM_SOURCE_PUBLIC__
    ? 'https://github.com/jlech42/commonjam-app'
    : ''

export const contactEmail = 'hello@commonjam.com'
export const tagline = 'Open source. Open invitation.'
export const homeTitle = 'CommonJam — ' + tagline
export const homeDescription = 'Find a project you like. We’ll show you how to help, with or without code.'
export const shareImage = '/art/share.png?v=6'

// Public address of each hosted site. Local previews use their own host.
export function siteOrigin(site: { trial?: boolean; beta?: boolean; live?: boolean }) {
  if (site.beta) return 'https://beta.commonjam.com'
  if (site.trial || site.live) return 'https://commonjam.com'
}

// Shared wire contract. Timestamps are Unix milliseconds. Handles omit @.
export const topics = [
  'Music',
  'Art',
  'Games',
  'Tools',
  'Science',
  'Film',
  'Design',
  'Hardware',
  'Learning',
] as const
export type Topic = (typeof topics)[number]
export const verbs = ['Try it', 'Watch', 'Play', 'Read', 'Listen', 'View code', 'Visit'] as const
export const licenses = [
  'MIT',
  'MIT-0',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'ISC',
  'GPL-2.0-only',
  'GPL-3.0-only',
  'AGPL-3.0-only',
  'AGPL-3.0-or-later',
  'LGPL-3.0-only',
  'MPL-2.0',
  'Unlicense',
] as const
export type Verb = (typeof verbs)[number]
export const roles = [
  'Demo',
  'Repository',
  'Contribution guide',
  'Maker post',
  'Discussion',
  'Project site',
  'Video',
  'Article',
  'Other',
] as const
export type SourceRole = (typeof roles)[number]
export interface Source {
  id: string
  label: string
  detail?: string
  // A contribution guide someone can follow without writing code.
  noCode?: boolean
  url: string
  role: SourceRole
  by?: string
  added: number
}
export interface Invitation {
  id: string
  kind: 'help' | 'guide'
  title: string
  detail: string
  terms: string
  url: string
  added: number
  closed?: number
}
export interface Update {
  id: string
  by: string
  body: string
  url: string
  added: number
  editorial?: boolean
}
export interface Comment {
  id: string
  by: string
  body: string
  parent?: string
  added: number
  removed?: boolean
}
export interface Idea {
  id: string
  by: string
  body: string
  added: number
  status: 'sent' | 'seen' | 'useful'
}
export type LeadKind = 'issue' | 'discussion' | 'readme' | 'guide' | 'roadmap'
export type JobCopy = { label: string; detail: string; noCode: boolean }
export type ReviewedJob = JobCopy & { url: string; kind: LeadKind; checked: number }
export type Lead = ReviewedJob & {
  id: string
  project: string
  evidence: string
  status: 'pending' | 'approved' | 'declined'
  model?: string
  version: number
}
export interface Project {
  reviewedJobs?: ReviewedJob[]
  id: string
  title: string
  tagline?: string
  summary: string
  maker?: string
  finder: string
  owner?: string
  openToIdeas?: boolean
  // Only the signed-in maker or sender sees the corresponding private ideas.
  ideas?: Idea[]
  topic: Topic
  listed: number
  published?: number
  siteDown?: boolean
  guideChecked?: number
  community?: {
    checked: number
    contributors?: number
    contributorsChecked?: number
    docs?: string[]
    issues?: { number: number; title: string }[]
    commit?: { sha: string; title: string; at: number }
    unavailableIssue?: number
    featured?: { number: number; revision: string }
  }
  githubStats?: { created: number; stars: number; checked: number; week?: number; previousWeek?: number; estimated?: boolean; since?: number }
  ai: string
  tools: string[]
  url: string
  verb: Verb
  availability?: string
  cover?: string
  image?: string
  demo?: string
  sources: Source[]
  license?: { name: string; url: string; scope: string; checked: number }
  code?: 'Code visible' | 'License unclear'
  invitations: Invitation[]
  updates: Update[]
  comments: Comment[]
  related?: { id: string; reason: string }[]
  votes: number
  votesDay: number
  votesWeek: number
  archived?: boolean
  unavailable?: boolean
  frozen?: boolean
}
export interface Member {
  handle: string
  staff: boolean
  saved: string[]
  followed: string[]
  voted: string[]
}
export type SourceLink = Pick<Source, 'url' | 'role' | 'label'>
export type Proposal =
  | {
      kind: 'project'
      repository?: string
      source?: SourceLink
      cover?: string
      url: string
      title: string
      tagline?: string
      tools?: string[]
      summary: string
      maker?: string
      topic: Topic
      ai: string
      verb: Verb
      reason?: string
      availability?: string
    }
  | { kind: 'source'; project: string; url: string; role: SourceRole; label: string; detail?: string }
  | { kind: 'claim'; project: string; url: string; detail: string }
  | { kind: 'correction'; project: string; maker: string; url: string; detail: string }
  | { kind: 'report'; project?: string; comment?: string; category: string; detail: string; url?: string }
  | { kind: 'update'; project: string; body: string; url: string }
  | {
      kind: 'invitation'
      project: string
      invitation?: string
      title: string
      detail: string
      terms: string
      url: string
      mode: 'help' | 'guide'
    }
  | { kind: 'merge'; project: string; target: string; detail: string }
export interface Receipt {
  id: string
  at: number
  by?: string
  data: Proposal
  status: 'pending' | 'approved' | 'declined' | 'clarify'
  note?: string
  destination?: string
  reviewer?: string
  decided?: number
  restored?: boolean
  revises?: string
  effect?: string
}
export interface Snapshot {
  leads?: Lead[]
  discovery?: { ai: boolean; discussions: boolean; overdue: number }
  health?: { id: string; title: string; reason: string; url: string; checked?: number }[]
  archive?: Project[]
  launch?: { opens: number; requests: number; ideas: number; useful: number; follows: number; saves: number; projects: number }
  projects: Project[]
  member: Member | null
  receipts: Receipt[]
  redirects: Record<string, string>
  demo: boolean
  readOnly?: boolean
  collection?: string[]
  trial?: boolean
  beta?: boolean
  live?: boolean
  linkOnly?: boolean
  local?: boolean
  ingestionPaused?: boolean
  metrics?: { returning: number; accounts: number; anonymous: number; different: number; opens: number }
  github?: boolean
  githubUrl?: string
  signup?: string
  loginCode?: string
  message?: string
}
export type Action =
  | { type: 'review-job'; id: string; version: number; decision: 'approved' | 'declined'; copy?: JobCopy }
  | { type: 'redeem'; token: string; handle?: string }
  | { type: 'email'; email: string }
  | { type: 'login'; email: string; code: string; handle?: string; onboard?: boolean }
  | { type: 'github-start' }
  | { type: 'github-login'; state: string; code: string }
  | { type: 'finish-signup'; signup: string; handle?: string }
  | { type: 'demo'; as: 'reader' | 'maker' | 'reviewer' }
  | { type: 'logout' }
  | { type: 'delete-account'; confirm: string }
  | { type: 'curate'; projects: string[] }
  | { type: 'vote' | 'save' | 'follow'; project: string; active: boolean }
  | { type: 'idea-settings'; project: string; active: boolean }
  | { type: 'idea'; project: string; maker: string; body: string }
  | { type: 'idea-status'; project: string; idea: string; status: 'seen' | 'useful' }
  | { type: 'comment'; project: string; body: string; parent?: string }
  | { type: 'delete'; project: string; comment: string }
  | { type: 'submit'; data: Proposal; revises?: string }
  | { type: 'close'; project: string; invitation: string; outcome?: string }
  | {
      type: 'review'
      id: string
      decision: 'approved' | 'declined' | 'clarify' | 'restore'
      note: string
      target?: string
      effect?: string
      license?: Project['license']
      data?: Proposal
    }
  | { type: 'event'; event: string; project?: string; surface?: string; channel?: string; outcome?: string }
export function activeInvite(p: Project, now = Date.now()) {
  if (!p.frozen && !p.unavailable)
    return p.invitations.find((i) => !i.closed && i.added + 30 * 86400000 > now)
}
export function contribution(p: Project, now: number) {
  if (p.archived || p.unavailable || p.frozen) return
  return activeInvite(p, now) || p.sources.find((source) => source.role === 'Contribution guide')
}
export function needsNoCode(p: Project, now: number) {
  const guide = contribution(p, now)
  return !!guide && 'noCode' in guide && !!guide.noCode ||
    (!p.archived && !p.unavailable && !p.frozen && !!p.reviewedJobs?.some(j => j.noCode))
}

export function projectPath(id: string) {
  return '/project/' + encodeURIComponent(id)
}

export function distinctTools(tools: string[]) {
  const names = new Map<string, string>()
  for (const raw of tools) {
    const name = raw.trim().replace(/\s+/g, ' ')
    const key = name.toLowerCase()
    if (name && !names.has(key)) names.set(key, name)
  }
  return [...names.values()]
}

// Reuse the two original illustration sheets. The editorial covers (25+) belong
// to specific finds. Rotate the topic's illustrations to avoid repeats in New.
const illustrations: Record<Project['topic'], number[]> = {
  Music: [7, 0, 9, 23, 17],
  Art: [10, 16, 6, 9, 21, 24],
  Games: [13, 22, 18, 4, 5],
  Tools: [19, 8, 20, 10, 18],
  Science: [14, 2, 3, 24, 15],
  Film: [11, 1, 21, 4, 17],
  Design: [20, 19, 10, 16, 9],
  Hardware: [5, 3, 7, 18, 22],
  Learning: [12, 14, 19, 8, 15],
}

export function illustration(projects: Project[], topic: Project['topic']) {
  const last = new Map<number, number>()
  for (const p of projects) {
    const id = Number(p.image)
    if (p.listed > (last.get(id) ?? -1)) last.set(id, p.listed)
  }
  const lastUsed = (id: number) => last.get(id) ?? -1
  return String(illustrations[topic].reduce((a, b) => (lastUsed(a) <= lastUsed(b) ? a : b)))
}
