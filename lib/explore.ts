import { jobs } from './how-to-help'
import { activeInvite, contribution, needsNoCode, type Project } from './jam'
import { sameUrl } from './url'

function normalize(value: string) {
  return value.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[’']/g, '')
}

const words = (text: string): string[] => text.match(/[\p{L}\p{N}]+/gu) || []
const ignored = new Set(words(
  'i im id you we me my our would could like want looking look for find give show take where what can to a an and with about some ' +
  'something anything thing things that this is the in on of to or using by from try see use made built build make explore please ' +
  'project projects lets let out new cool fun interesting into how used help contribute join pitch looking needs accepting ideas ' +
  'idea open source get involved people someone outer send share suggest need learn collaboration which some are'
))

// Search uses a local vocabulary and the existing catalog. No third-party query service.
const concepts = [
  'space astronomy universe planets planet planetary sky stars solar saturn orbit galaxy',
  'music musical audio sound sounds beat beats rhythm instrument instruments synth synthesizer',
  'draw drawing sketching blueprint architecture architectural cad house floorplan drafting',
  'game games gaming playable play',
  'art artwork artistic',
  'code programming coding',
  'science scientific',
  'tool tools utility utilities',
  'simulate simulation simulations simulator',
  'color colors colour colours colored coloured',
  'keyboard keyboards',
].map(words)

// "No code", "no-code tasks", "without coding" and "no coding needed" ask for a
// kind of contribution. The words themselves would match almost every listing.
const withoutCode =
  /\b(?:no|non|without|dont|cant)[\s-]*(?:(?:any|writing|write)\s+)*(?:code|coding|coders?|programming)\b(?:\s+(?:needed|required|skills?|experience|knowledge|tasks?)\b)*/g

export function projectMatcher(query: string, now: number) {
  const phrase = normalize(query.trim()).replace(/^@/, '')
  if (!phrase) return () => true
  if (phrase === 'commonjam demo' || phrase === 'commonjam demos') return (p: Project) => !!p.demo
  const ask = /\b(?:contribute|help|join|pitch in|get involved|looking for contributors|collaboration)\b/.test(phrase)
  const ideas = /\b(?:open to|accepting|send|share|suggest) (?:my |an |new )?ideas?\b/.test(phrase)
  const open = /\bopen[\s-]+source\b/.test(phrase)
  const rest = phrase.replace(withoutCode, ' ')
  const noCode = rest !== phrase
  const terms = [...new Set(words(rest).filter((term) =>
    !ignored.has(term) && !(ask && term === 'contributors')
  ))]
  if (terms.length > 1 && terms.includes('play')) terms.splice(terms.indexOf('play'), 1)
  const groups = terms.map((term) => concepts.find((set) => set.includes(term)) || [term])
  return (p: Project) => {
    const links = [p.url, ...p.sources.map((s) => s.url)]
    if (phrase.includes('.') && links.some((href) => sameUrl(href, query))) return true
    const acceptsIdeas = !!p.openToIdeas && !p.frozen && !p.unavailable && !p.archived
    if (open && !p.license) return false
    if (noCode && !needsNoCode(p, now)) return false
    if (ideas && !acceptsIdeas) return false
    if (ask && (p.archived || p.unavailable || (!acceptsIdeas && !contribution(p, now) && !jobs(p).length))) return false
    const text = normalize([
      p.title, p.tagline, p.summary, p.maker, p.finder, p.topic, p.availability, p.ai, ...p.tools,
      p.license?.name, activeInvite(p, now)?.title,
      ...p.sources.flatMap((s) => [s.label, s.detail]), ...jobs(p).map(j => j.label), ...links.map((href) => {
        try { return new URL(href).hostname.replace(/^www\./, '') } catch { return '' }
      }),
    ].join(' '))
    if (text.includes(phrase)) return true
    if (!groups.length) return ask || ideas || open || noCode
    const tokens = new Set(words(text))
    return groups.every((set) => set.length > 1 ? set.some((word) => tokens.has(word)) : text.includes(set[0]))
  }
}
