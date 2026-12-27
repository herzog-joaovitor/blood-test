import { serve } from '../shared/worker'
import { BloodEngine } from './engine'
import engineUrl from './sales.wasm?url'

serve(async () => {
  const response = await fetch(engineUrl)
  if (!response.ok) throw new Error('The engine did not download. Reload the page to try again.')
  const module = await WebAssembly.compile(await response.arrayBuffer())
  return () => new BloodEngine(module)
})
