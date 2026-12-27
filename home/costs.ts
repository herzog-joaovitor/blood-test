import { count, h } from '../shared/dom'
import type { Language } from '../shop/bugs'
import tokens from '../shop/results/tokens.json'
import wait from '../shop/results/wait.json'
import type { Session } from '../shop/tokens'
import { languages, names } from './bugs'
import { usage } from './score'

export const sessions = tokens as Session[]

/** A small bar chart: one bar for each language, with its number beside it. */
function measure(
  title: string,
  value: (l: Language) => number,
  show: (l: Language) => string,
  note?: (l: Language) => string,
) {
  const most = Math.max(...languages.map(value))
  return h(
    'div',
    { class: 'measure' },
    h('h3', {}, title),
    h(
      'dl',
      {},
      ...languages.map((l) =>
        h(
          'div',
          { class: l },
          h('dt', {}, names[l]),
          h('dd', {}, show(l), note ? h('small', {}, ` ${note(l)}`) : null),
          h('dd', {
            class: 'amount',
            'aria-hidden': 'true',
            style: `--size: ${(value(l) / most) * 100}`,
          }),
        ),
      ),
    ),
  )
}

export const waitFor = (l: Language, kind: 'check' | 'test' | 'run') =>
  wait.milliseconds[l][kind].middle

const time = (ms: number) => `${(ms / 1000).toFixed(2)} s`
const dollars = (n: number) => `$${n.toFixed(2)}`

export function waiting(): HTMLElement {
  const chart = (title: string, kind: 'check' | 'test' | 'run') =>
    measure(
      title,
      (l) => waitFor(l, kind),
      (l) => time(waitFor(l, kind)),
    )
  return h(
    'section',
    { class: 'costs', 'aria-labelledby': 'wait-title' },
    h('h2', { id: 'wait-title' }, 'The wait after a small change'),
    h(
      'p',
      { class: 'lead' },
      'Finding a mistake while writing is worth more if the answer comes at once.',
    ),
    h(
      'div',
      { class: 'measures' },
      chart('Until the checker answers', 'check'),
      chart('Until the everyday tests answer', 'test'),
      chart('Until the changed program has run', 'run'),
    ),
  )
}

export function tokenUse(): HTMLElement {
  const chart = (title: string, kind: Session['kind']) => {
    const of = (l: Language) => usage(sessions, l, kind)
    return measure(
      title,
      (l) => of(l).dollars,
      (l) => dollars(of(l).dollars),
      (l) => `${count(Math.round(of(l).written / 100) * 100)} tokens written`,
    )
  }
  const worked = sessions.filter((s) => s.worked).length
  const result =
    worked === sessions.length
      ? `All ${worked} sessions passed tests they never saw.`
      : `${worked} of ${sessions.length} sessions passed tests they never saw.`
  return h(
    'section',
    { class: 'costs', 'aria-labelledby': 'tokens-title' },
    h('h2', { id: 'tokens-title' }, 'What it costs an AI to work in each'),
    h(
      'p',
      { class: 'lead' },
      `Blood is partly made for AI. So Claude got the same five tasks in each language, three times each, and the bars show the average price of one session. ${result}`,
    ),
    h(
      'div',
      { class: 'measures' },
      chart('Add a feature', 'edit'),
      chart('Write a test', 'test'),
      chart('Fix a bug from a complaint', 'fix'),
    ),
  )
}
