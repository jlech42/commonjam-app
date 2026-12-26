import type { Frame } from './player'

const { PI, cos, sin } = Math
const smooth = (n: number) => (n = Math.min(1, Math.max(0, n))) * n * (3 - 2 * n)
const stone = '#845134',
  brass = '#d8994e',
  iron = '#392626',
  glow = '#fff0bc'
const arcSteps = 28
const ribs = Array.from({ length: arcSteps + 1 }, (_, i) => [
  cos((i * PI) / arcSteps),
  sin((i * PI) / arcSteps),
])

// Camera moving down the west stair through successive iron bays. A shifted
// lens keeps verticals upright as the viewer looks up toward the clock.
export const station: Frame = (g, t) => {
  const eye = 5.3 - 3.6 * smooth(t * 3.1)
  const travel = (1.22 * t - 0.22 * t ** 5) * 23
  const offset = -1.26 + 3.24 * smooth(t * 1.4) - 2.1 * smooth(t * 3 - 2)
  const horizon = 178 + 79 * smooth(t * 3) + 217 * smooth((t - 0.45) * 1.96)
  const f = 485
  const fill = (x: number, y: number, w: number, h: number, color: string | CanvasGradient) => {
    g.fillStyle = color
    g.fillRect(x, y, w, h)
  }
  const line = (x: number, y: number, u: number, v: number, width: number, color: string) => {
    g.strokeStyle = color
    g.lineWidth = width
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(u, v)
    g.stroke()
  }
  const scale = (z: number) => f / Math.max(0.22, z - travel)
  const X = (x: number, z: number) => 480 + (x - offset) * scale(z)
  const Y = (y: number, z: number) => horizon + (eye - y) * scale(z)
  const gradient = g.createLinearGradient(0, 0, 0, 540)
  gradient.addColorStop(0, '#825751')
  gradient.addColorStop(0.37, '#fff1ce')
  gradient.addColorStop(0.67, '#ffd291')
  gradient.addColorStop(1, '#53302b')
  fill(0, 0, 960, 540, gradient)

  // Marble pavement, shadows and reflections.
  const floor = g.createLinearGradient(0, horizon, 80, 600)
  floor.addColorStop(0, '#ffd097')
  floor.addColorStop(1, '#753e29')
  fill(0, horizon, 960, 540, floor)
  for (let x = -11; x <= 11; x++) line(480, horizon, X(x, travel + 1), Y(0, travel + 1), 0.85, '#652b2155')
  for (let z = 85; z > travel + 1; z--) {
    line(0, Y(0, z), 960, Y(0, z), 0.65, '#48212459')
    if (z % 7 === 0) {
      g.beginPath()
      g.moveTo(X(-12, z + 6), Y(0, z + 6))
      g.lineTo(X(12, z), Y(0, z))
      g.lineTo(X(12, z + 1.2), Y(0, z + 1.2))
      g.lineTo(X(-12, z + 7.2), Y(0, z + 7.2))
      g.fillStyle = '#63321940'
      g.fill()
    }
  }
  for (const dir of [-1, 1]) {
    for (const edge of [3.28, 3.38, 8.1, 8.4])
      line(480, horizon, X(dir * edge, travel + 1), Y(0, travel + 1), 2, '#62301e94')
  }

  // Barrel vault. Coordinates here are metres in the cross section of each bay.
  function arch(x: number, y: number, r: number, width: number, color: string) {
    g.strokeStyle = color
    g.lineWidth = width
    g.beginPath()
    g.arc(x, y, r, 0, PI)
    g.stroke()
  }
  function clock() {
    line(0, 18.7, 0, 10.1, 0.085, iron)
    line(-2.4, 18.5, -0.86, 11.27, 0.064, iron)
    line(2.4, 18.5, 0.86, 11.27, 0.064, iron)
    g.save()
    g.translate(0, 9.84)
    g.beginPath()
    g.arc(0, 0, 1.76, 0, 2 * PI)
    g.fillStyle = glow
    g.fill()
    g.lineWidth = 0.25
    g.strokeStyle = iron
    g.stroke()
    g.lineWidth = 0.036
    g.strokeStyle = brass
    g.stroke()
    for (let i = 0; i < 60; i++) {
      g.rotate(PI / 30)
      const hour = i % 5 === 0
      line(0, 1.49, 0, hour ? 1.24 : 1.41, hour ? 0.086 : 0.029, iron)
    }
    line(0, 0, -0.68, 0.61, 0.12, iron)
    line(0, 0, 0.93, 0.8, 0.065, iron)
    g.restore()
  }
  function column(s: number) {
    const shaft = g.createLinearGradient(-0.6, 0, 0.6, 0)
    shaft.addColorStop(0, '#432222')
    shaft.addColorStop(0.58, '#c28650')
    shaft.addColorStop(0.87, '#f4c385')
    shaft.addColorStop(1, '#965732')
    fill(-0.53, 0, 1.06, 8.9, shaft)
    for (let j = -3; j <= 3; j++) fill(0.142 * j, 1, 0.037, 6.9, '#4d272952')
    for (const [y, w, h] of [
      [0, 1.78, 0.27],
      [0.28, 1.53, 0.62],
      [0.9, 1.64, 0.13],
      [1.05, 1.24, 0.18],
      [7.85, 1.3, 0.17],
      [8.05, 1.51, 0.39],
      [8.45, 1.7, 0.17],
      [8.62, 1.88, 0.34],
    ]) {
      fill(-w / 2, y, w, h, shaft)
      fill(-w / 2, y, w, 0.055, iron)
      fill(-w / 2, y + h - 0.044, w, 0.044, '#ffd69d')
    }
    line(0, 5, -1.37, 5, 0.085, iron)
    line(0, 4.37, -0.97, 5, 0.066, iron)
    line(-1.24, 5, -1.24, 4.68, 0.05, iron)
    if (s > 6) {
      const glass = g.createRadialGradient(-1.24, 4.42, 0, -1.24, 4.42, 0.98)
      glass.addColorStop(0, '#fffde4')
      glass.addColorStop(0.25, glow)
      glass.addColorStop(0.27, '#ffbe5770')
      glass.addColorStop(1, '#ffb45200')
      fill(-2.24, 3.42, 2, 2, glass)
    }
  }
  // Back-to-front drawing with finer glazing bars between each pair of trusses.
  for (let b = 12; b > 0; b--) {
    const z = b * 7
    if (z < travel + 1) break
    const s = scale(z)
    g.save()
    g.translate(X(0, z), Y(0, z))
    g.scale(s, -s)
    if (b === 12) {
      fill(-11, 0, 22, 9, stone)
      for (let x = -8; x <= 8; x += 4) {
        fill(x - 1.2, 0, 2.4, 5, iron)
        arch(x, 5, 1.2, 0.32, brass)
      }
      for (let x = -9; x <= 9; x++) line(x, 9, x, 9 + Math.sqrt(100 - x * x), 0.12, iron)
    }
    if (b < 12) {
      const ratio = scale(z + 7) / s
      const rx = offset * (1 - ratio),
        ry = eye * (1 - ratio)
      for (const [dx, dy] of ribs) {
        const x = dx * 10,
          y = 9 + dy * 10
        line(x, y, rx + x * ratio, ry + y * ratio, 0.064, iron)
      }
      for (let j = 1; j < 6; j++) {
        const u = scale(z + (j * 7) / 6) / s
        arch(offset * (1 - u), eye * (1 - u) + 9 * u, u * 10, 0.033, stone)
      }
      for (const dir of [-1, 1]) {
        g.save()
        g.scale(dir, 1)
        const x = dir * rx + ratio * 10
        g.fillStyle = '#6a3925'
        g.beginPath()
        g.moveTo(10, 0)
        g.lineTo(10, 9)
        g.lineTo(x, ry + 9 * ratio)
        g.lineTo(x, ry)
        g.fill()
        for (let k = 1; k < 10; k++) {
          const m = scale(z + k * 0.7) / s
          const px = offset * dir * (1 - m) + m * 10
          const py = eye * (1 - m)
          line(px, py + 0.9 * m, px, py + 8.5 * m, 0.067, k === 5 ? iron : '#e1a66c')
          if (k === 2 || k === 8) line(px, py + 5 * m, px, py + 8.5 * m, 0.13, glow)
        }
        for (const y of [0.7, 4.5, 4.75, 7.85, 8.8, 9]) line(10, y, x, ry + y * ratio, 0.1, iron)
        g.restore()
      }
    }
    arch(0, 9, 9.96, 0.22, iron)
    arch(0, 9, 9.09, 0.25, iron)
    arch(0, 9, 8.92, 0.045, brass)
    for (let j = 1; j <= arcSteps; j++) {
      const [x, y] = ribs[j],
        [u, v] = ribs[j - 1]
      line(10 * x, 9 + 10 * y, 9 * x, 9 + 9 * y, 0.075, iron)
      line(10 * x, 9 + 10 * y, 9 * u, 9 + 9 * v, 0.06, iron)
      line(9 * x, 9 + 9 * y, 10 * u, 9 + 10 * v, 0.06, iron)
    }
    for (const dir of [-1, 1]) {
      g.save()
      g.translate(9.48 * dir, 0)
      g.scale(dir, 1)
      column(s)
      g.restore()
    }
    if (b === 5) clock()
    g.restore()
    if (b > 6) fill(0, 0, 960, 540, '#ffda980f')
  }
  // Silhouettes are a metre-and-a-half scale reference for the vault.
  for (const [x, z, w] of [
    [3.9, 62, 0.96],
    [-4, 58, 1],
    [-4.7, 57, 0.98],
    [-2.4, 52, 1],
    [4.4, 48, 0.88],
    [4.9, 48, 0.98],
    [-6, 42, 1.04],
    [6.4, 36, 1],
    [5.8, 35, 0.94],
    [-4.5, 28, 0.93],
    [4.3, 19, 0.97],
    [-5, 15, 1],
  ]) {
    if (z <= travel + 1) continue
    const s = scale(z) * w
    g.save()
    g.translate(X(x, z), Y(0, z))
    g.scale(s, -s)
    line(-0.05, 0, 1.8, 0.04, 0.085, '#3f211942')
    g.fillStyle = z > 47 ? '#ad6f43' : '#502f2b'
    fill(-0.13, 0, 0.094, 0.63, g.fillStyle)
    fill(0.036, 0, 0.094, 0.63, g.fillStyle)
    g.beginPath()
    g.arc(0, 1.59, 0.121, 0, PI * 2)
    g.fill()
    fill(-0.22, 1.66, 0.44, 0.053, g.fillStyle)
    fill(-0.12, 1.66, 0.24, 0.135, g.fillStyle)
    g.beginPath()
    g.moveTo(-0.24, 0.44)
    g.lineTo(-0.18, 1.41)
    g.quadraticCurveTo(0, 1.63, 0.18, 1.41)
    g.lineTo(0.24, 0.44)
    g.fill()
    g.restore()
  }
  // Descent from the west stair. The balustrade converges with the floor.
  const stair = (z: number) => 3.6 * (1 - smooth(z / 8.7))
  for (let z = 9; z > travel + 0.12; z -= 0.3) {
    const y = stair(z),
      x = X(-2.56, z),
      w = 5.12 * scale(z)
    fill(x, Y(y, z), w, Y(stair(z - 0.3), z - 0.3) - Y(y, z), stone)
    fill(x, Y(y, z), w, 0.028 * scale(z), glow)
    for (const sign of [-1, 1]) {
      const a = X(sign * 2.56, z)
      line(a, Y(y, z), a, Y(y + 1.02, z), 0.077 * scale(z), iron)
      line(
        a,
        Y(y + 1.02, z),
        X(sign * 2.56, z - 0.3),
        Y(stair(z - 0.3) + 1.02, z - 0.3),
        0.167 * scale(z),
        stone
      )
      line(
        a,
        Y(y + 1.1, z),
        X(sign * 2.56, z - 0.3),
        Y(stair(z - 0.3) + 1.1, z - 0.3),
        0.026 * scale(z),
        glow
      )
    }
  }
  g.save()
  g.globalCompositeOperation = 'screen'
  for (let i = 0; i < 5; i++) {
    const x = 170 + 57 * i + 16 * sin(t * PI)
    const sun = g.createLinearGradient(x, 0, x + 318, 446)
    sun.addColorStop(0, '#ffae4549')
    sun.addColorStop(1, '#ffae4500')
    g.beginPath()
    g.moveTo(x, 0)
    g.lineTo(x + 40, 0)
    g.lineTo(x + 345, 446)
    g.lineTo(x + 282, 446)
    g.fillStyle = sun
    g.fill()
  }
  g.restore()
  const sunshine = g.createRadialGradient(230, 90, 0, 230, 90, 458)
  sunshine.addColorStop(0, '#ffdf9b82')
  sunshine.addColorStop(1, '#f9a25900')
  fill(0, 0, 960, 540, sunshine)
  const shade = g.createRadialGradient(480, 280, 210, 480, 280, 568)
  shade.addColorStop(0, '#2e181000')
  shade.addColorStop(1, '#26172c98')
  fill(0, 0, 960, 540, shade)
}
