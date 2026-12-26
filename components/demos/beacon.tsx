import { useEffect, useRef, useState } from 'react'
import { Play, Square } from 'lucide-react'

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
const signals = [
  '.-',
  '-...',
  '-.-.',
  '-..',
  '.',
  '..-.',
  '--.',
  '....',
  '..',
  '.---',
  '-.-',
  '.-..',
  '--',
  '-.',
  '---',
  '.--.',
  '--.-',
  '.-.',
  '...',
  '-',
  '..-',
  '...-',
  '.--',
  '-..-',
  '-.--',
  '--..',
  '-----',
  '.----',
  '..---',
  '...--',
  '....-',
  '.....',
  '-....',
  '--...',
  '---..',
  '----.',
]

function encode(input: string) {
  const parts = input
    .trim()
    .toUpperCase()
    .split('')
    .map((c) => signals[alphabet.indexOf(c)] ?? '')
  const ticks: { symbol: string; index: number }[] = []
  parts.forEach((code, i) => {
    if (i > 0) {
      // The previous mark already includes a one-unit gap.
      const gap = code ? 2 : 4
      for (let j = 0; j < gap; j++) ticks.push({ symbol: '', index: i })
    }
    for (const symbol of code) {
      for (let j = 0; j < (symbol === '.' ? 1 : 3); j++) ticks.push({ symbol, index: i })
      ticks.push({ symbol: '', index: i })
    }
  })
  return { ticks, parts }
}

export function Beacon() {
  const [text, setText] = useState('JAM')
  const [step, advance] = useState(-1)
  const timer = useRef<number>(0)
  const { ticks, parts } = encode(text)
  const tick = ticks[step]
  const playing = Boolean(tick)
  function stop() {
    clearInterval(timer.current)
    advance(-1)
  }
  function run() {
    if (playing) {
      stop()
      return
    }
    let j = 0
    advance(j)
    timer.current = window.setInterval(() => {
      if (++j >= ticks.length) stop()
      else advance(j)
    }, 255)
  }
  useEffect(() => () => clearInterval(timer.current), [])
  const on = Boolean(tick?.symbol)
  return (
    <div className="cj-exhibit">
      <p>Send up to six letters or numbers. A dash lasts as long as three dots.</p>
      <svg
        className="ex-art"
        viewBox="0 0 650 302"
        role="img"
        aria-label="A lighthouse on a rocky shore at dusk."
      >
        <defs>
          <linearGradient id="cj-sunset" x2="0" y2="100%">
            <stop stopColor="#051531" />
            <stop offset="1" stopColor="#629ece" />
          </linearGradient>
          <linearGradient id="cj-beam">
            <stop stopColor="#fff0a8" />
            <stop offset="1" stopColor="#fb8546" stopOpacity=".14" />
          </linearGradient>
        </defs>
        <rect width="650" height="302" fill="url(#cj-sunset)" />
        {Array.from({ length: 76 }, (_, i) => (
          <circle
            key={i}
            cx={325 + 320 * Math.sin(i * 17)}
            cy={98 + 92 * Math.cos(i * 73)}
            r={i % 4 ? 0.82 : 1.3}
            fill="#edf6ff"
          />
        ))}
        <path d="M0 186L160 159 350 212 521 180 650 150V238H0" fill="#20385c" />
        <rect y="231" width="650" height="71" fill="#16375c" />
        {Array.from({ length: 180 }, (_, i) => (
          <rect
            key={i}
            x={320 + 320 * Math.cos(21 * i)}
            y={266 + 34 * Math.sin(i * 89)}
            width={12 + (i % 27)}
            height="1.5"
            fill="#aed7ff55"
          />
        ))}
        <path d="M0 197L91 147 194 183 261 168 337 222 383 257 196 286 0 302Z" fill="#091629" />
        <path d="M149 199L162 74H199L212 199Z" fill="#f9d8ad" />
        <path d="M175 74H200L214 199H177Z" fill="#d56749" />
        <path d="M194 111H205V126H194ZM194 153H205V169H194Z" fill="#071938" />
        <path d="M134 50L181 19 228 50ZM136 74H225V83H136Z" fill="#0c1e38" />
        <rect x="157" y="50" width="47" height="24" fill={on ? '#fff6c4' : '#733f31'} />
        <path d="M206 50L650 0V172L206 74Z" fill="url(#cj-beam)" opacity={on ? 1 : 0} />
        <path d="M246 184V146L272 129 316 152V208Z" fill="#e58867" />
        <path d="M222 161L269 119 337 159H277L269 144 249 161Z" fill="#271934" />
        <path d="M267 169H279V182H267ZM291 173H303V186H291Z" fill="#ffda77" />
      </svg>
      <div className="ex-bar">
        <label className="ex-entry">
          Message
          <input
            autoComplete="off"
            maxLength={6}
            value={text}
            onChange={(e) => {
              stop()
              setText(
                e.currentTarget.value
                  .toUpperCase()
                  .replace(/[^A-Z0-9 ]/g, '')
                  .replace(/ +/g, ' ')
              )
            }}
          />
        </label>
        <button type="button" className="ex-primary" disabled={!ticks.length} onClick={run}>
          {playing ? (
            <>
              <Square /> Stop
            </>
          ) : (
            <>
              <Play /> Signal
            </>
          )}
        </button>
      </div>
      <div className="ex-morse">
        {parts.map((code, i) => (
          <span key={i} data-active={tick?.index === i}>
            <strong>{text.trim()[i]}</strong>
            {code.replaceAll('.', '·').replaceAll('-', '−')}
          </span>
        ))}
      </div>
    </div>
  )
}
