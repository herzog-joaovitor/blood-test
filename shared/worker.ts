// Runs an engine away from the page, so the page never freezes while a file opens.
import type { Answer, Engine, Filter, Opened } from './engine'

export type Request =
  { type: 'open'; file: Uint8Array<ArrayBuffer> } | { type: 'query'; filter: Filter }

export type Reply =
  | { type: 'ready' }
  | { type: 'progress'; done: number }
  | { type: 'opened'; opened: Opened; answer: Answer; milliseconds: number }
  | { type: 'answer'; answer: Answer; milliseconds: number }
  | { type: 'failed'; message: string }

export function serve(prepare: () => Promise<() => Engine>) {
  const reply = (message: Reply) => postMessage(message)
  const fail = (error: unknown) =>
    reply({ type: 'failed', message: error instanceof Error ? error.message : String(error) })
  let engine: Engine | null = null
  const ready = prepare()
  ready.then(() => reply({ type: 'ready' }), fail)

  onmessage = async ({ data }: MessageEvent<Request>) => {
    try {
      const create = await ready
      const start = performance.now()
      if (data.type === 'open') {
        engine = null
        engine = create()
        const opened = engine.open(data.file, (done) => reply({ type: 'progress', done }))
        const answer = engine.query({ state: null, category: null, customer: '' })
        reply({ type: 'opened', opened, answer, milliseconds: performance.now() - start })
      } else if (engine) {
        const answer = engine.query(data.filter)
        reply({ type: 'answer', answer, milliseconds: performance.now() - start })
      }
    } catch (error) {
      fail(error)
    }
  }
}
