import { start } from '../shared/app'

start(
  'Sales dashboard, standard version',
  'Reads the file with PapaParse, the usual JavaScript library.',
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
)
