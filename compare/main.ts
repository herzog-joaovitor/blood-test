import '../shared/app.css'
import './compare.css'
import { h } from '../shared/dom'
import { race } from './race'
import { report } from './report'

const CODE = 'https://github.com/herzog-joaovitor/blood-test'

document.body.append(
  h(
    'header',
    { class: 'top' },
    h('span', { class: 'mark' }, 'Blood Test'),
    h(
      'nav',
      { 'aria-label': 'Project' },
      h('a', { href: './standard/' }, 'Standard version'),
      h('a', { href: './blood/' }, 'Blood version'),
      h('a', { href: CODE }, 'Source code'),
    ),
  ),
  h('main', { class: 'page' }, race(), report(`${CODE}/blob/main/docs/comparison.md`)),
)
