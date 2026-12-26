import type { Project } from '../jam'
import { jobs } from '../how-to-help'

export type Check = {
  kind: 'readme' | 'guide' | 'license' | 'site' | 'step' | 'issue'
  url: string
  path?: string
}

export function sourcePlan(p: Project, repo: string) {
  const root = 'https://github.com/' + repo
  const checks: Check[] = [{ kind: 'readme', url: root + '#readme', path: 'readme' }]
  function add(kind: Check['kind'], url?: string) {
    if (!url || !URL.canParse(url) || checks.some(c => c.url === url)) return
    const target = new URL(url)
    if (target.protocol !== 'https:' || target.username || target.password || target.port) return
    if (target.hostname !== 'github.com') {
      target.hash = ''
      if (!checks.some(c => c.url === target.href)) checks.push({ kind, url: target.href })
      return
    }
    if (!url.toLowerCase().startsWith(root + '/')) return
    const suffix = target.pathname.split('/').slice(3).join('/')
    const issue = suffix.match(/^issues\/(\d+)$/)
    const file = suffix.match(/^blob\/([\w.-]+)\/([\w./-]+)$/)
    const form = target.searchParams.get('template')
    if (issue) checks.push({ kind: 'issue', path: suffix, url })
    else if (file && !file[2].includes('..')) {
      const ref = kind !== 'license' && file[1] !== 'HEAD' ? '?ref=' + file[1] : ''
      checks.push({ kind, url, path: 'contents/' + file[2] + ref })
    } else if (suffix === 'issues/new' && form && /^[\w-]+\.ya?ml$/.test(form)) {
      checks.push({ kind, url, path: 'contents/.github/ISSUE_TEMPLATE/' + form })
    } else if (suffix === 'issues' || suffix === 'issues/new/choose') {
      checks.push({ kind, url, path: 'issues?state=open&per_page=1' })
    }
  }
  add('license', p.license?.url)
  add('site', p.url)
  add('guide', p.sources.find(s => s.role === 'Contribution guide')?.url)
  const first = jobs(p)[0]
  if (first) {
    if (first.finish.kind !== 'agent') add('step', first.finish.url)
    for (const step of first.steps) if (typeof step !== 'string') add('step', step.link[1])
  }
  return checks
}

export async function issueRevision(issue: { title: string; body?: string | null }) {
  const bytes = new TextEncoder().encode(JSON.stringify([issue.title, issue.body || '']))
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('')
}
