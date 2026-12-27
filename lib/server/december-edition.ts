import { sourceRepository, type Project, type Source } from '../jam'
import { urlKey } from '../url'
import type { State } from './model'
import { githubProjectCount, githubProjects } from './github-projects'
import { commonJamProject } from './commonjam-project'
import { helpRequests, originalRequestCount, requestCount } from './help-requests'

// Reviewed 24 Dec 2026. License scope applies to the code at the linked revision.
// Public discussions are sources, never ownership claims or private inbox opt-ins.
const checked = Date.parse('2026-12-24T20:05:00Z')
type Entry = Pick<Project, 'id' | 'title' | 'topic' | 'verb' | 'maker' | 'url' | 'tagline' |
  'summary' | 'ai' | 'tools' | 'availability'> & {
  repository: string
  revision: string
  scope: string
  extra?: Pick<Source, 'role' | 'label' | 'url' | 'detail' | 'noCode'>[]
}

const edition: Entry[] = [
  {
    id: 'tokyo-subway-simulator',
    title: 'Tokyo Subway Simulator',
    topic: 'Games',
    verb: 'Play',
    maker: 'oneplus7profan-jpg',
    url: 'https://tokyo-subway-sim-13r.virtualreality602693.chatgpt.site/?lang=en',
    tagline: 'Drive a train through Tokyo’s subway network',
    summary: 'A player noticed the brake handle worked backwards, and the maker fixed it two days later. Now the project is gathering route data for more cities.',
    ai: 'oneplus7profan-jpg built the simulator with Codex.\nA player noticed the driver’s lever moved backwards. Two days later, the maker shipped a fix. Pull toward you to accelerate and push away to brake.',
    tools: ['Codex', 'Three.js', 'Web Audio'],
    availability: 'English and Japanese · Allow time for the 3D view to load',
    repository: 'https://github.com/oneplus7profan-jpg/tokyo-subway-simulator',
    revision: '83092dfc0d5fd2d672249c18d4ec1fd74cb0f0de',
    scope: 'Simulator code. Map data, train markings, media and sound have separate terms.',
    extra: [
      { role: 'Discussion', label: 'How a player changed the controls', url: 'https://github.com/oneplus7profan-jpg/tokyo-subway-simulator/issues/1#issuecomment-7809147021' },
      { role: 'Contribution guide', label: 'Propose a route', detail: 'Document two neighboring stations. Include platform IDs, door sides, coordinates, distances and sources for both directions.', url: 'https://github.com/oneplus7profan-jpg/tokyo-subway-simulator/blob/main/docs/adding-a-city.md' },
    ],
  },
  {
    id: 'school-remembers',
    title: 'School Remembers',
    topic: 'Learning',
    verb: 'Visit',
    maker: 'EISELXxX',
    url: 'https://school-remembers-david.pages.dev/#life',
    tagline: 'A school archive told through photos and handwriting',
    summary: 'David Pak collected class photos and checked their captions in Pavlodar, Kazakhstan. A starter archive with fictional records lets another school build its own edition.',
    ai: 'David Pak started the museum at 17.\nHe gathered the archive, checked captions and designed the tour. ChatGPT and Codex helped him build and test it. He also made a starter kit for other schools.',
    tools: ['ChatGPT', 'Codex'],
    availability: 'Russian interface · Some records in Kazakh',
    repository: 'https://github.com/EISELXxX/school-remembers',
    revision: '6d0264d88f335e3a6fa1ed90d2b7a5e1f9bd5703',
    scope: 'Original code and fictional starter only. The school archive, exhibit text, photos, videos, reconstructions and screenshots are excluded.',
    extra: [
      { role: 'Contribution guide', label: 'Check keyboard navigation', detail: 'Search the archive using only the keyboard. Reset the search and report where focus lands. Use public references for any corrections.', url: 'https://github.com/EISELXxX/school-remembers/blob/main/CONTRIBUTING.md', noCode: true },
      { role: 'Article', label: 'Start a collection at another school', url: 'https://github.com/EISELXxX/school-remembers/blob/main/SCHOOLS.md' },
    ],
  },
  {
    id: 'earthciv',
    title: 'EarthCiv',
    topic: 'Learning',
    verb: 'Try it',
    maker: 'manpreetsgarha',
    url: 'https://earthciv.org/',
    tagline: 'Choose a country to explore its strategy map.',
    summary: '',
    ai: 'Manpreet Garha used Claude Code to add Canada to Andrej Karpathy’s USACiv.\nWhen he found other people mapping their own countries, he brought their work together in an atlas that credits each mapmaker.',
    tools: ['Claude Code'],
    repository: 'https://github.com/earthciv/earthciv',
    revision: '93b3b6ecd53a81eb3f9429c56f6189d164c3d8b2',
    scope: 'EarthCiv engine code only. Each dataset and independently hosted map has its own terms.',
    extra: [
      { role: 'Contribution guide', label: 'Add or correct a map', detail: 'Have a map of your country or a fix for an existing entry? Use the project’s map submission form.', url: 'https://github.com/earthciv/earthciv/issues/new?template=add-your-map.yml' },
      { role: 'Discussion', label: 'How Argentina joined the atlas', url: 'https://github.com/earthciv/earthciv/issues/85#issuecomment-7465989584' },
    ],
  },
  {
    id: 'evening-on-the-nile',
    title: 'Evening on the Nile',
    topic: 'Art',
    verb: 'Try it',
    maker: 'radwahamada1',
    url: 'https://radwahamada1.github.io/nile-street/',
    tagline: 'A riverside street that comes alive at sunset',
    summary: 'A pixel art street in Egypt that can live on your desktop and dance to your music. A fisherman, a tea seller and their neighbors share it by the Nile.',
    ai: 'Radwa Hamada built the street with Claude Code.\nA single HTML file draws every pixel, moves the neighbors and changes the light. Radwa invites suggestions for the next character on GitHub.',
    tools: ['Claude Code', 'HTML'],
    repository: 'https://github.com/radwahamada1/nile-street',
    revision: 'd3c8576808b7db1d58b60a87dbad0a367d923b8d',
    scope: 'Original street scene code.',
    extra: [
      { role: 'Contribution guide', label: 'Suggest a character', detail: 'Radwa welcomes character ideas through GitHub issues. Describe a neighbor, a gesture and a line of dialogue.', url: 'https://github.com/radwahamada1/nile-street/issues', noCode: true },
    ],
  },
  {
    id: 'family-chronicle',
    title: 'Family Chronicle',
    topic: 'Tools',
    verb: 'Try it',
    maker: 'Levisek',
    url: 'https://levisek.github.io/family-chronicle/',
    tagline: 'Trace a family tree across generations and borders',
    summary: 'Levisek mapped a family of around 650 people and turned the project into a tool other families can use. The example traces an invented family across Europe.',
    ai: 'Levisek used Claude Code to organize a family history spanning about 650 people in ten branches.\nThe public version replaces private records with an invented family so anyone can try the same tools.',
    tools: ['Claude Code', 'JavaScript'],
    availability: 'Best on a larger screen',
    repository: 'https://github.com/Levisek/family-chronicle',
    revision: 'de4e9f03e443de9a093275475d0c1cef67d95b00',
    scope: 'Genealogy software. The map tiles, fonts and third-party libraries have separate licenses.',
    extra: [
      { role: 'Contribution guide', label: 'Test the mobile map', detail: 'Use the sample family and describe a gesture that feels awkward on your phone. Keep private family details out of your report.', url: 'https://github.com/Levisek/family-chronicle/issues', noCode: true },
    ],
  },
  {
    id: 'water-vs-concrete',
    title: 'Does Water Hit Like Concrete?',
    topic: 'Science',
    verb: 'Try it',
    maker: 'Ps23102004',
    url: 'https://ps23102004.github.io/water-vs-concrete/',
    tagline: 'A physics experiment with a steel ball and two surfaces',
    summary: 'A university project explores how a ball behaves when it hits water or concrete. Compare the first bounce with the assumptions in the model.',
    ai: 'Parth Singh turned a university physics project into a browser experiment.\nHe directed Claude Code, Qwen and Codex and used Gemini to review the work. He welcomes published measurements to check the model.',
    tools: ['Claude Code', 'Qwen', 'Codex', 'Gemini'],
    repository: 'https://github.com/Ps23102004/water-vs-concrete',
    revision: '0cec35ceafc3b90f7ba87c8925072da56a7e7ef0',
    scope: 'Simulation code. Three.js is distributed under its own MIT license.',
    extra: [
      { role: 'Contribution guide', label: 'Share measurements', detail: 'Point to a published experiment that supports or challenges an assumption in the simulation.', url: 'https://github.com/Ps23102004/water-vs-concrete/blob/main/README.md#contributing', noCode: true },
    ],
  },
  {
    id: 'right-by-mistake',
    title: 'Right by Mistake',
    topic: 'Learning',
    verb: 'Try it',
    maker: 'Gacaca6',
    url: 'https://gacaca6.github.io/right-by-mistake/',
    tagline: 'Find the wrong reasoning behind a right answer',
    summary: 'A student who thinks longer decimals are always bigger can still pass some quizzes. This tool runs common mistakes against a test to find questions that let them slip through.',
    ai: 'Gacaca Godwin directed Claude Code to write and test a set of imaginary pupils.\nEach follows a rule based on a common misconception. The program searches for a question that will reveal it.',
    tools: ['Claude Code', 'JavaScript'],
    repository: 'https://github.com/Gacaca6/right-by-mistake',
    revision: '48fefbb88850294a2a6f2cd84e6688507be7c466',
    scope: 'Quiz code. Research data and fonts have separate terms.',
    extra: [
      { role: 'Maker post', label: 'Why a perfect score can be misleading', url: 'https://devpost.com/software/right-by-mistake' },
    ],
  },
  {
    id: 'balloon-ride',
    title: 'Balloon Ride',
    topic: 'Games',
    verb: 'Play',
    maker: 'StarKnightt',
    url: 'https://starknightt.github.io/balloon-ride/',
    tagline: 'A hot air balloon ride over patchwork fields',
    summary: 'A changing view of the countryside from a balloon. The maker compared views of the landscape with aerial photographs to refine the world below.',
    ai: 'Prasenjit used Claude Code to build the landscape.\nA second agent compared views from different heights with aerial photographs. It rejected six of eight drafts, catching details like floating garden plots.',
    tools: ['Claude Code', 'Three.js', 'Blender'],
    availability: '3D graphics · Space bar or touch controls',
    repository: 'https://github.com/StarKnightt/balloon-ride',
    revision: 'a061e565be50a8c7f8ab1652fe424e9ba0d1a486',
    scope: 'Balloon flight and landscape code.',
  },
  {
    id: 'codevember-2026',
    title: 'Codevember 2026',
    topic: 'Art',
    verb: 'Try it',
    maker: 'spite',
    url: 'https://spite.github.io/codevember-2026/',
    tagline: 'Thirty visual sketches, one for each day of November',
    summary: 'From folding paper solids to experiments with light, each sketch comes with notes on the choices that shaped it.',
    ai: 'Jaume Sánchez directed, reviewed and edited work by Claude Code and Antigravity.\nEach sketch starts with a single word, then uses light, materials and motion to give that word a physical form.',
    tools: ['Claude Code', 'Antigravity', 'Three.js'],
    availability: 'Best on a larger screen',
    repository: 'https://github.com/spite/codevember-2026',
    revision: '561420fe6f303409b08d36eafff3f83d386ac3ff',
    scope: 'Sketch code only. Models, recordings, textures and third-party libraries have separate terms.',
    extra: [
      { role: 'Demo', label: 'Day one · Fold', url: 'https://spite.github.io/codevember-2026/1/' },
    ],
  },
  {
    id: 'calibre',
    title: 'Calibre',
    topic: 'Design',
    verb: 'Try it',
    maker: 'justingaillard',
    url: 'https://calibre.jgail.workers.dev/',
    tagline: 'Take a mechanical watch apart in 3D',
    summary: 'Look inside a watch case and isolate the parts of the escapement. The French-language component inspector explains how the mechanism keeps time.',
    ai: 'Justin Gaillard built Calibre with Claude Code.\nHe used public specifications to reconstruct the mechanisms in 3D and marked the dimensions he had to estimate.',
    tools: ['Claude Code', 'Three.js'],
    availability: 'French interface · Choose “Explorer le mouvement”',
    repository: 'https://github.com/justingaillard/calibre-3d',
    revision: '70a9d2f9c6c0f3d33aad99f625d6f0a49ded4eb4',
    scope: 'Explorer code. Brand names, third-party libraries and fonts are separate.',
  },
  {
    id: 'tangshi-gpt',
    title: 'Tangshi GPT',
    topic: 'Learning',
    verb: 'Try it',
    maker: 'zhushen12580',
    url: 'https://zhushen12580.github.io/tangshi-gpt/',
    tagline: 'Watch a tiny model learn the rhythms of Tang poetry',
    summary: 'Compare lines of Chinese verse before and after training a small language model. The interface and poems are in Chinese.',
    ai: 'zhushen12580 worked with Claude Code and Codex to train a small model entirely in your browser.\nIt guesses the next character in a poem and adjusts its guesses after every batch.',
    tools: ['Claude Code', 'Codex', 'WebGPU'],
    availability: 'Chinese interface · Select 开始训练 to start training',
    repository: 'https://github.com/zhushen12580/tangshi-gpt',
    revision: '213f9cab55460b904f9771ad06b6fd04145b24c3',
    scope: 'Training application code. The poetry dataset has a separate notice.',
  },
  {
    id: 'economics-atlas',
    title: 'Economics Atlas',
    topic: 'Learning',
    verb: 'Try it',
    maker: 'timborovkov',
    url: 'https://economics-atlas.timb.dev/',
    tagline: 'Seven islands of economic experiments',
    summary: 'Start with the price of a cup of coffee. Then predict what traffic will do when a city builds a new road and compare your guess with a simulation.',
    ai: 'Tim Borovkov built this atlas with Claude Code.\nEach stop pairs an everyday question with a model you can change, then offers a longer lesson on the math behind it.',
    tools: ['Claude Code'],
    repository: 'https://github.com/timborovkov/economics-atlas',
    revision: '450e19da37acb231f46e8a508398f70cd9e40b1d',
    scope: 'Interactive atlas code. Third-party fonts and libraries are separate.',
  },
  {
    id: 'lamplight',
    title: 'Lamplight',
    topic: 'Tools',
    verb: 'Try it',
    maker: 'dhruvpuri-goswami',
    url: 'https://lamplight.vilgex.com/',
    tagline: 'A private journal where each entry becomes a lantern',
    summary: 'Write beside a lighthouse and release a lantern when a page is finished. The writing stays in your browser.',
    ai: 'Dhruvpuri Goswami used Claude Code to bring a writing desk into a Three.js seascape.\nLocal storage keeps the pages on your device, and jsPDF handles the printable version.',
    tools: ['Claude Code', 'Three.js', 'jsPDF'],
    availability: 'Pages are saved in this browser only',
    repository: 'https://github.com/dhruvpuri-goswami/lamplight',
    revision: '696c98a3f569654ca08d55ef5ddd6767587099c5',
    scope: 'Writing application code. Libraries have their own licenses.',
  },
  {
    id: 'sophies-adventures',
    title: 'Sophie’s Adventures',
    topic: 'Games',
    verb: 'Play',
    maker: 'lizb-droid',
    url: 'https://sophies-adventures.vercel.app/',
    tagline: 'A platformer starring a real Scottish Fold',
    summary: 'Liz turned her cat’s hunt for a sunny spot into a pixel art adventure. The game uses a desktop keyboard.',
    ai: 'Liz designed the game around her cat Sophie.\nShe worked with Claude Code to turn a sketch of a cat in a garden into a platformer, from movement and pixel art to sound.',
    tools: ['Claude Code'],
    availability: 'Computer keyboard required',
    repository: 'https://github.com/lizb-droid/sophies-adventures',
    revision: '618029f458fcf955ce21a06340e65f8dd3c702d1',
    scope: 'Game code only. Fonts, music and artwork are separate.',
  },
  {
    id: 'earthset',
    title: 'Earthset',
    topic: 'Games',
    verb: 'Play',
    maker: 'dev-christianmendes',
    url: 'https://earthset-nasa-challenge.vercel.app/',
    tagline: 'Keep a lunar base alive for a 708-hour day',
    summary: 'This solo NASA Space Apps project turns the long lunar day into a survival game. The mission is available in English and Brazilian Portuguese.',
    ai: 'Christian Mendes built Earthset solo for the NASA Space Apps Challenge.\nHe started with Claude Code for implementation and documentation, then used Codex to finish the simulation.',
    tools: ['Claude Code', 'Codex'],
    availability: 'English and Brazilian Portuguese',
    repository: 'https://github.com/dev-christianmendes/earthset-nasa-challenge',
    revision: '3e1540f544c7f68b50cd602449177f2f043af49c',
    scope: 'Lunar base game code. Third-party assets and data are separate.',
    extra: [
      { role: 'Article', label: 'How the coding agents worked together', url: 'https://github.com/dev-christianmendes/earthset-nasa-challenge/blob/main/AI_DISCLOSURE.md' },
    ],
  },
]

// Apply only to the live open collection, including databases seeded before
// this edition. Never reseed existing accounts, curation, saves or moderation.
export function addDecemberEdition(s: State) {
  // Earlier snapshots recorded the first five picks as true. Only append
  // subsequent picks, even if a moderator has removed an earlier listing.
  const picked = s.githubPicks === true ? 5 : s.githubPicks || 0
  const requested = s.helpRequests === true ? originalRequestCount : s.helpRequests || 0
  const addSelf = sourceRepository && !s.commonJamListed
  if (s.december2026 && picked >= githubProjectCount && requested >= requestCount && !addSelf) return
  const links = s.projects.flatMap(p => [p.url, ...p.sources.map(src => src.url)])
  const existing = new Set(links.map(urlKey))
  const denied = new Set(s.blocked.map(urlKey))
  const taken = (url: string) => existing.has(urlKey(url))
  const blocked = (url: string) => denied.size > 0 && denied.has(urlKey(url))
  // Upgrade existing catalogs without republishing an earlier removal.
  const add = (projects: Project[]) => {
    for (const project of projects) {
      const repo = project.sources.find(src => src.role === 'Repository')!.url
      if (blocked(repo) || blocked(project.url) || blocked(project.license!.url) ||
          taken(project.url) || taken(repo) || Object.hasOwn(s.redirects, project.id) ||
          s.projects.some(p => p.id === project.id)) continue
      project.sources = project.sources.filter(src => !blocked(src.url))
      s.projects.push(project)
      existing.add(urlKey(project.url))
      existing.add(urlKey(repo))
    }
  }
  if (picked < githubProjectCount) {
    add(githubProjects().slice(picked))
    s.githubPicks = githubProjectCount
  }
  if (requested < requestCount) {
    add(helpRequests().slice(requested))
    s.helpRequests = requestCount
  }
  if (addSelf) {
    add([commonJamProject()])
    s.commonJamListed = true
  }
  if (s.december2026) return
  for (const [i, entry] of edition.entries()) {
    const { repository, revision, scope, extra = [], ...p } = entry
    const listed = checked - i
    const license = { name: 'MIT', url: repository + '/blob/' + revision + '/LICENSE', scope, checked }
    if (blocked(p.url) || blocked(repository) || blocked(license.url) || Object.hasOwn(s.redirects, p.id)) continue
    const sources: Source[] = [
      { id: p.id + '-repo', role: 'Repository', label: repository.slice('https://github.com/'.length), url: repository, added: listed },
      ...extra.filter(src => !blocked(src.url)).map((src, n) => ({ ...src, id: p.id + '-ref-' + n, added: listed })),
    ]
    const match = s.projects.find(item => item.id === p.id)
    if (p.id === 'earthciv') {
      if (!match || match.url !== p.url || match.maker !== p.maker || match.frozen || match.unavailable ||
          match.license || match.code === 'License unclear' || match.owner || taken(repository)) continue
      match.sources.push(...sources.filter(src => !taken(src.url)))
      existing.add(urlKey(repository))
      match.license = license
      match.ai = p.ai
      continue
    }
    if (match || taken(p.url) || taken(repository)) continue
    existing.add(urlKey(p.url))
    existing.add(urlKey(repository))
    s.projects.push({
      ...p, listed, license, finder: 'CommonJam', image: String(70 + i),
      sources: [{ id: p.id + '-site', role: 'Project site', label: new URL(p.url).hostname, url: p.url, added: listed }, ...sources],
      votes: 0, votesDay: 0, votesWeek: 0, comments: [], updates: [], invitations: [],
    })
  }
  s.december2026 = true
}

// Older records already contain these links as articles or discussions. Only
// annotate sources that survived moderation, without rewriting stored records.
const guides = new Map(edition.flatMap((entry) =>
  (entry.extra || []).filter((source) => source.role === 'Contribution guide')
    .map((source) => [source.url, source] as const)
))
// Picks saved before guides could say they need no code. Mark one only while its
// text is still ours.
const noCode = new Map(githubProjects().flatMap((p) =>
  p.sources.filter((source) => source.noCode).map((source) => [source.url, source] as const)
))
// Retire editorial suggestions on saved installations without losing the reference.
const retired = new Set(['Suggest a character', 'Test the mobile map', 'Share measurements'])
const phoneGuide = commonJamProject().sources.find(s => s.id === 'commonjam-guide')!

const previousPhoneInstructions = new Set([
  'Choose Contribute, then No code. Open a project’s instructions and go back. Tell us where you got stuck or whether you kept your place.',
  'Choose No code, then Contribute on a project. Read its instructions and go back. Tell us where you got stuck or whether you kept your place.',
])

export function withGuide(source: Source): Source {
  if (source.by) return source
  if (source.id === phoneGuide.id && source.url === phoneGuide.url && source.role === phoneGuide.role &&
      source.detail && previousPhoneInstructions.has(source.detail))
    return { ...source, detail: phoneGuide.detail }
  if (source.label === 'Fix a building on the map' && source.url.endsWith('/opencities/blob/main/CONTRIBUTING.md#good-first-contributions'))
    return { ...source, label: 'Add your hometown', detail: 'Find a town missing from the map and build its first five-stop tour.' }
  if ((source.label === 'Improve the problem browser' && source.url.endsWith('/open-math-agents/blob/main/CONTRIBUTING.md#code')) ||
      retired.has(guides.get(source.url)?.label || ''))
    return { ...source, role: 'Article', label: 'Project reference', detail: undefined, noCode: undefined }
  const guide = guides.get(source.url)
  if (guide) return { ...source, ...guide }
  const pick = noCode.get(source.url)
  return pick && source.noCode === undefined && source.role === pick.role &&
    source.label === pick.label && source.detail === pick.detail ? { ...source, noCode: true } : source
}

// Listing text that no longer matched the project on Dec 26, 2026. Stored records
// keep their own copy, so replace it when read, and only while it is still ours.
const outdated = new Map([
  ['tokyo-subway-simulator', 'A player noticed the brake handle worked backwards. Two days of discussion led to a fix in the simulator. Now the project is gathering route data for more cities.'],
  ['evening-on-the-nile', 'A fisherman, a tea seller and their neighbors share a street by the Nile. Their conversations in Egyptian Arabic and the changing light all fit in one HTML file.'],
  ['benskin', 'Benskin is a moto-taxi comedy set in Central Africa. For now, the game is guessing how big the bumps are.'],
  ['papertok', 'PaperTok is a feed for discovering new research. Its search should work with a keyboard and a screen reader.'],
])
const current = new Map([...edition, ...helpRequests()].map((p) => [p.id, p.summary]))

export function withCorrections(p: Project): Project {
  const summary = p.summary === outdated.get(p.id) ? current.get(p.id)! : p.summary
  const license = p.id === 'manimvox' && p.license?.name === 'MIT'
    ? { ...p.license, scope: 'Project code, except the Blender bridge, which is GPL-3.0-or-later. Third-party material has its own terms.' }
    : p.license
  return { ...p, summary, license }
}
