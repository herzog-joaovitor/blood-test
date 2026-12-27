// What happens after memory is damaged? One row's state number is overwritten with a value outside
// the list of states, then the engine is asked for totals. This repeats for many wrong values.
import { readFileSync } from 'node:fs'
import { BloodEngine } from '../blood/engine'
import { EVERYTHING } from '../shared/engine'
import type { Engine } from '../shared/engine'
import { makeSample } from '../shared/sample'
import { StandardEngine } from '../standard/engine'

export interface Outcomes {
  /** The engine noticed and stopped. */
  stopped: number
  /** The engine answered as if nothing had happened, and the totals no longer add up. */
  wrong: number
  /** The damage did not change the answer. */
  right: number
}

const load = (path: string) =>
  new WebAssembly.Module(readFileSync(new URL(`../${path}`, import.meta.url)))

function damage(engine: Engine, value: number) {
  if (engine instanceof StandardEngine) engine['states'].data[0] = value
  else if (engine instanceof BloodEngine)
    new Uint32Array(engine['wasm'].memory.buffer, engine['states'].at, 1)[0] = value
}

/** Wrong values from just past the end of the list to four billion, closer together at the start. */
export function wrongValues(states: number): number[] {
  const values = new Set<number>()
  for (let i = 0; i < 100; i++) values.add(states + i)
  for (let v = states + 100; v < 0xffffffff; v = Math.ceil(v * 1.2)) values.add(v)
  return [...values]
}

export function outcomes(name: 'standard' | 'blood' | 'control'): Outcomes {
  const path = name === 'blood' ? 'blood/sales.wasm' : 'bench/control/control.wasm'
  const module = name === 'standard' ? null : load(path)
  const create = () => (module ? new BloodEngine(module) : new StandardEngine())
  const file = makeSample(1000)
  const healthy = create()
  const { states } = healthy.open(file.slice())
  const revenue = healthy.query(EVERYTHING).revenue
  const result: Outcomes = { stopped: 0, wrong: 0, right: 0 }
  for (const value of wrongValues(states.length)) {
    const engine = create()
    engine.open(file.slice())
    damage(engine, value)
    try {
      const total = engine.query(EVERYTHING).byState.reduce((a, b) => a + b, 0)
      result[total === revenue ? 'right' : 'wrong']++
    } catch (error) {
      if (!(error instanceof WebAssembly.RuntimeError)) throw error
      result.stopped++
    }
  }
  return result
}
