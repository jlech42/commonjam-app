import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Volume2, VolumeX } from 'lucide-react'

const keys = ['A', 'S', 'D', 'F', 'G', 'H']
const names = ['C4', 'D4', 'E4', 'G4', 'A4', 'C5']
const semitones = [0, 2, 4, 7, 9, 12]

// Two time slices of the wave equation. A lossy boundary softens reflections.
// Slope in the moving surface determines the reflected studio lights.
function makePool(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) return
  const w = canvas.width,
    h = canvas.height
  const pixels = ctx.createImageData(w, h)
  const img = pixels.data
  let current = new Float32Array(w * h),
    previous = new Float32Array(w * h)
  const rest = new Float32Array(w * h),
    light = new Float32Array(w * h),
    loss = new Float32Array(w * h)
  for (let i = 0; i < w; i++) {
    // Fill the two fixed edges without creating a transparent line.
    img.set([5, 25, 115, 255], i * 4)
    img.set([5, 25, 115, 255], (w * (h - 1) + i) * 4)
  }
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let raf = 0,
    until = 0,
    started = 0,
    last = 0
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const r = Math.hypot(x - w * 0.515, (y - h * 0.43) * 1.47),
        i = y * w + x
      rest[i] = Math.cos(0.3 * r) * Math.exp(-r / 92) * 5
      light[i] = 0.34 + 0.09 * Math.cos(x * 0.033 + y * 0.023) + 0.1 * Math.sin(y * 0.049 - x * 0.009)
      loss[i] = 0.988 - 0.18 * Math.max(0, 1 - Math.min(x, y, w - x, h - y) / 14)
    }
  function paint(amount: number) {
    for (let i = w + 1; i < w * (h - 1) - 1; i++) {
      const dx = current[i + 1] - current[i - 1] + amount * (rest[i + 1] - rest[i - 1])
      const dy = current[i + w] - current[i - w] + amount * (rest[i + w] - rest[i - w])
      const v = Math.min(1.6, Math.abs(light[i] + 0.28 * dx - 0.53 * dy))
      const spec = Math.max(0, 1 - 1.8 * (v - 1.43) ** 2)
      const glint = spec * spec * spec * spec
      const j = 4 * i
      img[j] = 1 + v * 8 + glint * 138
      img[j + 1] = 10 + v * v * 56 + glint * 154
      img[j + 2] = 59 + v * 174 + glint * 148
      img[j + 3] = 255
    }
    ctx!.putImageData(pixels, 0, 0)
  }
  function animate(now: number) {
    // Fixed time steps keep the propagation speed independent of display Hz.
    for (let s = 0; last < now && s < 5; s++, last += 1000 / 144) {
      for (let y = 1; y < h - 1; y++)
        for (let i = y * w + 1, end = i + w - 2; i < end; i++) {
          previous[i] =
            loss[i] *
            (0.48 * (current[i - 1] + current[i + 1] + current[i - w] + current[i + w]) +
              0.08 * current[i] -
              previous[i])
        }
      const swap = previous
      previous = current
      current = swap
    }
    if (now - last > 40) last = now
    if (now > until || motion.matches) {
      current.fill(0)
      previous.fill(0)
      paint(1)
      raf = 0
      return
    }
    paint(Math.max(0, 1 - Math.min(now - started, until - now) / 870))
    raf = requestAnimationFrame(animate)
  }
  paint(1)
  return {
    ripple(x: number, y: number) {
      if (motion.matches) return
      const cx = Math.round(x * w),
        cy = Math.round(y * h)
      for (let i = Math.max(1, cx - 20); i < Math.min(cx + 21, w - 1); i++) {
        for (let j = Math.max(1, cy - 20); j < Math.min(cy + 21, h - 1); j++) {
          const d = Math.hypot(i - cx, j - cy)
          current[j * w + i] += 6.6 * Math.cos(d * 0.35) * Math.exp((-d * d) / 86)
        }
      }
      until = performance.now() + 3500
      if (raf) return
      started = last = performance.now()
      raf = requestAnimationFrame(animate)
    },
    close() {
      cancelAnimationFrame(raf)
    },
  }
}

function waterVoice() {
  const audio = new AudioContext()
  const master = audio.createGain()
  master.gain.value = 0.21
  master.connect(audio.destination)
  const mix = audio.createDynamicsCompressor()
  mix.connect(master)
  return {
    play(index: number, height: number) {
      if (audio.state !== 'running') void audio.resume().catch(() => {})
      const now = audio.currentTime
      const fundamental = 261.6256 * 2 ** (semitones[index] / 12)
      const pan = audio.createStereoPanner()
      pan.pan.value = (index - 2.5) * 0.19
      pan.connect(mix)
      // Small, fast pitch drop for the attack. Play near the top for a brighter note.
      for (const [mult, gain, length] of [
        [1, 0.6, 2.75],
        [2.009, 0.18 * (1 - height * 0.7), 1.6],
        [3.02, 0.09 * (1 - height), 0.55],
        [4.91, 0.025, 0.21],
      ]) {
        const osc = audio.createOscillator(),
          level = audio.createGain()
        osc.frequency.setValueAtTime(fundamental * mult * (1.04 - 0.025 * height), now)
        osc.frequency.exponentialRampToValueAtTime(fundamental * mult, now + 0.046)
        level.gain.setValueAtTime(0.0001, now)
        level.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain), now + 0.015)
        level.gain.exponentialRampToValueAtTime(0.0001, now + length)
        osc.connect(level).connect(pan)
        osc.start(now)
        osc.stop(now + length)
      }
    },
    mute(value: boolean) {
      master.gain.setTargetAtTime(value ? 0 : 0.21, audio.currentTime, 0.01)
    },
    close() {
      void audio.close().catch(() => {})
    },
  }
}

export function Water() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const play = useRef<(i: number, x?: number, y?: number) => void>(() => {})
  const instrument = useRef<ReturnType<typeof waterVoice> | null>(null)
  const silent = useRef(false)
  const pointers = useRef(new Map<number, number>())
  const [muted, setMuted] = useState(false)
  const [label, setLabel] = useState('C major pentatonic')

  useEffect(() => {
    const surface = canvas.current!
    const pool = makePool(surface)
    const owner = surface.closest('dialog,[role="dialog"]')
    const pads = surface.parentElement!.querySelectorAll('button')
    const timers: number[] = []
    play.current = (i, x = (i + 0.5) / keys.length, y = 0.47) => {
      pool?.ripple(x, y)
      setLabel('Playing ' + names[i])
      pads[i].classList.add('lit')
      clearTimeout(timers[i])
      timers[i] = window.setTimeout(() => pads[i].classList.remove('lit'), 380)
      if (silent.current) return
      try {
        const voice = (instrument.current ??= waterVoice())
        voice.play(i, y)
      } catch {
        setLabel('Audio unavailable')
      }
    }
    function keydown(e: KeyboardEvent) {
      if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || e.isComposing || e.defaultPrevented) return
      if (owner && !owner.contains(document.activeElement)) return
      if ((e.target as Element)?.closest('input, textarea, select, [contenteditable]')) return
      const i = keys.indexOf(e.key.toUpperCase())
      if (i < 0) return
      e.preventDefault()
      play.current(i)
    }
    window.addEventListener('keydown', keydown)
    return () => {
      timers.forEach(clearTimeout)
      pool?.close()
      instrument.current?.close()
      instrument.current = null
      window.removeEventListener('keydown', keydown)
    }
  }, [])

  function strike(e: PointerEvent<HTMLDivElement>) {
    if (e.type === 'pointerdown') {
      if (e.button !== 0) return
      e.currentTarget.setPointerCapture(e.pointerId)
    } else if (!pointers.current.has(e.pointerId)) return
    const r = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width,
      y = (e.clientY - r.top) / r.height
    if (x < 0 || x > 1 || y < 0 || y > 1) return
    const i = Math.min(keys.length - 1, Math.floor(x * keys.length))
    if (pointers.current.get(e.pointerId) === i) return
    pointers.current.set(e.pointerId, i)
    play.current(i, x, y)
  }
  function release(e: PointerEvent<HTMLDivElement>) {
    pointers.current.delete(e.pointerId)
  }
  function toggleSound() {
    silent.current = !silent.current
    instrument.current?.mute(silent.current)
    setMuted(silent.current)
  }
  return (
    <div className="cj-exhibit">
      <p>Tap the water or play the letter keys. Slide across the pool to run up the scale.</p>
      <div className="ex-pool">
        <canvas ref={canvas} width={576} height={306} aria-hidden="true" />
        <div
          className="ex-keys"
          onPointerDown={strike}
          onPointerMove={strike}
          onPointerUp={release}
          onPointerCancel={release}
          onLostPointerCapture={release}
          role="group"
          aria-label="Play notes"
        >
          {keys.map((k, i) => (
            <button
              key={k}
              type="button"
              aria-keyshortcuts={k}
              aria-label={'Play ' + names[i] + ' with ' + k}
              onClick={(e) => {
                if (e.detail === 0) play.current(i)
              }}
            >
              <span>{k}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="ex-bar">
        <output>{label}</output>
        <button type="button" className="ex-secondary" onClick={toggleSound}>
          {muted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
          {muted ? 'Unmute' : 'Mute'}
        </button>
      </div>
    </div>
  )
}
