import { h } from './dom'

export const CODE = 'https://github.com/herzog-joaovitor/blood-test'

/** The line at the top of every page. `root` is the way back to the front page. */
export const top = (root: string) =>
  h(
    'header',
    { class: 'top' },
    h('a', { class: 'mark', href: root }, 'Blood Test'),
    h(
      'nav',
      { 'aria-label': 'Project' },
      h('a', { href: root }, 'Bugs'),
      h('a', { href: `${root}speed/` }, 'Speed'),
      h('a', { href: CODE }, 'Source code'),
    ),
  )
