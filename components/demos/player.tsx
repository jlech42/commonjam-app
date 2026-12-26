import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'

export type Frame = (ctx: CanvasRenderingContext2D, fraction: number) => void

interface PlayerProps {
  length: number
  frame: Frame
  label: string
  chapters: [number, string][]
  children?: ReactNode
}

const clock = (seconds: number) => '0:' + String(Math.floor(seconds)).padStart(2, '0')

// Mounted only when someone chooses Watch. Each frame is a function of time,
// so seeking, replay, and using the arrow keys work for all three exhibits.
export function Player({ length, frame, label, chapters, children }: PlayerProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(
    () => typeof window !== 'undefined' && !matchMedia('(prefers-reduced-motion: reduce)').matches
  )
  const position = useRef(0)
  const ended = time >= length
  useEffect(() => {
    const ctx = canvas.current!.getContext('2d')
    if (ctx) frame(ctx, time / length)
  }, [time, length, frame])
  useEffect(() => {
    if (!playing) return
    let request = 0,
      previous = performance.now()
    function step(now: number) {
      if (now - previous >= 1000 / 30 - 1) {
        position.current = Math.min(length, position.current + (now - previous) / 1000)
        previous = now
        setTime(position.current)
      }
      if (position.current < length) request = requestAnimationFrame(step)
      else setPlaying(false)
    }
    function visibility() {
      if (document.hidden) setPlaying(false)
    }
    document.addEventListener('visibilitychange', visibility)
    request = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(request)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [length, playing])

  function seek(value: number) {
    position.current = value
    setTime(value)
    if (value >= length) setPlaying(false)
  }
  let caption = ''
  for (const [at, text] of chapters) if (at <= time) caption = text
  return (
    <div className="cj-exhibit">
      <div className="ex-film">
        {children}
        <canvas ref={canvas} width={960} height={540} aria-label={label} role="img" />
      </div>
      <div className="ex-bar ex-transport">
        <button
          type="button"
          className="ex-primary"
          aria-label={ended ? 'Replay' : playing ? 'Pause' : 'Play'}
          onClick={() => {
            if (ended) seek(0)
            setPlaying(!playing)
          }}
        >
          {ended ? <RotateCcw /> : playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
        </button>
        <input
          type="range"
          aria-label="Playback position"
          min="0"
          max={length}
          step={0.1}
          value={time}
          aria-valuetext={clock(time) + ' of ' + clock(length)}
          onChange={(e) => seek(e.currentTarget.valueAsNumber)}
        />
        <span>
          {clock(time)} / {clock(length)}
        </span>
      </div>
      <p className="ex-caption" aria-live="polite">
        {caption}
      </p>
    </div>
  )
}
