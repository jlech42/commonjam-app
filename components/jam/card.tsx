import { useEffect, useRef, useState } from 'react'
import { Download } from 'lucide-react'
import type { Project } from '@/lib/jam'
import { tile } from './artwork'

function picture(src: string) {
  const img = new Image()
  img.src = src.startsWith('/api/jam?cover=') ? src : '/art/' + src
  return img.decode().then(() => img)
}
// Match the two-panel link preview in the identity guide. Keep the original
// colors of the work, and don't present a concept illustration as a capture.
export async function paint(canvas: HTMLCanvasElement, p: Project, own: boolean) {
  const { file, size, cell } = tile(p.image)
  const [logo, visual] = await Promise.all([
    picture('signature-ink.svg'),
    picture(p.cover ? '/api/jam?cover=' + p.cover : p.image ? file : 'lookout-ink.svg'),
    document.fonts.load('800 90px "Bricolage Grotesque"'),
    document.fonts.load('700 30px "DM Sans"'),
    document.fonts.load('450 24px "DM Sans"'),
  ])
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error('Cannot open canvas')
  ctx.fillStyle = '#ff533d'
  ctx.fillRect(0, 0, 1200, 630)
  ctx.drawImage(logo, 42, 42, 268, 268 * logo.naturalHeight / logo.naturalWidth)
  if (p.cover) {
    const scale = Math.max(600 / visual.naturalWidth, 630 / visual.naturalHeight)
    const w = 600 / scale, h = 630 / scale
    ctx.drawImage(visual, (visual.naturalWidth - w) / 2, (visual.naturalHeight - h) / 2, w, h, 600, 0, 600, 630)
  } else if (p.image) {
    const a = visual.naturalWidth / size
    const width = a * .97 * 600 / 630
    ctx.drawImage(visual, (cell % size) * a + (a - width) / 2, Math.floor(cell / size) * a + a * .015,
      width, a * .97, 600, 0, 600, 630)
  } else {
    ctx.fillStyle = '#ffde54'
    ctx.fillRect(600, 0, 600, 630)
    ctx.drawImage(visual, 710, 161, 380, 308)
  }
  if (!p.cover) {
    ctx.fillStyle = '#fffaef'
    ctx.fillRect(625, 558, 153, 44)
    ctx.fillStyle = '#1b1817'
    ctx.font = '700 23px "DM Sans"'
    ctx.fillText(p.demo ? 'Demo' : 'Illustration', 641, 588, 121)
  }

  const title = p.title.trim().replace(/\s+/g, ' ')
  ctx.fillStyle = '#1b1817'
  let lines: string[] = []
  let px = 90
  for (; px >= 36; px -= 3) {
    ctx.font = '800 ' + px + 'px "Bricolage Grotesque"'
    lines = []
    let line = ''
    for (const word of title.split(' ')) {
      if (line && ctx.measureText(line + ' ' + word).width > 516) {
        lines.push(line)
        line = ''
      }
      line = line ? line + ' ' + word : word
    }
    lines.push(line)
    if (lines.length * px <= 290 || px === 36) break
  }
  const y = 312 + px * .34 - (lines.length - 1) * px * .5
  lines.forEach((line, i) => ctx.fillText(line, 42, y + i * px, 516))
  ctx.font = '700 29px "DM Sans"'
  ctx.fillText(p.maker ? (own ? 'I made this. ' : 'Made by ') + p.maker : 'Maker unconfirmed', 42, 531, 510)
  ctx.font = '450 24px "DM Sans"'
  ctx.fillText(p.finder && p.finder !== p.maker ? 'Found by ' + p.finder : 'On CommonJam', 42, 573, 510)
}
export function ProjectCard({ p, own }: { p: Project; own: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [state, set] = useState('loading')
  useEffect(() => {
    let active = true
    paint(ref.current!, p, own)
      .then(() => {
        if (active) set('ready')
      })
      .catch(() => {
        if (active) set('failed')
      })
    return () => {
      active = false
    }
  }, [p, own])
  function download() {
    const link = document.createElement('a')
    link.download = 'CommonJam-' + p.id + '.png'
    link.href = ref.current!.toDataURL()
    link.click()
  }
  if (state === 'failed') return <p className="quiet">{p.title} · Use the public link below.</p>
  return (
    <figure className="card-figure">
      <canvas
        width={1200}
        height={630}
        ref={ref}
        role="img"
        aria-label={
          (p.cover ? '' : p.demo ? 'Demo. ' : 'Illustration. ') +
          p.title +
          (p.maker ? '. Made by ' + p.maker : '') +
          (p.finder !== p.maker ? '. Found by ' + p.finder : '')
        }
      />
      <figcaption>
        <span>1200 × 630 · PNG</span>
        <button className="plain" disabled={state !== 'ready'} onClick={download}>
          <Download size={16} />
          Download card
        </button>
      </figcaption>
    </figure>
  )
}
