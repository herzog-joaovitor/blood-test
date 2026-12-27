import { Client, writeSample } from '../shared/client'
import type { Timed } from '../shared/client'
import { Dashboard, Filters } from '../shared/dashboard'
import { count, h, seconds } from '../shared/dom'
import type { Answer, Filter, Opened } from '../shared/engine'
import { SIZES, startingSize } from '../shared/sizes'

type Result = Timed<{ opened: Opened; answer: Answer }>

/** One contestant: its tube, its dashboard and its engine. */
class Side {
  readonly dashboard = new Dashboard()
  private readonly clock = h('span', { class: 'clock' }, '0.00 s')
  private readonly fill = h('span', { class: 'fill' })
  readonly tube: HTMLElement
  readonly panel: HTMLElement
  client: Client | null = null

  constructor(
    name: string,
    tool: string,
    kind: 'standard' | 'blood',
    private readonly worker: () => Worker,
  ) {
    this.tube = h(
      'div',
      { class: `tube ${kind}` },
      h('p', { class: 'tube-name' }, h('strong', {}, name), ' ', h('span', {}, tool)),
      this.clock,
      h('div', { class: 'glass' }, this.fill),
    )
    this.panel = h(
      'section',
      { class: `panel ${kind}`, 'aria-label': `${name} version` },
      h('h2', {}, name),
      this.dashboard.element,
    )
  }

  /** A new engine for each race, so that none has a warm-up the other lacks. */
  async prepare() {
    this.client?.close()
    this.client = new Client(this.worker())
    this.client.onProgress = (done) => this.level(done)
    this.level(0)
    this.clock.textContent = '0.00 s'
    this.dashboard.empty('Waiting for the file.')
    await this.client.ready
  }

  private level(done: number) {
    this.fill.style.setProperty('--level', String(Math.min(1, done)))
  }

  async open(file: Uint8Array<ArrayBuffer>): Promise<Result> {
    this.dashboard.empty('Opening the file.')
    const start = performance.now()
    let running = true
    const tick = () => {
      if (!running) return
      this.clock.textContent = seconds(performance.now() - start)
      requestAnimationFrame(tick)
    }
    tick()
    try {
      const result = await this.client!.open(file)
      this.level(1)
      this.clock.textContent = seconds(result.milliseconds)
      this.dashboard.open(result.opened, result.answer)
      return result
    } finally {
      running = false
    }
  }
}

export function race(): HTMLElement {
  const standard = new Side(
    'Standard',
    'PapaParse, JavaScript',
    'standard',
    () => new Worker(new URL('../standard/worker.ts', import.meta.url), { type: 'module' }),
  )
  const blood = new Side(
    'Blood',
    'compiled to WebAssembly',
    'blood',
    () => new Worker(new URL('../blood/worker.ts', import.meta.url), { type: 'module' }),
  )
  const sides = [standard, blood]
  const status = h('p', { class: 'status', role: 'status' })
  const idle = 'The file is invented on your device, and nothing is uploaded.'
  status.textContent = idle

  const size = h(
    'select',
    { name: 'rows' },
    ...SIZES.map((s) => h('option', { value: s, selected: s === startingSize() }, count(s))),
  )
  const button = h('button', { type: 'button', onclick: run }, 'Start the race')

  let asked = 0
  const filters = new Filters(async (filter: Filter) => {
    const mine = ++asked
    try {
      const replies = await Promise.all(sides.map((side) => side.client!.query(filter)))
      if (mine !== asked) return
      sides.forEach((side, i) => side.dashboard.show(replies[i]!.answer))
      const [a, b] = replies.map((r) => r.milliseconds.toFixed(1))
      status.textContent = `Filtered in ${a} ms by Standard and ${b} ms by Blood.`
    } catch (error) {
      failed(error)
    }
  })

  function failed(error: unknown) {
    const reason = error instanceof Error ? error.message : String(error)
    status.textContent = `The race stopped: ${reason}. Try a smaller file.`
    for (const side of sides) side.dashboard.empty('No file open.')
    filters.disable()
  }

  async function run() {
    button.disabled = true
    asked++
    filters.disable()
    try {
      const rows = Number(size.value)
      status.textContent = `Writing a file with ${count(rows)} orders.`
      const [file] = await Promise.all([writeSample(rows), ...sides.map((side) => side.prepare())])
      status.textContent = `Both are opening the same ${Math.round(file.length / 1e6)} MB file.`
      const [a, b] = await Promise.all([standard.open(file.slice()), blood.open(file)])
      status.textContent = verdict(a, b)
      filters.enable(a.opened)
    } catch (error) {
      failed(error)
    }
    button.disabled = false
    button.textContent = 'Race again'
  }

  return h(
    'section',
    { class: 'race', 'aria-label': 'Race' },
    h(
      'div',
      { class: 'intro' },
      h('h1', {}, 'The same sales dashboard, built twice'),
      h(
        'p',
        {},
        'One version reads its file with PapaParse, the usual JavaScript library. The other does the same work in Blood, a programming language first released in December 2026. Open the same large file in both.',
      ),
      h('div', { class: 'controls' }, h('label', {}, 'Orders in the file', size), button),
    ),
    h('div', { class: 'tubes' }, standard.tube, blood.tube, status),
    filters.element,
    h('div', { class: 'panels' }, standard.panel, blood.panel),
  )
}

/** Says who won on this device, and whether both answers were the same. */
export function verdict(standard: Result, blood: Result): string {
  const same =
    JSON.stringify([standard.opened, standard.answer]) ===
    JSON.stringify([blood.opened, blood.answer])
  const agree = same ? 'Their answers are identical.' : 'Their answers differ, which is a bug.'
  const ratio = standard.milliseconds / blood.milliseconds
  if (ratio > 0.95 && ratio < 1.05) return `A tie on this device. ${agree}`
  const [winner, times] = ratio > 1 ? ['Blood', ratio] : ['Standard', 1 / ratio]
  return `${winner} was ${times.toFixed(1)} times as fast on this device. ${agree}`
}
