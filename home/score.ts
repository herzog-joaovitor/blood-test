import type { Bug, Language } from '../shop/bugs'
import type { Result } from '../shop/run'
import type { Session } from '../shop/tokens'

/** How far a bug gets before something stops it. */
export type Stage = 'impossible' | 'writing' | 'everyday' | 'generated' | 'running' | 'never'
export const stages: Stage[] = ['writing', 'everyday', 'generated', 'running', 'never']

export interface Verdict {
  stage: Stage
  /** What the programmer sees, or why the mistake can't be made. */
  says: string
}

/** The first stage that catches the bug. */
export function verdict(result: Result, withLibraries: boolean): Verdict {
  if (result.impossible) return { stage: 'impossible', says: result.impossible }
  const tries: [Stage, { caught: boolean; says: string } | null | undefined][] = [
    ['writing', result.writing],
    ['writing', withLibraries ? result.writingWithLibraries : undefined],
    ['everyday', result.everyday],
    ['generated', withLibraries ? result.generatedWithLibraries : result.generated],
    ['running', result.running],
  ]
  for (const [stage, answer] of tries) if (answer?.caught) return { stage, says: answer.says }
  return { stage: 'never', says: result.running?.says ?? '' }
}

export const caught = ({ stage }: Verdict) => stage !== 'never'

/** The most a bug cost in any version of the shop, in cents. It is the same incident in each. */
export function cost(bug: Bug, results: Record<Language, Result[]>): number {
  const lost = Object.values(results).map((list) => {
    const says = list.find((r) => r.bug === bug.id)?.running?.says ?? ''
    return Number(/^wrong (\d+)/.exec(says)?.[1] ?? 0)
  })
  return Math.max(0, ...lost)
}

export interface Usage {
  sessions: number
  worked: number
  written: number
  read: number
  dollars: number
}

const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length

/** The average session for one language, for one kind of task or for all of them. */
export function usage(sessions: Session[], language: Language, kind?: Session['kind']): Usage {
  const own = sessions.filter((s) => s.language === language && (!kind || s.kind === kind))
  return {
    sessions: own.length,
    worked: own.filter((s) => s.worked).length,
    written: mean(own.map((s) => s.written)),
    read: mean(own.map((s) => s.read)),
    dollars: mean(own.map((s) => s.dollars)),
  }
}
