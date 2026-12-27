import type { Answer, Filter, Opened } from './engine'
import type { Reply, Request } from './worker'

export type Timed<T> = T & { milliseconds: number }

/** Talks to one engine in its worker. Replies come in the order of the questions. */
export class Client {
  private waiting: { resolve: (reply: Reply) => void; reject: (error: Error) => void }[] = []
  readonly ready: Promise<void>
  onProgress: (done: number) => void = () => {}

  constructor(private readonly worker: Worker) {
    this.ready = this.next().then(() => undefined)
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.type === 'progress') return this.onProgress(data.done)
      const next = this.waiting.shift()
      if (data.type === 'failed') next?.reject(new Error(data.message))
      else next?.resolve(data)
    }
    worker.onerror = (event) => {
      const error = new Error(event.message || 'The engine stopped')
      for (const { reject } of this.waiting.splice(0)) reject(error)
    }
  }

  private next(): Promise<Reply> {
    return new Promise((resolve, reject) => {
      this.waiting.push({ resolve, reject })
    })
  }

  private send(request: Request, transfer: Transferable[] = []): Promise<Reply> {
    const reply = this.next()
    this.worker.postMessage(request, transfer)
    return reply
  }

  /** Hands the file over: it is no longer readable here afterwards. */
  async open(file: Uint8Array<ArrayBuffer>) {
    const reply = await this.send({ type: 'open', file }, [file.buffer])
    return reply as Timed<{ opened: Opened; answer: Answer }>
  }

  async query(filter: Filter) {
    const reply = await this.send({ type: 'query', filter })
    return reply as Timed<{ answer: Answer }>
  }

  close() {
    this.worker.terminate()
  }
}

export function writeSample(rows: number): Promise<Uint8Array<ArrayBuffer>> {
  const worker = new Worker(new URL('./sample.worker.ts', import.meta.url), { type: 'module' })
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => {
      resolve(data)
      worker.terminate()
    }
    worker.onerror = () => {
      reject(new Error('There was not enough memory to write the sample file'))
      worker.terminate()
    }
    worker.postMessage(rows)
  })
}
