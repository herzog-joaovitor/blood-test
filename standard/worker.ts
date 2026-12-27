import { serve } from '../shared/worker'
import { StandardEngine } from './engine'

serve(async () => () => new StandardEngine())
