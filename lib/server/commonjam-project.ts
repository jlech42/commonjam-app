import { sourceRepository, type Project } from '../jam'

// A regular listing. Use the same license, moderation and ranking rules as any
// other maker. Link to a standing guide so an individual issue can close.
export function commonJamProject(): Project {
  const listed = Date.parse('2026-12-26T17:45:00Z')
  return {
    id: 'commonjam',
    title: 'CommonJam',
    maker: 'jlech42',
    finder: 'CommonJam',
    topic: 'Tools',
    verb: 'View code',
    url: sourceRepository,
    tagline: 'Find an open source project you can help with',
    summary: 'CommonJam is the directory you’re browsing. Help someone find their first contribution by trying the site on a phone, checking a maker’s credit or improving the code.',
    image: '112',
    listed,
    sources: [
      { id: 'commonjam-repo', role: 'Repository', url: sourceRepository, label: sourceRepository.slice('https://github.com/'.length), added: listed },
      {
        id: 'commonjam-guide',
        role: 'Contribution guide',
        url: sourceRepository + '/blob/main/CONTRIBUTING.md#try-it-on-a-phone',
        label: 'Find a task on your phone',
        detail: 'Choose No code, then Contribute on a project. Read its instructions and go back. Tell us where you got stuck or whether you kept your place.',
        noCode: true,
        added: listed,
      },
    ],
    license: {
      name: 'AGPL-3.0-only',
      url: sourceRepository + '/blob/dac9b87faba2ae434a7ca6263c4016b589a0b171/LICENSE',
      scope: 'CommonJam application code. See the repository for branding, artwork, fonts and catalog terms.',
      checked: listed,
    },
    tools: ['Codex', 'Claude Code'],
    ai: 'Justin Lechner built CommonJam with help from Codex and Claude Code. People review the project credits, licenses and requests for help.',
    votes: 0, votesDay: 0, votesWeek: 0, updates: [], invitations: [], comments: [],
  }
}
