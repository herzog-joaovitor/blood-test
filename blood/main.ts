import { start } from '../shared/app'

start(
  'Sales dashboard, Blood version',
  'Reads the file with an engine written in Blood, compiled to WebAssembly.',
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
)
