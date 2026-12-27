/** The rules from docs/bugs.md, checked with random values and random timing, using `fast-check`. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as fc from 'fast-check'
import { SimulatedBank, type Answer, type Step } from '../src/bank.ts'
import { Shop, shipsFree, splitRefund, subtotal, total } from '../src/shop.ts'

const ONE = { product: 1, quantity: 1, cents: 2_500 }
const runs = { numRuns: 200 }

const delayMs = fc.integer({ min: 0, max: 4 })
const answer = fc.constantFrom<Answer[]>('accept', 'refuse', 'lose request', 'lose answer')
const step = fc.record({ delayMs, answer })
const threeSteps = fc.array(step, { minLength: 3, maxLength: 3 })
const cents = fc.integer({ min: 0, max: 100_000 })
const lines = fc
  .array(
    fc.record({
      quantity: fc.integer({ min: 1, max: 5 }),
      cents: fc.integer({ min: 0, max: 50_000 }),
    }),
    {
      maxLength: 4,
    },
  )
  .map((items) => items.map((item, product) => ({ product, ...item })))

function open(steps: Step[], stock = 1) {
  const bank = new SimulatedBank(steps)
  return { bank, shop: new Shop(bank, new Map([[1, stock]])) }
}

const sold = (shop: Shop, order: number) =>
  shop.buy(order, { lines: [ONE] }, 0).then(
    () => 1,
    () => 0,
  )

test('an item is never sold more often than it was in stock', () =>
  fc.assert(
    fc.asyncProperty(
      fc.integer({ min: 1, max: 2 }),
      fc.array(delayMs, { minLength: 3, maxLength: 3 }),
      async (stock, delays) => {
        const { shop } = open(
          delays.map((delayMs) => ({ delayMs, answer: 'accept' })),
          stock,
        )
        const [a, b, c] = await Promise.all([sold(shop, 1), sold(shop, 2), sold(shop, 3)])
        assert.ok(a + b + c <= stock)
      },
    ),
    runs,
  ))

test('an order is never charged more than once', () =>
  fc.assert(
    fc.asyncProperty(threeSteps, async (steps) => {
      const { shop, bank } = open(steps)
      await sold(shop, 7)
      assert.ok(bank.chargeCount(7) <= 1)
    }),
    runs,
  ))

test('a total is between zero and the full price', () =>
  fc.assert(
    fc.property(lines, cents, (lines, discount) => {
      const paid = total(lines, discount)
      assert.ok(paid >= 0 && paid <= subtotal(lines))
    }),
    runs,
  ))

test('the parts of a refund add up to the refund', () =>
  fc.assert(
    fc.property(cents, fc.integer({ min: 1, max: 6 }), (cents, parts) => {
      const sum = splitRefund(cents, parts).reduce((a, b) => a + b, 0)
      assert.equal(sum, cents)
    }),
    runs,
  ))

test('a refund is recorded only if the money went back', () =>
  fc.assert(
    fc.asyncProperty(step, async (refund) => {
      const { shop, bank } = open([{ delayMs: 0, answer: 'accept' }, refund])
      await sold(shop, 7)
      await shop.refund(7).catch(() => undefined)
      assert.equal(shop.status(7) === 'refunded', bank.refunded(7) === ONE.cents)
    }),
    runs,
  ))

test('every payment session is closed', () =>
  fc.assert(
    fc.asyncProperty(threeSteps, async (steps) => {
      const { shop, bank } = open(steps)
      await sold(shop, 7)
      assert.equal(bank.openSessions, 0)
    }),
    runs,
  ))

test('shipping is free from R$200.00', () =>
  fc.assert(
    fc.property(cents, (cents) => {
      assert.equal(shipsFree(cents), cents >= 20_000)
    }),
    runs,
  ))
