/**
 * After a small change to the shop: how long until the checker answers, the everyday tests answer,
 * and the changed program has run? `npx tsx shop/wait.ts` writes shop/results/wait.json.
 * Leave the computer alone meanwhile.
 */
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { join } from 'node:path'
import { languages, type Language } from './bugs'

const ROUNDS = 10
const root = import.meta.dirname
const tsc = join(root, '../node_modules/.bin/tsc')

type Step = [command: string, ...args: string[]]
const steps: Record<Language, { file: string; check: Step[]; test: Step[]; run: Step[] }> = {
  blood: {
    file: 'src/shop.blood',
    check: [['blood', 'check']],
    test: [['blood', 'test', '-k', 'everyday:']],
    run: [
      ['blood', 'build', '--dev', '-o', 'shop'],
      ['./shop', 'exact-limit'],
    ],
  },
  rust: {
    file: 'src/shop.rs',
    check: [['cargo', 'check']],
    test: [['cargo', 'test', '--test', 'everyday']],
    run: [
      ['cargo', 'build'],
      ['target/debug/shop', 'exact-limit'],
    ],
  },
  typescript: {
    file: 'src/shop.ts',
    check: [[tsc, '-p', '.']],
    test: [['node', '--test', 'tests/everyday.test.ts']],
    run: [['node', 'src/main.ts', 'exact-limit']],
  },
}

const middle = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]!
const out: Record<string, Record<string, { middle: number; lowest: number; highest: number }>> = {}
const times: Record<string, number[]> = {}

const dirs = Object.fromEntries(
  languages.map((language) => {
    const dir = join(root, '.work', `wait-${language}`)
    rmSync(dir, { recursive: true, force: true })
    mkdirSync(dir, { recursive: true })
    cpSync(join(root, language), dir, {
      recursive: true,
      filter: (path) => !/\/(target|\.blood)$/.test(path),
    })
    return [language, dir]
  }),
) as Record<Language, string>

let change = 3
/** Round 0 fills the caches and isn't counted. */
for (let round = 0; round <= ROUNDS; round++)
  for (const language of languages)
    for (const kind of ['check', 'test', 'run'] as const) {
      const { file } = steps[language]
      const cwd = dirs[language]
      const code = readFileSync(join(cwd, file), 'utf8')
      const changed = code.replace(
        /(PAYMENT_ATTEMPTS(?:: u64)? = )\d+/,
        (_, start: string) => `${start}${++change}`,
      )
      if (changed === code) throw new Error(`${language}: nothing changed`)
      writeFileSync(join(cwd, file), changed)
      const start = performance.now()
      for (const [command, ...args] of steps[language][kind])
        execFileSync(command, args, { cwd, stdio: 'ignore' })
      if (round > 0) (times[`${language} ${kind}`] ??= []).push(performance.now() - start)
    }

for (const [key, list] of Object.entries(times)) {
  const [language, kind] = key.split(' ') as [string, string]
  ;(out[language] ??= {})[kind] = {
    middle: Math.round(middle(list)),
    lowest: Math.round(Math.min(...list)),
    highest: Math.round(Math.max(...list)),
  }
}
const result = { machine: cpus()[0]!.model.trim(), rounds: ROUNDS, milliseconds: out }
writeFileSync(join(root, 'results/wait.json'), `${JSON.stringify(result, null, 2)}\n`)
console.table(
  Object.fromEntries(
    Object.entries(out).map(([l, k]) => [
      l,
      Object.fromEntries(Object.entries(k).map(([n, v]) => [n, v.middle])),
    ]),
  ),
)
