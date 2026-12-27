import speed from '../bench/results.json'
import { h } from '../shared/dom'
import { CODE } from '../shared/top'
import { bugs, type Language } from '../shop/bugs'
import { results } from './bugs'
import { sessions, waitFor } from './costs'
import { caught, usage, verdict } from './score'

const score = (l: Language, libraries: boolean) =>
  results[l].filter((r) => caught(verdict(r, libraries))).length
const all = bugs.length
const more = (a: number, b: number) => `${Math.round((a / b - 1) * 100)}%`
const price = (l: Language) => usage(sessions, l).dollars
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} seconds`

export function findings(): HTMLElement {
  const points: [string, string][] = [
    [
      'Blood catches the most by itself',
      `It stopped ${score('blood', false)} of the ${all} bugs with nothing added. Rust stopped ${score('rust', false)} and TypeScript ${score('typescript', false)}. The difference is that Blood brings tests that try random values and random timing, and those found the double sale, the double charge, the negative total and the lost cent.`,
    ],
    [
      'Libraries close the gap',
      `With popular free libraries, Rust and TypeScript both reach ${score('rust', true)} of ${all}, one more than Blood. So Blood doesn't do something that the others can't. It does it from the first day, without anybody having to know and add the right library.`,
    ],
    [
      'Blood has a blind spot',
      'Its random timing only switches between tasks where one of them waits. When two processor cores ran the sale at once, it saw nothing, and the finished program sold the same shirt twice. The loom library for Rust found this bug every time.',
    ],
    [
      'One bug got past everybody',
      'Free shipping from exactly R$200.00 failed in all three, with every tool. Random values almost never hit one exact number, so somebody still has to think of testing it.',
    ],
    [
      'Quick to check, slow to test',
      `Blood's checker answered in under a tenth of a second, faster than the other two. Its everyday tests took ${seconds(waitFor('blood', 'test'))}, though, against ${seconds(waitFor('rust', 'test'))} for Rust.`,
    ],
    [
      'An AI pays a little more for Blood',
      `Claude had never seen the language, and still solved every task. An average session cost ${more(price('blood'), price('rust'))} more than in Rust and ${more(price('blood'), price('typescript'))} more than in TypeScript, which it knows well.`,
    ],
  ]
  return h(
    'section',
    { class: 'answer', 'aria-labelledby': 'answer-title' },
    h('h2', { id: 'answer-title' }, 'So, is Blood better?'),
    h(
      'p',
      { class: 'lead' },
      'At finding mistakes with nothing added, yes. Against Rust with its best libraries, no. It is also only weeks old: its authors call it early pre-alpha and promise no compatibility before version 1.0.',
    ),
    h(
      'div',
      { class: 'points' },
      ...points.map(([title, text]) => h('div', {}, h('h3', {}, title), h('p', {}, text))),
    ),
  )
}

export function predictions(): HTMLElement {
  const guesses: [string, string, string][] = [
    ['Blood will miss the bug between two cores', 'Right', 'It missed it in every run.'],
    [
      'No language will notice swapped numbers while writing',
      'Right',
      'The everyday tests did, in all three.',
    ],
    ['The exact limit will get past all three', 'Right', 'Even with libraries.'],
    [
      'Blood and Rust will be far ahead while writing',
      'Half right',
      'Blood caught five there, Rust four and TypeScript three. Ahead, but not far.',
    ],
    [
      'Blood wins as it comes, and Rust catches up with libraries',
      'Right',
      'Rust went one past it. So did TypeScript.',
    ],
    ['Blood will use the most tokens', 'Right', 'The gap was smaller than expected.'],
  ]
  return h(
    'section',
    { class: 'guesses', 'aria-labelledby': 'guesses-title' },
    h('h2', { id: 'guesses-title' }, 'What was predicted'),
    h(
      'p',
      { class: 'lead' },
      'The bugs, the rules and these predictions were ',
      h('a', { href: `${CODE}/commit/50de117` }, 'published before the shop was written'),
      '. The one about tokens was added before any token was counted.',
    ),
    h(
      'ul',
      {},
      ...guesses.map(([guess, how, why]) =>
        h('li', {}, h('h3', {}, guess), h('p', {}, h('strong', {}, `${how}. `), why)),
      ),
    ),
  )
}

export function closing(): HTMLElement {
  const million = speed.browsers.chromium.speed.find((r) => r.rows === 1_000_000 && !r.plain)!.open
  return h(
    'section',
    { class: 'answer', 'aria-labelledby': 'speed-title' },
    h('h2', { id: 'speed-title' }, 'And speed?'),
    h(
      'p',
      { class: 'lead' },
      `Blood opened a large file ${(million.standard / million.blood).toFixed(1)} times as fast as the usual JavaScript library. The same program in C was faster still, so most of that comes from compiling and not from Blood. `,
      h('a', { href: './speed/' }, 'Race them on your device'),
      '.',
    ),
    h(
      'p',
      { class: 'lead' },
      'Thirteen bugs in one small shop are examples, not statistics, and one person chose them. ',
      h('a', { href: `${CODE}/blob/main/docs/results.md` }, 'Read the full results'),
      ' or ',
      h('a', { href: `${CODE}/blob/main/docs/bugs.md` }, 'the rules'),
      '.',
    ),
  )
}
