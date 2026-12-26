import { useEffect, useRef, useState } from 'react'
import { Bell, Footprints, Hand, Lightbulb, Play, Square } from 'lucide-react'

const sounds = ['Footstep', 'Clap', 'Bike bell', 'Crosswalk']
const icons = [Footprints, Hand, Bell, Lightbulb]
const pattern = [[0], [3], [1], [0, 3], [0], [2], [1, 3], [3]]

function hit(ctx: AudioContext, i: number) {
  const now = ctx.currentTime
  function tone(frequency: number, end: number, length: number, volume: number) {
    const osc = ctx.createOscillator(),
      amp = ctx.createGain()
    osc.frequency.setValueAtTime(frequency, now)
    osc.frequency.exponentialRampToValueAtTime(end, now + 0.09)
    amp.gain.setValueAtTime(0.0001, now)
    amp.gain.linearRampToValueAtTime(volume, now + 0.005)
    amp.gain.exponentialRampToValueAtTime(0.0001, now + length)
    osc.connect(amp).connect(ctx.destination)
    osc.start(now)
    osc.stop(now + length)
  }
  if (i === 2) {
    tone(1280, 1281, 1.3, 0.115)
    tone(2037, 2035, 1.04, 0.047)
    tone(1291, 1292, 0.87, 0.073)
  } else if (i === 3) {
    tone(859, 859, 0.12, 0.109)
    tone(1718, 1718, 0.1, 0.031)
  } else {
    if (!i) tone(147, 46, 0.35, 0.28)
    const buffer = ctx.createBuffer(1, Math.floor(0.2 * ctx.sampleRate), ctx.sampleRate)
    const samples = buffer.getChannelData(0)
    for (let k = 0; k < samples.length; k++) samples[k] = Math.random() * 2 - 1
    for (const offset of i ? [0, 0.012, 0.028] : [0, 0.047]) {
      const source = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter(),
        amp = ctx.createGain()
      source.buffer = buffer
      filter.type = 'bandpass'
      filter.frequency.value = i ? 1730 : 514
      amp.gain.setValueAtTime(i ? 0.2 : 0.114, now + offset)
      amp.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.18)
      source.connect(filter).connect(amp).connect(ctx.destination)
      source.start(now + offset)
    }
  }
}

export function Sampler() {
  const audio = useRef<AudioContext | null>(null)
  const [loop, setLoop] = useState(false)
  const [beat, setBeat] = useState(-1)
  const [error, fail] = useState(false)
  function play(i: number) {
    try {
      const ctx = (audio.current ??= new AudioContext())
      if (ctx.state !== 'running') void ctx.resume().catch(() => fail(true))
      hit(ctx, i)
    } catch {
      fail(true)
    }
  }
  useEffect(() => {
    return () => {
      void audio.current?.close()
      audio.current = null
    }
  }, [])
  useEffect(() => {
    if (!loop) return
    let step = 0
    const visibility = () => {
      if (document.hidden) {
        setLoop(false)
        setBeat(-1)
      }
    }
    document.addEventListener('visibilitychange', visibility)
    const tick = window.setInterval(() => {
      step = (step + 1) % pattern.length
      setBeat(step)
      pattern[step].forEach(play)
    }, 278)
    return () => {
      clearInterval(tick)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [loop])

  return (
    <div className="cj-exhibit">
      <p>Tap the pads to play street sounds. Add a loop for a backing beat.</p>
      <div className="ex-sampler">
        <div className="ex-seq" aria-hidden="true">
          {pattern.map((_, i) => (
            <span key={i} data-active={beat === i} />
          ))}
        </div>
        <div className="ex-pads">
          {icons.map((Icon, i) => (
            <button
              key={i}
              type="button"
              data-active={pattern[beat]?.includes(i)}
              onPointerDown={(e) => {
                if (!e.button) play(i)
              }}
              onClick={(e) => {
                if (!e.detail) play(i)
              }}
            >
              <Icon aria-hidden="true" />
              {sounds[i]}
            </button>
          ))}
        </div>
      </div>
      <div className="ex-bar">
        <button
          type="button"
          className="ex-primary"
          onClick={() => {
            if (!loop) {
              play(0)
              setBeat(0)
            } else setBeat(-1)
            setLoop(!loop)
          }}
        >
          {loop ? <Square /> : <Play />}
          {loop ? 'Stop loop' : 'Play loop'}
        </button>
        <output>{error ? 'Audio unavailable' : 'Synthesized · 108 BPM'}</output>
      </div>
    </div>
  )
}
