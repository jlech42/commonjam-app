import { useEffect, useRef, useState } from 'react'

function elevation(x: number, y: number) {
  const core = 0.84 * Math.exp(-4 * ((x - 0.09) ** 2 + (y - 0.18) ** 2))
  const ridge = 0.64 * Math.exp(-5 * (x - y * 0.56) ** 2 - 2 * y * y)
  const slope = 0.47 * Math.exp(-12 * (x + 0.58) ** 2 - 4 * (y - 0.19) ** 2)
  const detail =
    Math.cos(14 * x - 9 * y) * 0.041 + Math.cos(24 * x + 6 * y) * 0.021 + Math.sin(46 * y - 27 * x) * 0.012
  return (core + ridge + slope + detail) * (1 - 0.4 * (x * x + y * y))
}

function terrain(c: CanvasRenderingContext2D, degree: number) {
  const angle = (degree * Math.PI) / 180,
    a = Math.cos(angle),
    b = Math.sin(angle)
  const xAt = (u: number, v: number) => a * u + b * v
  const yAt = (u: number, v: number) => -b * u + a * v
  c.fillStyle = '#071e1a'
  c.fillRect(0, 0, 880, 462)
  const ys = new Float32Array(261)
  // Draw the lines back to front, remapping a view-aligned grid to the same terrain.
  for (let row = 0; row <= 150; row++) {
    const v = (row - 75) / 75
    c.beginPath()
    c.moveTo(0, 462)
    for (let column = 0; column <= 260; column++) {
      const u = (column - 130) / 130
      const h = elevation(xAt(u, v), yAt(u, v))
      const py = 277 + v * 198 - 128 * h
      ys[column] = py
      c.lineTo((column * 880) / 260, py)
    }
    c.lineTo(880, 462)
    c.fillStyle = '#0d392b'
    c.fill()
    c.strokeStyle = '#658551'
    c.lineWidth = 0.93
    c.stroke()
    for (let j = 0; j < 260; j += 2) {
      const exposure = Math.min(1, Math.max(0, (ys[j] - ys[j + 2]) * 0.14 + 0.07))
      if (exposure < 0.1) continue
      c.beginPath()
      c.moveTo((j * 880) / 260, ys[j])
      c.lineTo(((j + 1) * 880) / 260, ys[j + 1])
      c.lineTo(((j + 2) * 880) / 260, ys[j + 2])
      c.strokeStyle = 'rgba(218,255,133,' + exposure + ')'
      c.lineWidth = 1.2
      c.stroke()
    }
  }
  c.beginPath()
  const points: number[][] = []
  for (let n = 0; n <= 220; n++) {
    const p = n / 220
    const x = 0.12 + 0.69 * (1 - p) + Math.sin(p * 13) * 0.064 + Math.sin(p * 35) * 0.044
    const y = 0.26 - 0.55 * (1 - p) + Math.sin(17 * p) * 0.044 + Math.cos(p * 32) * 0.028
    const u = x * a - y * b,
      v = x * b + y * a
    const point = [440 + u * 440, 273 + v * 198 - 128 * elevation(x, y)]
    points.push(point)
    c.lineTo(point[0], point[1])
  }
  c.lineJoin = 'round'
  c.strokeStyle = '#241e3b'
  c.lineWidth = 11
  c.stroke()
  c.strokeStyle = '#ffbbff'
  c.lineWidth = 6
  c.stroke()
  for (const i of [0, 220]) {
    const [x, y] = points[i]
    c.beginPath()
    c.arc(x, y, 10, 0, Math.PI * 2)
    c.fillStyle = i ? '#fff7a0' : '#ffbbff'
    c.fill()
    c.strokeStyle = '#222134'
    c.lineWidth = 4
    c.stroke()
  }
}

export function MapDemo() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [angle, setAngle] = useState(144)
  useEffect(() => {
    const c = canvas.current!.getContext('2d')
    if (c) terrain(c, angle)
  }, [angle])
  return (
    <div className="cj-exhibit">
      <p>Turn the ridge to trace the pink trail. The yellow dot marks the summit.</p>
      <canvas
        ref={canvas}
        width={880}
        height={462}
        aria-label="Three-dimensional relief model of a trail leading to a summit."
        role="img"
      />
      <label className="ex-bar">
        Rotate
        <input
          type="range"
          min="0"
          max="360"
          value={angle}
          onChange={(e) => setAngle(e.currentTarget.valueAsNumber)}
        />
        <output>{angle}°</output>
      </label>
    </div>
  )
}
