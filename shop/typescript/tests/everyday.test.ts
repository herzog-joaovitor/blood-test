/**
 * One test for each feature, with typical values and one customer at a time.
 * The Blood and Rust versions have the same ones, with the same numbers.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SimulatedBank } from '../src/bank.ts'
import { canShip, lineFor, Shop, shipsFree, splitRefund, total } from '../src/shop.ts'

function open() {
  const bank = new SimulatedBank()
  return { bank, shop: new Shop(bank, new Map([[1, 10]])) }
}

test('a line takes its price from the list', () => {
  assert.deepEqual(lineFor(new Map([[1, 2_500]]), 1, 2), { product: 1, quantity: 2, cents: 2_500 })
})

test('a total adds the lines and takes off the discount', () => {
  const lines = [
    { product: 1, quantity: 2, cents: 2_500 },
    { product: 2, quantity: 1, cents: 1_000 },
  ]
  assert.equal(total(lines, 500), 5_500)
})

test('large orders ship free', () => {
  assert.equal(shipsFree(25_000), true)
  assert.equal(shipsFree(5_000), false)
})

test('only a paid order can be shipped', () => {
  assert.equal(canShip('paid'), true)
  assert.equal(canShip('pending'), false)
  assert.equal(canShip('refunded'), false)
})

test('a refund is split between cards', () => {
  assert.deepEqual(splitRefund(9_000, 3), [3_000, 3_000, 3_000])
})

test('buying charges the customer and takes the stock', async () => {
  const { shop, bank } = open()
  assert.equal(await shop.buy(7, { lines: [{ product: 1, quantity: 2, cents: 2_500 }] }, 0), 5_000)
  assert.equal(bank.charged(7), 5_000)
  assert.equal(shop.inStock(1), 8)
  assert.equal(shop.status(7), 'paid')
})

test('an extra item at the till is paid for', async () => {
  const { shop } = open()
  const line = { product: 1, quantity: 1, cents: 2_500 }
  assert.equal(await shop.buyWithExtra(7, { lines: [line] }, line), 5_000)
  assert.equal(shop.inStock(1), 8)
})

test('a refund gives the money back', async () => {
  const { shop, bank } = open()
  await shop.buy(7, { lines: [{ product: 1, quantity: 2, cents: 2_500 }] }, 0)
  await shop.refund(7)
  assert.equal(bank.refunded(7), 5_000)
  assert.equal(shop.status(7), 'refunded')
})
