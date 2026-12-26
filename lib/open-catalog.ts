import type { Project } from './jam'

// Bind each review to a specific listing, public destination and repository.
// The linked license is pinned to the revision inspected on the review date.
// See docs/launch-catalog.md for maker evidence and reasons for exclusions.
const checked = Date.parse('2026-12-24T12:00:00Z')

type ReviewedProject = {
  url: string
  repository: string
  demo?: string
  license: NonNullable<Project['license']>
  // Preserve background notes for search and source review.
  how: string
}

export const openCatalog: Record<string, ReviewedProject> = {
  'deep-field': {
    url: 'https://w00l23.github.io/deep-field/',
    repository: 'https://github.com/w00l23/deep-field',
    license: {
      name: 'MIT',
      url: 'https://github.com/w00l23/deep-field/blob/a2ab6bec85fcbb0dbd457a9094d29fa8ee2f2870/LICENSE',
      scope: 'Simulation code. Maps and star data have separate credits.',
      checked,
    },
    how: 'w00l23 paired with Claude to turn eight dots circling a sun into a model of our solar system.\nOne web page calculates where the planets and moons are today and draws them in your browser.',
  },
  'dichroic-glass': {
    url: 'https://austinjiangh.github.io/dichroic-glass/',
    repository: 'https://github.com/AustinJiangH/dichroic-glass',
    license: {
      name: 'MIT',
      url: 'https://github.com/AustinJiangH/dichroic-glass/blob/fec229aa1ec5c6cbaf6de3568e50abe1b6462c7e/LICENSE',
      scope: 'Glass simulation code',
      checked,
    },
    how: 'Austin Jiang used Claude Code to think through a glass installation in Three.js.\nMove the light or change the angle of a pane and the simulation redraws the colors that fall on the ground.',
  },
  opendraft: {
    url: 'https://koha1312.github.io/opendraft/?demo',
    repository: 'https://github.com/Koha1312/opendraft',
    license: {
      name: 'MIT',
      url: 'https://github.com/Koha1312/opendraft/blob/8facf16bccbfab5db1de58025f7d3c6d83c4a4ca/LICENSE',
      scope: 'Drafting tool code',
      checked,
    },
    how: 'Koha Nguyen built OpenDraft with Claude Code.\nThe command bar turns typed coordinates into shapes on a canvas.\nThose same coordinates go into a DXF file you can open in another drafting app.',
  },
  'pluck-lab': {
    url: 'https://pluck-lab.hintwise.org/',
    repository: 'https://github.com/pisan-labs/pluck-lab',
    license: {
      name: 'MIT',
      url: 'https://github.com/pisan-labs/pluck-lab/blob/e2a73e6e5c8653817f1966f3d72b13001d9db22e/LICENSE',
      scope: 'Synthesizer and visualization code',
      checked,
    },
    how: 'Yusuf Pisan built Pluck Lab with Claude.\nEach string starts as a tiny loop of noise.\nThe loop gets smoother on every pass, and slowing it down lets you see a guitar note take shape.',
  },
  'quest-ai': {
    url: 'https://quest-ai-smoky.vercel.app/',
    repository: 'https://github.com/DrewWasem/quest_ai',
    license: {
      name: 'MIT',
      url: 'https://github.com/DrewWasem/quest_ai/blob/16add5d034816ba6c242ee7da156a74eec6ad8cc/LICENSE',
      scope: 'Game code. Third-party art, sound and hosted AI services are separate.',
      checked,
    },
    how: 'Drew Wasem built Quest AI with Claude Code.\nClaude can turn a description into stage directions for a cast of 3D characters.\nThe game also keeps scenes ready to play if the AI takes too long.',
  },
  mpump: {
    url: 'https://mpump.live/',
    repository: 'https://github.com/gdamdam/mpump',
    license: {
      name: 'AGPL-3.0-only',
      url: 'https://github.com/gdamdam/mpump/blob/fd8aaef719b379b1490192b6cc43dd146ec4c94b/LICENSE',
      scope: 'Groovebox code',
      checked,
    },
    how: 'gdamdam designed the instruments and controls, then built them with Claude Code.\nThe link stores the pattern so a friend can open the same groove, change it and send it back.',
  },
  pianofun: {
    url: 'https://github.com/victorantos/PianoFun',
    repository: 'https://github.com/victorantos/PianoFun',
    demo: 'https://victorantos.github.io/PianoFun/',
    license: {
      name: 'GPL-3.0-only',
      url: 'https://github.com/victorantos/PianoFun/blob/428aed744cb55527b368fcb895e63712498868b4/LICENSE',
      scope: 'Piano game code. Music is outside this review.',
      checked,
    },
    how: 'Victor Antofica built the game with Claude Code and his daughter helped test it.\nFalling notes line up with the keys you play on a computer keyboard or a connected MIDI piano.',
  },
  'too-close': {
    url: 'https://spawnite.com/games/too-close/85618478',
    repository: 'https://github.com/spawnite/arcade/tree/main/too-close',
    license: {
      name: 'MIT-0',
      url: 'https://github.com/spawnite/arcade/blob/dc32f8ba5621e43d46c9faee055dcdb45c7821b8/too-close/LICENSE',
      scope: 'Game code in too-close only. The Spawnite engine is proprietary. Art and sounds have separate terms.',
      checked,
    },
    how: 'David Zarinski asked Claude Opus to make a storm chase.\nThe game draws the clouds and funnel together, then rewards drivers for staying near the tornado.\nSpawnite handles the multiplayer rooms.',
  },
}
