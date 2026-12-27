// The screen both apps share. It knows nothing about which engine answers.
import { compactMoney, count, dayName, h, money, monthName } from './dom'

import type { Answer, Filter, Opened } from './engine'

/** The filter controls. The race page uses one set for both dashboards. */
export class Filters {
  readonly element: HTMLFormElement
  private readonly state = h('select', { name: 'state' })
  private readonly category = h('select', { name: 'category' })
  private readonly customer = h('input', {
    name: 'customer',
    type: 'search',
    placeholder: 'Part of a name',
    autocomplete: 'off',
  })

  constructor(private readonly onChange: (filter: Filter) => void) {
    const changed = () => this.onChange(this.value())
    this.element = h(
      'form',
      { class: 'filters', onsubmit: (e) => e.preventDefault(), oninput: changed },
      h('label', {}, 'State', this.state),
      h('label', {}, 'Category', this.category),
      h('label', { class: 'filters-customer' }, 'Customer', this.customer),
    )
    this.disable()
  }

  disable() {
    this.element.inert = true
    this.element.reset()
    for (const select of [this.state, this.category])
      select.replaceChildren(h('option', { value: '' }, 'All'))
  }

  enable(opened: Opened) {
    const fill = (select: HTMLSelectElement, names: string[]) => {
      const sorted = names.map((name, i) => ({ name, i }))
      sorted.sort((a, b) => a.name.localeCompare(b.name))
      select.replaceChildren(
        h('option', { value: '' }, 'All'),
        ...sorted.map(({ name, i }) => h('option', { value: i }, name)),
      )
    }
    fill(this.state, opened.states)
    fill(this.category, opened.categories)
    this.element.inert = false
  }

  value(): Filter {
    const id = (select: HTMLSelectElement) => (select.value === '' ? null : Number(select.value))
    return {
      state: id(this.state),
      category: id(this.category),
      customer: this.customer.value.trim(),
    }
  }
}

function bars(title: string, names: string[], values: number[], limit: number) {
  const rows = values
    .map((value, i) => ({ name: names[i]!, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, limit)
  const largest = Math.max(1, rows[0]?.value ?? 0)
  return h(
    'section',
    { class: 'chart' },
    h('h3', {}, title),
    h(
      'ol',
      { class: 'bars' },
      ...rows.map(({ name, value }) =>
        h(
          'li',
          { title: `${name}: ${money(value)}` },
          h('span', { class: 'bar-name' }, name),
          h('span', { class: 'bar-value' }, compactMoney(value)),
          h('span', { class: 'bar', style: `--size:${(value / largest) * 100}%` }),
        ),
      ),
    ),
  )
}

function months(values: number[], range: [number, number]) {
  const [first, last] = range
  const shown = values.slice(first, last + 1)
  const largest = Math.max(1, ...shown)
  const readout = h('p', { class: 'readout' })
  const rest = () => (readout.textContent = `Highest month ${compactMoney(Math.max(...shown))}`)
  rest()
  const show = (i: number) => (readout.textContent = `${monthName(first + i)}: ${money(shown[i]!)}`)
  const columns = shown.map((value, i) =>
    h('span', {
      class: 'column',
      style: `--size:${(value / largest) * 100}%`,
      onpointerenter: () => show(i),
    }),
  )
  let focused = shown.length - 1
  const plot = h(
    'div',
    {
      class: 'columns',
      role: 'slider',
      tabindex: 0,
      'aria-label': 'Month',
      'aria-valuemin': 0,
      'aria-valuemax': shown.length - 1,
      onpointerleave: rest,
      onblur: rest,
      onfocus: () => move(0),
      onkeydown: (event) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[(event as KeyboardEvent).key]
        if (step) move(step)
      },
    },
    ...columns,
  )
  const move = (step: number) => {
    focused = Math.min(shown.length - 1, Math.max(0, focused + step))
    show(focused)
    plot.setAttribute('aria-valuenow', String(focused))
    plot.setAttribute('aria-valuetext', readout.textContent ?? '')
  }
  plot.setAttribute('aria-valuenow', String(focused))
  const years = h('div', { class: 'years', 'aria-hidden': 'true' })
  for (let i = first; i <= last; i++)
    if (i % 12 === 0)
      years.append(
        h('span', { style: `left:${((i - first) / shown.length) * 100}%` }, String(2000 + i / 12)),
      )
  return h(
    'section',
    { class: 'chart chart-months' },
    h('h3', {}, 'Revenue by month'),
    readout,
    plot,
    years,
  )
}

export class Dashboard {
  readonly element = h('div', { class: 'dashboard' })
  private opened: Opened | null = null
  private range: [number, number] = [0, 0]

  constructor() {
    this.empty('No file open yet.')
  }

  /** Says what is happening while there is nothing to show. */
  empty(message: string) {
    this.opened = null
    this.element.replaceChildren(h('p', { class: 'empty' }, message))
  }

  open(opened: Opened, answer: Answer) {
    this.opened = opened
    const first = answer.byMonth.findIndex((v) => v > 0)
    // The months stay put when a filter changes, so that charts can be compared.
    this.range = first < 0 ? [0, 0] : [first, answer.byMonth.findLastIndex((v) => v > 0)]
    this.show(answer)
  }

  show(answer: Answer) {
    const { opened } = this
    if (!opened) return
    const figure = (label: string, value: string) =>
      h('div', {}, h('dt', {}, label), h('dd', {}, value))
    this.element.replaceChildren(
      h(
        'dl',
        { class: 'figures' },
        figure('Revenue', compactMoney(answer.revenue)),
        figure('Orders', count(answer.orders)),
        figure('Average order', money(answer.orders ? answer.revenue / answer.orders : 0)),
      ),
      ...(answer.orders === 0
        ? [h('p', { class: 'empty' }, 'No orders match. Try a shorter name or another state.')]
        : [
            months(answer.byMonth, this.range),
            h(
              'div',
              { class: 'pair' },
              bars('Categories', opened.categories, answer.byCategory, 6),
              bars('States', opened.states, answer.byState, 6),
            ),
            bars('Best-selling products', opened.products, answer.byProduct, 5),
            this.largest(answer, opened),
          ]),
    )
  }

  private largest(answer: Answer, opened: Opened) {
    return h(
      'section',
      { class: 'chart largest' },
      h('h3', {}, 'Largest orders'),
      h(
        'div',
        { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': 'Largest orders' },
        h(
          'table',
          {},
          h(
            'thead',
            {},
            h(
              'tr',
              {},
              h('th', {}, 'Date'),
              h('th', { class: 'number' }, 'Value'),
              ...['Customer', 'Product', 'State'].map((t) => h('th', {}, t)),
              h('th', { class: 'number' }, 'Units'),
            ),
          ),
          h(
            'tbody',
            {},
            ...answer.largest.map((o) =>
              h(
                'tr',
                {},
                h('td', {}, dayName(o.day)),
                h('td', { class: 'number' }, money(o.cents)),
                h('td', {}, o.customer),
                h('td', {}, opened.products[o.product]!),
                h('td', {}, opened.states[o.state]!),
                h('td', { class: 'number' }, count(o.units)),
              ),
            ),
          ),
        ),
      ),
    )
  }
}
