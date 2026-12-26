import type { Frame } from './player'

// Orthographic projection of twin wire rails and a return lift. The camera
// rotates independently of the bearings. Draw each segment in depth order.
export const marbles: Frame = (g, t) => {
  const tau = 2 * Math.PI,
    distance = t * tau
  const bg = g.createRadialGradient(690, 100, 100, 560, 300, 620)
  bg.addColorStop(0, '#ff8262')
  bg.addColorStop(1, '#b4152d')
  g.fillStyle = bg
  g.fillRect(0, 0, 960, 540)

  const shadow = g.createRadialGradient(464, 454, 60, 464, 454, 301)
  shadow.addColorStop(0, '#5805109c')
  shadow.addColorStop(1, '#58051000')
  g.save()
  g.translate(0, 225)
  g.scale(1, 0.5)
  g.fillStyle = shadow
  g.fillRect(0, 100, 960, 640)
  g.restore()

  function ball(x: number, y: number, r: number) {
    const steel = g.createRadialGradient(x - r * 0.19, y - r * 0.44, 0.01, x, y, r)
    steel.addColorStop(0, '#fff')
    steel.addColorStop(0.13, '#faffff')
    steel.addColorStop(0.18, '#bdcede')
    steel.addColorStop(0.4, '#334556')
    steel.addColorStop(0.61, '#151d27')
    steel.addColorStop(0.65, '#6f3533')
    steel.addColorStop(0.8, '#ff7758')
    steel.addColorStop(0.9, '#d7dadd')
    steel.addColorStop(1, '#25252b')
    g.fillStyle = steel
    g.beginPath()
    g.arc(x, y, r, 0, tau)
    g.fill()
    g.fillStyle = 'white'
    g.beginPath()
    g.ellipse(x - r * 0.52, y - r * 0.41, r * 0.35, r * 0.105, -0.86, 0, tau)
    g.fill()
  }
  function wire(x: number, y: number, a: number, b: number, size: number) {
    g.lineCap = 'round'
    for (const [color, shift, w] of [
      ['#3e2122', 1, 1],
      ['#9ca1ab', 0, 0.78],
      ['#faf8ef', -0.12, 0.29],
    ] as const) {
      g.strokeStyle = color
      g.lineWidth = size * w
      g.beginPath()
      g.moveTo(x + shift, y + shift)
      g.lineTo(a + shift, b + shift)
      g.stroke()
    }
  }
  const draw: [number, () => void][] = []
  const poles = [0.03, 0.28, 0.53, 0.78]
  for (const pos of poles) {
    const angle = (pos + 0.07) * tau - distance
    const x = 480 + 320 * Math.cos(angle),
      z = Math.sin(angle)
    draw.push([
      z * 320,
      () => {
        wire(x, 92 + z * 54, x, 448 + z * 64, 14)
        ball(x, 92 + z * 54, 14)
        ball(x, 448 + z * 64, 14)
      },
    ])
  }
  draw.push([
    0,
    () => {
      wire(480, 88, 480, 432, 56)
      ball(480, 88, 38)
    },
  ])

  for (const r of [256, 298]) {
    for (let j = 0; j < 360; j++) {
      const a = (tau * 3 * j) / 360 - distance
      const b = (tau * 3 * (j + 1)) / 360 - distance
      draw.push([
        r * Math.sin(a),
        () =>
          wire(
            480 + r * Math.cos(a),
            126 + (304 * j) / 360 + r * 0.2 * Math.sin(a),
            480 + r * Math.cos(b),
            126 + (304 * (j + 1)) / 360 + r * 0.2 * Math.sin(b),
            8
          ),
      ])
    }
  }
  // A pair of narrow elevator guides spans the gap between the rail ends.
  for (let j = 0; j < 60; j++) {
    const a = (Math.PI * j) / 60,
      b = (Math.PI * (j + 1)) / 60
    const u = 277 - 207 * Math.sin(a),
      v = 277 - 207 * Math.sin(b)
    for (const side of [-1, 1]) {
      const z = -u * Math.sin(distance) + side * 18 * Math.cos(distance)
      const zNext = -v * Math.sin(distance) + side * 18 * Math.cos(distance)
      draw.push([
        z,
        () =>
          wire(
            480 + u * Math.cos(distance) + side * 18 * Math.sin(distance),
            278 + 152 * Math.cos(a) + 0.2 * z,
            480 + v * Math.cos(distance) + side * 18 * Math.sin(distance),
            278 + 152 * Math.cos(b) + 0.2 * zNext,
            6
          ),
      ])
    }
  }
  for (let j = 0; j < 6; j++) {
    const phase = (t + j / 6) % 1
    const travel = Math.min(1, phase / 0.89)
    const angle = 3 * tau * travel - distance
    const r = phase > 0.89 ? 277 - 207 * Math.sin(((phase - 0.89) * Math.PI) / 0.11) : 277
    const lift = phase > 0.89 ? 0.5 - 0.5 * Math.cos(((1 - phase) * Math.PI) / 0.11) : travel
    const z = r * Math.sin(angle)
    draw.push([z, () => ball(480 + r * Math.cos(angle), 100 + 304 * lift + 0.2 * z, 33)])
  }
  draw.sort(([a], [b]) => a - b)
  for (const [, piece] of draw) piece()
}
