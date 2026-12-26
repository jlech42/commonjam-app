import { useEffect, useRef, useState } from 'react'
import { Download } from 'lucide-react'
import { saveArt } from './studio'
import type { Frame } from './player'

const { cos, sin, PI } = Math

export const bubble: Frame = (g, stage) => {
  const d = 486,
    r = d / 2
  g.fillStyle = '#03030b'
  g.fillRect(0, 0, 960, 540)
  const field = g.createImageData(d, d)
  const t = stage * 0.028
  for (let y = 0; y < d; y++)
    for (let x = 0; x < d; x++) {
      const u = (x - r) / r,
        v = (y - r) / r
      const q = u * u + v * v
      if (q > 1) continue
      const i = 4 * (d * y + x)
      const depth = Math.sqrt(1 - q)
      const light = 1.7 * Math.exp(-60 * ((u + 0.38) ** 2 + (v + 0.71) ** 2))
      const ridge = 0.15 * sin(18 * v + t + 8 * u) + 0.2 * sin(u * 20 + t * 0.44 + 0.41 * cos(v * 63 + u * 8))
      const swirl = sin(6 * v + ridge + 4 * cos(u * 4 + t + ridge))
      const phase = 12 * depth + swirl * 2 + 4 * cos(5 * u + 2 * swirl + t) + t * 5
      const rim = 1.04 - depth * 0.82
      for (let j = 0; j < 3; j++) {
        const shine = Math.max(0, sin(phase + j * 2.1))
        field.data[i + j] =
          36 + 70 * q + 172 * shine * rim + 221 * light + 44 * sin(phase * 0.43 + j * 2.1) + rim ** 9 * 135
      }
      field.data[i + 3] = 255
    }
  // putImageData replaces transparent corners, so paint the field behind them.
  g.putImageData(field, 237, 27)
  g.globalCompositeOperation = 'destination-over'
  g.fillRect(0, 0, 960, 540)
  g.globalCompositeOperation = 'source-over'
  g.strokeStyle = '#fff9'
  g.lineWidth = 6
  g.beginPath()
  g.arc(480, 270, 235, 1.13 * PI, 1.51 * PI)
  g.stroke()
}

function chart(g: CanvasRenderingContext2D, name: string) {
  let n = 36561
  for (const letter of name) n = Math.imul(n, 31) + letter.codePointAt(0)!
  const offset = (n & 2047) * 0.031,
    theta = ((n >> 12) & 2047) * 0.059
  const w = 880,
    h = 480
  const field = g.createImageData(w, h)
  const bands = [
    [16, 113, 144],
    [27, 148, 168],
    [66, 169, 183],
    [113, 204, 197],
    [255, 235, 179],
    [255, 210, 121],
    [160, 185, 86],
    [80, 140, 72],
    [40, 102, 72],
    [57, 74, 48],
    [112, 109, 78],
    [220, 208, 158],
    [255, 250, 222],
  ]
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = (x - w / 2) / h,
        v = (y - h / 2) / h
      const edge =
        0.09 * sin(theta + 23 * u + 3 * sin(5 * v + theta)) +
        0.048 * cos(33 * v + offset) +
        0.021 * cos(67 * u + 41 * v + offset) +
        0.012 * sin(94 * v - 114 * u)
      const rock = 0.11 * sin(15 * u + offset + sin(12 * v)) + 0.09 * cos(22 * v + theta + 3 * u)
      const relief = 0.37 - 1.51 * (u * u + v * v * 2.4) + edge + rock
      const depth = relief < 0 ? Math.max(0, 4 + relief * 13) : 4 + relief * 14
      const layer = bands[Math.min(12, Math.floor(depth))]
      const shadow = depth > 0 && depth % 1 < 0.13 ? -36 : 0
      const j = 4 * (w * y + x)
      n = (Math.imul(n, 16807) + 31) >>> 0
      const grain = (n / 4294967296) * 37 - 18
      for (let k = 0; k < 3; k++) field.data[j + k] = layer[k] + shadow + grain
      field.data[j + 3] = 255
    }
  g.putImageData(field, 0, 0)
  g.strokeStyle = '#14332944'
  g.lineWidth = 1
  for (let j = 0; j < 24; j++) {
    g.beginPath()
    g.moveTo(44 * j - 78, 0)
    g.lineTo(44 * j, 480)
    g.moveTo(0, 44 * j - 138)
    g.lineTo(880, 44 * j)
    g.stroke()
  }
  g.fillStyle = '#ffefd1'
  g.fillRect(24, 24, 171, 47)
  g.fillStyle = '#133239'
  g.font = 'italic 600 23px Georgia'
  g.fillText(name, 36, 55, 146)
  g.font = '700 27px Georgia'
  g.fillStyle = '#ffefd1'
  g.fillText('N', 814, 56)
  g.beginPath()
  g.moveTo(824, 68)
  g.lineTo(836, 114)
  g.lineTo(824, 103)
  g.lineTo(812, 114)
  g.fill()
}

export function Islands() {
  const [name, setName] = useState('CommonJam')
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const g = canvas.current!.getContext('2d')
    if (g) chart(g, name.trim() || 'Unnamed')
  }, [name])
  return (
    <div className="cj-exhibit">
      <canvas
        ref={canvas}
        width={880}
        height={480}
        role="img"
        aria-label={'A contour chart generated from ' + name}
      />
      <div className="ex-bar">
        <label className="ex-entry">
          Name{' '}
          <input
            value={name}
            maxLength={24}
            autoComplete="off"
            onChange={(e) => setName(e.currentTarget.value)}
          />
        </label>
        <button type="button" className="ex-primary" onClick={() => saveArt(canvas.current!, 'island')}>
          <Download aria-hidden="true" /> Save map
        </button>
      </div>
      <p className="ex-caption">Change a single letter to redraw the coastline.</p>
    </div>
  )
}
