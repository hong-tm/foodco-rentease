import { gzipSync } from 'node:zlib'
import type { MiddlewareHandler } from 'hono'

const MIN_COMPRESS_BYTES = 1024

export function fastCompress(): MiddlewareHandler {
  return async (c, next) => {
    await next()
    const res = c.res
    if (
      !res ||
      res.headers.has('Content-Encoding') ||
      res.status === 204 ||
      res.status === 304
    ) {
      return
    }
    const contentType = res.headers.get('Content-Type') ?? ''
    if (
      !contentType.includes('application/json') &&
      !contentType.includes('text/')
    ) {
      return
    }
    const acceptEncoding = c.req.header('Accept-Encoding') ?? ''
    if (!acceptEncoding.includes('gzip')) return

    const raw = Buffer.from(await res.arrayBuffer())
    if (raw.byteLength < MIN_COMPRESS_BYTES) {
      const headers = new Headers(res.headers)
      headers.set('Content-Length', String(raw.byteLength))
      c.res = new Response(new Uint8Array(raw), {
        status: res.status,
        statusText: res.statusText,
        headers,
      })
      return
    }

    const compressed = gzipSync(raw, { level: 1 })
    const headers = new Headers(res.headers)
    headers.set('Content-Encoding', 'gzip')
    headers.set('Content-Length', String(compressed.byteLength))
    headers.append('Vary', 'Accept-Encoding')

    c.res = new Response(new Uint8Array(compressed), {
      status: res.status,
      statusText: res.statusText,
      headers,
    })
  }
}
