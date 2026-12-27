/**
 * Plants every bug in every version of the shop and records which stage catches it.
 * `npx tsx shop/run.ts [language]` writes shop/results/<language>.json. Needs Blood and Rust.
 * With `--check` it writes nothing, and fails if a bug is no longer caught where the results say.
 */
import { execFile } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism, homedir } from 'node:os'
import { join } from 'node:path'
import { verdict } from '../home/score'
import { bugs, languages, type Language } from './bugs'

const root = import.meta.dirname
const RUNS = 5

export interface Answer {
  caught: boolean
  /** What the programmer sees. */
  says: string
}
/** `null` means the stage couldn't be reached, because the program doesn't build. */
export interface Result {
  bug: string
  impossible?: string
  writing?: Answer
  writingWithLibraries?: Answer
  everyday?: Answer | null
  generated?: (Answer & { runs: number; caughtIn: number }) | null
  generatedWithLibraries?: (Answer & { runs: number; caughtIn: number }) | null
  running?: Answer | null
}

interface Output {
  code: number
  text: string
}
const run = (cwd: string, command: string, args: string[], env: Record<string, string> = {}) =>
  new Promise<Output>((done) => {
    execFile(
      command,
      args,
      { cwd, env: { ...process.env, NO_COLOR: '1', ...env }, timeout: 120_000 },
      (error, out, err) => {
        const code = error ? (typeof error.code === 'number' ? error.code : 1) : 0
        done({
          code,
          text: `${out}\n${err}`
            .replaceAll(`${cwd}/`, '')
            .replaceAll(cwd, '.')
            .replaceAll(homedir(), '~'),
        })
      },
    )
  })

const lines = (text: string, pattern: RegExp, count = 6) => {
  const all = text.split('\n')
  const start = all.findIndex((line) => pattern.test(line))
  return start < 0
    ? ''
    : all
        .slice(start, start + count)
        .join('\n')
        .trimEnd()
}

interface Tools {
  check(dir: string): Promise<Answer & { builds: boolean }>
  checkWithLibraries?(dir: string): Promise<Answer>
  everyday(dir: string): Promise<Answer>
  generated?(dir: string, round: number): Promise<Answer>
  generatedWithLibraries(dir: string, round: number): Promise<Answer>
  build(dir: string): Promise<void>
  play(dir: string, incident: string): Promise<Output>
}

const node = join(root, '../node_modules/.bin')
const cargo = (dir: string, args: string[], env = {}) => run(dir, 'cargo', args, env)
const bloodLint = async (dir: string) =>
  (await run(dir, 'blood', ['lint'])).text.split('\n').filter((line) => /warning|error/.test(line))
const place = (line: string) => line.replace(/^\S+?:\d+:\d+: /, '')
const lintBefore = new Set((await bloodLint(join(root, 'blood'))).map(place))

const tools: Record<Language, Tools> = {
  blood: {
    async check(dir) {
      const { code, text } = await run(dir, 'blood', ['check'])
      if (code !== 0) return { caught: true, builds: false, says: lines(text, /rejected|error/) }
      const news = (await bloodLint(dir)).filter((line) => !lintBefore.has(place(line)))
      return { caught: news.length > 0, builds: true, says: news.join('\n') }
    },
    async everyday(dir) {
      const { code, text } = await run(dir, 'blood', ['test', '-k', 'everyday:'])
      return { caught: code !== 0, says: lines(text, /^ {2}fail/) }
    },
    async generated(dir, round) {
      const args = ['test', '-k', 'generated:', '--engine', 'vm', '--seeds', `${round * 200}:200`]
      const { code, text } = await run(dir, 'blood', args)
      return { caught: code !== 0, says: lines(text, /^ {2}fail/, 4) }
    },
    async generatedWithLibraries(dir, round) {
      const own = await this.generated!(dir, round)
      const { code, text } = await run(dir, 'blood', [
        'test',
        '-k',
        'verify:',
        '--engine',
        'vm',
        '--seed',
        `${round}`,
      ])
      return own.caught ? own : { caught: code !== 0, says: lines(text, /^ {2}fail/, 4) }
    },
    async build(dir) {
      await run(dir, 'blood', ['build', '-o', 'shop'])
    },
    play: (dir, incident) => run(dir, join(dir, 'shop'), [incident]),
  },
  rust: {
    async check(dir) {
      const { code, text } = await cargo(dir, ['clippy'])
      const reports = text
        .split(/^(?=warning|error)/m)
        .filter((part) => /^(warning|error)/.test(part) && part.includes('-->'))
      // A remark about style isn't a report of the mistake.
      const about = reports.filter((part) => !part.includes('needless_range_loop'))
      return {
        caught: about.length > 0,
        builds: code === 0,
        says: (about[0] ?? '').split('\n').slice(0, 9).join('\n'),
      }
    },
    async everyday(dir) {
      const { code, text } = await cargo(dir, ['test', '--test', 'everyday'])
      return { caught: code !== 0, says: lines(text, /panicked at/) }
    },
    async generatedWithLibraries(dir) {
      const [random, everyOrder] = await Promise.all([
        cargo(dir, ['test', '--test', 'generated']),
        cargo(dir, ['test', '--release', '--test', 'every_order'], {
          RUSTFLAGS: '--cfg loom',
          CARGO_TARGET_DIR: join(dir, 'target/loom'),
        }),
      ])
      const says = [lines(random.text, /panicked at/), lines(everyOrder.text, /panicked at/)]
      return {
        caught: random.code !== 0 || everyOrder.code !== 0,
        says: says.filter(Boolean).join('\n\n'),
      }
    },
    async build(dir) {
      await cargo(dir, ['build', '--release'])
    },
    play: (dir, incident) => run(dir, join(dir, 'target/release/shop'), [incident]),
  },
  typescript: {
    async check(dir) {
      const { code, text } = await run(dir, join(node, 'tsc'), ['-p', '.'])
      // Node.js runs the file whether or not the types are right, but a reported error counts as caught.
      return { caught: code !== 0, builds: code === 0, says: lines(text, /error/) }
    },
    async checkWithLibraries(dir) {
      const { code, text } = await run(dir, join(node, 'eslint'), ['.'])
      return { caught: code !== 0, says: lines(text, /error|warning/) }
    },
    async everyday(dir) {
      const { code, text } = await run(dir, 'node', ['--test', 'tests/everyday.test.ts'])
      return { caught: code !== 0, says: lines(text, /Error/) }
    },
    async generatedWithLibraries(dir) {
      const { code, text } = await run(dir, 'node', ['--test', 'tests/generated.test.ts'])
      return { caught: code !== 0, says: lines(text, /Property failed/, 5) }
    },
    build: async () => {},
    play: (dir, incident) => run(dir, 'node', ['src/main.ts', incident]),
  },
}

async function repeat(test: (round: number) => Promise<Answer>) {
  let caughtIn = 0
  let says = ''
  // The first round compiles, and the others reuse that.
  const first = await test(0)
  const others = await Promise.all(Array.from({ length: RUNS - 1 }, (_, i) => test(i + 1)))
  for (const answer of [first, ...others]) {
    if (answer.caught) {
      caughtIn++
      says ||= answer.says
    }
  }
  return { caught: caughtIn > RUNS / 2, runs: RUNS, caughtIn, says }
}

async function tryBug(
  language: Language,
  dir: string,
  bug: (typeof bugs)[number] | null,
): Promise<Result> {
  const tool = tools[language]
  const id = bug?.id ?? 'none'
  const plan = bug?.in[language]
  if (plan && 'why' in plan) return { bug: id, impossible: plan.why }
  const path = plan && join(dir, plan.file)
  const before = path && readFileSync(path, 'utf8')
  try {
    if (plan && path && before) {
      let code = before
      for (const [from, to] of plan.replace) {
        if (code.split(from).length !== 2)
          throw new Error(`${language} ${id}: found ${code.split(from).length - 1} times: ${from}`)
        code = code.replace(from, () => to)
      }
      writeFileSync(path, code)
    }
    const { builds, ...writing } = await tool.check(dir)
    const result: Result = { bug: id, writing }
    if (tool.checkWithLibraries) result.writingWithLibraries = await tool.checkWithLibraries(dir)
    if (!builds)
      return {
        ...result,
        everyday: null,
        generated: null,
        generatedWithLibraries: null,
        running: null,
      }
    result.everyday = await tool.everyday(dir)
    if (tool.generated) result.generated = await repeat((round) => tool.generated!(dir, round))
    result.generatedWithLibraries = await repeat((round) => tool.generatedWithLibraries(dir, round))
    await tool.build(dir)
    const played = await tool.play(dir, id)
    if (played.code !== 2)
      result.running = { caught: played.code !== 0, says: played.text.trim().slice(0, 600) }
    return result
  } finally {
    if (path && before) writeFileSync(path, before)
  }
}

const checking = process.argv.includes('--check')
const problems: string[] = []

async function tryLanguage(language: Language) {
  const dir = join(root, '.work', language)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  cpSync(join(root, language), dir, {
    recursive: true,
    filter: (path) => !/\/(target\/loom\/tmp|\.blood)$/.test(path),
  })
  const results: Result[] = []
  for (const bug of [null, ...bugs]) results.push(await tryBug(language, dir, bug))
  const clean = results.shift()!
  const wrong = [
    clean.writing,
    clean.writingWithLibraries,
    clean.everyday,
    clean.generated,
    clean.generatedWithLibraries,
  ]
  if (clean.everyday === null || wrong.some((answer) => answer?.caught))
    throw new Error(`${language}: the shop without bugs fails: ${JSON.stringify(clean)}`)
  const file = join(root, 'results', `${language}.json`)
  if (checking) {
    const published = JSON.parse(readFileSync(file, 'utf8')) as Result[]
    for (const [i, result] of results.entries())
      for (const libraries of [false, true]) {
        const [now, before] = [result, published[i]!].map((r) => verdict(r, libraries).stage)
        if (now !== before)
          problems.push(`${language}, ${result.bug}: published as ${before}, now ${now}`)
      }
  } else {
    mkdirSync(join(root, 'results'), { recursive: true })
    writeFileSync(file, `${JSON.stringify(results, null, 2)}\n`)
  }
  return results
}

const asked = process.argv.slice(2).filter((word) => word !== '--check') as Language[]
if (availableParallelism() < 4)
  console.warn('Few processor cores: bug 2 may not show up when running.')
await Promise.all(
  (asked.length ? asked : languages).map(async (language) => {
    const results = await tryLanguage(language)
    const mark = (answer?: Answer | null) =>
      answer === null ? 'n/a' : answer === undefined ? '-' : answer.caught ? 'CAUGHT' : 'missed'
    console.log(`\n${language}`)
    for (const r of results) {
      const gen = (g: Result['generated']) => (g ? `${g.caughtIn}/${g.runs}` : mark(g))
      console.log(
        r.bug.padEnd(16),
        r.impossible
          ? "can't happen"
          : [
              mark(r.writing),
              mark(r.writingWithLibraries),
              mark(r.everyday),
              gen(r.generated),
              gen(r.generatedWithLibraries),
              mark(r.running),
              r.running?.says.split('\n')[0] ?? '',
            ].join('  '),
      )
    }
  }),
)
if (checking)
  console.log(
    problems.length ? problems.join('\n') : '\nEvery bug is caught where the results say.',
  )
process.exitCode = problems.length ? 1 : 0
