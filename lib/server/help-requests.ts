import type { Project, Source } from '../jam'

// Requests for help posted by the makers on GitHub, checked on Dec 25. Each
// guide links to one issue, where the work happens. GitHub only names the
// license family, so check the scope in the repository before reusing anything.
const checked = Date.parse('2026-12-25T19:30:00Z')
type Request = Pick<Project, 'title' | 'topic' | 'tagline' | 'summary'> & {
  repo: string
  maker: string
  site?: string
  license: [name: string, revision: string, file?: string]
  issue: number
  ask: string
  detail: string
  noCode?: boolean
}

// The order sets the artwork, from 100 up.
const requests: Request[] = [
  {
    repo: 'speakstill/speakstill',
    maker: 'arthursmello',
    title: 'SpeakStill',
    topic: 'Tools',
    site: 'https://speakstill.vercel.app',
    tagline: 'A voice app for people who can’t speak',
    summary: 'SpeakStill speaks for people who can’t. It has only been tested in desktop browsers so far.',
    license: ['GPL-3.0-only', 'ffc0dec6c5352b6e214309d0203ec12ee9da7aac'],
    issue: 3,
    ask: 'Try a voice app on a real iPhone',
    detail: 'You need an iPhone or iPad. Follow the short checklist and say what happened, even if everything worked.',
    noCode: true,
  },
  {
    repo: 'RuHRabin/neon-protocol',
    maker: 'RuHRabin',
    title: 'Neon Protocol',
    topic: 'Games',
    site: 'https://neon.ruhrbin.site/',
    tagline: 'A cyberpunk game that teaches Linux',
    summary: 'Neon Protocol is a cyberpunk game that teaches Linux. Nobody has checked it in Firefox yet.',
    license: ['MIT', 'main'],
    issue: 7,
    ask: 'Play the first mission in Firefox',
    detail: 'You need a computer with Firefox. “Everything worked” is a useful answer too.',
    noCode: true,
  },
  {
    repo: 'wovjip/snowball-rave',
    maker: 'wovjip',
    title: 'Snowball Rave',
    topic: 'Music',
    tagline: 'Snowmen that dance to techno',
    summary: 'The snowmen in Snowball Rave hop on the kick drum. There are four kinds of techno so far.',
    license: ['MIT', 'main'],
    issue: 5,
    ask: 'Write a new beat for dancing snowmen',
    detail:
      'Add another kind of techno, and keep the kick steady because the snowmen hop on it. You need some JavaScript and a sense of rhythm.',
  },
  {
    repo: 'krishpachimattal-art/scam-check',
    maker: 'krishpachimattal-art',
    title: 'Scam Check',
    topic: 'Tools',
    tagline: 'Help with spotting scams in texts and links',
    summary:
      'Scam Check helps people spot scams in texts and links. Its list of places to report them only covers the US and UK.',
    license: ['MIT', 'main'],
    issue: 2,
    ask: 'Add where to report a scam in your country',
    detail: 'Allow ten minutes to find the official government or police site. You can add it on the GitHub website.',
    noCode: true,
  },
  {
    repo: 'locke-explorations/lamplit',
    maker: 'locke-explorations',
    title: 'Lamplit',
    topic: 'Art',
    site: 'https://locke-explorations.github.io/lamplit/',
    tagline: 'Glowing scenes for the Game Boy Color',
    summary:
      'Lamplit makes glowing scenes for the Game Boy Color. The maker doesn’t know of anyone who has tried one on a console made by Nintendo.',
    license: ['GPL-3.0-only', '5681efc331e9d80001a81dafc3a129b7c637f2b5'],
    issue: 2,
    ask: 'Run a new cartridge on an old Game Boy Color',
    detail:
      'You need a Game Boy Color and a rewritable cartridge. Writing to it replaces the game on it and may erase its save.',
    noCode: true,
  },
  {
    repo: 'mugar123/papertok',
    maker: 'mugar123',
    title: 'PaperTok',
    topic: 'Science',
    site: 'https://papertok.app',
    tagline: 'A feed for discovering new research',
    summary: 'PaperTok is a feed for discovering new research from arXiv, OpenAlex, PubMed and other sources.',
    license: ['MIT', 'f16583436f0db766fdb49f53ae78ca5eb144d543'],
    issue: 4,
    ask: 'Make search work without a mouse',
    detail: 'You need React and an eye for accessibility.',
  },
  {
    repo: 'benskin-games/benskin',
    maker: 'stephane-segning',
    title: 'Benskin',
    topic: 'Games',
    site: 'https://benskin-games.github.io/benskin/',
    tagline: 'A moto-taxi comedy set in Central Africa',
    summary: 'Benskin is a moto-taxi comedy set in Central Africa. You install it on a Windows or Linux computer. For now, the game is guessing how big the bumps are.',
    license: ['Apache-2.0', '208240abf2888463e140e1a00d296515f4d24bdd', 'LICENSE-APACHE'],
    issue: 186,
    ask: 'Measure a real speed bump or pothole',
    detail:
      'You need a tape measure and a quiet street in Central Africa, with someone watching the traffic. A photo from the roadside helps too.',
    noCode: true,
  },
  {
    repo: 'teodstr/garage',
    maker: 'teodstr',
    title: 'garage',
    topic: 'Tools',
    tagline: 'Skills for AI agents that help start a company',
    summary: 'garage gives AI agents the skills to help start a company. It needs an icon.',
    license: ['MIT', '480159a0c2ea0d18f2e614d14c6c8520607e8d42'],
    issue: 18,
    ask: 'Design an icon for garage',
    detail:
      'It needs a simple picture that still reads when it’s tiny. Use any drawing tool that exports a PNG.',
  },
  {
    repo: 'chaitanya580/chessmate',
    maker: 'chaitanya580',
    title: 'ChessMate',
    topic: 'Learning',
    site: 'https://chessmate-gold.vercel.app',
    tagline: 'A chess coach that explains every move in plain English',
    summary: 'ChessMate explains every move to beginners in plain English. It never mentions a passed pawn during a game.',
    license: ['GPL-3.0-only', '9be9b3e178c1a43fe9aac1a5744f269361d90f39'],
    issue: 3,
    ask: 'Teach a chess coach to spot a passed pawn',
    detail: 'You need TypeScript and basic chess. Comment on the request before you start.',
  },
  {
    repo: 'yj-yu/koreaworld-rpg',
    maker: 'yj-yu',
    title: 'Korea World',
    topic: 'Games',
    site: 'https://yj-yu.github.io/koreaworld-rpg/',
    tagline: 'An open-world Korean game you can play in a browser',
    summary:
      'Korea World is an open-world game you can play in a browser. Some of its menus are awkward or still in Korean.',
    license: ['AGPL-3.0-only', 'e0af9edd5bbb6bfc7ac964ec71f4c3d7990f54aa'],
    issue: 66,
    ask: 'Fix the clumsy English in a Korean game',
    detail:
      'You need good English and a small edit to one text file.',
  },
  {
    repo: 'Nokoff/Not-Starcraft-3',
    maker: 'Nokoff',
    title: 'Not Starcraft 3',
    topic: 'Games',
    tagline: 'An original strategy game that needs a soundtrack',
    summary:
      'Not Starcraft 3 is an original strategy game. It needs a menu track and something to play during a match.',
    license: ['GPL-3.0-only', 'bfae718f86d72883089a85c147cf717701ecc265'],
    issue: 12,
    ask: 'Compose music for a space battle',
    detail:
      'Use music you made, or music that’s free to reuse. Agree on the mood with the maker first.',
  },
  {
    repo: 'LaplacianAI/manimvox',
    maker: 'Shrijeeth',
    title: 'ManimVox',
    topic: 'Film',
    site: 'https://laplacianai.github.io/manimvox/',
    tagline: 'A tool for making narrated explainer videos',
    summary: 'ManimVox makes narrated explainer videos. It needs a way to save one frame as a picture.',
    license: ['MIT', '93b401bb0690caef6c016816058fb468ec413058'],
    issue: 22,
    ask: 'Save a cover image from a video',
    detail: 'You need Python. It’s one small command.',
  },
]

export function helpRequests(): Project[] {
  return requests.map(({ repo, site, license, issue, ask, detail, noCode, ...project }, index) => {
    const id = repo.split('/')[1].toLowerCase()
    const repository = 'https://github.com/' + repo
    const [name, revision, file = 'LICENSE'] = license
    const listed = checked - index
    const sources: Source[] = [
      { id: id + '-repo', role: 'Repository', label: repo, url: repository, added: listed },
    ]
    if (site)
      sources.push({ id: id + '-site', role: 'Project site', label: new URL(site).hostname, url: site, added: listed })
    sources.push({
      id: id + '-guide',
      role: 'Contribution guide',
      label: ask,
      detail,
      url: repository + '/issues/' + issue,
      added: listed,
      ...(noCode && { noCode }),
    })
    return {
      ...project,
      id,
      listed,
      sources,
      url: site || repository,
      image: String(100 + index),
      finder: 'CommonJam',
      license: {
        name,
        scope: 'Project code. Third-party material has its own terms.',
        url: repository + '/blob/' + revision + '/' + file,
        checked,
      },
      verb: site ? 'Visit' : 'View code',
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
