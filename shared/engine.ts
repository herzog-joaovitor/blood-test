// What both dashboards ask of an engine. The two implementations must give identical answers.

export interface Filter {
  /** Position in `Opened.states`, or null for all. */
  state: number | null
  category: number | null
  /** Part of a customer's name, in any case. */
  customer: string
}

export interface Opened {
  rows: number
  /** Rows left out because a value was missing or unreadable. */
  skipped: number
  states: string[]
  categories: string[]
  products: string[]
  customers: number
}

export interface Order {
  id: number
  /** 20250309 for 9 March 2025. */
  day: number
  state: number
  customer: string
  product: number
  units: number
  cents: number
}

export interface Answer {
  orders: number
  units: number
  /** Every amount is in cents. */
  revenue: number
  /** One entry for each month since January 2000. */
  byMonth: number[]
  byState: number[]
  byCategory: number[]
  byProduct: number[]
  largest: Order[]
}

/** Called now and then with how much of the file is read, from 0 to 1. */
export type Progress = (done: number) => void

export interface Engine {
  /** Takes over `file`: its contents may be changed. */
  open(file: Uint8Array<ArrayBuffer>, onProgress?: Progress): Opened
  query(filter: Filter): Answer
}

export const FIRST_YEAR = 2000
export const MONTHS = 600
export const LARGEST = 20
export const LIMITS = { states: 256, categories: 256, products: 4096, customers: 262_144 }
export const EVERYTHING: Filter = { state: null, category: null, customer: '' }
