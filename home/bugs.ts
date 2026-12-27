import { h, money } from '../shared/dom'
import { bugs, type Language } from '../shop/bugs'
import type { Result } from '../shop/run'
import blood from '../shop/results/blood.json'
import rust from '../shop/results/rust.json'
import typescript from '../shop/results/typescript.json'
import { caught, cost, stages, verdict, type Stage } from './score'
import { stories } from './stories'

export const results = { blood, rust, typescript } as Record<Language, Result[]>
export const names: Record<Language, string> = {
  blood: 'Blood',
  rust: 'Rust',
  typescript: 'TypeScript',
}
export const languages: Language[] = ['blood', 'rust', 'typescript']

const label: Record<Stage, string> = {
  impossible: "Can't happen",
  writing: 'While writing',
  everyday: 'Everyday tests',
  generated: 'Generated tests',
  running: 'While running',
  never: 'Never',
}
const sentence: Record<Stage, string> = {
  impossible: "This mistake can't be made here",
  writing: 'Caught while writing the code',
  everyday: 'Caught by an everyday test',
  generated: 'Caught by tests with random values and timing',
  running: 'Not caught before release, but the program stops with an error',
  never: 'Nobody notices, and customers get it',
}

const resultOf = (language: Language, bug: string) => results[language].find((r) => r.bug === bug)!

/** The finished program's line, without the marks meant for the harness. */
const spoken = (says: string) => {
  const wrong = /^wrong \d+ (.*)/.exec(says)
  if (wrong) return `The finished program: ${wrong[1]}.`
  return says === 'right'
    ? "It didn't show up in 20,000 tries on the test computer. On GitHub's, the finished program sold 2 of 1 in round 5,824."
    : says
}

/** One language: a tube that fills as far as the bug gets. */
class Track {
  private readonly outcome = h('p', { class: 'outcome' })
  private readonly message = h('pre', { tabindex: 0 })
  private readonly details = h('details', {}, h('summary', {}, 'What it says'), this.message)
  private readonly glass = h(
    'div',
    { class: 'glass', 'aria-hidden': 'true' },
    h('span', { class: 'fill' }),
  )
  readonly element: HTMLElement

  constructor(private readonly language: Language) {
    this.element = h(
      'li',
      { class: `track ${language}` },
      h('h3', {}, names[language]),
      this.glass,
      this.outcome,
      this.details,
    )
  }

  show(bug: string, withLibraries: boolean) {
    const { stage, says } = verdict(resultOf(this.language, bug), withLibraries)
    const reached = stage === 'impossible' ? 0 : (stages.indexOf(stage) + 1) / stages.length
    this.element.classList.toggle('escaped', stage === 'never')
    this.glass.style.setProperty('--level', String(reached))
    this.outcome.textContent = `${sentence[stage]}.`
    this.message.textContent = spoken(says)
    this.message.classList.toggle('words', stage === 'impossible' || stage === 'never')
  }
}

export function bugTest(): HTMLElement[] {
  let current = bugs[0]!
  let withLibraries = false

  const tracks = languages.map((language) => new Track(language))
  const story = h('p', { class: 'story' })
  const price = h('p', { class: 'price' })
  const picker = h(
    'select',
    { 'aria-label': 'Bug', onchange: () => pick(picker.value) },
    ...bugs.map((bug) => h('option', { value: bug.id }, `${bug.number}. ${bug.title}`)),
  )
  const next = h(
    'button',
    { type: 'button', onclick: () => pick(bugs[current.number % bugs.length]!.id) },
    'Next bug',
  )

  const choice = (value: boolean, text: string) =>
    h(
      'label',
      { class: 'choice' },
      h('input', {
        type: 'radio',
        name: 'libraries',
        checked: value === withLibraries,
        onchange: () => {
          withLibraries = value
          show()
        },
      }),
      h('span', {}, text),
    )

  const cells = new Map<string, HTMLTableCellElement>()
  const rows = new Map<string, HTMLTableRowElement>()
  const totals = languages.map((language) => h('td', { 'data-label': names[language] }))
  for (const bug of bugs) {
    const row = h(
      'tr',
      {},
      h(
        'th',
        { scope: 'row' },
        h(
          'button',
          { type: 'button', class: 'row-link', onclick: () => pick(bug.id, true) },
          `${bug.number}. ${bug.title}`,
        ),
      ),
      ...languages.map((language) => {
        const cell = h('td', { 'data-label': names[language] })
        cells.set(`${bug.id} ${language}`, cell)
        return cell
      }),
    )
    rows.set(bug.id, row)
  }

  function show() {
    picker.value = current.id
    story.textContent = stories[current.id]!
    const cents = cost(current, results)
    price.textContent = cents > 0 ? `One case costs ${money(cents)}.` : ''
    price.hidden = cents === 0
    for (const track of tracks) track.show(current.id, withLibraries)
    for (const bug of bugs) {
      rows.get(bug.id)!.classList.toggle('current', bug === current)
      for (const language of languages) {
        const { stage } = verdict(resultOf(language, bug.id), withLibraries)
        cells
          .get(`${bug.id} ${language}`)!
          .replaceChildren(h('span', { class: `stage ${stage}` }, label[stage]))
      }
    }
    languages.forEach((language, i) => {
      const n = bugs.filter((bug) =>
        caught(verdict(resultOf(language, bug.id), withLibraries)),
      ).length
      totals[i]!.textContent = `${n} of ${bugs.length}`
    })
  }

  function pick(id: string, scroll = false) {
    current = bugs.find((bug) => bug.id === id)!
    show()
    if (!scroll) return
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    test.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' })
    picker.focus({ preventScroll: true })
  }

  const test = h(
    'section',
    { class: 'test', 'aria-label': 'Follow one bug' },
    h('div', { class: 'controls' }, h('label', { class: 'picker' }, 'Bug', picker), next),
    h('div', { class: 'incident', 'aria-live': 'polite' }, story, price),
    h(
      'fieldset',
      { class: 'choices' },
      h('legend', {}, 'Tools'),
      choice(false, 'As the language comes'),
      choice(true, 'With popular libraries'),
    ),
    h(
      'div',
      { class: 'tracks' },
      h(
        'ol',
        { class: 'scale', 'aria-hidden': 'true' },
        ...stages.map((stage) => h('li', {}, stage === 'never' ? 'Customers' : label[stage])),
      ),
      h('ul', {}, ...tracks.map((track) => track.element)),
    ),
  )

  const overview = h(
    'section',
    { class: 'overview', 'aria-labelledby': 'overview-title' },
    h('h2', { id: 'overview-title' }, 'All thirteen, and when each is caught'),
    h(
      'table',
      {},
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          h('th', { scope: 'col' }, 'Bug'),
          ...languages.map((l) => h('th', { scope: 'col', class: l }, names[l])),
        ),
      ),
      h('tbody', {}, ...rows.values()),
      h('tfoot', {}, h('tr', {}, h('th', { scope: 'row' }, 'Caught'), ...totals)),
    ),
  )
  show()
  return [test, overview]
}
