import { useEffect, useRef, useState } from 'react'
import { Play, Pause, RotateCcw } from 'lucide-react'
import { Slider } from './studio'

type Motion = (g: CanvasRenderingContext2D, time: number, value: number) => void
const tau = 2 * Math.PI

const orbits: Motion = (g, t, outer) => {
  g.fillStyle = '#091732'
  g.fillRect(0, 0, 800, 440)
  for (let j = 0; j < 145; j++) {
    g.fillStyle = j % 3 ? '#fff5cf' : '#9db3de'
    g.fillRect(400 + 391 * Math.sin(j * 95), 220 + 208 * Math.cos(j * 4.12), j % 6 ? 1.45 : 3, 2.1)
  }
  g.translate(400, 220)
  const unit = 180 / 3.1
  function planet(r: number, a: number, color: string, rad: number) {
    const x = r * unit * Math.cos(a),
      y = r * unit * Math.sin(a)
    if (r) {
      g.beginPath()
      g.arc(0, 0, r * unit, 0, tau)
      g.lineWidth = 1.6
      g.strokeStyle = '#eddbbcae'
      g.stroke()
      g.beginPath()
      g.arc(0, 0, r * unit, a - 0.63, a)
      g.lineWidth = 3.7
      g.strokeStyle = color
      g.stroke()
    }
    const sphere = g.createRadialGradient(x - rad * 0.4, y - rad * 0.4, 0, x, y, rad)
    sphere.addColorStop(0, '#fffbcc')
    sphere.addColorStop(0.38, color)
    sphere.addColorStop(1, r ? '#242455' : '#ff6826')
    g.beginPath()
    g.arc(x, y, rad, 0, tau)
    g.fillStyle = sphere
    g.fill()
  }
  g.shadowColor = '#ffbb39'
  g.shadowBlur = 34
  planet(0, 0, '#ffe059', 25)
  g.shadowBlur = 0
  planet(1, (t * tau) / 5, '#32dbff', 14)
  planet(outer, (t * tau) / (5 * outer ** 1.5), '#ff7547', 19)
}

const lamp: Motion = (g, time, heat) => {
  const w = 416,
    h = 240
  const field = g.createImageData(w, h)
  const blobs = []
  for (let j = 0; j < 9; j++) {
    const phase = time * (0.5 + 0.053 * j) + j * 4.31
    const r = 11 + (j % 3) * 9
    blobs.push([
      w / 2 + Math.cos(phase * 0.73) * 39,
      120 + Math.cos(phase) * (79 + heat * 0.22),
      r * r * (0.56 + heat * 0.007),
    ])
  }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const j = 4 * (y * w + x),
        dx = Math.abs(x - 208)
      const edge = Math.min(49 + y * 0.245, 246 - y * 0.648) - dx
      let value = 0
      if (edge > 0 && y > 8 && y < 227) {
        for (const [cx, cy, r2] of blobs) value += r2 / ((cx - x) ** 2 + (cy - y) ** 2 + 1)
      }
      const rim = Math.max(0, 1 - Math.abs(edge - 6) * 0.33)
      if (y <= 8 || y >= 227 || edge <= 0) {
        const cap = edge >= -6 && (y <= 8 || y >= 227)
        field.data[j] = cap ? 66 : 22
        field.data[j + 1] = cap ? 32 : 9
        field.data[j + 2] = cap ? 69 : 53
      } else {
        const inside = value >= 1
        const halo = 205 * Math.exp(-Math.abs(value - 1) * 5)
        field.data[j] = (inside ? 245 : 77 + 114 * value) + halo + rim * 162
        field.data[j + 1] =
          (inside ? 57 + 116 * Math.min(1, (value - 1) * 0.39) : 10) + halo * 0.63 + rim * 126
        field.data[j + 2] = (inside ? 2 : 129) + halo * 0.8 + rim * 180
      }
      field.data[j + 3] = 255
    }
  g.putImageData(field, 0, 0)
}

export function MotionDemo({ lava = false }: { lava?: boolean }) {
  const [value, change] = useState(lava ? 58 : 2)
  const [running, start] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null),
    elapsed = useRef(0)
  const effect = lava ? lamp : orbits
  function reset() {
    start(false)
    elapsed.current = 0
    const g = canvas.current!.getContext('2d')
    if (g) {
      g.save()
      effect(g, 0, value)
      g.restore()
    }
  }
  useEffect(() => {
    const g = canvas.current!.getContext('2d')
    if (!g) return
    let raf = 0,
      previous = performance.now()
    function tick(now: number) {
      if (now >= previous + 1000 / (lava ? 24 : 48) || !raf) {
        elapsed.current += (Math.min(100, now - previous) / 1000) * (lava ? 0.22 + value * 0.021 : 1)
        previous = now
        g!.save()
        effect(g!, elapsed.current, value)
        g!.restore()
      }
      if (running) raf = requestAnimationFrame(tick)
    }
    tick(previous)
    return () => cancelAnimationFrame(raf)
  }, [running, lava, value, effect])
  return (
    <div className="cj-exhibit">
      <p>
        {lava
          ? 'Heat the wax to make the drops rise faster and stick together.'
          : 'At ' +
            value +
            ' times the distance, the orange planet takes ' +
            (value ** 1.5).toFixed(2) +
            ' times as long to orbit.'}
      </p>
      <canvas
        ref={canvas}
        width={lava ? 416 : 800}
        height={lava ? 240 : 440}
        role="img"
        aria-label={
          lava
            ? 'A glass lamp with orange wax moving through purple liquid.'
            : 'Two planets orbiting a yellow sun.'
        }
      />
      {lava ? (
        <Slider label="Heat" value={value} onValue={change} suffix="%" />
      ) : (
        <Slider label="Distance" min={1.6} max={3.1} step={0.05} value={value} onValue={change} suffix="×" />
      )}
      <div className="ex-bar">
        <button type="button" className="ex-primary" onClick={() => start(!running)}>
          {running ? <Pause /> : <Play />}
          {running ? 'Pause' : lava ? 'Start lamp' : 'Start race'}
        </button>
        <button type="button" className="ex-secondary" onClick={reset}>
          <RotateCcw /> Rewind
        </button>
      </div>
    </div>
  )
}
