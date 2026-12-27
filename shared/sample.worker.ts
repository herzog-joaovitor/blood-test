import { makeSample } from './sample'

onmessage = ({ data }: MessageEvent<number>) => {
  const file = makeSample(data)
  postMessage(file, { transfer: [file.buffer] })
}
