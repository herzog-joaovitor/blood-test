/** Writes the tables in docs/results.md from shop/results. */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { caught, cost, usage, verdict, type Stage } from '../home/score'
import { bugs, languages, type Language } from './bugs'
import type { Result } from './run'
import type { Session } from './tokens'

const read = (name: string) =>
  JSON.parse(readFileSync(join(import.meta.dirname, 'results', `${name}.json`), 'utf8'))
const results = Object.fromEntries(languages.map((l) => [l, read(l)])) as Record<Language, Result[]>
const sessions = read('tokens') as Session[]
const wait = read('wait')

const words: Record<Stage, string> = {
  impossible: "Can't happen",
  writing: 'Writing',
  everyday: 'Everyday tests',
  generated: 'Generated tests',
  running: 'Running',
  never: '**Never**',
}
const table = (head: string[], rows: (string | number)[][]) =>
  [head, head.map((_, i) => (i ? '---:' : '---')), ...rows]
    .map((row) => `| ${row.join(' | ')} |`)
    .join('\n')
const names = ['Blood', 'Rust', 'TypeScript']
const whole = (n: number) => Math.round(n).toLocaleString('en-US')

const caughtTable = (libraries: boolean) =>
  table(
    ['Bug', ...names, 'Cost of one case'],
    [
      ...bugs.map((bug) => {
        const cents = cost(bug, results)
        const stage = (l: Language) =>
          words[
            verdict(
              results[l].find((r) => r.bug === bug.id)!,
              libraries,
            ).stage
          ]
        return [
          `${bug.number}. ${bug.title}`,
          ...languages.map(stage),
          cents ? `R$${(cents / 100).toFixed(2)}` : '',
        ]
      }),
      [
        '**Caught**',
        ...languages.map(
          (l) =>
            `**${results[l].filter((r) => caught(verdict(r, libraries))).length} of ${bugs.length}**`,
        ),
        '',
      ],
    ],
  )

const range = (l: Language, kind: string) => {
  const { middle, lowest, highest } = wait.milliseconds[l][kind]
  return `${middle} (${lowest} to ${highest})`
}
const kinds = [
  ['edit', 'Add a feature'],
  ['test', 'Write a test'],
  ['fix', 'Fix a bug'],
  [undefined, '**All**'],
] as const

const tables: Record<string, string> = {
  'as it comes': caughtTable(false),
  libraries: caughtTable(true),
  wait: table(
    ['Milliseconds, middle value (lowest to highest)', ...names],
    [
      ['Checker answers', 'check'],
      ['Everyday tests answer', 'test'],
      ['Changed program has run', 'run'],
    ].map(([title, kind]) => [title!, ...languages.map((l) => range(l, kind!))]),
  ),
  tokens: table(
    [
      'Average of one session',
      'Language',
      'Sessions',
      'Worked',
      'Tokens written',
      'Tokens read',
      'Price',
    ],
    kinds.flatMap(([kind, title]) =>
      languages.map((l, i) => {
        const u = usage(sessions, l, kind)
        return [
          i ? '' : title,
          names[i]!,
          u.sessions,
          u.worked,
          whole(u.written),
          whole(u.read),
          `$${u.dollars.toFixed(3)}`,
        ]
      }),
    ),
  ),
}

const file = join(import.meta.dirname, '../docs/results.md')
let text = readFileSync(file, 'utf8')
for (const [name, content] of Object.entries(tables)) {
  const place = new RegExp(`(<!-- ${name} -->)[\\s\\S]*?(<!-- end -->)`)
  if (!place.test(text)) throw new Error(`No place for the table "${name}"`)
  text = text.replace(place, (_, start: string, end: string) => `${start}\n\n${content}\n\n${end}`)
}
writeFileSync(file, text)
