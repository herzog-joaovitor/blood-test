type Child = Node | string | null | false
type Attributes = Record<string, string | number | boolean | ((event: Event) => void)>

/** Creates an element. Text always goes in as text, so names from a file can't become markup. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Attributes = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag)
  for (const [name, value] of Object.entries(attributes)) {
    if (typeof value === 'function') element.addEventListener(name.slice(2), value)
    else if (value === true) element.setAttribute(name, '')
    else if (value !== false) element.setAttribute(name, String(value))
  }
  element.append(...children.filter((c): c is Node | string => c !== null && c !== false))
  return element
}

const whole = new Intl.NumberFormat('en-US')
const short = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const exact = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export const count = (n: number) => whole.format(n)
export const compact = (n: number) => short.format(n)
export const money = (cents: number) => `R$${exact.format(cents / 100)}`
export const compactMoney = (cents: number) => `R$${short.format(cents / 100)}`
export const seconds = (ms: number) => `${(ms / 1000).toFixed(2)} s`

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const monthName = (index: number) => `${MONTHS[index % 12]} ${2000 + Math.floor(index / 12)}`
export const dayName = (day: number) =>
  `${day % 100} ${MONTHS[(Math.floor(day / 100) % 100) - 1]} ${Math.floor(day / 10000)}`
