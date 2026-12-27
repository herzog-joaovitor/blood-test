import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { cost, usage, verdict } from '../home/score'
import { stories } from '../home/stories'
import { bugs, languages, type Language } from '../shop/bugs'
import type { Result } from '../shop/run'
import type { Session } from '../shop/tokens'

const yes = { caught: true, says: 'seen' }
const no = { caught: false, says: '' }
const runs = { runs: 5, caughtIn: 5 }

describe('the first stage that catches a bug counts', () => {
  test('writing comes before the tests', () => {
    expect(verdict({ bug: 'x', writing: yes, everyday: yes }, false).stage).toBe('writing')
  })
  test('libraries count only when asked for', () => {
    const result: Result = {
      bug: 'x',
      writing: no,
      writingWithLibraries: yes,
      everyday: no,
      running: no,
    }
    expect(verdict(result, false).stage).toBe('never')
    expect(verdict(result, true).stage).toBe('writing')
  })
  test('generated tests have a version with libraries', () => {
    const result: Result = {
      bug: 'x',
      writing: no,
      everyday: no,
      generatedWithLibraries: { ...yes, ...runs },
      running: yes,
    }
    expect(verdict(result, false).stage).toBe('running')
    expect(verdict(result, true).stage).toBe('generated')
  })
  test('an impossible bug has its reason', () => {
    expect(verdict({ bug: 'x', impossible: 'why' }, true)).toEqual({
      stage: 'impossible',
      says: 'why',
    })
  })
})

const results = Object.fromEntries(
  languages.map((l) => [l, JSON.parse(readFileSync(`shop/results/${l}.json`, 'utf8'))]),
) as Record<Language, Result[]>

test('every bug has a story and a result in each language', () => {
  for (const bug of bugs) {
    expect(stories[bug.id], bug.id).toBeTruthy()
    for (const language of languages)
      expect(results[language].filter((r) => r.bug === bug.id)).toHaveLength(1)
  }
})

test('every bug still fits the code it is planted in, exactly once', () => {
  for (const bug of bugs)
    for (const language of languages) {
      const plan = bug.in[language]
      if ('why' in plan) continue
      let code = readFileSync(`shop/${language}/${plan.file}`, 'utf8')
      for (const [from, to] of plan.replace) {
        expect(code.split(from), `${bug.id} in ${language}`).toHaveLength(2)
        code = code.replace(from, () => to)
      }
    }
})

test('the bugs in the rules are the ones that were planted', () => {
  const rules = readFileSync('docs/bugs.md', 'utf8')
  const listed = [...rules.matchAll(/^\| (\d+) .*\| CWE-(\d+)/gm)].map(([, n, cwe]) => [
    Number(n),
    Number(cwe),
  ])
  expect(listed).toEqual(bugs.map((bug) => [bug.number, bug.cwe]))
})

test('the cost comes from what the shop lost', () => {
  const costOf = (id: string) =>
    cost(
      bugs.find((bug) => bug.id === id)!,
      results,
    )
  expect(costOf('paid-twice')).toBe(5_000)
  expect(costOf('lost-cent')).toBe(1)
  expect(costOf('new-status')).toBe(0)
})

test('token use is averaged for one language and kind', () => {
  const session = {
    language: 'rust',
    kind: 'fix',
    worked: true,
    written: 10,
    read: 100,
    dollars: 1,
  } as Session
  const list = [
    session,
    { ...session, written: 20, worked: false },
    { ...session, kind: 'edit' as const, written: 99 },
  ]
  expect(usage(list, 'rust', 'fix')).toMatchObject({
    sessions: 2,
    worked: 1,
    written: 15,
    read: 100,
  })
})
