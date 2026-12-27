import { Client } from '../../shared/client'
import type { Filter } from '../../shared/engine'
import { makeSample } from '../../shared/sample'

export type Name = 'standard' | 'blood' | 'control'
export interface Sample {
  open: number
  all: number
  state: number
  customer: number
  /** Totals of every answer, to check that all engines agree. */
  proof: string
}

const start: Record<Name, () => Worker> = {
  standard: () =>
    new Worker(new URL('../../standard/worker.ts', import.meta.url), { type: 'module' }),
  blood: () => new Worker(new URL('../../blood/worker.ts', import.meta.url), { type: 'module' }),
  control: () => new Worker(new URL('./control.worker.ts', import.meta.url), { type: 'module' }),
}
const QUESTIONS: Record<'all' | 'state' | 'customer', Filter> = {
  all: { state: null, category: null, customer: '' },
  state: { state: 0, category: null, customer: '' },
  customer: { state: null, category: null, customer: 'conceição' },
}

let file = new Uint8Array()
let client: Client | null = null

const bench = {
  make(rows: number, plain: boolean) {
    file = makeSample(rows, { plain })
    return file.length
  },
  /** A new worker each time, so that every sample starts cold, as it does for a visitor. */
  async run(name: Name): Promise<Sample> {
    client?.close()
    client = new Client(start[name]())
    await client.ready
    const { opened, answer, milliseconds } = await client.open(file.slice())
    const times = { all: 0, state: 0, customer: 0 }
    const proof = [JSON.stringify([opened, answer]).length, answer.revenue]
    for (const [question, filter] of Object.entries(QUESTIONS)) {
      const runs: number[] = []
      for (let i = 0; i < 5; i++) {
        const reply = await client.query(filter)
        runs.push(reply.milliseconds)
        if (i === 0) proof.push(reply.answer.revenue, reply.answer.orders)
      }
      times[question as keyof typeof times] = runs.sort((a, b) => a - b)[2]!
    }
    return { open: milliseconds, ...times, proof: proof.join(' ') }
  },
}

declare global {
  interface Window {
    bench: typeof bench
  }
}
window.bench = bench
