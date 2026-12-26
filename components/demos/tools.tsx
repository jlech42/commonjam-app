import { useRef, useState } from 'react'
import { Check, Copy, RotateCcw } from 'lucide-react'
import { Slider } from './studio'

const start = [3, 2, 1, 2, 1, 5, 3, 1, 2, 1, 0, 2, 1, 2, 0, 1]
const coordinates = Array.from(start, (_, i) => i).sort(
  (a, b) => (a % 4) + Math.floor(a / 4) - (b % 4) - Math.floor(b / 4)
)
const at = (i: number) => String.fromCharCode(65 + (i % 4)) + (1 + Math.floor(i / 4))

export function City() {
  const [plan, showPlan] = useState(false)
  const [levels, setLevels] = useState(start)
  const [active, focus] = useState(-1)
  const [mode, toggle] = useState(1)
  function apply(i: number) {
    const next = [...levels]
    next[i] = Math.min(6, Math.max(0, next[i] + mode))
    setLevels(next)
    focus(i)
  }
  return (
    <div className="cj-exhibit">
      <p>Tap a roof to change its height. Use the grid for hidden lots.</p>
      {plan ? (
        <div className="ex-plan">
          {levels.map((size, i) => (
            <button key={i} type="button" data-pick={active === i} onClick={() => apply(i)}>
              {at(i)} <strong>{size}</strong>
            </button>
          ))}
        </div>
      ) : (
        <svg
          viewBox="0 0 660 505"
          role="group"
          aria-label="Isometric city with sixteen lots"
          className="ex-art ex-city"
        >
          <rect x="0" y="0" width="660" height="505" fill="#ffb5d9" />
          <path d="M42 292L330 422 618 292V348L330 481 42 348Z" fill="#68328a" />
          <path d="M330 422L618 292V348L330 481Z" fill="#483070" />
          <path d="M42 292L330 158 618 292 330 429Z" fill="#75923a" />
          {coordinates.map((i) => {
            const row = Math.floor(i / 4),
              col = i % 4
            const h = levels[i] * 22,
              main = levels[i] > 0,
              pick = i === active
            const coords = 'translate(' + (330 + (col - row) * 72) + ' ' + (192 + (col + row) * 34) + ')'
            return (
              <g
                key={i}
                transform={coords}
                tabIndex={0}
                role="button"
                aria-label={at(i) + ', ' + levels[i] + ' floors'}
                onClick={() => apply(i)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    apply(i)
                  }
                }}
              >
                <path d="M-70 0L0 -33 70 0 0 33Z" fill="#b6dc46" />
                {main && (
                  <>
                    <path d={`M-54 0L0 25V` + (-h + 25) + 'L-54 ' + -h + 'Z'} fill="#8954da" />
                    <path d={`M54 0L0 25V` + (-h + 25) + 'L54 ' + -h + 'Z'} fill="#5a3c9e" />
                    {Array.from({ length: levels[i] }, (_, j) => (
                      <g key={j} transform={'translate(0 ' + -22 * j + ')'}>
                        <path
                          d="M-44 -10l12 5v10l-12 -5ZM-22 0l12 5v10L-22 10Z"
                          fill={j % 3 === 0 ? '#fff49a' : '#472780'}
                        />
                        <path
                          d="M44 -10l-12 5v10l12 -5ZM22 0l-12 5v10L22 10Z"
                          fill={j % 2 === 1 ? '#fff49a' : '#321a61'}
                        />
                      </g>
                    ))}
                  </>
                )}
                <path
                  className="ex-roof"
                  d="M-54 0L0 25 54 0 0 -25Z"
                  transform={'translate(0 ' + -h + ')'}
                  fill={pick ? '#f5ff85' : main ? '#bf9af8' : '#c2f14c'}
                />
              </g>
            )
          })}
        </svg>
      )}
      <div className="ex-bar">
        <div className="ex-steer">
          <button
            type="button"
            className={mode === 1 ? 'ex-primary' : 'ex-secondary'}
            aria-pressed={mode === 1}
            onClick={() => toggle(1)}
          >
            Build
          </button>
          <button
            type="button"
            className={mode === -1 ? 'ex-primary' : 'ex-secondary'}
            aria-pressed={mode === -1}
            onClick={() => toggle(-1)}
          >
            Lower
          </button>
        </div>
        <button
          className="ex-secondary"
          type="button"
          onClick={() => {
            setLevels(start)
            focus(-1)
          }}
        >
          <RotateCcw /> Reset
        </button>
      </div>
      <div className="ex-bar">
        <output>
          {active === -1 ? '16 lots · 6 floors each' : at(active) + ' · ' + levels[active] + ' of 6 floors'}
        </output>
        <button type="button" className="ex-secondary" onClick={() => showPlan(!plan)}>
          {plan ? 'See city' : 'Lot grid'}
        </button>
      </div>
    </div>
  )
}

function color(h: number, s: number, l: number) {
  function channel(n: number) {
    const k = (n + h / 30) % 12
    const a = s * Math.min(l, 1 - l)
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
      .toString(16)
      .padStart(2, '0')
  }
  return ('#' + channel(0) + channel(8) + channel(4)).toUpperCase()
}

export function Palette() {
  const [hue, rotate] = useState(332)
  const [copied, setCopied] = useState('')
  const [manual, select] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const palette = [
    color(hue, 0.94, 0.49),
    color(hue + 50, 0.96, 0.51),
    color(hue + 100, 0.9, 0.59),
    color(hue + 180, 0.68, 0.45),
    color(hue + 291, 0.69, 0.48),
  ]
  async function copy(swatch: string) {
    try {
      await navigator.clipboard.writeText(swatch)
      setCopied(swatch)
      select('')
    } catch {
      select(swatch)
      requestAnimationFrame(() => field.current?.select())
    }
  }
  return (
    <div className="cj-exhibit">
      <p>Move the hue slider. Select a color to copy its hex value.</p>
      <div className="ex-swatches">
        {palette.map((swatch, i) => (
          <button key={i} type="button" onClick={() => copy(swatch)} aria-label={'Copy ' + swatch}>
            <span style={{ backgroundColor: swatch }} />
            <strong>
              {swatch} {copied === swatch ? <Check /> : <Copy />}
            </strong>
          </button>
        ))}
      </div>
      <Slider
        label="Hue"
        min={0}
        max={359}
        suffix="°"
        value={hue}
        onValue={(h) => {
          rotate(h)
          setCopied('')
          select('')
        }}
      />
      {manual && (
        <label className="ex-entry">
          Copy this value{' '}
          <input ref={field} readOnly value={manual} onFocus={(e) => e.currentTarget.select()} />
        </label>
      )}
      {copied && <output>{copied} copied</output>}
    </div>
  )
}
