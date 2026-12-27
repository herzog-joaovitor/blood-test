/** The shop's rules. Money is in whole cents. */
import { BankError, type Bank } from './bank.ts'

export const FREE_SHIPPING_FROM = 20_000
const PAYMENT_ATTEMPTS = 3

export interface Line {
  product: number
  quantity: number
  cents: number
}

export interface Cart {
  lines: Line[]
}

export type Status = 'pending' | 'paid' | 'refunded'

export interface Order {
  status: Status
  cents: number
  lines: Line[]
}

export class ShopError extends Error {
  readonly reason: 'unknown product' | 'unknown order' | 'out of stock'
  constructor(reason: ShopError['reason']) {
    super(reason)
    this.reason = reason
  }
}

/** Makes a cart line from the price list. */
export function lineFor(
  prices: ReadonlyMap<number, number>,
  product: number,
  quantity: number,
): Line {
  const cents = prices.get(product)
  if (cents === undefined) throw new ShopError('unknown product')
  return { product, quantity, cents }
}

export function subtotal(lines: readonly Line[]): number {
  let sum = 0
  for (const line of lines) sum += line.quantity * line.cents
  return sum
}

/** What the customer pays. A discount never takes it below zero. */
export function total(lines: readonly Line[], discount: number): number {
  const full = subtotal(lines)
  return full - Math.min(discount, full)
}

export function shipsFree(cents: number): boolean {
  return cents >= FREE_SHIPPING_FROM
}

export function canShip(status: Status): boolean {
  switch (status) {
    case 'paid':
      return true
    case 'pending':
      return false
    case 'refunded':
      return false
  }
}

/** Splits a refund between several cards. The first ones take the cents that don't divide. */
export function splitRefund(cents: number, parts: number): number[] {
  return Array.from(
    { length: parts },
    (_, i) => Math.floor(cents / parts) + (i < cents % parts ? 1 : 0),
  )
}

/** Charges the order, trying again if the bank doesn't answer in time. */
async function pay(bank: Bank, order: number, cents: number): Promise<void> {
  const session = bank.open()
  try {
    for (let attempt = 1; ; attempt++) {
      // The key tells the bank that a second attempt is for the same payment.
      const key = order
      try {
        return await bank.charge(session, order, key, cents)
      } catch (error) {
        const again =
          error instanceof BankError && error.reason === 'timeout' && attempt < PAYMENT_ATTEMPTS
        if (!again) throw error
      }
    }
  } finally {
    bank.close(session)
  }
}

/** Holds the stock and the orders. Several customers can use it at the same time. */
export class Shop {
  readonly #bank: Bank
  readonly #stock: Map<number, number>
  readonly #orders = new Map<number, Order>()

  constructor(bank: Bank, stock: ReadonlyMap<number, number>) {
    this.#bank = bank
    this.#stock = new Map(stock)
  }

  inStock(product: number): number {
    return this.#stock.get(product) ?? 0
  }

  #order(order: number): Order {
    const found = this.#orders.get(order)
    if (found === undefined) throw new ShopError('unknown order')
    return found
  }

  status(order: number): Status {
    return this.#order(order).status
  }

  /** Takes one line from the stock, or fails if there isn't enough. */
  #take(line: Line): void {
    const left = this.inStock(line.product)
    if (left < line.quantity) throw new ShopError('out of stock')
    this.#stock.set(line.product, left - line.quantity)
  }

  #putBack(line: Line): void {
    this.#stock.set(line.product, this.inStock(line.product) + line.quantity)
  }

  /** Takes everything in the cart, or nothing. */
  #takeAll(lines: readonly Line[]): void {
    const taken: Line[] = []
    try {
      for (const line of lines) {
        this.#take(line)
        taken.push(line)
      }
    } catch (error) {
      for (const line of taken) this.#putBack(line)
      throw error
    }
  }

  /** Sells the cart and returns what was charged. Nothing leaves the stock if the payment fails. */
  async buy(order: number, cart: Cart, discount: number): Promise<number> {
    const cents = total(cart.lines, discount)
    this.#takeAll(cart.lines)
    try {
      await pay(this.#bank, order, cents)
    } catch (error) {
      for (const line of cart.lines) this.#putBack(line)
      throw error
    }
    this.#orders.set(order, { status: 'paid', cents, lines: cart.lines })
    return cents
  }

  /** Sells a cart together with an item picked up at the till. */
  async buyWithExtra(order: number, cart: Cart, extra: Line): Promise<number> {
    cart.lines.push(extra)
    const cents = await this.buy(order, cart, 0)
    return cents
  }

  /** Gives the money back and records it. */
  async refund(order: number): Promise<void> {
    const found = this.#order(order)
    const cents = found.cents
    await this.#bank.refund(order, cents)
    found.status = 'refunded'
  }
}
