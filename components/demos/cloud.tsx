import { useEffect, useRef, useState } from 'react'
import { ChevronsLeftRight } from 'lucide-react'

const saturate = (x: number) => Math.max(0, Math.min(1, x))
const smooth = (x: number) => x * x * (3 - 2 * x)
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const lobes = [
  [-0.015, -0.15, 0.31],
  [0.18, -0.072, 0.27],
  [-0.31, -0.006, 0.23],
  [-0.402, 0.13, 0.22],
  [0.34, 0.108, 0.24],
  [0.51, 0.188, 0.16],
  [-0.58, 0.226, 0.16],
  [0.06, 0.145, 0.38],
  [-0.242, 0.15, 0.31],
]

// Cache two fields, so dragging the cut plane only moves a clip, even on a phone.
// The cloud is an illustrative field of thermals, not a weather observation.
function cloudFields(sky: HTMLCanvasElement, thermal: HTMLCanvasElement) {
  const w = sky.width,
    h = sky.height
  const base = sky.getContext('2d'),
    cut = thermal.getContext('2d')
  if (!base || !cut) return
  const noise = new Float32Array(256 * 256)
  for (let i = 0; i < noise.length; i++) {
    const v = Math.sin(i * 417.31 + 38) * 11369.11
    noise[i] = v - Math.floor(v) - 0.5
  }
  function sample(x: number, y: number) {
    const xi = Math.floor(x),
      yi = Math.floor(y),
      u = smooth(x - xi),
      v = smooth(y - yi)
    const a = xi & 255,
      b = (xi + 1) & 255,
      c = (yi & 255) * 256,
      d = ((yi + 1) & 255) * 256
    return mix(mix(noise[c + a], noise[c + b], u), mix(noise[d + a], noise[d + b], u), v)
  }
  function turbulence(x: number, y: number) {
    let sum = 0,
      scale = 1
    for (let k = 0; k < 7; k++) {
      sum += Math.abs(sample(x, y)) * scale
      const nx = x * 1.67 + y * 1.21
      y = y * 1.67 - x * 1.21
      x = nx
      scale *= 0.61
    }
    return sum
  }
  const outside = base.createImageData(w, h),
    inside = cut.createImageData(w, h)
  const bumps = new Float32Array(w * h)
  for (let v = 0; v < h; v++)
    for (let u = 0; u < w; u++) {
      const i = w * v + u,
        x = (u - w / 2) / h,
        y = v / h - 0.53
      const curl = turbulence(x * 6 + 20, y * 6 + 36)
      let density = -0.3
      for (const [cx, cy, r] of lobes) {
        density = Math.max(density, r - Math.sqrt((x - cx) ** 2 + (y - cy) ** 2))
      }
      const air = Math.min(density + 0.061 - 0.13 * curl, 0.312 - y + 0.018 - 0.054 * curl)
      bumps[i] = air
      const feather = saturate(air * 134)
      const shadow = bumps[Math.max(0, i - 5 * w - 4)] - air
      const lum = saturate(0.58 - shadow * 5 + 0.1 * Math.sin(x * 14) - y * 0.78 - curl * 0.32)
      const t = v / h
      const j = i * 4,
        a = outside.data,
        b = inside.data
      a[j] = mix(8 + 63 * t * t, 100 + 226 * lum, feather)
      a[j + 1] = mix(69 + 95 * t, 132 + 168 * lum, feather)
      a[j + 2] = mix(162 + 85 * t, 182 + 103 * lum, feather)
      a[j + 3] = b[j + 3] = 255
      const drift = (curl - 0.42) * 0.21 + Math.sin(17 * y + 4 * x) * 0.032
      const heat = saturate(
        0.22 + (0.52 + 0.44 * Math.cos((x + drift) * 13 + y * 2)) * (0.96 - y * y * 3) - 0.35 * curl
      )
      const thread = Math.pow(Math.max(0, Math.sin((x + drift) * 52 + y * 4)), 6) * 0.24
      const edge = Math.min(1, Math.max(0, 1 - air * 45))
      b[j] = mix(a[j], 30 + 246 * saturate(heat * 1.48 + thread) + edge * 81, feather)
      b[j + 1] = mix(a[j + 1], 37 + 123 * (heat ** 4 + thread) + edge * 87, feather)
      b[j + 2] = mix(a[j + 2], 190 - 154 * heat + 43 * thread + edge * 86, feather)
    }
  base.putImageData(outside, 0, 0)
  cut.putImageData(inside, 0, 0)
}

export function Cloud() {
  const sky = useRef<HTMLCanvasElement>(null),
    cut = useRef<HTMLCanvasElement>(null)
  const [plane, setPlane] = useState(51)
  useEffect(() => {
    cloudFields(sky.current!, cut.current!)
  }, [])
  return (
    <div className="cj-exhibit">
      <p>Slide the line through the cloud. Warm air rises in orange. Cooler pockets appear in blue.</p>
      <div className="ex-cloud">
        <canvas
          ref={sky}
          width={768}
          height={432}
          role="img"
          aria-label="A cumulus cloud with two warm plumes in its cross section."
        />
        <canvas
          ref={cut}
          width={768}
          height={432}
          aria-hidden="true"
          style={{ clipPath: 'inset(0 0 0 ' + plane + '%)' }}
        />
        <span style={{ left: plane + '%' }}>
          <ChevronsLeftRight aria-hidden="true" />
        </span>
        <input
          aria-label="Cloud cut plane"
          aria-valuetext={plane + ' percent surface, ' + (100 - plane) + ' percent cross section'}
          type="range"
          min="0"
          max="100"
          value={plane}
          onChange={(e) => setPlane(e.currentTarget.valueAsNumber)}
        />
      </div>
      <div className="ex-bar">
        <button className="ex-secondary" type="button" onClick={() => setPlane(100)}>
          Surface
        </button>
        <output>{plane}%</output>
        <button className="ex-secondary" type="button" onClick={() => setPlane(0)}>
          Cutaway
        </button>
      </div>
    </div>
  )
}
