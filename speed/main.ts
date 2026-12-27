import '../shared/app.css'
import '../shared/page.css'
import '../compare/compare.css'
import { race } from '../compare/race'
import { report } from '../compare/report'
import { h } from '../shared/dom'
import { CODE, top } from '../shared/top'

document.body.append(
  top('../'),
  h(
    'main',
    { class: 'page' },
    race(),
    h(
      'p',
      {},
      'Each also works on its own: the ',
      h('a', { href: '../standard/' }, 'standard version'),
      ' and the ',
      h('a', { href: '../blood/' }, 'Blood version'),
      '.',
    ),
    report(`${CODE}/blob/main/docs/comparison.md`),
  ),
)
