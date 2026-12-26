import { useState } from 'react'
import { Player, type Frame } from './player'

const scan: Frame = (g, t) => {
  g.clearRect(0, 0, 960, 540)
  const focus = t < 0.31 ? 0 : t < 0.64 ? 1 : 2
  const x = [65, 106, 337][focus],
    y = [89, 116, 184][focus]
  const w = [449, 309, 146][focus],
    h = [313, 176, 94][focus]
  g.lineWidth = 5
  g.strokeStyle = '#e2ff79'
  for (const i of [0, 1])
    for (const j of [0, 1]) {
      g.beginPath()
      g.moveTo(x + i * w + (1 - 2 * i) * 26, y + j * h)
      g.lineTo(x + i * w, y + j * h)
      g.lineTo(x + i * w, y + j * h + (1 - 2 * j) * 26)
      g.stroke()
    }
  if (t < 0.31) {
    const pos = y + h * (t / 0.31)
    const sweep = g.createLinearGradient(0, pos - 52, 0, pos)
    sweep.addColorStop(0, '#cfef6300')
    sweep.addColorStop(1, '#cfef637a')
    g.fillStyle = sweep
    g.fillRect(x, pos - 52, w, 52)
    g.fillStyle = '#e2ff79'
    g.fillRect(x, pos, w, 3)
  }
  g.fillStyle = '#0e2518'
  g.fillRect(540, 0, 420, 540)
  g.font = '700 25px monospace'
  g.fillStyle = '#cee772'
  g.fillText('ON DEVICE', 579, 75)
  g.fillStyle = '#ffffef'
  g.font = '600 46px system-ui'
  g.fillText(['Scanning…', 'Wing case', 'Antennae'][focus], 579, 208)
  g.font = '500 32px system-ui'
  g.fillText(['Leaf beetle?', 'Metallic green', 'Short segments'][focus], 579, 263)
  for (let i = 0; i < 3; i++) {
    g.fillStyle = i <= focus ? '#cee772' : '#425441'
    g.fillRect(579 + i * 116, 423, 102, 6)
  }
  g.fillStyle = '#fff9eb'
  g.font = '500 28px system-ui'
  g.fillText(t > 0.89 ? 'Compare by hand' : 'Local field guide', 579, 487)
}

export function Beetle() {
  return (
    <Player
      length={10}
      label="Field guide highlighting the wing case and antennae of a green beetle."
      chapters={[
        [0, 'The camera checks a close-up against a field guide stored on the device.'],
        [3.1, 'It picks out a metallic wing case. A second beetle has the same coloring.'],
        [6.4, 'Now compare the antennae. The guide leaves the final call to you.'],
      ]}
      frame={scan}
    >
      <span className="ex-insect" />
    </Player>
  )
}

export function Moth() {
  const [negative, setNegative] = useState(false)
  return (
    <article className="cj-exhibit ex-diary">
      <div className="ex-page">
        <div
          className="ex-moth"
          role="img"
          aria-label="A moth with long feathered antennae and white bands across its forewings."
          data-reverse={negative}
        />
        <button type="button" className="ex-secondary" onClick={() => setNegative(!negative)}>
          {negative ? 'See the print' : 'Reverse the ink'}
        </button>
      </div>
      <div>
        <small>Garden diary · No. 07</small>
        <h3>Night visitor</h3>
        <p>
          Just before midnight the porch light pulled a moth down to the window. I watched it comb the glass
          with both antennae, then settle on a pane above my head.
        </p>
        <p>
          In the morning all I had was one blurry photograph. It took three tries to cut the wings. The first
          block taught me to leave the white band uneven. The second lost a whole antenna.
        </p>
        <p>For the third I let the grain do most of the work.</p>
      </div>
    </article>
  )
}
