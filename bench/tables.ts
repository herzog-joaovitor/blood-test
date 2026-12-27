// Rewrites the tables in docs/comparison.md from bench/results.json.
import { readFileSync, writeFileSync } from 'node:fs'
import results from './results.json'

const table = (head: string[], rows: (string | number)[][]) =>
  [head, head.map((_, i) => (i ? '---:' : '---')), ...rows]
    .map((cells) => `| ${cells.join(' | ')} |`)
    .join('\n')
const count = (n: number) => n.toLocaleString('en-US')
const NAMES = ['standard', 'blood', 'control'] as const
const HEAD = ['Standard', 'Blood', 'C control']

const browsers = Object.entries(results.browsers).map(([name, b]) => ({
  name: `${name === 'chromium' ? 'Chromium' : 'Firefox'} ${b.version.split('.')[0]}`,
  speed: b.speed,
}))

const tables: Record<string, string> = {
  opening: table(
    ['Milliseconds, middle value (lowest to highest)', ...HEAD, 'Standard ÷ Blood', 'Blood ÷ C'],
    browsers.flatMap(({ name, speed }) =>
      speed.map((r) => [
        `${name}, ${count(r.rows)} orders, ${r.megabytes} MB${r.plain ? ', no quotes' : ''}`,
        ...NAMES.map((n) => `${r.open[n]} (${r.spread[n]!.join(' to ')})`),
        (r.open.standard / r.open.blood).toFixed(2),
        (r.open.blood / r.open.control).toFixed(2),
      ]),
    ),
  ),
  filtering: table(
    ['Milliseconds, Chromium', ...HEAD],
    browsers[0]!.speed
      .filter((r) => !r.plain)
      .flatMap((r) =>
        (['all', 'state', 'customer'] as const).map((q) => [
          `${count(r.rows)} orders, ${{ all: 'no filter', state: 'one state', customer: 'part of a customer name' }[q]}`,
          ...NAMES.map((n) => r[q][n].toFixed(1)),
        ]),
      ),
  ),
  size: table(
    ['', ...HEAD],
    [
      ['Engine, bytes', ...NAMES.map((n) => count(results.engine[n].raw))],
      ['Engine, bytes after Brotli', ...NAMES.map((n) => count(results.engine[n].brotli))],
      [
        'Whole page, bytes sent',
        count(results.ready.standard.bytes),
        count(results.ready.blood.bytes),
        '',
      ],
      [
        'Ready on slow 4G, ms',
        count(results.ready.standard.slow),
        count(results.ready.blood.slow),
        '',
      ],
      [
        `Peak memory for ${count(results.memory.rows)} orders, MB`,
        ...NAMES.map((n) => results.memory.megabytes[n]),
      ],
      ['Lines of code in the engine', results.code.standard, results.code.blood, ''],
    ],
  ),
  safety: table(
    ['One damaged number', ...HEAD],
    [
      ['Stopped', ...NAMES.map((n) => results.fault[n].stopped)],
      ['Wrong total, no warning', ...NAMES.map((n) => results.fault[n].wrong)],
    ],
  ),
}

const path = new URL('../docs/comparison.md', import.meta.url)
let text = readFileSync(path, 'utf8')
for (const [name, content] of Object.entries(tables)) {
  const block = new RegExp(`(<!-- ${name} -->\\n)[^]*?(<!-- end -->)`)
  if (!block.test(text)) throw new Error(`docs/comparison.md has no place for "${name}"`)
  text = text.replace(block, (_, start: string, end: string) => `${start}\n${content}\n\n${end}`)
}
writeFileSync(path, text)
