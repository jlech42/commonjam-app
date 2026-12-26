import { distinctTools, licenses, roles, topics, verbs, type Project, type Proposal } from '@/lib/jam'
import { githubRoot, normalizeUrl, sameUrl } from '@/lib/url'

export class Problem extends Error {
  constructor(
    message: string,
    readonly status = 400
  ) {
    super(message)
  }
}

export function check(ok: unknown, message: string, status = 400): asserts ok {
  if (!ok) throw new Problem(message, status)
}

export function text(input: unknown, max: number, name: string): string {
  check(typeof input === 'string' && input.trim().length, `Add ` + name + '.')
  const value = input.trim()
  check(value.length <= max, `Keep ` + name + ' to ' + max + ' characters or fewer.')
  check(
    !/[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/u.test(value.replace(/[\r\n\t]/g, '')),
    'Please use ordinary text.'
  )
  return value
}

function optional(input: unknown, max: number, name: string) {
  return input == null || (typeof input === 'string' && !input.trim()) ? undefined : text(input, max, name)
}

function toolNames(input: unknown) {
  if (input === undefined) return []
  check(Array.isArray(input) && input.length <= 6, 'List up to six tools.')
  const names = input.map((entry) => {
    if (typeof entry === 'string' && !entry.trim()) return ''
    const name = text(entry, 40, 'a tool name')
    check(!name.includes(','), 'List each tool separately.')
    return name
  })
  return distinctTools(names)
}

export function oneOf<T extends string>(value: unknown, list: readonly T[]): T {
  check(list.includes(value as T), 'Choose an available option.')
  return value as T
}

export function handle(value: unknown) {
  const clean = text(value, 41, 'a handle').replace(/^@/, '')
  check(
    /^[a-z0-9_-]{1,40}$/i.test(clean),
    'Use up to 40 letters, numbers, underscores or dashes for a handle.'
  )
  return clean
}

export function emailAddress(value: unknown) {
  const email = text(value, 254, 'an email address').toLowerCase()
  check(
    /^[a-z0-9!#$%&'*+/=?^_`{|}~.-]{1,64}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email),
    'Enter a valid email address.'
  )
  return email
}

export function publicUrl(value: unknown) {
  const url = normalizeUrl(text(value, 2000, 'a link'))
  check(url && url.length <= 2000, 'Use a public HTTPS link.')
  return url
}

export function identifier(input: unknown) {
  check(
    typeof input === 'string' && /^[a-z0-9_-]{1,100}$/i.test(input) && !(input in Object.prototype),
    'Choose a valid record.'
  )
  return input
}

export function license(input?: Project['license'] | null): Project['license'] {
  if (!input) return
  return {
    name: oneOf(input.name, licenses),
    url: publicUrl(input.url),
    scope: text(input.scope, 200, 'the license scope'),
    checked: Date.now(),
  }
}

// Pick and check every field individually. A proposal can never include
// privileges, a reviewed license, an approved status, or a predated listing.
export function proposal(data: Proposal): Proposal {
  check(data && typeof data === 'object', 'Check the submission.')
  const kind = data.kind
  switch (kind) {
    case 'project': {
      const url = publicUrl(data.url)
      const repository = data.repository ? publicUrl(data.repository) : undefined
      check(!repository || githubRoot(repository), 'Use a GitHub repository link such as https://github.com/owner/project.')
      const source = data.source === undefined ? undefined : {
        url: publicUrl(data.source?.url),
        role: oneOf(data.source?.role, roles),
        label: text(data.source?.label, 80, 'a source label'),
      }
      check(!source || !sameUrl(url, source.url), 'The source and project links must be different.')
      return {
        kind,
        url,
        source,
        repository,
        cover: data.cover === undefined ? undefined : identifier(data.cover),
        title: text(data.title, 140, 'a title'),
        tagline: optional(data.tagline, 90, 'the tagline')?.replace(/\s+/g, ' '),
        tools: toolNames(data.tools),
        summary: text(data.summary, 600, 'a description'),
        maker: data.maker ? handle(data.maker) : undefined,
        topic: oneOf(data.topic, topics),
        verb: oneOf(data.verb, verbs),
        ai: optional(data.ai, 1600, 'project background') || '',
        reason: optional(data.reason, 500, 'the reason'),
        availability: optional(data.availability, 120, 'the availability'),
      }
    }
    case 'source':
      return {
        kind,
        project: identifier(data.project),
        role: oneOf(data.role, roles),
        url: publicUrl(data.url),
        label: text(data.label, 80, 'a source label'),
        detail: optional(data.detail, 1600, 'the details'),
      }
    case 'correction':
      return {
        kind,
        project: identifier(data.project),
        maker: handle(data.maker),
        url: publicUrl(data.url),
        detail: text(data.detail, 1600, 'the correction'),
      }
    case 'claim':
      return {
        kind,
        project: identifier(data.project),
        url: publicUrl(data.url),
        detail: text(data.detail, 1600, 'evidence of control'),
      }
    case 'invitation':
      return {
        kind,
        project: identifier(data.project),
        invitation: data.invitation ? identifier(data.invitation) : undefined,
        title: text(data.title, 140, 'a request'),
        detail: text(data.detail, 1600, 'the details'),
        mode: oneOf(data.mode, ['help', 'guide'] as const),
        terms: text(data.terms, 120, 'the terms'),
        url: publicUrl(data.url),
      }
    case 'report':
      return {
        kind,
        project: data.project ? identifier(data.project) : undefined,
        url: data.url ? publicUrl(data.url) : undefined,
        comment: data.comment ? identifier(data.comment) : undefined,
        category: text(data.category, 80, 'a reason'),
        detail: text(data.detail, 1600, 'the details'),
      }
    case 'update':
      return {
        kind,
        project: identifier(data.project),
        body: text(data.body, 2000, 'an update'),
        url: publicUrl(data.url),
      }
    case 'merge':
      return {
        kind,
        project: identifier(data.project),
        target: identifier(data.target),
        detail: text(data.detail, 1600, 'a reason to merge'),
      }
    default:
      throw new Problem('Choose a type of submission.')
  }
}
