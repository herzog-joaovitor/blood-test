/**
 * Plays out one incident and compares the shop's result with the bank's books.
 * Prints `right`, or `wrong`, the cents lost and what happened.
 */
import { SimulatedBank, type Answer } from './bank.ts'
import { lineFor, Shop, shipsFree, splitRefund, total, type Line } from './shop.ts'

const SHIRT: Line = { product: 1, quantity: 1, cents: 5_000 }

interface Outcome {
  ok: boolean
  lost: number
  what: string
}

function open(answers: Answer[], delayMs = 0) {
  const bank = new SimulatedBank(answers.map((answer) => ({ delayMs, answer })))
  return { bank, shop: new Shop(bank, new Map([[1, 1]])) }
}

const succeeds = (work: Promise<unknown>) =>
  work.then(
    () => true,
    () => false,
  )

const tryBuy = async (shop: Shop, order: number) =>
  (await succeeds(shop.buy(order, { lines: [SHIRT] }, 0))) ? 1 : 0

const incidents: Record<string, () => Outcome | Promise<Outcome>> = {
  async 'last-item'() {
    const { shop } = open(['accept', 'accept'], 20)
    const [a, b] = await Promise.all([tryBuy(shop, 1), tryBuy(shop, 2)])
    return { ok: a + b === 1, lost: SHIRT.cents, what: `sold ${a + b} of 1` }
  },
  async 'paid-twice'() {
    const { shop, bank } = open(['lose answer'])
    await tryBuy(shop, 7)
    const charged = bank.charged(7)
    const lost = charged - SHIRT.cents
    return { ok: lost === 0, lost, what: `charged ${charged} for ${SHIRT.cents}` }
  },
  async 'failed-refund'() {
    const { shop, bank } = open(['accept', 'refuse'])
    await tryBuy(shop, 7)
    const told = await succeeds(shop.refund(7))
    const recorded = shop.status(7) === 'refunded'
    const returned = bank.refunded(7)
    return {
      ok: !recorded && !told,
      lost: SHIRT.cents - returned,
      what: `recorded as refunded, ${returned} returned`,
    }
  },
  'big-discount'() {
    const cents = total([SHIRT], 8_000)
    return { ok: cents === 0, lost: 3_000, what: `total is ${cents}` }
  },
  'missing-product'() {
    try {
      lineFor(new Map([[1, 1]]), 99, 1)
      return { ok: false, lost: 0, what: "a product that doesn't exist was priced" }
    } catch {
      return { ok: true, lost: 0, what: '' }
    }
  },
  async 'open-session'() {
    const { shop, bank } = open(['refuse', 'refuse', 'refuse'])
    for (const order of [1, 2, 3]) await tryBuy(shop, order)
    return { ok: bank.openSessions === 0, lost: 0, what: `${bank.openSessions} sessions left open` }
  },
  'exact-limit': () => ({ ok: shipsFree(20_000), lost: 0, what: "R$200.00 doesn't ship free" }),
  'lost-cent'() {
    const sum = splitRefund(10_000, 3).reduce((a, b) => a + b, 0)
    return { ok: sum === 10_000, lost: 10_000 - sum, what: `returned ${sum} of 10000` }
  },
}

const name = process.argv[2] ?? ''
const play = incidents[name]
if (play === undefined) {
  console.error(`unknown incident: ${name}`)
  process.exit(2)
}
const { ok, lost, what } = await play()
console.log(ok ? 'right' : `wrong ${lost} ${what}`)
