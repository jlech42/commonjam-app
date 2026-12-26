import { useRef, useEffect, useState, type ReactNode } from 'react'
import { Download, RotateCcw } from 'lucide-react'
import type { Frame } from './player'

export function saveArt(canvas: HTMLCanvasElement, name: string) {
  const link = document.createElement('a')
  link.download = 'commonjam-' + name + '.png'
  link.href = canvas.toDataURL('image/png')
  link.click()
}

export function Slider({
  label,
  value,
  onValue,
  min = 0,
  max = 100,
  step = 1,
  suffix = '',
}: {
  label: string
  value: number
  onValue: (value: number) => void
  min?: number
  max?: number
  step?: number
  suffix?: string
}) {
  return (
    <label className="ex-bar">
      {label}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onValue(e.currentTarget.valueAsNumber)}
      />
      <output>
        {value}
        {suffix}
      </output>
    </label>
  )
}

interface StudioProps {
  id: string
  label: string
  description: string
  range: [string, number, number, number, number?, string?]
  draw: Frame
  children?: ReactNode
}

export function Studio({ id, label, description, range, draw, children }: StudioProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [title, min, max, start, step, suffix] = range
  const [value, change] = useState(start)
  useEffect(() => {
    const c = canvas.current!.getContext('2d')
    if (!c) return
    c.save()
    draw(c, value)
    c.restore()
  }, [draw, value])

  return (
    <div className="cj-exhibit">
      <p>{description}</p>
      <canvas ref={canvas} width={960} height={540} role="img" aria-label={label} />
      <Slider label={title} value={value} min={min} max={max} step={step} suffix={suffix} onValue={change} />
      {children}
      <div className="ex-bar">
        <button
          type="button"
          className="ex-secondary"
          onClick={() => change(start)}
          disabled={value === start}
        >
          <RotateCcw aria-hidden="true" /> Reset
        </button>
        <button type="button" className="ex-primary" onClick={() => saveArt(canvas.current!, id)}>
          <Download aria-hidden="true" /> Save PNG
        </button>
      </div>
    </div>
  )
}
