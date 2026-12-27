import { expect, test } from 'vitest'
import { Client } from '../shared/client'
import type { Filter } from '../shared/engine'

/** Stands in for a worker that answers later, in the order it was asked. */
class SlowWorker {
  onmessage: ((event: { data: unknown }) => void) | null = null
  onerror: ((event: { message: string }) => void) | null = null
  asked: { filter: Filter }[] = []
  postMessage(message: { filter: Filter }) {
    this.asked.push(message)
  }
  answerNext() {
    const { filter } = this.asked.shift()!
    this.onmessage!({ data: { type: 'answer', answer: filter.customer, milliseconds: 1 } })
  }
}

const start = async () => {
  const worker = new SlowWorker()
  const client = new Client(worker as unknown as Worker)
  worker.onmessage!({ data: { type: 'ready' } })
  await client.ready
  return { worker, client }
}
const filter = (customer: string): Filter => ({ state: null, category: null, customer })

test('questions asked in a hurry each get their own answer', async () => {
  const { worker, client } = await start()
  const replies = ['s', 'si', 'sil'].map((text) => client.query(filter(text)))
  for (let i = 0; i < 3; i++) worker.answerNext()
  expect((await Promise.all(replies)).map((r) => r.answer)).toEqual(['s', 'si', 'sil'])
}, 1000)

test('a worker that dies fails every open question', async () => {
  const { worker, client } = await start()
  const replies = ['a', 'b'].map((text) => client.query(filter(text)))
  worker.onerror!({ message: 'out of memory' })
  for (const reply of await Promise.allSettled(replies)) expect(reply.status).toBe('rejected')
}, 1000)
