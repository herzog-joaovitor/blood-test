// The two versions are only comparable if their answers are the same.
import * as fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { makeSample } from '../shared/sample'
import { ENGINES, csv } from './engines'

const [standard, blood] = ENGINES.map(([, create]) => create) as [
  (typeof ENGINES)[0][1],
  (typeof ENGINES)[0][1],
]
const quote = (text: string) => `"${text.replaceAll('"', '""')}"`

describe('Standard and Blood agree', () => {
  test.each([false, true])('on 150,000 sample orders (plain: %s)', (plain) => {
    const file = makeSample(150_000, { plain })
    const [a, b] = [standard(), blood()]
    const opened = a.open(file.slice())
    expect(b.open(file.slice())).toEqual(opened)
    expect(opened).toMatchObject({ rows: 150_000, skipped: 0 })
    for (const customer of ['', 'silva', 'CONCEIÇÃO', 'zzz'])
      for (const state of [null, 0, 26])
        for (const category of [null, 3]) {
          const filter = { state, category, customer }
          expect(b.query(filter)).toEqual(a.query(filter))
        }
  })

  test('on random text, prices and broken values', () => {
    const letters = fc.constantFrom(...'aBzÀÉÿ×÷ç ,"\n\'')
    const text = fc.string({ unit: letters, maxLength: 12 }).map(quote)
    const number = fc.oneof(
      { weight: 8, arbitrary: fc.nat(999).map(String) },
      fc.constantFrom('', '-1', '1e3', '9999999999', '٣'),
    )
    const price = fc.oneof(
      { weight: 8, arbitrary: fc.nat(99999).map((n) => (n / 100).toFixed(2)) },
      fc.constantFrom('1', '1.5', '.50', 'R$1.00', '1.000'),
    )
    const day = fc.oneof(
      { weight: 8, arbitrary: fc.constantFrom('2000-01-01', '2025-06-30', '2049-12-31') },
      fc.constantFrom('2025-6-3', '1999-01-01', '2025-01-32', ''),
    )
    const row = fc.tuple(number, day, text, text, text, text, number, price).map((r) => r.join())
    const needle = fc.string({ unit: fc.constantFrom(...'abzàéÉç '), maxLength: 3 })
    fc.assert(
      fc.property(fc.array(row, { maxLength: 30 }), needle, (rows, customer) => {
        const file = csv(...rows)
        const [a, b] = [standard(), blood()]
        expect(b.open(file.slice())).toEqual(a.open(file.slice()))
        const filter = { state: null, category: null, customer }
        expect(b.query(filter)).toEqual(a.query(filter))
      }),
      { numRuns: 200 },
    )
  })

  test('neither fails on random bytes', () => {
    const bytes = fc.array(fc.constantFrom(...'",\n\r1.-a'), { maxLength: 200 })
    fc.assert(
      fc.property(bytes, (list) => {
        for (const create of [standard, blood]) {
          const engine = create()
          engine.open(csv(list.join('')))
          engine.query({ state: null, category: null, customer: 'a' })
        }
      }),
      { numRuns: 200 },
    )
  })
})

test('the sample file is always the same', () => {
  expect(makeSample(500)).toEqual(makeSample(500))
  expect(makeSample(500, { seed: 2 })).not.toEqual(makeSample(500))
})
