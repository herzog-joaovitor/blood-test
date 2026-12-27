// The whole page of one app. `standard/main.ts` and `blood/main.ts` differ only in the worker.
import './app.css'
import { Client, writeSample } from './client'
import { Dashboard, Filters } from './dashboard'
import { count, h, seconds } from './dom'
import { SIZES, startingSize } from './sizes'

export function start(name: string, about: string, worker: Worker) {
  const client = new Client(worker)
  const dashboard = new Dashboard()
  let asked = 0
  const filters = new Filters(async (filter) => {
    const mine = ++asked
    try {
      const { answer, milliseconds } = await client.query(filter)
      if (mine !== asked) return
      dashboard.show(answer)
      status.textContent = `Filtered in ${milliseconds.toFixed(1)} ms.`
    } catch (error) {
      stop(error)
    }
  })
  const status = h('p', { class: 'status', role: 'status' }, 'Loading the engine.')
  const size = h(
    'select',
    { name: 'rows' },
    ...SIZES.map((s) => h('option', { value: s, selected: s === startingSize() }, count(s))),
  )
  const button = h('button', { type: 'button', disabled: true, onclick: open }, 'Open the file')

  function stop(error: unknown) {
    status.textContent = error instanceof Error ? error.message : String(error)
    button.disabled = false
  }

  async function open() {
    button.disabled = true
    asked++
    filters.disable()
    try {
      const rows = Number(size.value)
      status.textContent = `Writing a sample file of ${count(rows)} orders.`
      const file = await writeSample(rows)
      const megabytes = Math.round(file.length / 1e6)
      status.textContent = `Opening ${megabytes} MB.`
      dashboard.empty('Opening the file.')
      const { opened, answer, milliseconds } = await client.open(file)
      dashboard.open(opened, answer)
      filters.enable(opened)
      status.textContent = `Opened ${count(opened.rows)} orders (${megabytes} MB) in ${seconds(milliseconds)}.`
    } catch (error) {
      dashboard.empty('No file open.')
      stop(error)
    }
    button.disabled = false
  }

  document.body.append(
    h(
      'main',
      { class: 'app' },
      h(
        'header',
        { class: 'app-head' },
        h('h1', {}, name),
        h('p', {}, about, ' ', h('a', { href: '../speed/' }, 'Race the two versions')),
      ),
      h('div', { class: 'controls' }, h('label', {}, 'Orders in the file', size), button),
      status,
      filters.element,
      dashboard.element,
    ),
  )
  client.ready.then(() => {
    button.disabled = false
    status.textContent = 'Ready. The sample file is invented on your device; nothing is uploaded.'
    performance.mark('engine-ready')
  }, stop)
}
