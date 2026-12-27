import { BloodEngine } from '../../blood/engine'
import { serve } from '../../shared/worker'
import controlUrl from '../control/control.wasm?url'

// The C module has the same functions as the Blood one, so it runs behind the same wrapper.
serve(async () => {
  const module = await WebAssembly.compile(await (await fetch(controlUrl)).arrayBuffer())
  return () => new BloodEngine(module)
})
