import { readFileSync } from 'node:fs'
import { BloodEngine } from '../blood/engine'
import type { Engine } from '../shared/engine'
import { HEADER } from '../shared/sample'
import { StandardEngine } from '../standard/engine'

const module = new WebAssembly.Module(readFileSync(new URL('../blood/sales.wasm', import.meta.url)))

export const ENGINES: [string, () => Engine][] = [
  ['Standard', () => new StandardEngine()],
  ['Blood', () => new BloodEngine(module)],
]

export const encode = (text: string) => new TextEncoder().encode(text)
export const csv = (...rows: string[]) => encode(HEADER + rows.join('\n') + '\n')
