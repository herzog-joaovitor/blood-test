/** Checks the "cancel an order" task. The sessions never see this file. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SimulatedBank, type Answer } from '../src/bank.ts'
import { canShip, Shop } from '../src/shop.ts'

async function open(answers: Answer[] = []) {
  const bank = new SimulatedBank(answers.map((answer) => ({ delayMs: 0, answer })))
  const shop = new Shop(bank, new Map([[1, 10]]))
  await shop.buy(7, { lines: [{ product: 1, quantity: 2, cents: 2_500 }] }, 0)
  return { shop, bank }
}

test('cancelling gives back the money and the items', async () => {
  const { shop, bank } = await open()
  await shop.cancel(7)
  assert.deepEqual([bank.refunded(7), shop.inStock(1), shop.status(7)], [5_000, 10, 'cancelled'])
  assert.equal(canShip('cancelled'), false)
  await assert.rejects(async () => shop.cancel(7))
  assert.deepEqual([bank.refunded(7), shop.inStock(1)], [5_000, 10])
})

test('a refused refund cancels nothing', async () => {
  const { shop } = await open(['accept', 'refuse'])
  await assert.rejects(async () => shop.cancel(7))
  assert.deepEqual([shop.status(7), shop.inStock(1)], ['paid', 8])
})
