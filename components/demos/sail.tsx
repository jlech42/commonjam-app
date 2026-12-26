import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react'

const crossings = [23, 76, 49]
const names = ['Sunset', 'Twilight', 'Last light', 'Home port']

function painting(c: CanvasRenderingContext2D, level: number, position: number) {
  const w = 320,
    h = 180,
    end = level === 3
  const sun = Math.round(crossings[Math.min(2, level)] * 0.01 * 300) + 10
  const boat = Math.round(position * 3) + 10
  const blue = ['#781860', '#3e2374', '#20226c', '#171855'][level]
  const sea = ['#1953a4', '#173888', '#122b75', '#0f2855'][level]
  const light = ['#ff852a', '#ff7055', '#fb5691', '#e05499'][level]
  const box = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color
    c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }
  const pseudo = (i: number) => {
    const v = Math.sin(i * 79.878 + 293.3) * 52514.16
    return v - Math.floor(v)
  }
  const sky = c.createLinearGradient(0, 0, 0, 96)
  sky.addColorStop(0, blue)
  sky.addColorStop(0.74, light)
  sky.addColorStop(1, '#ffb856')
  c.fillStyle = sky
  c.fillRect(0, 0, w, 96)
  for (let i = 0; i < 100; i++) {
    const x = pseudo(i * 9) * w,
      y = pseudo(i * 7) * 62
    if (level > 0 && i < level * 14) box(x, y, 1, 1, '#ffefb6')
    if (i < 46) {
      box(x - 21, y + 11, pseudo(i) * 39 + 15, 2, '#ffccaa2f')
      box(x - 13, y + 9, pseudo(i) * 18 + 1, 2, '#ffccaa28')
    }
  }
  const center = 75 + level * 10
  for (let y = center - 36; y < 96; y += 2) {
    const span = Math.sqrt(36 ** 2 - (y - center) ** 2)
    box(sun - span, y, span * 2, 2, y < 72 ? '#ffde62' : '#ffae28')
  }
  for (let i = 0; i < 36; i++) {
    const x = pseudo(i * 8) * w,
      y = 54 + pseudo(i * 5) * 43
    box(x - 24, y, 41, 2, blue + '66')
    box(x - 9, y - 2, 13, 2, blue + '66')
  }
  for (let x = 0; x < w; x += 2) {
    const hill = Math.max(
      0,
      Math.abs(x - sun) / 5 - 9 + Math.cos(x * 0.09) * 6 + 3 * Math.sin(x * 0.061) + Math.sin(x * 0.81)
    )
    box(x, 96 - hill, 2, hill, blue)
  }
  box(0, 96, w, h - 96, sea)
  for (let i = 0; i < 2100; i++) {
    const y = 97 + pseudo(i * 7) * 82,
      x = pseudo(i * 5) * w
    const hot = Math.abs(x - sun) < pseudo(i) * (0.38 * (y - 96) + 21)
    box(x, y, (y - 64) * 0.068, 1, hot ? (i % 2 ? '#ffbc48' : '#ff7456') : i % 3 ? '#6fbeff58' : '#1005497b')
  }
  if (level >= 2) {
    box(sun + 15, 66, 6, 30, '#fff0a4')
    box(sun + 15, 76, 6, 8, '#df2e50')
    box(sun + 14, 65, 8, 4, '#311744')
    box(sun + 16, 66, 4, 3, '#fff5bd')
    box(sun + 13, 63, 10, 2, '#311744')
    box(sun + 16, 61, 4, 2, '#311744')
  }
  if (end) {
    for (let x = 177; x < 327; x += 21) box(x, 107, 3, 22, '#301849')
    box(176, 106, 164, 5, '#5f2247')
    box(185, 104, 134, 2, '#ffcd7d')
  }
  const x = boat,
    y = end ? 121 : 145
  for (let i = 0; i < 32; i++) {
    const tx = i < 16 ? -1 : 1,
      ty = pseudo(i * 3) * 23
    box(x + ty * tx, y + ty * 0.67, pseudo(i) * 7 + 1, 1, '#b5ecff')
  }
  box(x - 1, y - 42, 2, 42, '#201342')
  box(x + 1, y - 42, 9, 4, '#e52c55')
  for (let i = 0; i < 16; i++) {
    box(x + 2, y - 36 + 2 * i, i, 2, '#ffd040')
    box(x - 2 - i, y - 33 + 2 * i, i, 2, '#fff5bb')
  }
  box(x - 19, y - 3, 39, 3, '#1b0d37')
  box(x - 16, y, 31, 3, '#ee6330')
  box(x - 13, y + 3, 26, 2, '#371840')
}

export function Sail() {
  const [level, setLevel] = useState(0)
  const [pos, move] = useState(50)
  const [hint, tell] = useState('')
  const ref = useRef<HTMLCanvasElement>(null)
  const home = level === 3
  useEffect(() => {
    const c = ref.current!.getContext('2d')
    if (c) painting(c, level, pos)
  }, [level, pos])
  function steer(p: number) {
    move(Math.max(4, Math.min(96, p)))
  }
  function go() {
    if (home) {
      setLevel(0)
      move(50)
      tell('')
    } else if (Math.abs(crossings[level] - pos) > 7) {
      tell(crossings[level] > pos ? 'Head a little farther right.' : 'Head a little farther left.')
    } else {
      setLevel(level + 1)
      tell(level === 2 ? 'You made it back to the harbor.' : 'Good sailing. Follow the new patch of light.')
    }
  }
  return (
    <div className="cj-exhibit">
      <p>Steer into the sun’s reflection, then sail on. Three crossings will get you home.</p>
      <div className="ex-game">
        <canvas
          ref={ref}
          width={320}
          height={180}
          role="img"
          aria-label="A yellow boat on a pixelated sea at sunset."
        />
        {!home && (
          <input
            type="range"
            min="4"
            max="96"
            aria-label="Steer the sailboat"
            value={pos}
            aria-valuetext={
              Math.abs(crossings[level] - pos) <= 7
                ? 'On course'
                : pos < crossings[level]
                  ? 'Steer right'
                  : 'Steer left'
            }
            onChange={(e) => move(e.currentTarget.valueAsNumber)}
          />
        )}
      </div>
      <div className="ex-bar">
        <strong>{names[level]}</strong>
        {!home && (
          <div className="ex-steer">
            <button
              type="button"
              className="ex-secondary"
              aria-label="Steer left"
              onClick={() => steer(pos - 6)}
            >
              <ArrowLeft />
            </button>
            <button
              type="button"
              className="ex-secondary"
              aria-label="Steer right"
              onClick={() => steer(pos + 6)}
            >
              <ArrowRight />
            </button>
          </div>
        )}
        <button type="button" className="ex-primary" onClick={go}>
          {home ? (
            <>
              <RotateCcw /> Replay
            </>
          ) : (
            'Sail on'
          )}
        </button>
      </div>
      <output className="ex-bearing">{hint}</output>
    </div>
  )
}
