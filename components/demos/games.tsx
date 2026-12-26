import { useState, type KeyboardEvent } from 'react'
import { ArrowLeft, ArrowRight, ArrowUp, ArrowDown, Dices, RotateCcw } from 'lucide-react'
import { Slider } from './studio'

const pips = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]]
const diceCount = 9
export function Dice() {
  const [count, change] = useState(3)
  const [numbers, setNumbers] = useState([2, 6, 5, 4, 3, 1, 2, 4, 5])
  const [roll, setRoll] = useState(0)
  const shown = numbers.slice(0, count)
  return (
    <div className="cj-exhibit">
      <div className="ex-dicebox" key={roll}>
        {shown.map((value, i) => (
          <span
            key={i}
            className="ex-die"
            role="img"
            aria-label={String(value)}
            style={{ rotate: -14 + ((i * 13 + roll * 7) % 31) + 'deg' }}
          >
            {pips[value - 1].map((p) => (
              <i key={p} style={{ gridColumn: 1 + (p % 3), gridRow: 1 + Math.floor(p / 3) }} />
            ))}
          </span>
        ))}
      </div>
      <Slider label="Dice" min={1} max={diceCount} value={count} onValue={change} />
      <div className="ex-bar">
        <output>Total · {shown.reduce((sum, n) => sum + n, 0)}</output>
        <button
          type="button"
          className="ex-primary"
          onClick={() => {
            setNumbers(Array.from({ length: diceCount }, () => Math.floor(Math.random() * 6) + 1))
            setRoll(roll + 1)
          }}
        >
          <Dices /> Roll dice
        </button>
      </div>
    </div>
  )
}

// Five rows. A perimeter run with a short cut through the middle.
// A 22-move solution passes 4, 16, 28, 32 and 6, in that order.
const maze = ['.....#.', '.###.#.', '.....#.', '.#####.', '.......'].join('')
const targets = [4, 6, 16, 28, 32]
const tiles = maze.split('')
const arrows = [
  { dir: 'left', step: -1, Icon: ArrowLeft },
  { dir: 'up', step: -7, Icon: ArrowUp },
  { dir: 'down', step: 7, Icon: ArrowDown },
  { dir: 'right', step: 1, Icon: ArrowRight },
]

export function Maze() {
  const [location, move] = useState(0)
  const [dots, collect] = useState(targets)
  const [left, tick] = useState(24)
  const finished = left === 0 || !dots.length
  const available = (step: number) =>
    !finished &&
    tiles[location + step] === '.' &&
    !(step === 1 && location % 7 === 6) &&
    !(step === -1 && location % 7 === 0)
  function walk(step: number) {
    if (!available(step)) return
    move(location + step)
    collect(dots.filter((dot) => dot !== location + step))
    tick(left - 1)
  }
  function key(e: KeyboardEvent) {
    const arrow = arrows.find(({ dir }) => 'arrow' + dir === e.key.toLowerCase())
    if (!arrow || e.metaKey || e.altKey || e.ctrlKey) return
    e.preventDefault()
    walk(arrow.step)
  }
  return (
    <div className="cj-exhibit" onKeyDown={key}>
      <p>Collect five dots with the arrows.</p>
      <div
        className="ex-board"
        tabIndex={0}
        role="group"
        aria-label={
          'Maze. You are on row ' +
          (Math.floor(location / 7) + 1) +
          ', column ' +
          ((location % 7) + 1) +
          '. Dots at ' +
          dots.map((n) => Math.floor(n / 7) + 1 + ', ' + ((n % 7) + 1)).join(' and ')
        }
      >
        {tiles.map((tile, i) => (
          <i key={i} data-wall={tile === '#'} data-dot={dots.includes(i)} data-you={location === i} />
        ))}
      </div>
      <div className="ex-bar">
        <output>
          {dots.length === 0
            ? 'All five! You made it.'
            : left === 0
              ? 'Lights out. Try again.'
              : left + ' moves · ' + dots.length + (dots.length === 1 ? ' dot' : ' dots')}
        </output>
        <button
          type="button"
          className="ex-secondary"
          onClick={() => {
            move(0)
            tick(24)
            collect(targets)
          }}
        >
          <RotateCcw /> Reset
        </button>
      </div>
      <div className="ex-arrows">
        {arrows.map(({ dir, step, Icon }) => (
          <button
            key={dir}
            type="button"
            className="ex-primary"
            aria-disabled={!available(step)}
            aria-label={'Move ' + dir}
            onClick={() => walk(step)}
          >
            <Icon />
          </button>
        ))}
      </div>
    </div>
  )
}
