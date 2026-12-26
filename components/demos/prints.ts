import type { Frame } from './player'
const { PI, sin, cos } = Math
const tau = PI * 2

function disc(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  g.fillStyle = color
  g.beginPath()
  g.arc(x, y, r, 0, tau)
  g.fill()
}
function paper(g: CanvasRenderingContext2D, c: string) {
  g.fillStyle = c
  g.fillRect(0, 0, 960, 540)
}
function grain(g: CanvasRenderingContext2D, strength: number) {
  g.resetTransform()
  const plate = g.getImageData(0, 0, 960, 540)
  let seed = 12287
  for (let j = 0; j < plate.data.length; j += 4) {
    seed = (Math.imul(16807, seed) + 43) >>> 0
    const noise = (seed / 4294967296 - 0.5) * strength
    for (let k = j; k < j + 3; k++) plate.data[k] += noise
  }
  g.putImageData(plate, 0, 0)
}

export const orbit: Frame = (g, teeth) => {
  paper(g, '#0c020a')
  g.translate(480, 270)
  const divisor = (a: number, b: number): number => (b ? divisor(b, a % b) : a)
  const loops = 12 / divisor(teeth, 12)
  const ratio = teeth / 12
  g.beginPath()
  for (let i = 0; i <= 720 * loops; i++) {
    const t = (i * tau) / 720
    g.lineTo(152 * cos(t) + 102 * cos(t * ratio), 152 * sin(t) - 102 * sin(t * ratio))
  }
  for (const [w, color] of [
    [16, '#ee006525'],
    [9, '#ff127535'],
    [5, '#ff2989a0'],
    [2.8, '#ff2886'],
    [1.22, '#ffcaeb'],
  ] as const) {
    g.lineWidth = w
    g.strokeStyle = color
    g.stroke()
  }
}

export const riso: Frame = (g, offset) => {
  paper(g, '#faf2dd')
  g.globalCompositeOperation = 'multiply'
  for (const dir of [-1, 1]) {
    g.save()
    g.translate(480 + dir * offset, 270)
    g.rotate(dir === 1 ? 0 : PI)
    const ink = dir === 1 ? '#ff3045' : '#2159f7'
    disc(g, 64, -64, 144, ink)
    disc(g, -64, 64, 144, ink)
    g.fillStyle = ink
    g.beginPath()
    g.moveTo(176, -237)
    g.lineTo(308, 3)
    g.lineTo(44, 3)
    g.fill()
    g.restore()
  }
  g.globalCompositeOperation = 'source-over'
  grain(g, 96)
}

export const daisy: Frame = (g, angle) => {
  const field = g.createRadialGradient(410, 114, 20, 480, 270, 548)
  field.addColorStop(0, '#a9cd40')
  field.addColorStop(1, '#063c26')
  g.fillStyle = field
  g.fillRect(0, 0, 960, 540)
  g.translate(480, 270)
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 22; i++) {
      g.rotate(tau / 22 + 0.008)
      const len = 102 + sin(i * 6 + 21) * 8 - j * 14
      const petal = g.createLinearGradient(0, 67, 0, 237)
      petal.addColorStop(0, '#da9424')
      petal.addColorStop(0.52, j ? '#eee6d5' : '#afaba0')
      petal.addColorStop(1, '#fff9ee')
      g.fillStyle = petal
      g.beginPath()
      g.ellipse(0, 153, len * 0.25, len, 0.013 * sin(i), 0, tau)
      g.fill()
    }
  disc(g, 0, 0, 130, '#aa5010')
  for (let i = 0; i < 530; i++) {
    const a = (angle * i * PI) / 180
    const r = 5.45 * Math.sqrt(i)
    const x = cos(a) * r,
      y = sin(a) * r
    disc(g, x, y, 5.77, '#823610')
    disc(g, x, y - 1.36, 4.94, 'hsl(' + (36 + 8 * sin(i * 6.01)) + ' 97% 54%)')
    disc(g, x - 1.1, y - 2.6, 2.13, '#ffe376')
  }
  grain(g, 26)
}

export const wings: Frame = (g, angle) => {
  paper(g, '#08152d')
  g.translate(480, 270)
  for (let layer = 0; layer < 3; layer++) {
    g.save()
    g.rotate(((angle * 0.65 + layer * 17) * PI) / 180)
    g.scale(1 - layer * 0.32, 1 - layer * 0.32)
    for (let j = 0; j < 12; j++) {
      g.rotate(tau / 12)
      for (const side of [-1, 1]) {
        g.save()
        g.scale(side, 1)
        g.rotate(angle * 0.008)
        g.translate(0, 98)
        const blue = (j + layer) % 2
        const pigment = g.createLinearGradient(0, 0, 48, 150)
        pigment.addColorStop(0, blue ? '#15229c' : '#ff4419')
        pigment.addColorStop(0.72, blue ? '#7cdfff' : '#ffdc23')
        pigment.addColorStop(0.93, blue ? '#224fd3' : '#ff6c00')
        g.fillStyle = pigment
        g.strokeStyle = '#100b21'
        g.lineWidth = 5
        g.beginPath()
        g.moveTo(0, 0)
        g.bezierCurveTo(-6, 59, 5, 148, 51, 148)
        g.bezierCurveTo(86, 148, 48, 32, 0, 0)
        g.fill()
        g.stroke()
        g.clip()
        g.lineWidth = 1.6
        for (let k = 0; k < 5; k++) {
          g.beginPath()
          g.moveTo(0, 0)
          g.quadraticCurveTo(14, 71, 16 + 17 * k, 159 - k * 10)
          g.stroke()
          disc(g, 27 + k * 6.9, 134 - 3 * (k - 3) ** 2, 3.65, 'white')
        }
        g.restore()
      }
    }
    g.restore()
  }
  disc(g, 0, 0, 34, '#ffb502')
  disc(g, 0, 0, 22, '#fff09f')
}

export const fold: Frame = (g, value) => {
  paper(g, '#ffdf34')
  const t = value / 100,
    wing = t * t,
    open = Math.min(1, t * 1.32)
  g.translate(465, 297)
  g.rotate(t * -0.17)
  g.fillStyle = '#cd831b'
  g.beginPath()
  g.ellipse(-16, 188, 205 - 70 * t, 18, 0, 0, tau)
  g.fill()
  function panel(col: string, ...points: number[][]) {
    g.beginPath()
    for (const [x0, y0, x1, y1] of points) g.lineTo(x0 + open * (x1 - x0), y0 + open * (y1 - y0))
    g.fillStyle = col
    g.fill()
  }
  panel('#0a2691', [-300, 122, -232, 39], [0, -248, -367, -129], [0, 122, 73, 36])
  panel('#1379ff', [-300, 122, -351, 138], [0, 122, 61, 37], [0, -4, -39, -12])
  panel('#1638c8', [0, -248, -68, -31 - 247 * wing], [0, -4, -39, -12], [-300, 122, -351, 138])
  panel('#064de1', [0, -248, -68, -31 - 247 * wing], [0, -4, -39, -12], [0, 122, 74, 37])
  panel('#0236a6', [0, -4, -39, -12], [0, 122, 74, 37], [0, -248, 168, -109], [150, -63, 210, -52])
  panel('#061a62', [150, -63, 210, -52], [0, -248, 168, -109], [300, 122, 310, -47])
  panel('#061753', [0, 122, 74, 37], [-110, 122, -179, 75], [0, -4, -39, -12])
  grain(g, 25)
}

export const hill: Frame = (g, hour) => {
  const t = (hour - 6) / 12
  paper(g, t < 0.25 ? '#c7bea4' : t > 0.73 ? '#f1a966' : '#f4e1ae')
  disc(g, 110 + t * 740, 308 - Math.sin(t * PI) * 193, 89, '#ffbd04')
  for (const [layer, color] of ['#8d9954', '#456343', '#226258', '#143f40', '#03302c'].entries()) {
    const path = new Path2D()
    path.moveTo(0, 540)
    for (let x = 0; x <= 960; x += 3) {
      const y =
        215 +
        55 * layer +
        76 * sin(x * 0.009 + layer * 3.4) +
        21 * sin(x * 0.015 + layer) +
        6 * sin(x * 0.043 + layer)
      path.lineTo(x, y)
    }
    path.lineTo(960, 540)
    g.fillStyle = color
    g.fill(path)
    for (let j = 0; j < 12; j++) {
      g.translate(0, 3)
      g.strokeStyle = j === 0 ? '#123932' : '#feeeb450'
      g.stroke(path)
      g.translate(0, 1)
    }
    g.translate(0, -48)
  }
  grain(g, 37)
}

export const wave: Frame = (g, swell) => {
  paper(g, '#fce9c0')
  disc(g, 737, 175, 94, '#ea4f38')
  for (let j = 0; j < 59; j++) {
    const t = j / 59
    const amp = (0.28 + 0.72 * Math.sin(0.45 + t * 3)) * swell
    g.beginPath()
    g.moveTo(-100, 700)
    for (let i = -90; i <= 1060; i += 3) {
      const u = i * 0.016 - t * 3
      const x = i + amp * 0.54 * cos(u)
      const y = 132 + 467 * t + amp * (sin(u) + 0.29 * sin(u * 2 - 0.8) + 0.065 * sin(5 * u))
      g.lineTo(x, y)
    }
    g.lineTo(1060, 700)
    g.fillStyle = t < 0.26 ? '#4186a7' : t < 0.6 ? '#123975' : '#102451'
    g.fill()
    g.strokeStyle = '#ffefce'
    g.lineWidth = j % 8 === 0 ? 6 : 1.84
    g.stroke()
  }
  grain(g, 47)
}
