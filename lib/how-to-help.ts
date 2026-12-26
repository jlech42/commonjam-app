import { activeInvite, sourceRepository, type Project } from './jam'
import { waysToHelp, type Opportunity } from './agent-prompt'

// Who wants the job. A request was posted by the maker, a guide is a job the
// project's own guide or form describes, and an idea is only CommonJam's.
export type Origin = 'request' | 'guide' | 'issue' | 'idea'
export type Step = string | { text: string; link: [label: string, url: string] }
// Each job ends in one button: copy a prompt for a coding agent, copy a
// starter reply and open the request, or open the page where the work happens.
export type Finish =
  | { kind: 'agent' }
  | { kind: 'reply'; text: string; label?: string; url?: string }
  | { kind: 'open'; label: string; url?: string }
type Plan = { origin: Origin; needs: string[]; steps: Step[]; finish: Finish }
export type Job = Opportunity & Plan

const account = 'A free GitHub account'
const agent: Finish = { kind: 'agent' }

// Written by hand from each request or guide, checked on Dec 26, 2026. Keyed by
// the link, so a job whose link changes falls back to the general steps.
export const recipeVersion = 1
const plans: Record<string, Plan> = {
  'https://github.com/anatomik5/chip-studio/issues/3': {
    origin: 'request',
    needs: ['A keyboard and a browser', account],
    steps: [
      { text: 'Put the mouse aside and start the first lab.', link: ['Open Chip Studio', 'https://anatomik5.github.io/chip-studio/app/?lang=en'] },
      'Use Tab, Enter and Space to try both switches, change language and run the CPU.',
      'Note where focus moved, which keys you pressed and any step you could not finish.',
    ],
    finish: { kind: 'reply', text: 'Browser and OS: \nKeys and focus order: \nExpected: \nObserved: ' },
  },
  'https://github.com/hearthewild/farm-stories/issues/5': {
    origin: 'request',
    needs: ['A local agricultural reference', account],
    steps: [
      { text: 'Choose a crop you know in the growing guide.', link: ['Open Farm Stories', 'https://hearthewild.github.io/farm-stories/'] },
      'Check one soil or climate range against a public agricultural reference.',
      'Include the units, region and source. Leave out private farm details.',
    ],
    finish: { kind: 'reply', text: 'Crop and region: \nCurrent value: \nProposed value and units: \nPublic reference: ' },
  },
  'https://github.com/baipix/baipix/issues/88': {
    origin: 'request',
    needs: ['A local Baipix checkout', account],
    steps: [
      'Check issue 88 and open pull requests for work in progress.',
      'Trace the icon export flow and let an artist choose multiple sizes for one ZIP.',
      'Export a sample icon and check the pixel dimensions of each file.',
    ],
    finish: agent,
  },
  'https://github.com/joaquincuevas/openuhi/blob/main/readme.md#add-your-city-in-5-minutes': {
    origin: 'guide',
    needs: ['Local knowledge of a city', account],
    steps: [
      'Check the existing city list and open pull requests for your city.',
      'Follow the example YAML file to specify the boundary, coordinate system and local summer.',
      'Validate the file using the project instructions and propose the change in a pull request.',
    ],
    finish: agent,
  },
  'https://github.com/achedon12/guestroll/issues/106': {
    origin: 'request',
    needs: ['Fluency in Dutch', account],
    steps: [
      'Check issue 106 and confirm nobody has claimed the translation.',
      'Compare the Dutch guest pages and emails. Check for clipped text at 360 pixels wide.',
      'Correct inconsistent wording and run the translation test before sharing the change.',
    ],
    finish: agent,
  },
  'https://github.com/canbmaj7/openstand/blob/main/readme.md#contributing': {
    origin: 'guide',
    needs: ['Headphones or speakers', account],
    steps: [
      { text: 'Choose a tune, style and tempo.', link: ['Play OpenStand', 'https://openstand-eta.vercel.app/'] },
      'Listen for a bar where the rhythm section sounds stiff. Replay it to check.',
      'Name the instrument and bar in the sound form. Describe how a player would phrase it.',
    ],
    finish: { kind: 'open', label: 'Open sound feedback', url: 'https://github.com/canbmaj7/openstand/issues/new?template=sound.yml' },
  },
  'https://github.com/speakstill/speakstill/issues/3': {
    origin: 'request',
    needs: ['An iPhone or iPad', account],
    steps: [
      {
        text: 'Open the app in Safari and add it to your Home Screen.',
        link: ['Open SpeakStill', 'https://speakstill.vercel.app/'],
      },
      'Type a few words and tap Speak. Try a ready-made phrase and the Call button, then turn on airplane mode and open the app again.',
      'Tell the maker what happened, even if everything worked. Leave out health information.',
    ],
    finish: {
      kind: 'reply',
      text: 'I tried SpeakStill on a real device.\n\nDevice and iOS version: \nSpeak: \nReady-made phrase: \nCall (does it keep ringing, and does it ring in silent mode?): \nOpening it in airplane mode: \nAnything else: ',
    },
  },
  'https://github.com/ruhrabin/neon-protocol/issues/7': {
    origin: 'request',
    needs: ['A computer with Firefox', account],
    steps: [
      {
        text: 'Open the game in Firefox and play the first mission.',
        link: ['Open Neon Protocol', 'https://neon.ruhrbin.site'],
      },
      'On the title screen, open System check and choose Copy report.',
      'Tell the maker what worked and what looked wrong, and paste the report.',
    ],
    finish: {
      kind: 'reply',
      text: 'I played the first mission in Firefox.\n\nFirefox version: \nWhat worked: \nWhat looked wrong: \n\nSystem check report:\n',
    },
  },
  'https://github.com/wovjip/snowball-rave/issues/5': {
    origin: 'request',
    needs: ['Some JavaScript', 'A sense of rhythm', account],
    steps: [
      'Pick a style. The maker suggests electro, drum & bass, dub techno or 8-bit chiptune.',
      'Copy one block in the STYLES object, then change its tempo, drums and bass. Keep the kick steady, because the snowmen hop on it.',
      'Listen to it with the snowmen, then send it as a pull request.',
    ],
    finish: agent,
  },
  'https://github.com/krishpachimattal-art/scam-check/issues/2': {
    origin: 'request',
    needs: ['About ten minutes', account],
    steps: [
      'Find the official place to report fraud or cybercrime in your country. Use a government or police site.',
      'Open the list, choose the pencil to edit it and add one line under “Where to report”, in the same style as the others.',
      'Send the change as a pull request and include the official link. GitHub walks you through it in the browser.',
    ],
    finish: {
      kind: 'open',
      label: 'Open the list on GitHub',
      url: 'https://github.com/krishpachimattal-art/scam-check/blob/HEAD/skills/scam-check/references/already-happened.md',
    },
  },
  'https://github.com/locke-explorations/lamplit/issues/2': {
    origin: 'request',
    needs: ['A Game Boy Color', 'A rewritable cartridge', account],
    steps: [
      {
        text: 'Download the cartridge files. Start with lanterns-by-a-pond.gbc.',
        link: [
          'Get the files (8 MB)',
          'https://github.com/locke-explorations/lamplit/blob/main/scenes/lamplit-cartridges.zip',
        ],
      },
      'Write one to your cartridge. This replaces the game on it and may erase its save.',
      'Play it, take a photo and tell the maker what you saw, even if it didn’t work.',
    ],
    finish: {
      kind: 'reply',
      text: 'I ran a Lamplit cartridge.\n\nConsole: \nCartridge: \nFile: \nWhat I saw: \n\nPhoto:\n',
    },
  },
  'https://github.com/mugar123/papertok/issues/4': {
    origin: 'request',
    needs: ['React', 'An eye for accessibility', account],
    steps: [
      'Go through search with only the keyboard, then with a screen reader. Try it in Spanish and English.',
      'Fix one barrier, such as focus you can’t see or results that aren’t announced.',
      'Add a focused test and send the change as a pull request.',
    ],
    finish: agent,
  },
  'https://github.com/benskin-games/benskin/issues/186': {
    origin: 'request',
    needs: ['A quiet street in Central Africa', 'A tape measure', 'Someone to watch the traffic', account],
    steps: [
      'Find a speed bump or pothole on a quiet street. If measuring isn’t safe, take a photo from the roadside with a shoe or bottle beside it.',
      'Measure its length, width, and height or depth. Note what it looks like and how riders pass it.',
      'Send the maker your measurements. Keep faces and number plates out of photos.',
    ],
    finish: {
      kind: 'reply',
      text: 'I measured one.\n\nBump or pothole, and what kind: \nLength along the road: \nWidth: \nHeight or depth: \nWhat it looks like: \nKind of street: \nHow riders pass it: ',
    },
  },
  'https://github.com/teodstr/garage/issues/18': {
    origin: 'request',
    needs: ['A drawing tool that exports PNG', account],
    steps: [
      'Tell the maker you’d like to propose an icon. Several people can, and the maker picks one.',
      'Draw a simple square icon that suits the name and still reads at 32 pixels. It has to be your own work, shared under the MIT license.',
      'Export a square PNG between 512 and 2048 pixels wide and under 2 MB. Add it as .claude-plugin/icon.png in a pull request that shows the icon.',
    ],
    finish: { kind: 'reply', text: 'I’d like to propose an icon for garage. My idea: ' },
  },
  'https://github.com/chaitanya580/chessmate/issues/3': {
    origin: 'request',
    needs: ['TypeScript', 'Basic chess', account],
    steps: [
      'Comment on the request to say you’re starting.',
      'Let the coach use the passed pawn check from the lessons. It should speak up only when a move creates a new passed pawn.',
      'Add one short explanation and tests, then send a pull request once the project’s checks pass.',
    ],
    finish: agent,
  },
  'https://github.com/yj-yu/koreaworld-rpg/issues/66': {
    origin: 'request',
    needs: ['Good English', 'Comfort editing a text file', account],
    steps: [
      {
        text: 'Play for a few minutes and note menus that are awkward or still in Korean. Signs, place names and dialogue stay Korean on purpose.',
        link: ['Open the English version', 'https://yj-yu.github.io/koreaworld-rpg/?lang=en'],
      },
      'Fix those lines in public/i18n/en.json. Keep placeholders such as {0}.',
      'Run the project’s check, then send a pull request with before and after screenshots.',
    ],
    finish: agent,
  },
  'https://github.com/nokoff/not-starcraft-3/issues/12': {
    origin: 'request',
    needs: ['Music you made, or music that’s free to reuse', account],
    steps: [
      'Agree on the mood with the maker before you compose. The game needs a menu track and one or two for during a match.',
      'Make the track. Music by someone else has to be CC0 or CC-BY.',
      'Share it on the request.',
    ],
    finish: {
      kind: 'reply',
      text: 'I’d like to make music for the game.\n\nMenu track or in-game track: \nThe mood I have in mind: \nSomething I’ve made before: \n\nDoes that fit what you want?',
    },
  },
  'https://github.com/laplacianai/manimvox/issues/22': {
    origin: 'request',
    needs: ['Python', account],
    steps: [
      'Start from the sheets command in src/manimvox/cli.py.',
      'Add a poster command that saves one frame of a finished video as a JPG. Use the middle of the video unless a time is given.',
      'Show a one-line error for a time past the end, add tests and send a pull request.',
    ],
    finish: agent,
  },

  'https://github.com/earthciv/earthciv/issues/new?template=add-your-map.yml': {
    origin: 'guide',
    needs: ['A map you made, or a fix for one', account],
    steps: [
      { text: 'Check whether your country is already in the atlas.', link: ['Open EarthCiv', 'https://earthciv.org/'] },
      'Get a public link to your map, and credit whoever made it.',
      'Fill in the project’s map form.',
    ],
    finish: { kind: 'open', label: 'Open the map form' },
  },
  'https://github.com/william-wei-zhu/opencities/blob/main/contributing.md#good-first-contributions': {
    origin: 'idea',
    needs: ['A building you know', 'A coding agent, or some JavaScript', account],
    steps: [
      { text: 'Find a building you know on the map.', link: ['Open OpenCities', 'https://opencities.dev/'] },
      'Compare its roof or height with a public source.',
      'Send one correction as a pull request, with a link to your source.',
    ],
    finish: agent,
  },
  'https://github.com/burhanazeem/open-cambridge/blob/main/contributing.md#share-a-correction-or-photo': {
    origin: 'guide',
    needs: ['A Cambridge street corner you know', account],
    steps: [
      {
        text: 'Find the building on the map and pick one detail that looks wrong or is missing.',
        link: ['Open the map', 'https://burhanazeem.github.io/open-cambridge/'],
      },
      'Get a dated photo you took or a public record. Leave out faces, number plates and private spaces.',
      'Report the address, what you found and anything you’re unsure about.',
    ],
    finish: {
      kind: 'reply',
      label: 'Copy report and open GitHub',
      url: 'https://github.com/burhanazeem/open-cambridge/issues/new/choose',
      text: 'Address: \nWhat the map shows: \nWhat I found: \nDate of the photo or record: \nSource: \nWhat I’m unsure about: ',
    },
  },
  'https://github.com/lefttosolve2/open-math-agents/blob/main/contributing.md#code': {
    origin: 'idea',
    needs: ['Some web development', account],
    steps: [
      {
        text: 'Search for a problem and open it using only your keyboard.',
        link: ['Open Left to Solve', 'https://lefttosolve.com/'],
      },
      'Note where you get stuck or lose track of the focus.',
      'Fix one of those spots and send a pull request.',
    ],
    finish: agent,
  },
  'https://github.com/jlech42/builtbyhumans/blob/main/contributing.md#without-writing-code': {
    origin: 'guide',
    needs: ['Curiosity about old photos and records', account],
    steps: [
      { text: 'Choose a construction scene.', link: ['Open Built by Humans', 'https://builtbyhumans.world/'] },
      'Find an archive record that helps date one detail in it.',
      'Share the catalog link, its creator and date, and what the record shows.',
    ],
    finish: {
      kind: 'reply',
      label: 'Copy note and open GitHub',
      text: 'Scene and date: \nDetail I checked: \nCatalog link: \nCreator and date of the record: \nWhat the record shows: \nWhat I’m unsure about: ',
    },
  },
  'https://github.com/oneplus7profan-jpg/tokyo-subway-simulator/blob/main/docs/adding-a-city.md': {
    origin: 'guide',
    needs: ['A subway line you know well', 'Public sources for it', account],
    steps: [
      'Pick two stations in a row on one line.',
      'For both directions, write down the platforms, the side the doors open, the coordinates and the distance. Mark anything you estimated.',
      'Propose it to the project with links to your sources.',
    ],
    finish: agent,
  },
  'https://github.com/eiselxxx/school-remembers/blob/main/contributing.md': {
    origin: 'guide',
    needs: ['A computer with a keyboard', account],
    steps: [
      {
        text: 'Search the archive using only your keyboard. The site is in Russian.',
        link: ['Open the archive', 'https://school-remembers-david.pages.dev/'],
      },
      'Reset the search and see where the focus lands.',
      'Report what you pressed, what you expected and what happened. English and Russian are both welcome.',
    ],
    finish: {
      kind: 'reply',
      label: 'Copy report and open GitHub',
      url: 'https://github.com/EISELXxX/school-remembers/issues/new/choose',
      text: 'Browser and computer: \nWhat I pressed: \nWhat I expected: \nWhat happened: \nWhere the focus went after resetting the search: ',
    },
  },
  'https://github.com/radwahamada1/nile-street/issues': {
    origin: 'idea',
    needs: ['An idea for a neighbor', account],
    steps: [
      { text: 'Visit the street and meet the people on it.', link: ['Open the street', 'https://radwahamada1.github.io/nile-street/'] },
      'Think of someone who belongs there, one thing they do and one line they say.',
      'Suggest them to the maker.',
    ],
    finish: {
      kind: 'reply',
      label: 'Copy idea and open GitHub',
      url: 'https://github.com/radwahamada1/nile-street/issues/new/choose',
      text: 'An idea for the street\n\nWho they are: \nWhat they do: \nSomething they say: ',
    },
  },
  'https://github.com/levisek/family-chronicle/issues': {
    origin: 'idea',
    needs: ['A phone', account],
    steps: [
      {
        text: 'Open the sample family on your phone and find the map.',
        link: ['Open the sample', 'https://levisek.github.io/family-chronicle/'],
      },
      'Move, zoom and tap around. Notice anything that feels awkward.',
      'Report it with your phone and browser. Leave out your own family’s details.',
    ],
    finish: {
      kind: 'reply',
      label: 'Copy report and open GitHub',
      url: 'https://github.com/Levisek/family-chronicle/issues/new/choose',
      text: 'Phone and browser: \nWhat I tried on the map: \nWhat I expected: \nWhat happened: ',
    },
  },
  'https://github.com/ps23102004/water-vs-concrete/blob/main/readme.md#contributing': {
    origin: 'idea',
    needs: ['A published experiment', account],
    steps: [
      {
        text: 'Run the drop test and pick one assumption in the model.',
        link: ['Open the experiment', 'https://ps23102004.github.io/water-vs-concrete/'],
      },
      'Find a published measurement that supports or challenges it.',
      'Share the source, the numbers with their units, and how the experiment differs.',
    ],
    finish: {
      kind: 'reply',
      label: 'Copy note and open GitHub',
      text: 'Assumption in the model: \nPublished source: \nMeasured value and units: \nHow that experiment differs: ',
    },
  },
  'https://github.com/felixpy/tailfin/blob/main/contributing.md': {
    origin: 'guide',
    needs: ['A computer that can run Tailfin', account],
    steps: [
      { text: 'Download Tailfin and fly until you find a view worth sharing.', link: ['Get Tailfin', 'https://tailfin.felixpy.com/'] },
      'Choose Esc, then Flyby, then Share to copy the flight code.',
      'Fill in the project’s flyby form with the code and how to frame the shot.',
    ],
    finish: {
      kind: 'open',
      label: 'Open the flyby form',
      url: 'https://github.com/felixpy/tailfin/issues/new?template=flyby.yml',
    },
  },
}

if (sourceRepository)
  plans[(sourceRepository + '/blob/main/CONTRIBUTING.md#try-it-on-a-phone').toLowerCase()] = {
    origin: 'guide',
    needs: ['A phone', account],
    steps: [
      { text: 'Open CommonJam on your phone and choose No code.', link: ['Open CommonJam', 'https://commonjam.com/'] },
      'Choose Contribute on one project, read what it asks for and go back.',
      'Tell us where you got stuck and whether you kept your place.',
    ],
    finish: {
      kind: 'reply',
      label: 'Copy report and open GitHub',
      url: sourceRepository + '/issues/1',
      text: 'Phone and browser: \nProject I opened: \nWhat I expected: \nWhat happened: \nDid you keep your place? ',
    },
  }

const issueUrl = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+$/

function general(item: Opportunity): Plan {
  const request = !!item.url && issueUrl.test(item.url)
  if (item.noCode) return {
    origin: request ? 'issue' : 'guide',
    needs: [account],
    steps: [
      'Read the original instructions and check for earlier replies.',
      item.detail || 'Try the activity and record what you observe.',
      'Share only what you verified. Leave out private information.',
    ],
    finish: request
      ? { kind: 'reply', text: 'What I checked: \nSteps or public reference: \nWhat I found: \nSuggested change: ' }
      : { kind: 'open', label: 'Open the guide' },
  }
  return {
    origin: request ? 'issue' : 'guide',
    needs: [account],
    steps: [
      request
        ? 'Read the request and its comments. Check that nobody has taken it.'
        : 'Read the project’s guide to see how it takes contributions.',
      'Tell the maker what you’d like to do.',
      'Do the work and share it where the maker asks.',
    ],
    finish: agent,
  }
}

export function jobs(p: Project): Job[] {
  return waysToHelp(p)
    .filter((item) => !item.suggested)
    .map((item, i) => {
      // Only the first job has its own steps. A guide someone else added may ask for something different.
      const plan = !i && !item.by && item.url ? plans[item.url.toLowerCase()] : undefined
      return { ...item, ...(plan || general(item)) }
    })
}

// Makers' own requests come first, then jobs from a guide, then our ideas.
export function rank(p: Project, now: number) {
  if (activeInvite(p, now)) return 3
  const job = jobs(p)[0]
  return job ? { request: 3, issue: 2, guide: 2, idea: 1 }[job.origin] : 0
}
