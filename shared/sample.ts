// Writes an invented CSV of orders. The same size and seed always give the same bytes.

const STATES: [string, number][] = [
  ['SP', 30], ['RJ', 12], ['MG', 11], ['BA', 7], ['PR', 7], ['RS', 7], ['SC', 5], ['PE', 4],
  ['CE', 4], ['GO', 3], ['ES', 3], ['DF', 3], ['PA', 2], ['MT', 2], ['MS', 1], ['AM', 1],
  ['MA', 1], ['PB', 1], ['RN', 1], ['AL', 1], ['PI', 1], ['SE', 1], ['TO', 1], ['RO', 1],
  ['AC', 1], ['AP', 1], ['RR', 1],
] // prettier-ignore

const CATALOG: Record<string, [string, number][]> = {
  Kitchen: [['Pressure cooker', 28990], ['Coffee maker', 19990], ['Knife set', 12990], ['Blender', 17490], ['Cast iron pan', 15990], ['Air fryer', 39990]],
  Tools: [['Cordless drill', 45990], ['Socket set', 23990], ['Work light', 8990], ['Toolbox', 14990], ['Angle grinder', 32990], ['Tape measure', 2990]],
  Office: [['Desk chair', 74990], ['Monitor stand', 11990], ['Desk lamp', 9990], ['Notebook, ruled', 2490], ['Label printer', 41990], ['Whiteboard', 18990]],
  Garden: [['Hose, 20 m', 9990], ['Pruning shears', 5990], ['Lawn mower', 89990], ['Planter', 4490], ['Sprinkler', 6990], ['Wheelbarrow', 25990]],
  Sports: [['Running shoes', 34990], ['Yoga mat', 8990], ['Dumbbell pair', 16990], ['Bike helmet', 14990], ['Football', 9990], ['Tent, 4 people', 52990]],
  Electronics: [['Headphones', 29990], ['Power bank', 13990], ['Smart speaker', 37990], ['Webcam', 21990], ['Keyboard', 24990], ['27" monitor', 64990]],
} // prettier-ignore

const VARIANTS = ['', ' Plus', ' Compact', ' Pro', ' Basic']
const FIRST = ['Ana', 'João', 'Maria', 'José', 'Beatriz', 'Lucas', 'Júlia', 'Pedro', 'Inês', 'Caio', 'Letícia', 'Rafael', 'Ângela', 'Bruno', 'Camila', 'Diego', 'Elisa', 'Fábio', 'Helena', 'Ígor'] // prettier-ignore
const LAST = ['Silva', 'Souza', 'Araújo', 'Oliveira', 'Gonçalves', 'Lima', 'Pereira', 'Conceição', 'Ribeiro', 'Carvalho', 'Almeida', 'Assunção', 'Rocha', 'Dias', 'Moreira', 'Nunes', 'Mendes', 'Barros', 'Freitas', 'Cardoso'] // prettier-ignore
const FIRMS = ['Comércio', 'Distribuidora', 'Mercado', 'Atacado', 'Casa']
const CUSTOMERS = 40_000

export const HEADER = 'order_id,date,state,customer,category,product,units,unit_price\n'

/** Small, fast and repeatable: mulberry32. */
export function random(seed: number): () => number {
  let a = seed | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const field = (text: string) => (/[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text)

export interface SampleOptions {
  seed?: number
  /** Leave out every value that needs quotes. PapaParse has a faster path for such files. */
  plain?: boolean
}

export function makeSample(rows: number, options: SampleOptions = {}): Uint8Array<ArrayBuffer> {
  const next = random(options.seed ?? 11)
  const pick = (n: number) => (next() * n) | 0
  const encoder = new TextEncoder()
  const encode = (text: string) =>
    encoder.encode(options.plain ? text.replace(/[",]/g, '') : field(text))

  const states = STATES.flatMap(([name, weight]) => Array<Uint8Array>(weight).fill(encode(name)))
  const products = Object.entries(CATALOG).flatMap(([category, list]) =>
    list.flatMap(([name, price]) =>
      VARIANTS.map((variant, i) => ({
        text: encoder.encode(`${category},`),
        name: encode(name + variant),
        price: price + i * 1500,
      })),
    ),
  )
  // Shuffled, so that which products sell well does not follow the order of the catalogue.
  for (let i = products.length - 1; i > 0; i--) {
    const j = pick(i + 1)
    ;[products[i], products[j]] = [products[j]!, products[i]!]
  }
  const customers = Array.from({ length: CUSTOMERS }, (_, i) => {
    const last = LAST[pick(LAST.length)]!
    // One in four is a company, written "Surname, Company 123" as many systems export it.
    return encode(
      i % 4 === 0
        ? `${last}, ${FIRMS[pick(FIRMS.length)]} ${pick(900) + 100}`
        : `${FIRST[pick(FIRST.length)]} ${last} ${LAST[pick(LAST.length)]}`,
    )
  })

  // Three years of dates, with more orders towards the end of each year.
  const days: Uint8Array[] = []
  for (let time = Date.UTC(2024, 0, 1); time < Date.UTC(2027, 0, 1); time += 86_400_000) {
    const day = new Date(time)
    const text = encoder.encode(day.toISOString().slice(0, 10))
    const weight = 4 + (day.getUTCMonth() >> 1) + (day.getUTCMonth() === 10 ? 5 : 0)
    for (let i = 0; i < weight; i++) days.push(text)
  }

  let bytes = new Uint8Array(rows * 100 + 1024)
  let at = 0
  const put = (text: Uint8Array) => {
    for (let i = 0; i < text.length; i++) bytes[at++] = text[i]!
  }
  const comma = () => {
    bytes[at++] = 44
  }
  const number = (n: number, digits = 1) => {
    let size = digits
    while (10 ** size <= n) size++
    for (let i = at + size - 1; i >= at; i--) {
      bytes[i] = 48 + (n % 10)
      n = (n / 10) | 0
    }
    at += size
  }

  put(encoder.encode(HEADER))
  for (let row = 0; row < rows; row++) {
    if (at + 512 > bytes.length) {
      const larger = new Uint8Array(bytes.length * 2)
      larger.set(bytes)
      bytes = larger
    }
    const product = products[(next() ** 1.7 * products.length) | 0]!
    const price = product.price - pick(product.price >> 3)
    number(100_000 + row)
    comma()
    put(days[pick(days.length)]!)
    comma()
    put(states[pick(states.length)]!)
    comma()
    // The powers favour the start of each list, so some customers and products appear more often.
    put(customers[(next() ** 2 * CUSTOMERS) | 0]!)
    comma()
    put(product.text)
    put(product.name)
    comma()
    number(1 + ((next() ** 3 * 12) | 0))
    comma()
    number((price / 100) | 0)
    bytes[at++] = 46
    number(price % 100, 2)
    bytes[at++] = 10
  }
  return bytes.slice(0, at)
}
