import type { Project, Source } from '../jam'

// Pin licenses to the inspected commit and follow the active branch for guides.
const firstReview = Date.parse('2026-12-25T18:06:00Z')
type Find = Pick<Project, 'title' | 'topic' | 'url' | 'tagline' | 'summary'> & {
  repo: string
  revision: string
  checked?: number
  scope: string
  license?: string
  guide?: [label: string, detail: string, anchor?: string]
  noCode?: boolean
}

// Append only. Saved catalogs and the illustration sheet use this order.
const finds: Find[] = [
  {
    repo: 'william-wei-zhu/opencities',
    revision: 'e6ad70c13953c58512ce25140aaff124546e63a4',
    title: 'OpenCities',
    topic: 'Design',
    url: 'https://opencities.dev/',
    tagline: 'A 3D map of cities and national parks built by the people who know them',
    summary:
      'Start on a street you know and look up. One contributor can fix the shape of a roof, another can model a landmark, and a whole city can become the setting for someone else’s project.',
    scope: 'Original code. City data is mostly ODbL and has separate attribution requirements.',
    guide: [
      'Fix a building on the map',
      'Pick a building you know. Compare its roof or height with a public source and propose one correction.',
      '#good-first-contributions',
    ],
  },
  {
    repo: 'snowmaker/howthebayworks',
    revision: 'bcfd4d2dd983245e646cabe9a1a571d5464627e0',
    title: 'How the Bay Works',
    topic: 'Games',
    url: 'https://howthebayworks.com/',
    tagline: 'Six small games about the jobs that keep the Bay Area moving',
    summary:
      'Who shifts the median on the Golden Gate Bridge before rush hour? What does it take to unload a container ship in Oakland? This collection pairs each job with a game, a map and the story behind the work.',
    scope: 'Collection site code. Individual games, third-party data, fonts and media have their own terms.',
  },
  {
    repo: 'burhanazeem/open-cambridge',
    revision: 'af8e770393cacf9048a63924157e38bee1415dfb',
    title: 'Open Cambridge',
    topic: 'Learning',
    url: 'https://burhanazeem.github.io/open-cambridge/',
    tagline: 'Cambridge, Massachusetts, block by block, past and present',
    summary:
      'Compare the city you remember with a 3D reconstruction. A storefront, an old photograph or the position of a bus stop can help document how a block changed.',
    scope: 'Original project code. Geographic data, photos and rendered scenes have separate credits.',
    guide: [
      'Document a street corner',
      'Find a building on the map and point out one detail to check. Include a date, a public source and anything you’re uncertain about.',
      '#share-a-correction-or-photo',
    ],
    noCode: true,
  },
  {
    repo: 'lefttosolve2/open-math-agents',
    revision: 'f1c7cab318f7f97f885cbe6121803ef5f04eee98',
    title: 'Open Math Agents',
    topic: 'Science',
    url: 'https://lefttosolve.com/',
    tagline: 'A library of open math problems with proofs checked in Lean',
    summary:
      'Left to Solve pairs mathematical questions with precise statements in Lean 4. Visitors can browse the catalog, trace the sources and see which contributions have passed review.',
    license: 'Apache-2.0',
    scope: 'Repository code. Check individual sources before reusing third-party material.',
    guide: [
      'Improve the problem browser',
      'The maintainers welcome site improvements. One place to start is checking whether a keyboard user can find and open a problem.',
      '#code',
    ],
  },
  {
    repo: 'jlech42/builtbyhumans',
    revision: '769c59cb65a21c9c7448b8e0c0d8b668df375507',
    title: 'Built by Humans',
    topic: 'Learning',
    url: 'https://builtbyhumans.world/',
    tagline: 'Rewind the construction of the Golden Gate Bridge and other landmarks',
    summary:
      'Pause on a day in construction history to see what crews had finished. Follow the archival records behind each scene, from the bridge cables to the steel frame of the Empire State Building.',
    scope:
      'Original software. Original writing, artwork and standalone models are CC BY 4.0. Archival records have separate terms.',
    guide: [
      'Check a detail against the archive',
      'Choose a construction scene and a record that helps date it. Include the catalog link, creator, date and the detail the record supports.',
      '#without-writing-code',
    ],
    noCode: true,
  },
  {
    repo: 'felixpy/tailfin',
    revision: '905a6323d50ffa571c5c6c0ee0d68885c08521a6',
    checked: Date.parse('2026-12-26T17:59:00Z'),
    title: 'Tailfin',
    topic: 'Games',
    url: 'https://tailfin.felixpy.com/',
    tagline: 'Fly over the Swiss Alps and share the view from your cockpit',
    summary:
      'Felix Yang’s flight simulator starts on autopilot over the Jungfrau. Press 2 to look out from the cockpit and K to take a photo. Download Tailfin or run it from source. It runs locally in a desktop browser with WebGPU and streams maps over the internet.',
    scope: 'Simulator code. Map data, imagery, audio recordings, fonts and trademarks have separate terms.',
    guide: [
      'Share a flyby',
      'Find a view worth sharing. Use Esc → Flyby → Share to copy the flight code, then describe how another pilot can frame the same shot.',
    ],
    noCode: true,
  },
]

export const githubProjectCount = finds.length

export function githubProjects(): Project[] {
  return finds.map(({ repo, revision, checked = firstReview, license, scope, guide, noCode, ...project }, index) => {
    const [maker, id] = repo.split('/')
    const repository = 'https://github.com/' + repo
    const listed = checked - index
    const sources: Source[] = [
      { id: id + '-repo', role: 'Repository', label: repo, url: repository, added: listed },
      {
        id: id + '-site',
        role: 'Project site',
        label: new URL(project.url).hostname,
        url: project.url,
        added: listed,
      },
    ]
    if (guide)
      sources.push({
        id: id + '-guide',
        role: 'Contribution guide',
        label: guide[0],
        detail: guide[1],
        url: repository + '/blob/main/CONTRIBUTING.md' + (guide[2] || ''),
        added: listed,
        ...(noCode && { noCode }),
      })
    return {
      ...project,
      id,
      maker,
      listed,
      sources,
      image: String(90 + index),
      finder: 'CommonJam',
      license: { name: license || 'MIT', scope, url: repository + '/blob/' + revision + '/LICENSE', checked },
      verb: 'Visit',
      tools: [],
      ai: '',
      votes: 0,
      votesDay: 0,
      votesWeek: 0,
      updates: [],
      invitations: [],
      comments: [],
    }
  })
}
