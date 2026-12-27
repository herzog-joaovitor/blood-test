import '../shared/app.css'
import '../shared/page.css'
import './home.css'
import { h } from '../shared/dom'
import { top } from '../shared/top'
import { bugTest } from './bugs'
import { tokenUse, waiting } from './costs'
import { closing, findings, predictions } from './findings'

document.body.append(
  top('./'),
  h(
    'main',
    { class: 'page home' },
    h(
      'div',
      { class: 'hello' },
      h('h1', {}, 'Which language catches the bug?'),
      h(
        'p',
        {},
        'Blood is a programming language released in December 2026. It promises to find mistakes before customers do. So the same small shop was written in Blood, Rust and TypeScript, and the same thirteen mistakes were planted in each.',
      ),
    ),
    ...bugTest(),
    findings(),
    waiting(),
    tokenUse(),
    predictions(),
    closing(),
  ),
)
