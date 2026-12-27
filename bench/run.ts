// Measures everything the site reports and writes bench/results.json. Takes about three minutes.
// Before running: npm run build, npm run engine and scripts/build-control.sh.
// To repeat only a part: npm run benchmark -- speed | memory | loading | rest
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { brotliCompressSync } from 'node:zlib'
import { chromium, firefox } from '@playwright/test'
import type { Browser } from '@playwright/test'
import { build, preview } from 'vite'
import { SIZES } from '../shared/sizes'
import { outcomes } from './faults'
import type { Name, Sample } from './page/main'
import { slowServer } from './slow-server'

const NAMES: Name[] = ['standard', 'blood', 'control']
const RUNS = Number(process.env.RUNS ?? 7)
const root = new URL('..', import.meta.url).pathname
const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1]!
const round = (n: number, digits = 0) => Number(n.toFixed(digits))
const each = <T>(make: (name: Name) => T) =>
  Object.fromEntries(NAMES.map((name) => [name, make(name)])) as Record<Name, T>

async function serve(outDir: string, port: number) {
  const server = await preview({
    root,
    logLevel: 'error',
    build: { outDir },
    preview: { port, strictPort: true },
  })
  return { url: `http://localhost:${port}/`, close: () => server.close() }
}

async function speed(browser: Browser, url: string, rows: number, plain: boolean) {
  const page = await browser.newPage()
  await page.goto(`${url}bench/page/`)
  const bytes = await page.evaluate(([r, p]) => window.bench.make(r, p), [rows, plain] as const)
  const samples = each((): Sample[] => [])
  for (let i = 0; i < RUNS; i++) {
    // The order rotates, so that no engine always runs on the hottest processor.
    for (let j = 0; j < NAMES.length; j++) {
      const name = NAMES[(i + j) % NAMES.length]!
      samples[name].push(await page.evaluate((n) => window.bench.run(n), name))
    }
  }
  await page.close()
  const proofs = new Set(Object.values(samples).flatMap((list) => list.map((s) => s.proof)))
  if (proofs.size !== 1) throw new Error(`The engines disagree: ${[...proofs].join(' | ')}`)
  const of = (key: Exclude<keyof Sample, 'proof'>, digits: number) =>
    each((name) => round(median(samples[name].map((s) => s[key])), digits))
  const spread = each((name) => {
    const open = samples[name].map((s) => s.open)
    return [round(Math.min(...open)), round(Math.max(...open))]
  })
  const result = {
    rows,
    plain,
    megabytes: round(bytes / 1e6),
    open: of('open', 0),
    spread,
    all: of('all', 1),
    state: of('state', 1),
    customer: of('customer', 1),
  }
  console.log(browser.browserType().name(), JSON.stringify(result))
  return result
}

/** The most memory the tab's process held while opening the file, beyond what it held before. */
async function memory(url: string, name: Name, rows: number) {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  await page.goto(`${url}bench/page/`)
  await page.evaluate((r) => window.bench.make(r, false), rows)
  const session = await browser.newBrowserCDPSession()
  const { processInfo } = await session.send('SystemInfo.getProcessInfo')
  const read = (pid: number, key: string) =>
    Number(new RegExp(`${key}:\\s+(\\d+)`).exec(readFileSync(`/proc/${pid}/status`, 'utf8'))![1])
  const tabs = processInfo.filter((p) => p.type === 'renderer').map((p) => p.id)
  const pid = tabs.sort((a, b) => read(b, 'VmRSS') - read(a, 'VmRSS'))[0]!
  writeFileSync(`/proc/${pid}/clear_refs`, '5')
  const before = read(pid, 'VmRSS')
  await page.evaluate((n) => window.bench.run(n), name)
  const extra = read(pid, 'VmHWM') - before
  await browser.close()
  return extra / 1000
}

/** What one app downloads in all, and how long until it can open a file. */
async function loading(name: 'standard' | 'blood') {
  const browser = await chromium.launch()
  // The figures of the "Slow 4G" preset in Chrome's developer tools.
  const server = await slowServer(`${root}dist`, 562.5, 180_000)
  const times: number[] = []
  let bytes = 0
  for (let i = 0; i < RUNS; i++) {
    const context = await browser.newContext()
    const page = await context.newPage()
    await page.goto(`${server.url}${name}/`)
    const time = await page.waitForFunction(
      () => performance.getEntriesByName('engine-ready')[0]?.startTime,
    )
    times.push((await time.jsonValue()) as number)
    await page.waitForLoadState('networkidle')
    bytes = server.takeSent()
    await context.close()
  }
  server.close()
  await browser.close()
  return { slow: round(median(times)), bytes }
}

const weigh = (bytes: Buffer) => ({ raw: bytes.length, brotli: brotliCompressSync(bytes).length })
const lines = (path: string) =>
  readFileSync(root + path, 'utf8')
    .split('\n')
    .filter((line) => line.trim() && !line.trim().startsWith('//')).length

/** The part of each app that isn't shared: the worker's script, plus the WebAssembly if any. */
function engineSizes() {
  const assets = readdirSync(`${root}dist-bench/assets`)
  const find = (pattern: RegExp) =>
    readFileSync(`${root}dist-bench/assets/${assets.find((f) => pattern.test(f))!}`)
  const workers = assets.filter((f) => /^worker-.*\.js$/.test(f)).map((f) => find(new RegExp(f)))
  const standard = workers.find((w) => !w.includes('sales_open'))!
  const blood = workers.find((w) => w.includes('sales_open'))!
  const add = (a: ReturnType<typeof weigh>, b: ReturnType<typeof weigh>) => ({
    raw: a.raw + b.raw,
    brotli: a.brotli + b.brotli,
  })
  return {
    standard: weigh(standard),
    blood: add(weigh(blood), weigh(find(/^sales-.*\.wasm$/))),
    control: add(weigh(find(/^control.*\.js$/)), weigh(find(/^control-.*\.wasm$/))),
  }
}

const PARTS = ['speed', 'memory', 'loading', 'rest']
const wanted = process.argv.slice(2)
const doing = (part: string) => wanted.length === 0 || wanted.includes(part)
if (wanted.some((part) => !PARTS.includes(part))) throw new Error(`Parts: ${PARTS.join(', ')}`)

const file = `${root}bench/results.json`
const results = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}

await build({
  root,
  logLevel: 'error',
  build: { outDir: 'dist-bench', rollupOptions: { input: ['bench/page/index.html'] } },
})
const site = await serve('dist-bench', 4181)

if (doing('speed')) {
  results.date = new Date().toISOString().slice(0, 10)
  results.machine = cpus()[0]!.model.trim()
  results.runs = RUNS
  results.blood = execFileSync('blood', ['--version'], { encoding: 'utf8' }).split(' ')[1]
  results.browsers = {}
  for (const type of [chromium, firefox]) {
    const browser = await type.launch()
    const list = []
    for (const rows of SIZES) list.push(await speed(browser, site.url, rows, false))
    list.push(await speed(browser, site.url, 1_000_000, true))
    results.browsers[type.name()] = { version: browser.version(), speed: list }
    await browser.close()
  }
}
if (doing('memory')) {
  const peaks = each((): number[] => [])
  for (let i = 0; i < 3; i++)
    for (const name of NAMES) peaks[name].push(await memory(site.url, name, 1_000_000))
  results.memory = { rows: 1_000_000, megabytes: each((name) => round(median(peaks[name]))) }
}
if (doing('loading'))
  results.ready = { standard: await loading('standard'), blood: await loading('blood') }
if (doing('rest')) {
  results.engine = engineSizes()
  results.code = {
    standard: lines('standard/engine.ts'),
    blood: lines('blood/engine.ts') + lines('blood/engine/src/sales.blood'),
  }
  results.fault = each(outcomes)
}
await site.close()
writeFileSync(file, JSON.stringify(results, null, 2) + '\n')
console.log(JSON.stringify({ ...results, browsers: undefined }))
