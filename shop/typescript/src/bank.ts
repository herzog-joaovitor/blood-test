/** The bank, and a simulated one that can be slow, lose an answer or refuse. */
import { setTimeout as sleep } from 'node:timers/promises'

export class BankError extends Error {
  readonly reason: 'timeout' | 'refused' | 'wrong refund'
  constructor(reason: BankError['reason']) {
    super(reason)
    this.reason = reason
  }
}

/** An open payment session. It has to be closed. */
export interface Session {
  readonly id: number
}

export interface Bank {
  open(): Session
  /** Charging twice with the same key charges once. */
  charge(session: Session, order: number, key: number, cents: number): Promise<void>
  refund(order: number, cents: number): Promise<void>
  close(session: Session): void
}

/** What the simulated bank does with one request. */
export type Answer = 'accept' | 'refuse' | 'lose request' | 'lose answer'

export interface Step {
  delayMs: number
  answer: Answer
}

interface Charge {
  order: number
  key: number
  cents: number
}

const sumFor = (entries: readonly Charge[], order: number) =>
  entries.reduce((sum, entry) => (entry.order === order ? sum + entry.cents : sum), 0)

/** Follows its steps one request at a time, then accepts everything. */
export class SimulatedBank implements Bank {
  readonly #steps: Step[]
  readonly #charges: Charge[] = []
  readonly #refunds: Charge[] = []
  readonly #open = new Set<Session>()

  constructor(steps: readonly Step[] = []) {
    this.#steps = [...steps]
  }

  open(): Session {
    const session = { id: 1 }
    this.#open.add(session)
    return session
  }

  close(session: Session): void {
    this.#open.delete(session)
  }

  async #answer(): Promise<Answer> {
    const step = this.#steps.shift()
    if (step?.delayMs) await sleep(step.delayMs)
    return step?.answer ?? 'accept'
  }

  async charge(_session: Session, order: number, key: number, cents: number): Promise<void> {
    const answer = await this.#answer()
    if (answer === 'refuse') throw new BankError('refused')
    if (answer === 'lose request') throw new BankError('timeout')
    if (!this.#charges.some((c) => c.key === key)) this.#charges.push({ order, key, cents })
    if (answer === 'lose answer') throw new BankError('timeout')
  }

  async refund(order: number, cents: number): Promise<void> {
    if ((await this.#answer()) !== 'accept') throw new BankError('refused')
    const left = this.charged(order) - this.refunded(order)
    if (cents <= 0 || cents > left) throw new BankError('wrong refund')
    this.#refunds.push({ order, key: 0, cents })
  }

  charged(order: number): number {
    return sumFor(this.#charges, order)
  }

  chargeCount(order: number): number {
    return this.#charges.filter((c) => c.order === order).length
  }

  refunded(order: number): number {
    return sumFor(this.#refunds, order)
  }

  get openSessions(): number {
    return this.#open.size
  }
}
