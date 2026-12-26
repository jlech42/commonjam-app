'use client'

import { Water } from './water'
import { Cloud } from './cloud'
import { Player } from './player'
import { station } from './station'
import { marbles } from './marbles'
import { Moth, Beetle } from './natural'
import { Sampler } from './sample'
import { Sail } from './sail'
import { MapDemo } from './terrain'

import { Studio } from './studio'
import { orbit, riso, daisy, wings, fold, hill, wave } from './prints'
import { Islands, bubble } from './fields'
import { MotionDemo } from './motion'
import { Beacon } from './beacon'
import { Dice, Maze } from './games'
import { City, Palette } from './tools'

export default function Demo({ id }: { id: string }) {
  switch (id) {
    case 'water':
      return <Water />
    case 'penn':
      return (
        <Player
          length={16}
          label="Illustrated journey from the west stair toward a suspended clock under a glass roof."
          chapters={[
            [0, 'West stair · An imagined descent into the old station.'],
            [5, 'Concourse · The lamps mark the space between iron columns.'],
            [10, 'West trusses · Look above the clock for the crossed braces.'],
          ]}
          frame={station}
        />
      )
    case 'cloud':
      return <Cloud />
    case 'beetle':
      return <Beetle />
    case 'sail':
      return <Sail />
    case 'marbles':
      return (
        <Player
          length={12}
          label="A minute compressed into twelve seconds. Six steel balls run along a spiral."
          chapters={[
            [0, 'Five times normal speed. Follow the ball leaving the top rail.'],
            [4, 'Each turn takes it one level lower.'],
            [9, 'The lift returns the ball to the top at the end of the minute.'],
          ]}
          frame={marbles}
        />
      )
    case 'moth':
      return <Moth />
    case 'sample':
      return <Sampler />
    case 'map':
      return <MapDemo />
    case 'orbit':
      return (
        <Studio
          id={id}
          draw={orbit}
          range={['Teeth', 3, 46, 29]}
          label="A closed line of neon pink light."
          description="A small wheel has 12 teeth. Change the second wheel and see how many loops it takes to meet the start."
        />
      )
    case 'riso':
      return (
        <Studio
          id={id}
          draw={riso}
          range={['Offset', -140, 160, 106, 1, ' px']}
          label="Two layers of red and blue ink with darker intersections."
          description="Push the red and blue stencils apart. Where they overlap, the paper turns a deep violet."
        />
      )
    case 'fog':
      return <Beacon />
    case 'islands':
      return <Islands />
    case 'maze':
      return <Maze />
    case 'planets':
      return <MotionDemo />
    case 'daisy':
      return (
        <Studio
          id={id}
          draw={daisy}
          range={['Angle', 130, 145, 137.5, 0.05, '°']}
          label="A white daisy with golden seeds placed around its center."
          description="Each new seed turns by the same angle. Try 135° for straight rows, then turn slowly toward 137.5°."
        />
      )
    case 'wings':
      return (
        <Studio
          id={id}
          draw={wings}
          range={['Rotate', -90, 90, 11, 1, '°']}
          label="A kaleidoscopic wheel of blue and yellow butterfly wings."
          description="Turn the wings to fold a second pattern into the first."
        />
      )
    case 'lava':
      return <MotionDemo lava />
    case 'city':
      return <City />
    case 'fold':
      return (
        <Studio
          id={id}
          draw={fold}
          range={['Fold', 0, 100, 85, 1, '%']}
          label="A paper bird in shades of ultramarine on a golden field."
          description="Start at zero with the sheet laid flat. Fold in the tail, then lift the wing."
        />
      )
    case 'chips':
      return <Palette />
    case 'hill':
      return (
        <Studio
          id={id}
          draw={hill}
          range={['Hour', 6, 18, 11, 1, ':00']}
          label="A golden sun moving above five layers of green hills."
          description="Follow the sun from dawn to dusk. Stop when the light feels right."
        />
      )
    case 'dice':
      return <Dice />
    case 'wave':
      return (
        <Studio
          id={id}
          draw={wave}
          range={['Swell', 0, 130, 89]}
          label="A printed ocean in indigo and cream."
          description="Turn up the swell to pull the sea into peaks and troughs."
        />
      )
    case 'bubble':
      return (
        <Studio
          id={id}
          draw={bubble}
          range={['Film', 0, 100, 35]}
          label="An iridescent rainbow on a soap bubble."
          description="Vary the thickness of the soap film to move bands of color around the bubble."
        />
      )
    default:
      return null
  }
}
