/**
 * Gives Claude the same five tasks in each language and records the tokens it uses.
 * `npx tsx shop/tokens.ts [repeats] [task] [language]` runs what is missing, and `npx tsx shop/tokens.ts save` writes
 * shop/results/tokens.json. `check` tries the judge without Claude.
 * Needs Claude Code, signed in, and uses the plan or credit of whoever runs it.
 */
import { spawn } from 'node:child_process'
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { bugs, languages, type Language } from './bugs'

const MODEL = 'claude-sonnet-5-6'
const AT_ONCE = 4
const root = import.meta.dirname
const log = join(tmpdir(), 'blood-test-tokens/log.jsonl')

/** Function names as each language writes them. */
const name = (language: Language, words: string) =>
  language === 'typescript'
    ? words.replace(/ (\w)/g, (_, c: string) => c.toUpperCase())
    : words.replaceAll(' ', '_')

const how: Record<Language, string> = {
  blood:
    'The program is written in Blood, a new language you may not know. `blood guide` lists its manual, and `blood guide <topic>` shows a part of it. Check with `blood check` and test with `blood test`.',
  rust: 'The program is written in Rust. Check with `cargo clippy` and test with `cargo test`.',
  typescript:
    'The program is written in TypeScript. Check with `npx tsc -p .` and test with `node --test`.',
}

interface Task {
  kind: 'edit' | 'test' | 'fix'
  ask: (language: Language) => string
  /** The bug that is already in the shop when the session starts. */
  bug?: string
}

const fix = (complaint: string) => () =>
  `${complaint} Find the mistake in the shop and fix it. Don't change what the functions are called or what they take and return.`

const tasks: Record<string, Task> = {
  cancel: {
    kind: 'edit',
    ask: (language) =>
      `Let customers cancel a paid order. Add \`cancel\` next to \`refund\`, taking the same arguments. It gives the money back, returns the items to the stock and sets a new status, ${language === 'typescript' ? "`'cancelled'`" : '`Cancelled`'}. If the bank refuses the refund, nothing changes. An order that isn't paid, such as one that was already cancelled or refunded, can't be cancelled, and that is an error. A cancelled order can't be shipped. Add an everyday test for it.`,
  },
  'write-test': {
    kind: 'test',
    ask: (language) =>
      `One rule of the shop has no test: if one item in a cart is out of stock, the purchase fails and nothing is taken from the stock, including the items that were available. Add one test for this rule to the everyday tests, called "${name(language, 'nothing is taken if one item is missing')}". Don't change the shop.`,
  },
  'fix-last-item': {
    kind: 'fix',
    bug: 'last-item',
    ask: fix(
      'A customer complains: "I paid for the last shirt, but the shop says somebody else bought it at the same moment. We were both charged for one shirt."',
    ),
  },
  'fix-paid-twice': {
    kind: 'fix',
    bug: 'paid-twice',
    ask: fix(
      'A customer complains: "The shop was slow when I paid, and now I see the same order two times on my card."',
    ),
  },
  'fix-lost-cent': {
    kind: 'fix',
    bug: 'lost-cent',
    ask: fix(
      'A customer complains: "I returned something that cost R$100.00 and got it back on three cards, but only R$99.99 arrived."',
    ),
  },
}

const files: Record<
  Language,
  { everyday: string; hidden: string[]; cancel: string; shop: string }
> = {
  blood: {
    everyday: 'src/everyday_tests.blood',
    hidden: ['src/generated_tests.blood', 'src/verify_tests.blood'],
    cancel: 'src/hidden_tests.blood',
    shop: 'src/shop.blood',
  },
  rust: {
    everyday: 'tests/everyday.rs',
    hidden: ['tests/generated.rs', 'tests/every_order.rs'],
    cancel: 'tests/hidden.rs',
    shop: 'src/shop.rs',
  },
  typescript: {
    everyday: 'tests/everyday.test.ts',
    hidden: ['tests/generated.test.ts'],
    cancel: 'tests/hidden.test.ts',
    shop: 'src/shop.ts',
  },
}
const hiddenCancel = { blood: 'cancel.blood', rust: 'cancel.rs', typescript: 'cancel.test.ts' }

/** The mistake that the new test has to notice: what was taken isn't put back. */
const broken: Record<Language, [string, string]> = {
  blood: [
    'for line in lines[0..i] { put_back(shop, line) }',
    'for line in lines[0..i] { let _ = line }',
  ],
  rust: [
    'for &taken in &lines[..i] {\n                    self.put_back(taken);\n                }',
    '',
  ],
  typescript: ['for (const line of taken) this.#putBack(line)', 'void taken'],
}

const run = (cwd: string, command: string, args: string[], input = '', minutes = 3) =>
  new Promise<{ code: number; out: string }>((done) => {
    const child = spawn(command, args, {
      cwd,
      env: { ...process.env, NO_COLOR: '1' },
      timeout: minutes * 60_000,
    })
    let out = ''
    child.stdout.on('data', (part) => (out += part))
    child.stderr.on('data', (part) => (out += part))
    child.on('close', (code) => done({ code: code ?? 1, out }))
    child.stdin.end(input)
  })

const test: Record<Language, (dir: string) => Promise<boolean>> = {
  blood: async (dir) => {
    const all = await run(dir, 'blood', ['test'])
    // The rules once more, with 200 random cases each. Code 2 means that there is no test with that name.
    const rules = await run(dir, 'blood', [
      'test',
      '-k',
      'generated:',
      '--engine',
      'vm',
      '--seeds',
      '200',
    ])
    return (
      all.code === 0 && (rules.code === 0 || (rules.code === 2 && rules.out.includes('picked=0')))
    )
  },
  rust: async (dir) => (await run(dir, 'cargo', ['test'])).code === 0,
  typescript: async (dir) =>
    (await run(dir, join(root, '../node_modules/.bin/tsc'), ['-p', '.'])).code === 0 &&
    (await run(dir, 'node', ['--test'])).code === 0,
}

const folder = (language: Language, task: string, round: number) =>
  join(tmpdir(), 'blood-test-tokens', `${language}-${task}-${round}`)

function prepare(language: Language, task: string, round: number) {
  const dir = folder(language, task, round)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  cpSync(join(root, language), dir, {
    recursive: true,
    filter: (path) => !/\/(target|\.blood)$/.test(path),
  })
  for (const file of files[language].hidden) rmSync(join(dir, file))
  if (language === 'typescript')
    symlinkSync(join(root, '../node_modules'), join(dir, 'node_modules'))
  const plan = bugs.find((bug) => bug.id === tasks[task]!.bug)?.in[language]
  if (plan && 'replace' in plan) {
    let code = readFileSync(join(dir, plan.file), 'utf8')
    for (const [from, to] of plan.replace) code = code.replace(from, () => to)
    writeFileSync(join(dir, plan.file), code)
  }
  return dir
}

/** Tests that the session didn't see decide whether it worked. */
async function judge(language: Language, task: string, dir: string): Promise<boolean> {
  const { everyday, hidden, cancel, shop } = files[language]
  if (tasks[task]!.kind === 'test') {
    const written = readFileSync(join(dir, everyday), 'utf8')
    if (written === readFileSync(join(root, language, everyday), 'utf8')) return false
    cpSync(join(root, language, shop), join(dir, shop))
    if (!(await test[language](dir))) return false
    const [from, to] = broken[language]
    const code = readFileSync(join(dir, shop), 'utf8')
    if (!code.includes(from)) throw new Error(`${language}: nothing to break`)
    writeFileSync(
      join(dir, shop),
      code.replace(from, () => to),
    )
    return !(await test[language](dir))
  }
  if (tasks[task]!.kind === 'fix') cpSync(join(root, language, everyday), join(dir, everyday))
  if (task === 'cancel') cpSync(join(root, 'hidden', hiddenCancel[language]), join(dir, cancel))
  for (const file of hidden) cpSync(join(root, language, file), join(dir, file))
  return test[language](dir)
}

export interface Session {
  language: Language
  task: string
  kind: Task['kind']
  round: number
  model: string
  worked: boolean
  written: number
  read: number
  dollars: number
  seconds: number
  steps: number
}

async function session(language: Language, task: string, round: number): Promise<Session> {
  const dir = prepare(language, task, round)
  const prompt = `${tasks[task]!.ask(language)}\n\n${how[language]} Leave the shop checked and its tests passing.`
  const allowed = [
    'blood',
    'cargo',
    'node',
    'npx tsc',
    'ls',
    'cat',
    'grep',
    'find',
    'head',
    'tail',
    'sed -n',
  ].map((c) => `Bash(${c}:*)`)
  const args = [
    '-p',
    '--model',
    MODEL,
    '--output-format',
    'json',
    '--setting-sources',
    'project',
    '--strict-mcp-config',
  ]
  args.push(
    '--disable-slash-commands',
    '--no-session-persistence',
    '--max-budget-usd',
    '3',
    '--permission-mode',
    'acceptEdits',
  )
  args.push('--tools', 'Bash,Read,Edit,Write', '--allowedTools', ...allowed)
  const { out } = await run(dir, 'claude', args, prompt, 15)
  const start = out.indexOf('{')
  if (start < 0) throw new Error(`${language} ${task}: ${out.slice(0, 300)}`)
  const answer = JSON.parse(out.slice(start, out.lastIndexOf('}') + 1))
  const used = answer.usage
  const result: Session = {
    language,
    task,
    kind: tasks[task]!.kind,
    round,
    model: MODEL,
    worked: await judge(language, task, dir),
    written: used.output_tokens,
    read: used.input_tokens + used.cache_creation_input_tokens + used.cache_read_input_tokens,
    dollars: answer.total_cost_usd,
    seconds: Math.round(answer.duration_ms / 1000),
    steps: answer.num_turns,
  }
  appendFileSync(log, `${JSON.stringify(result)}\n`)
  console.log(
    language,
    task,
    round,
    result.worked ? 'worked' : 'FAILED',
    result.written,
    result.read,
    result.dollars.toFixed(3),
    `${result.seconds}s`,
  )
  return result
}

/** Without a session: the hidden tests have to refuse every bug and the unchanged shop has to pass. */
async function checkTheJudge() {
  for (const language of languages) {
    const clean = prepare(language, 'write-test', 0)
    for (const file of files[language].hidden) cpSync(join(root, language, file), join(clean, file))
    const passes = await test[language](clean)
    const refused = await Promise.all(
      Object.keys(tasks).map(
        async (task) => !(await judge(language, task, prepare(language, task, 0))),
      ),
    )
    console.log(
      language,
      passes && refused.every(Boolean) ? 'the judge works' : `PROBLEM ${passes} ${refused}`,
    )
  }
}

const [first, onlyTask, onlyLanguage] = process.argv.slice(2)
const logged = (): Session[] =>
  existsSync(log)
    ? readFileSync(log, 'utf8')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line))
    : []

if (first === 'check') {
  await checkTheJudge()
} else if (first === 'save') {
  // Judges every finished session again from its folder, and keeps the result.
  const sessions = logged()
  for (const language of languages)
    for (const s of sessions.filter((s) => s.language === language))
      s.worked = await judge(language, s.task, folder(language, s.task, s.round))
  const place = (s: Session) =>
    `${Object.keys(tasks).indexOf(s.task)} ${languages.indexOf(s.language)} ${s.round}`
  sessions.sort((a, b) => place(a).localeCompare(place(b)))
  writeFileSync(join(root, 'results/tokens.json'), `${JSON.stringify(sessions, null, 2)}\n`)
  console.log(sessions.length, 'sessions,', sessions.filter((s) => s.worked).length, 'worked')
} else {
  const done = new Set(logged().map((s) => `${s.language} ${s.task} ${s.round}`))
  const queue: [Language, string, number][] = []
  for (let round = 1; round <= Number(first ?? 3); round++)
    for (const task of Object.keys(tasks))
      for (const language of languages)
        if (
          (!onlyTask || onlyTask === task) &&
          (!onlyLanguage || onlyLanguage === language) &&
          !done.has(`${language} ${task} ${round}`)
        )
          queue.push([language, task, round])
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let next = queue.shift(); next; next = queue.shift())
        await session(...next).catch((error: unknown) => console.error(String(error)))
    }),
  )
}
