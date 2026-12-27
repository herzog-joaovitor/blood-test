// The usual way: PapaParse reads the CSV, and typed arrays keep the numbers compact.
import Papa from 'papaparse'
import { FIRST_YEAR, LARGEST, LIMITS, MONTHS } from '../shared/engine'
import type { Answer, Engine, Filter, Opened, Order, Progress } from '../shared/engine'

const BAD = 0xffffffff
const MAX_DIGITS = 9
/** How often to report progress, in characters. */
const PIECE = 1 << 20

/** A whole number written in `text[from..to]`, or BAD. */
function whole(text: string, from = 0, to = text.length): number {
  if (to <= from || to - from > MAX_DIGITS) return BAD
  let n = 0
  for (let i = from; i < to; i++) {
    const digit = text.charCodeAt(i) - 48
    if (digit < 0 || digit > 9) return BAD
    n = n * 10 + digit
  }
  return n
}

/** `1234.50` as 123450 cents, or BAD. */
function cents(text: string): number {
  const length = text.length
  if (length < 4 || length > MAX_DIGITS + 1 || text[length - 3] !== '.') return BAD
  const units = whole(text, 0, length - 3)
  const rest = whole(text, length - 2)
  return units === BAD || rest === BAD ? BAD : units * 100 + rest
}

/** `2025-03-09` as 20250309, or BAD. */
function date(text: string): number {
  if (text.length !== 10 || text[4] !== '-' || text[7] !== '-') return BAD
  const y = whole(text, 0, 4)
  const m = whole(text, 5, 7)
  const d = whole(text, 8, 10)
  if (y === BAD || m === BAD || d === BAD) return BAD
  if (y < FIRST_YEAR || y >= FIRST_YEAR + 50 || m < 1 || m > 12 || d < 1 || d > 31) return BAD
  return y * 10000 + m * 100 + d
}

/** Gives each distinct text a number, in order of appearance. */
class Names {
  readonly list: string[] = []
  private readonly ids = new Map<string, number>()
  constructor(private readonly limit: number) {}

  id(text: string): number {
    const known = this.ids.get(text)
    if (known !== undefined) return known
    if (this.list.length === this.limit) return BAD
    this.ids.set(text, this.list.length)
    return this.list.push(text) - 1
  }
}

/** Uint32Array that doubles when full: the number of rows is not known in advance. */
class Column {
  data = new Uint32Array(1 << 16)
  set(row: number, value: number) {
    if (row === this.data.length) {
      const larger = new Uint32Array(row * 2)
      larger.set(this.data)
      this.data = larger
    }
    this.data[row] = value
  }
}

export class StandardEngine implements Engine {
  private rows = 0
  private orders = new Column()
  private days = new Column()
  private states = new Column()
  private customers = new Column()
  private categories = new Column()
  private products = new Column()
  private units = new Column()
  private prices = new Column()
  private stateNames = new Names(LIMITS.states)
  private categoryNames = new Names(LIMITS.categories)
  private productNames = new Names(LIMITS.products)
  private customerNames = new Names(LIMITS.customers)

  open(file: Uint8Array<ArrayBuffer>, onProgress?: Progress): Opened {
    let header = true
    let skipped = 0
    let next = PIECE
    const text = new TextDecoder().decode(file)
    Papa.parse<string[]>(text, {
      delimiter: ',',
      skipEmptyLines: true,
      // Row by row was the fastest of PapaParse's modes, ahead of whole files and pieces of 1 to 10 MB.
      step: ({ data, meta }) => {
        if (header) header = false
        else if (!this.add(data)) skipped++
        if (meta.cursor >= next) {
          onProgress?.(meta.cursor / text.length)
          next += PIECE
        }
      },
    })
    return {
      rows: this.rows,
      skipped,
      states: this.stateNames.list,
      categories: this.categoryNames.list,
      products: this.productNames.list,
      customers: this.customerNames.list.length,
    }
  }

  private add(row: string[]): boolean {
    if (row.length !== 8) return false
    const order = whole(row[0]!)
    const day = date(row[1]!)
    const units = whole(row[6]!)
    const price = cents(row[7]!)
    if (order === BAD || day === BAD || units === BAD || price === BAD) return false
    const state = this.stateNames.id(row[2]!)
    const customer = this.customerNames.id(row[3]!)
    const category = this.categoryNames.id(row[4]!)
    const product = this.productNames.id(row[5]!)
    if (state === BAD || customer === BAD || category === BAD || product === BAD) return false
    const at = this.rows++
    this.orders.set(at, order)
    this.days.set(at, day)
    this.states.set(at, state)
    this.customers.set(at, customer)
    this.categories.set(at, category)
    this.products.set(at, product)
    this.units.set(at, units)
    this.prices.set(at, price)
    return true
  }

  query(filter: Filter): Answer {
    const days = this.days.data
    const states = this.states.data
    const customers = this.customers.data
    const categories = this.categories.data
    const products = this.products.data
    const units = this.units.data
    const prices = this.prices.data
    const byMonth = new Float64Array(MONTHS)
    const byState = new Float64Array(this.stateNames.list.length)
    const byCategory = new Float64Array(this.categoryNames.list.length)
    const byProduct = new Float64Array(this.productNames.list.length)
    const top: number[] = []
    const topValue: number[] = []
    let orders = 0
    let totalUnits = 0
    let revenue = 0

    // Each customer is checked once, however many orders they have.
    const wanted = filter.customer.toLowerCase()
    const chosen = new Uint8Array(this.customerNames.list.length).fill(1)
    if (wanted) {
      this.customerNames.list.forEach((name, i) => {
        chosen[i] = name.toLowerCase().includes(wanted) ? 1 : 0
      })
    }

    for (let row = 0; row < this.rows; row++) {
      const state = states[row]!
      const category = categories[row]!
      if (filter.state !== null && state !== filter.state) continue
      if (filter.category !== null && category !== filter.category) continue
      if (!chosen[customers[row]!]) continue
      const day = days[row]!
      const value = units[row]! * prices[row]!
      const month = (((day / 10000) | 0) - FIRST_YEAR) * 12 + (((day / 100) | 0) % 100) - 1
      orders++
      totalUnits += units[row]!
      revenue += value
      byMonth[month]! += value
      byState[state]! += value
      byCategory[category]! += value
      byProduct[products[row]!]! += value

      if (top.length === LARGEST && value <= topValue[LARGEST - 1]!) continue
      let at = top.length < LARGEST ? top.length : LARGEST - 1
      while (at > 0 && topValue[at - 1]! < value) {
        top[at] = top[at - 1]!
        topValue[at] = topValue[at - 1]!
        at--
      }
      top[at] = row
      topValue[at] = value
    }

    return {
      orders,
      units: totalUnits,
      revenue,
      byMonth: Array.from(byMonth),
      byState: Array.from(byState),
      byCategory: Array.from(byCategory),
      byProduct: Array.from(byProduct),
      largest: top.map((row, i): Order => ({
        id: this.orders.data[row]!,
        day: days[row]!,
        state: states[row]!,
        customer: this.customerNames.list[customers[row]!]!,
        product: products[row]!,
        units: units[row]!,
        cents: topValue[i]!,
      })),
    }
  }
}
