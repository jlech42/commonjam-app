// Read-only discovery for editors. Project URLs are data, never network targets.
import { readFile, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { findMatches, normalizeUrl, sameUrl } from '../lib/url.ts'

const hn = 'https://hacker-news.firebaseio.com/v0'
const github = 'https://api.github.com/search/repositories'
const openSource = /\b(?:open[- ]source|MIT licen[cs]e|AGPL|GPL|Apache-2\.0)\b|(?:github|gitlab)\.com\/|codeberg\.org\//i
const helpWanted = /\b(?:help wanted|good first issue|contributions? welcome|contributors? wanted|contributing\.md)\b/i
const creative = /\b(?:simulation|interactive|visuali[sz]ation|music|instrument|game|puzzle|art|map|webgl|three\.js|animation|museum|synth|drawing|editor|atlas|playground)\b/i

function clean(value, max = 450) {
  return typeof value === 'string'
    ? value.replace(/<[^>]*>/g, ' ').replace(/[\s\p{Cc}\p{Cf}]+/gu, ' ').trim().slice(0, max)
    : ''
}

// Treat public links as leads. Reviewers confirm authorship and license scope.
export function fromHN(item) {
  if (!Number.isSafeInteger(item?.id) || item.deleted || item.dead || item.type !== 'story') return
  const title = clean(item.title, 160).replace(/^Show HN:\s*/i, '')
  const note = clean(item.text, 3000)
  const match = openSource.exec(note) || helpWanted.exec(note)
  if (!match && !openSource.test(title + ' ' + item.url) && !helpWanted.test(title)) return
  const evidence = 'https://news.ycombinator.com/item?id=' + item.id
  return {
    origin: 'Show HN', title, credit: clean(item.by, 80), url: normalizeUrl(item.url) || evidence,
    evidence, note: note.slice(Math.max(0, (match?.index || 0) - 150)),
  }
}

export function fromGitHub(repo) {
  if (!repo || repo.fork || repo.private || repo.archived || repo.disabled) return
  const evidence = normalizeUrl(repo.html_url)
  if (!evidence || new URL(evidence).hostname !== 'github.com') return
  return {
    origin: 'GitHub', title: clean(repo.name, 160), credit: clean(repo.owner?.login, 80),
    url: normalizeUrl(repo.homepage) || evidence, evidence, note: clean(repo.description),
  }
}

// One URL per line or a tab-separated record. Never infer a maker from a host.
export function parseList(value) {
  const rows = []
  for (const [index, line] of value.split(/\r?\n/).entries()) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue
    const [link, source, title, credit, note, ...extra] = line.split('\t')
    const url = normalizeUrl(link)
    const evidence = source?.trim() ? normalizeUrl(source) : ''
    if (!url || (source?.trim() && !evidence) || extra.length)
      throw new Error('Invalid URL or extra column on input line ' + (index + 1))
    rows.push({ origin: 'Editor', url, evidence, title: clean(title, 160), credit: clean(credit, 80), note: clean(note) })
  }
  return rows
}

async function json(fetcher, url) {
  const response = await fetcher(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
    headers: { 'User-Agent': 'CommonJam-Editorial', Accept: 'application/json' },
  })
  if (!response.ok) throw new Error(url.hostname + ' HTTP ' + response.status)
  return response.json()
}

export async function discover({ hackerNews, gitHub, limit }, fetcher = fetch) {
  const results = [], warnings = []
  async function collect(label, task) {
    try {
      await task()
    } catch (error) {
      warnings.push(label + ' — ' + (error.cause?.code || error.message))
    }
  }
  if (gitHub) {
    for (const phrase of ['topic:good-first-issue', 'topic:creative-coding']) {
      await collect(phrase, async () => {
        const url = new URL(github)
        url.search = new URLSearchParams({
          q: phrase + ' fork:false archived:false is:public',
          sort: 'updated', per_page: String(limit),
        })
        const data = await json(fetcher, url)
        if (data.incomplete_results) warnings.push('GitHub returned incomplete results for ' + phrase)
        results.push(...data.items.map(fromGitHub).filter(Boolean))
      })
    }
  }
  if (hackerNews) {
    await collect('Show HN', async () => {
      const ids = await json(fetcher, new URL(hn + '/showstories.json'))
      const items = ids.filter((id) => Number.isSafeInteger(id) && id > 0).slice(0, limit)
      for (let i = 0; i < items.length; i += 4) {
        await Promise.all(items.slice(i, i + 4).map((id) => collect('Show HN ' + id, async () => {
          const item = fromHN(await json(fetcher, new URL(hn + '/item/' + id + '.json')))
          if (item) results.push(item)
        })))
      }
    })
  }
  return { results, warnings }
}

export async function catalogue() {
  const { outputFiles } = await build({
    entryPoints: ['lib/editorial.ts'], bundle: true, platform: 'node', format: 'esm', write: false,
  })
  const { editorialState } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
  return editorialState().projects.filter((p) => !p.demo)
}

function signals(row) {
  const body = row.title + ' ' + row.note
  const reasons = []
  if (openSource.test([body, row.url, row.evidence].join(' '))) reasons.push('Open source lead')
  if (helpWanted.test(body)) reasons.push('Contribution request')
  if (row.evidence && !sameUrl(row.url, row.evidence)) reasons.push('Separate destination')
  if (creative.test(body)) reasons.push('Interactive or creative')
  return reasons
}

export function rank(rows, projects) {
  const ordered = rows.map((row) => {
    const reasons = signals(row)
    const score = reasons.length + (reasons.includes('Contribution request') ? 2 : 0)
    return { ...row, note: clean(row.note), reasons, score }
  }).sort((a, b) => b.score - a.score || a.url.localeCompare(b.url) || a.evidence.localeCompare(b.evidence))
  const queue = [], listed = []
  for (const row of ordered) {
    const matches = findMatches(projects, row.url, row.title, row.credit)
    if (row.evidence && !sameUrl(row.evidence, row.url)) matches.push(...findMatches(projects, row.evidence))
    const known = matches.find((m) => m.exact)
    if (known) {
      listed.push({ ...row, project: known.project.id })
      continue
    }
    const links = [row.url, row.evidence].filter(Boolean)
    const duplicate = queue.find((other) => [other.url, ...other.sources].some((url) => links.some((l) => sameUrl(l, url))))
    if (duplicate) {
      for (const link of links) {
        if (![duplicate.url, ...duplicate.sources].some((url) => sameUrl(url, link))) duplicate.sources.push(link)
      }
      continue
    }
    const related = [...new Set(matches.map((m) => m.reason + ' — ' + m.project.title))].slice(0, 3)
    queue.push({ ...row, sources: row.evidence ? [row.evidence] : [], related })
  }
  return { queue, listed }
}

function cell(value) {
  const s = String(value)
  const safe = /^[\s\p{Cf}]*[=+@-]/u.test(s) ? "'" + s : s
  return '"' + safe.replaceAll('"', '""') + '"'
}

export function toCSV({ queue, listed }) {
  const rows = [['Status', 'Project', 'Credit to verify', 'Destination', 'Source', 'Other links',
    'Evidence to verify', 'Discovered via', 'Review signals', 'Possible matches', 'Notes']]
  for (const row of [...queue, ...listed]) {
    rows.push([
      row.project ? 'Check existing listing' : 'To review', row.title, row.credit, row.url, row.evidence,
      (row.sources || []).filter((s) => s !== row.evidence).join(' '), row.note, row.origin,
      row.reasons.join(' / '), row.project ? 'https://commonjam.com/project/' + row.project : row.related.join(' / '), '',
    ])
  }
  return '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
}

async function main() {
  const { values } = parseArgs({ options: {
    hn: { type: 'boolean' }, github: { type: 'boolean' }, input: { type: 'string' },
    limit: { type: 'string', default: '24' }, out: { type: 'string' }, catalogue: { type: 'string' },
  } })
  const limit = Number(values.limit)
  if (!(values.input || values.hn || values.github) || !Number.isInteger(limit) || limit < 1 || limit > 100)
    throw new Error('Use --input leads.tsv, --hn and/or --github [--limit 1..100] [--catalogue public.json] [--out queue.csv]')
  const manual = values.input ? parseList(await readFile(values.input, 'utf8')) : []
  const projects = values.catalogue
    ? JSON.parse(await readFile(values.catalogue, 'utf8')).projects.filter((p) => !p.demo)
    : await catalogue()
  const { results, warnings } = await discover({ hackerNews: values.hn, gitHub: values.github, limit })
  for (const warning of warnings) console.error(warning)
  if (warnings.length) process.exitCode = 2
  if (warnings.length && !results.length && !manual.length) return
  const report = rank([...manual, ...results], projects)
  const csv = toCSV(report)
  if (values.out) await writeFile(values.out, csv, { flag: 'wx' })
  else process.stdout.write(csv)
  console.error(report.queue.length + ' to review, ' + report.listed.length + ' existing links to check.')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
