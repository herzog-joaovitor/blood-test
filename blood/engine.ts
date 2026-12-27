// Lends memory to the Blood module and reads the answers back. The work is in engine/src/sales.blood.
import { LARGEST, LIMITS, MONTHS } from '../shared/engine'
import type { Answer, Engine, Filter, Opened, Order, Progress } from '../shared/engine'

const ALL = 0xffffffff
/** How much of the file one call reads. */
const PIECE = 1 << 20

interface Exports {
  memory: WebAssembly.Memory
  blood_alloc(bytes: number, align: number): number
  blood_free(at: number, bytes: number): void
  sales_count_lines(...slices: number[]): number
  sales_open(...values: number[]): number
  sales_query(...values: number[]): number
}

/** A piece of the module's memory, counted in items. It crosses to Blood as two numbers. */
interface Slice {
  at: number
  length: number
}

const pass = (...slices: Slice[]) => slices.flatMap((s) => [s.at, s.length])

export class BloodEngine implements Engine {
  private readonly wasm: Exports
  private data!: Slice
  private orders!: Slice
  private days!: Slice
  private states!: Slice
  private customers!: Slice
  private categories!: Slice
  private products!: Slice
  private units!: Slice
  private prices!: Slice
  private customerNames!: Slice
  private counts!: { states: number; categories: number; products: number }

  /** One engine opens one file: a new file takes a new engine, which frees the old memory. */
  constructor(module: WebAssembly.Module) {
    this.wasm = new WebAssembly.Instance(module, {}).exports as unknown as Exports
  }

  private reserve(length: number, itemBytes: number): Slice {
    const at = this.wasm.blood_alloc(Math.max(1, length) * itemBytes, 16) >>> 0
    if (at === 0) throw new Error('This file needs more memory than the browser allows')
    return { at, length }
  }

  private reserveZeros(length: number, itemBytes: number): Slice {
    const slice = this.reserve(length, itemBytes)
    new Uint8Array(this.wasm.memory.buffer, slice.at, length * itemBytes).fill(0)
    return slice
  }

  private release(slice: Slice, itemBytes: number) {
    this.wasm.blood_free(slice.at, Math.max(1, slice.length) * itemBytes)
  }

  // Views are made when needed, because growing the memory detaches the old ones.
  private bytes = (s: Slice) => new Uint8Array(this.wasm.memory.buffer, s.at, s.length)
  private u32 = (s: Slice) => new Uint32Array(this.wasm.memory.buffer, s.at, s.length)

  open(file: Uint8Array<ArrayBuffer>, onProgress?: Progress): Opened {
    this.data = this.reserve(file.length, 1)
    this.bytes(this.data).set(file)
    const lines = this.wasm.sales_count_lines(...pass(this.data)) >>> 0
    const column = () => this.reserve(lines, 4)
    this.orders = column()
    this.days = column()
    this.states = column()
    this.customers = column()
    this.categories = column()
    this.products = column()
    this.units = column()
    this.prices = column()
    const names = (limit: number) => this.reserve(limit * 2, 4)
    const stateNames = names(LIMITS.states)
    const categoryNames = names(LIMITS.categories)
    const productNames = names(LIMITS.products)
    const customerNames = names(LIMITS.customers)
    const tables = Object.values(LIMITS).map((limit) => this.reserveZeros(limit * 2, 4))
    const progress = this.reserveZeros(7, 4)

    const slices = pass(
      this.data,
      this.orders,
      this.days,
      this.states,
      this.customers,
      this.categories,
      this.products,
      this.units,
      this.prices,
      stateNames,
      categoryNames,
      productNames,
      customerNames,
      ...tables,
      progress,
    )
    let until = PIECE
    while (this.wasm.sales_open(...slices, until)) {
      onProgress?.(until / file.length)
      until += PIECE
    }
    const [rows, skipped, states, categories, products, customers] = Array.from(
      this.u32(progress).subarray(1),
    ) as [number, number, number, number, number, number]
    this.counts = { states, categories, products }
    for (const c of [
      this.orders,
      this.days,
      this.states,
      this.customers,
      this.categories,
      this.products,
      this.units,
      this.prices,
    ])
      c.length = rows
    this.customerNames = { at: customerNames.at, length: customers * 2 }
    return {
      rows,
      skipped,
      states: this.names(stateNames, states),
      categories: this.names(categoryNames, categories),
      products: this.names(productNames, products),
      customers,
    }
  }

  private names(where: Slice, count: number): string[] {
    const spans = this.u32(where)
    return Array.from({ length: count }, (_, i) => this.text(spans[i * 2]!, spans[i * 2 + 1]!))
  }

  private text(from: number, to: number): string {
    return new TextDecoder().decode(this.bytes(this.data).subarray(from, to))
  }

  query(filter: Filter): Answer {
    const typed = new TextEncoder().encode(filter.customer.toLowerCase())
    const wanted = this.reserve(typed.length, 1)
    const totals = this.reserveZeros(3, 8)
    const byMonth = this.reserveZeros(MONTHS, 8)
    const byState = this.reserveZeros(this.counts.states, 8)
    const byCategory = this.reserveZeros(this.counts.categories, 8)
    const byProduct = this.reserveZeros(this.counts.products, 8)
    const top = this.reserve(LARGEST, 4)
    const topValue = this.reserve(LARGEST, 8)
    this.bytes(wanted).set(typed)

    const filled = this.wasm.sales_query(
      ...pass(
        this.data,
        this.days,
        this.states,
        this.customers,
        this.categories,
        this.products,
        this.units,
        this.prices,
        this.customerNames,
      ),
      filter.state ?? ALL,
      filter.category ?? ALL,
      ...pass(wanted, totals, byMonth, byState, byCategory, byProduct, top, topValue),
    )

    const read = (s: Slice) =>
      Array.from(new BigUint64Array(this.wasm.memory.buffer, s.at, s.length), Number)
    const values = read(topValue)
    const customerNames = this.u32(this.customerNames)
    const largest = Array.from(this.u32(top).subarray(0, filled), (row, i): Order => {
      const customer = this.u32(this.customers)[row]!
      return {
        id: this.u32(this.orders)[row]!,
        day: this.u32(this.days)[row]!,
        state: this.u32(this.states)[row]!,
        customer: this.text(customerNames[customer * 2]!, customerNames[customer * 2 + 1]!),
        product: this.u32(this.products)[row]!,
        units: this.u32(this.units)[row]!,
        cents: values[i]!,
      }
    })
    const [orders, units, revenue] = read(totals) as [number, number, number]
    const answer: Answer = {
      orders,
      units,
      revenue,
      byMonth: read(byMonth),
      byState: read(byState),
      byCategory: read(byCategory),
      byProduct: read(byProduct),
      largest,
    }
    this.release(wanted, 1)
    this.release(top, 4)
    for (const s of [topValue, byProduct, byCategory, byState, byMonth, totals]) this.release(s, 8)
    return answer
  }
}
