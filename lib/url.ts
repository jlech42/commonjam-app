import type { Project } from './jam'

// A valid listing URL alone never grants permission to fetch it.
// The browser and Worker use the same parser (https://url.spec.whatwg.org/).
const privateName =
  /(?:^|\.)(?:localhost|local|internal|home|lan|arpa|corp|intranet|onion|invalid|nip\.io|sslip\.io|localtest\.me|lvh\.me)$/i
const tracking =
  /^(?:utm_.+|gclid|dclid|fbclid|msclkid|igshid|mc_cid|mc_eid|twclid|_hsenc|_hsmi|ref_src|ref_url)$/i
export function normalizeUrl(input: string): string {
  if (typeof input !== 'string') return ''
  const value = input.trim()
  if (!value || value.length > 2000 || /[\s\\\p{Cc}\p{Cf}]/u.test(value) || value.startsWith('/')) return ''
  if (/^[a-z][\w+.-]*:/i.test(value) && !/^https:\/\/[^/]/i.test(value)) return ''
  try {
    const url = new URL(/^https:/i.test(value) ? value : 'https://' + value)
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return ''
    const host = url.hostname.replace(/\.$/, '')
    if (host.length > 253 || !host.includes('.') || privateName.test(host)) return ''
    // Require DNS labels and a non-numeric suffix. This excludes IP literals after
    // canonicalization, including IPv4 numbers expanded by the URL parser.
    if (
      !/\.[a-z][a-z0-9-]+$/.test(host) ||
      !host.split('.').every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
    )
      return ''
    url.hostname = host

    const post = /^(?:www\.|mobile\.|m\.)?(?:twitter|x)\.com$/.test(host) &&
      url.pathname.match(/^\/([a-zA-Z0-9_]{1,15}|i\/web)\/status\/(\d+)\/?$/)
    if (post) return 'https://x.com/' + post[1] + '/status/' + post[2]

    // Preserve opaque values, repeated parameters, app routes and video identifiers.
    const social = /(^|\.)(?:youtube\.com|youtu\.be|x\.com|twitter\.com|reddit\.com)$/.test(host)
    const params = url.search
      .slice(1)
      .split('&')
      .filter((part) => {
        const name = decodeURIComponent(part.split('=')[0])
        return !tracking.test(name) && !(social && /^(?:si|feature|s|utm_source)$/i.test(name))
      })
    if (url.search) url.search = params.join('&')
    return url.href.length <= 2000 ? url.href : ''
  } catch {
    return ''
  }
}

function identity(input: string) {
  const link = normalizeUrl(input)
  if (!link) return
  const url = new URL(link)
  const host = url.hostname.replace(/^www\./, '')
  const path = url.pathname.replace(/\/$/, '')
  const parts = path.slice(1).split('/')
  const key = host + path + url.search + url.hash
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') {
    const id =
      host === 'youtu.be'
        ? parts[0]
        : path === '/watch'
          ? url.searchParams.get('v')
          : /^(shorts|embed|live)$/.test(parts[0]) && parts[1]
    if (id) return { key: 'youtube:' + id }
  }
  if (/^(?:(?:mobile|m)\.)?(?:twitter|x)\.com$/.test(host)) {
    const post = path.match(/\/status\/(\d+)/)?.[1]
    if (post) return { key: 'x:' + post }
  }
  if (/^(?:(?:old|new)\.)?reddit\.com$/.test(host) || host === 'redd.it') {
    const thread = host === 'redd.it' ? parts[0] : path.match(/\/comments\/([a-z0-9]+)/)?.[1]
    if (thread) {
      const comment = path.match(/\/comments\/[a-z0-9]+\/[^/]+\/([a-z0-9]+)/)?.[1]
      const key = 'reddit:' + thread + (comment ? '/' + comment : '')
      return { key }
    }
  }
  if (host === 'github.com' && parts[0] && parts[1]) {
    const repo = parts[0].toLowerCase() + '/' + parts[1].replace(/\.git$/i, '').toLowerCase()
    return { key: 'github:' + repo + '/' + parts.slice(2).join('/') + url.search + url.hash, repo }
  }
  if (host === 'news.ycombinator.com' && path === '/item' && url.searchParams.has('id')) {
    return { key: 'hn:' + url.searchParams.get('id') }
  }
  const shared =
    host.endsWith('.commonjam.example') ||
    /(?:^|\.)(?:x\.com|twitter\.com|github\.com|youtube\.com|youtu\.be|reddit\.com|news\.ycombinator\.com|itch\.io|medium\.com|instagram\.com|tiktok\.com|vimeo\.com)$/.test(
      host
    )
  return { key, site: shared ? undefined : host }
}

export function urlKey(input: string) {
  return identity(input)?.key
}

export function sameUrl(a: string, b: string) {
  const first = identity(a)
  return !!first && first.key === identity(b)?.key
}

function words(title: string) {
  return new Set(
    title
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((word) => word.length > 2 && !/^(and|the|for|from|your|with|this|that|you)$/.test(word))
  )
}

export type Match = { project: Project; exact: boolean; reason: string }

export function findMatches(projects: Project[], input: string, title = '', maker = '', source = '', repository = ''): Match[] {
  const query = identity(input)
  const evidence = identity(source)
  const code = identity(repository)
  const tokens = words(title)
  return projects
    .flatMap((project) => {
      const links = [project.url, ...project.sources.map((s) => s.url)].map(identity)
      const hit = (reason: string, rank: number) => [{ project, reason, rank, exact: rank === 0 }]
      if (query && links.some((l) => l?.key === query.key)) return hit('This link is already listed.', 0)
      if (evidence && links.some((l) => l?.key === evidence.key)) return hit('The source is already listed.', 0)
      if (code && links.some(l => l?.key === code.key)) return hit('The repository is already listed.', 0)
      if (code?.repo && links.some(l => l?.repo === code.repo)) return hit('Same repository', 1)
      if (query?.repo && links.some((l) => l?.repo === query.repo)) return hit('Same repository', 1)
      if (tokens.size) {
        const existing = words(project.title)
        const overlap = [...tokens].filter((word) => existing.has(word)).length
        if (overlap === Math.max(tokens.size, existing.size)) return hit('Same title', 2)
        if (overlap >= 2 && overlap / Math.max(tokens.size, existing.size) >= 0.6)
          return hit('Similar title', 3)
      }
      if (maker && project.maker?.toLowerCase() === maker.trim().replace(/^@/, '').toLowerCase())
        return hit('Same maker', 4)
      if (query?.site && links.some((l) => l?.site === query.site)) return hit('Same website', 5)
      return []
    })
    .sort((a, b) => a.rank - b.rank || a.project.listed - b.project.listed)
}

// Accept GitHub repositories and paths into their source, not personal profiles.
export function githubRoot(input = '') {
  const url = normalizeUrl(input)
  if (!url) return ''
  const { hostname, pathname } = new URL(url)
  if (hostname !== 'github.com') return ''
  const match = pathname.match(/^\/([\w-]+)\/([\w.-]+?)(?:\.git)?(?:\/(?:blob|tree)\/[^?#]+|\/?)$/i)
  if (!match || /^(?:orgs|users|settings|topics|features|marketplace|search|collections|sponsors)$/i.test(match[1])) return ''
  return 'https://github.com/' + match[1] + '/' + match[2]
}

export function licenseForRepo(input: string, repo: string) {
  const url = normalizeUrl(input)
  return !!url && sameUrl(githubRoot(url), githubRoot(repo)) && /^\/[^/]+\/[^/]+\/blob\/[^/]+\/.+/.test(new URL(url).pathname)
}
