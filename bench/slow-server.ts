// Serves a folder as a slow connection would. The delay is here and not in the browser because
// Chrome's own setting does not reach files that a worker downloads, such as the Blood engine.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { brotliCompressSync } from 'node:zlib'

const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
}
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export async function slowServer(folder: string, latency: number, bytesPerSecond: number) {
  // One line shared by every download: a file starts when the ones before it are through.
  let free = 0
  let sent = 0
  const server = createServer(async (request, response) => {
    const path = normalize(new URL(request.url!, 'http://x').pathname)
    const file = join(folder, path.endsWith('/') ? `${path}index.html` : path)
    const body = await readFile(file).catch(() => null)
    if (!body) return void response.writeHead(404).end()
    const packed = extname(file) === '.woff2' ? body : brotliCompressSync(body)
    await sleep(latency)
    free = Math.max(free, performance.now()) + (packed.length / bytesPerSecond) * 1000
    await sleep(free - performance.now())
    sent += packed.length
    response.writeHead(200, {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      ...(packed === body ? {} : { 'content-encoding': 'br' }),
    })
    response.end(packed)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('The server has no port')
  return {
    url: `http://127.0.0.1:${address.port}/`,
    /** Bytes sent since the last call. */
    takeSent: () => {
      const total = sent
      sent = 0
      return total
    },
    close: () => server.close(),
  }
}
