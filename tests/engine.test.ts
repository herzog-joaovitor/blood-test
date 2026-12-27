// Each rule is written once and checked on both engines.
import { describe, expect, test } from 'vitest'
import { EVERYTHING, LARGEST, LIMITS } from '../shared/engine'
import { HEADER } from '../shared/sample'
import { ENGINES, csv, encode } from './engines'

const row = (o: Partial<Record<string, string | number>> = {}) => {
  const r = { id: 1, day: '2025-03-09', state: 'ES', customer: 'Ana', category: 'Tools', product: 'Drill', units: 2, price: '10.50', ...o } // prettier-ignore
  return Object.values(r).join(',')
}

describe.each(ENGINES)('%s', (_, create) => {
  const load = (file: Uint8Array<ArrayBuffer>) => {
    const engine = create()
    return { engine, opened: engine.open(file) }
  }

  test('adds up orders by month, state, category and product', () => {
    const { engine, opened } = load(
      csv(
        row(),
        row({ id: 2, day: '2025-04-01', state: 'SP', units: 1 }),
        row({ id: 3, category: 'Office', product: 'Lamp', units: 1, price: '0.99' }),
      ),
    )
    expect(opened).toEqual({
      rows: 3,
      skipped: 0,
      states: ['ES', 'SP'],
      categories: ['Tools', 'Office'],
      products: ['Drill', 'Lamp'],
      customers: 1,
    })
    const answer = engine.query(EVERYTHING)
    expect(answer).toMatchObject({
      orders: 3,
      units: 4,
      revenue: 3249,
      byState: [2199, 1050],
      byCategory: [3150, 99],
      byProduct: [3150, 99],
    })
    expect(answer.byMonth[25 * 12 + 2]).toBe(2199)
    expect(answer.byMonth[25 * 12 + 3]).toBe(1050)
    expect(answer.largest[0]).toEqual({
      id: 1,
      day: 20250309,
      state: 0,
      customer: 'Ana',
      product: 0,
      units: 2,
      cents: 2100,
    })
  })

  test('reads quoted text: commas, quotes and line breaks', () => {
    const { engine, opened } = load(
      csv(row({ customer: '"Silva, ""Zé"""', product: '"27"" monitor"', state: '"E\nS"' })),
    )
    expect(opened.products).toEqual(['27" monitor'])
    expect(opened.states).toEqual(['E\nS'])
    expect(engine.query(EVERYTHING).largest[0]!.customer).toBe('Silva, "Zé"')
  })

  test('counts rows it cannot read and keeps the rest', () => {
    const { opened } = load(
      csv(
        row(),
        row({ day: '2025-13-01' }),
        row({ units: '-1' }),
        row({ price: '10.5' }),
        row({ id: '1234567890' }),
        '1,2,3',
        row() + ',extra',
        '',
        row({ id: 2 }),
      ),
    )
    expect(opened).toMatchObject({ rows: 2, skipped: 6 })
  })

  test('accepts Windows line endings and a missing final line break', () => {
    const { opened } = load(encode(`${HEADER.trim()}\r\n${row()}\r\n${row({ id: 2 })}`))
    expect(opened).toMatchObject({ rows: 2, skipped: 0 })
  })

  test.each([
    ['nothing', ''],
    ['only the header', HEADER],
  ])('opens a file with %s', (_, text) => {
    const { engine, opened } = load(encode(text))
    expect(opened.rows).toBe(0)
    expect(engine.query({ ...EVERYTHING, customer: 'ana' })).toMatchObject({
      orders: 0,
      revenue: 0,
      largest: [],
    })
  })

  test('filters by state, category and part of a name', () => {
    const { engine } = load(
      csv(
        row({ customer: 'Ângela Gonçalves' }),
        row({ customer: 'Ângela Gonçalves', state: 'SP' }),
        row({ customer: 'Bruno', category: 'Office' }),
      ),
    )
    const orders = (filter: object) => engine.query({ ...EVERYTHING, ...filter }).orders
    expect(orders({ state: 0 })).toBe(2)
    expect(orders({ category: 1 })).toBe(1)
    expect(orders({ customer: 'GONÇ' })).toBe(2)
    expect(orders({ customer: 'ângela', state: 1 })).toBe(1)
    expect(orders({ customer: 'nobody' })).toBe(0)
  })

  test('lists the largest orders first, and the earlier row on a tie', () => {
    const rows = Array.from({ length: 50 }, (_, i) => row({ id: i, units: (i % 10) + 1 }))
    const { largest } = load(csv(...rows)).engine.query(EVERYTHING)
    expect(largest).toHaveLength(LARGEST)
    expect(largest.slice(0, 6).map((o) => o.id)).toEqual([9, 19, 29, 39, 49, 8])
  })

  test('keeps exact totals for the largest values allowed', () => {
    const { engine } = load(csv(row({ units: 999999999, price: '9999.99' })))
    expect(engine.query(EVERYTHING).revenue).toBe(999999999 * 999999)
  })

  test('skips rows once there are too many distinct values', () => {
    const rows = Array.from({ length: LIMITS.states + 5 }, (_, i) => row({ state: `S${i}` }))
    expect(load(csv(...rows)).opened).toMatchObject({ rows: LIMITS.states, skipped: 5 })
  })

  test('reports progress on a file of several pieces', () => {
    const seen: number[] = []
    const rows = Array.from({ length: 60_000 }, (_, i) => row({ id: i }))
    create().open(csv(...rows), (done) => seen.push(done))
    expect(seen.length).toBeGreaterThan(1)
    expect(seen).toEqual([...seen].sort((a, b) => a - b))
    expect(seen.every((done) => done > 0 && done <= 1)).toBe(true)
  })
})
