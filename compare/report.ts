import results from '../bench/results.json'
import { count, h, seconds } from '../shared/dom'

type Three = { standard: number; blood: number; control: number }

const chrome = results.browsers.chromium.speed
const firefox = results.browsers.firefox.speed
const million = chrome.find((r) => r.rows === 1_000_000 && !r.plain)!
const plain = chrome.find((r) => r.rows === 1_000_000 && r.plain)!
const tests = results.fault.blood.stopped + results.fault.blood.wrong + results.fault.blood.right

const ms = (n: number) => `${n.toFixed(1)} ms`
const kilobytes = (bytes: number) => `${(bytes / 1000).toFixed(1)} KB`
const megabytes = (n: number) => `${n} MB`

interface Row {
  test: string
  detail?: string
  values: { standard: number; blood: number; control: number | null }
  show: (n: number) => string
  higherIsBetter?: boolean
}

const opening = (rows: number, list = chrome) =>
  list.find((r) => r.rows === rows && !r.plain)!.open as Three

const GROUPS: { title: string; rows: Row[] }[] = [
  {
    title: 'Speed',
    rows: [
      ...[250_000, 1_000_000, 3_000_000].map((rows) => ({
        test: `Open ${count(rows)} orders`,
        detail: `${chrome.find((r) => r.rows === rows)!.megabytes} MB, Chrome`,
        values: opening(rows),
        show: seconds,
      })),
      {
        test: 'Open 1,000,000 orders',
        detail: `${million.megabytes} MB, Firefox`,
        values: opening(1_000_000, firefox),
        show: seconds,
      },
      { test: 'Filter by state', detail: '1,000,000 orders', values: million.state, show: ms },
      { test: 'Search a customer', detail: '1,000,000 orders', values: million.customer, show: ms },
    ],
  },
  {
    title: 'Size and memory',
    rows: [
      {
        test: 'Whole page download',
        detail: 'compressed',
        values: {
          standard: results.ready.standard.bytes,
          blood: results.ready.blood.bytes,
          control: null,
        },
        show: kilobytes,
      },
      {
        test: 'Engine download',
        detail: 'compressed',
        values: {
          standard: results.engine.standard.brotli,
          blood: results.engine.blood.brotli,
          control: results.engine.control.brotli,
        },
        show: kilobytes,
      },
      {
        test: 'Page ready on slow 4G',
        values: {
          standard: results.ready.standard.slow,
          blood: results.ready.blood.slow,
          control: null,
        },
        show: seconds,
      },
      {
        test: 'Memory at the peak',
        detail: 'opening 1,000,000 orders',
        values: results.memory.megabytes,
        show: megabytes,
      },
    ],
  },
  {
    title: 'Safety',
    rows: [
      {
        test: 'Damaged memory noticed',
        detail: `out of ${tests} attempts`,
        values: {
          standard: results.fault.standard.stopped,
          blood: results.fault.blood.stopped,
          control: results.fault.control.stopped,
        },
        show: String,
        higherIsBetter: true,
      },
    ],
  },
]

/** Marks the better of the two versions, unless they are within 5% of each other. */
function better({ values, higherIsBetter }: Row): 'standard' | 'blood' | null {
  const { standard, blood } = values
  if (Math.abs(standard - blood) <= 0.05 * Math.max(standard, blood)) return null
  return standard < blood !== Boolean(higherIsBetter) ? 'standard' : 'blood'
}

function line(row: Row) {
  const best = better(row)
  const cell = (name: 'standard' | 'blood' | 'control', label: string) => {
    const value = row.values[name]
    return h(
      'td',
      { class: name === best ? 'best' : '', 'data-label': label },
      value === null ? 'Not measured' : row.show(value),
      name === best && h('span', { class: 'flag' }, 'Better'),
    )
  }
  return h(
    'tr',
    {},
    h('th', { scope: 'row' }, row.test, row.detail ? h('small', {}, row.detail) : null),
    cell('standard', 'Standard'),
    cell('blood', 'Blood'),
    cell('control', 'C'),
  )
}

const times = (a: number, b: number) => (a / b).toFixed(1)
const percent = (a: number, b: number) => Math.round((a / b - 1) * 100)

/** "8% faster than", "2% slower than" or "as fast as", for `a` against `b`. */
function against(a: number, b: number): string {
  const slower = percent(a, b)
  if (Math.abs(slower) < 3) return 'as fast as'
  return slower > 0 ? `${slower}% slower than` : `${percent(b, a)}% faster than`
}

function findings(): HTMLElement[] {
  const { standard, blood, control } = million.open
  const { fault, engine, code } = results
  const list: [string, string][] = [
    [
      `Blood opens the file ${times(standard, blood)} times as fast`,
      `That holds from ${count(250_000)} to ${count(3_000_000)} orders, and in Firefox as well. With a file that needs no quotation marks, which PapaParse has a shortcut for, it is ${times(plain.open.standard, plain.open.blood)} times.`,
    ],
    [
      'Most of that speed is not Blood itself',
      `The same engine written in C shows what any compiled language would do here. Blood was ${against(blood, control)} C. Moving this work from JavaScript to WebAssembly is what pays.`,
    ],
    [
      'What Blood adds is safety',
      `The test damages one number in memory in ${tests} different ways and asks for totals. Blood stopped every time. C gave a wrong total ${fault.control.wrong} times without a warning, and JavaScript ${fault.standard.wrong} times. A wrong number that still looks valid would fool all three.`,
    ],
    [
      'What it costs',
      `The Blood version took ${count(code.blood)} lines against ${count(code.standard)}, because PapaParse already does much of the work. Its download is ${times(engine.blood.brotli, engine.control.brotli)} times the size of the one from C.`,
    ],
    [
      'It is too early for real products',
      'Blood is days old. Its authors call it early pre-alpha, promise no compatibility before version 1.0, and say that its safety checks still let some unsafe programs through.',
    ],
  ]
  return list.map(([title, text]) => h('div', {}, h('h3', {}, title), h('p', {}, text)))
}

export function report(details: string): HTMLElement {
  return h(
    'section',
    { class: 'report', 'aria-labelledby': 'report-title' },
    h(
      'div',
      { class: 'report-head' },
      h('h2', { id: 'report-title' }, 'Lab report'),
      h(
        'p',
        {},
        `The race above runs on your device. These numbers come from a controlled test: ${results.machine.replace(/\(R\)|\(TM\)|\d+th Gen /g, '')}, middle value of ${results.runs} runs, each from a cold start.`,
      ),
    ),
    h(
      'table',
      {},
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          h('th', { scope: 'col' }, 'Test'),
          h('th', { scope: 'col', class: 'standard' }, 'Standard'),
          h('th', { scope: 'col', class: 'blood' }, 'Blood'),
          h('th', { scope: 'col', class: 'control' }, 'C, for reference'),
        ),
      ),
      ...GROUPS.map(({ title, rows }) =>
        h(
          'tbody',
          {},
          h('tr', { class: 'group' }, h('th', { colspan: 4, scope: 'rowgroup' }, title)),
          ...rows.map(line),
        ),
      ),
    ),
    h('div', { class: 'findings' }, ...findings()),
    h(
      'p',
      { class: 'method' },
      h('a', { href: details }, 'Read the full comparison'),
      ', with the method, every measurement and what was left out.',
    ),
  )
}
