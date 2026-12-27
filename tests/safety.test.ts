import { expect, test } from 'vitest'
import { outcomes } from '../bench/faults'

test('Blood stops on damaged memory, and never gives a wrong total', () => {
  const { stopped, wrong, right } = outcomes('blood')
  expect({ wrong, right }).toEqual({ wrong: 0, right: 0 })
  expect(stopped).toBeGreaterThan(100)
})
