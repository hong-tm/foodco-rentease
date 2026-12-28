import { promisify } from 'node:util'
import { brotliCompress, constants, deflate, gzip } from 'node:zlib'
import type { MiddlewareHandler } from 'hono'

const brotliAsync = promisify(brotliCompress)
const gzipAsync = promisify(gzip)
const deflateAsync = promisify(deflate)

type Encoding = 'br' | 'gzip' | 'deflate'

const ENCODINGS: readonly Encoding[] = ['br', 'gzip', 'deflate']
const DEFAULT_THRESHOLD = 512

const COMPRESSIBLE_MIME =
  /^\s*(?:text\/[^;\s]+|application\/(?:javascript|json|xml|xml-dtd|ecmascript|x-javascript|x-www-form-urlencoded)|image\/svg\+xml|[^;\s]+?\+(?:json|text|xml|yaml))(?:[;\s]|$)/i

const NO_TRANSFORM = /(?:^|,)\s*no-transform\s*(?:,|$)/i
const VARY_ACCEPT_ENCODING = /(?:^|,)\s*accept-encoding\s*(?:,|$)/i

function selectEncoding(header: string | undefined): Encoding | undefined {
  if (!header) return undefined
  const weights = new Map<string, number>()
  for (const part of header.split(',')) {
    const [rawType, ...params] = part.trim().split(';')
    const type = rawType.trim().toLowerCase()
    if (!type) continue
    let q = 1
    for (const param of params) {
      const [k, v] = param.trim().split('=')
      if (k?.trim().toLowerCase() === 'q' && v !== undefined) {
        const parsed = Number(v.trim())
        if (!Number.isNaN(parsed)) q = parsed
      }
    }
    weights.set(type, q)
  }

  const wildcardQ = weights.get('*') ?? 0
  let best: { encoding: Encoding; q: number } | undefined
  for (const encoding of ENCODINGS) {
    const q = weights.has(encoding) ? weights.get(encoding)! : wildcardQ
    if (q <= 0) continue
    if (q === 1) return encoding
    if (!best || q > best.q) best = { encoding, q }
  }
  return best?.encoding
}

function appendVaryAcceptEncoding(headers: Headers) {
  const current = headers.get('Vary')
  if (current === '*' || (current && VARY_ACCEPT_ENCODING.test(current))) return
  headers.set(
    'Vary',
    current ? `${current}, Accept-Encoding` : 'Accept-Encoding',
  )
}

async function encodeBuffer(buf: Buffer, encoding: Encoding): Promise<Buffer> {
  if (encoding === 'br') {
    return brotliAsync(buf, {
      params: {
        [constants.BROTLI_PARAM_QUALITY]: 4,
        [constants.BROTLI_PARAM_SIZE_HINT]: buf.byteLength,
      },
    })
  }
  if (encoding === 'gzip') return gzipAsync(buf)
  return deflateAsync(buf)
}

export function compress(options?: { threshold?: number }): MiddlewareHandler {
  const threshold = options?.threshold ?? DEFAULT_THRESHOLD

  return async (c, next) => {
    await next()

    const res = c.res
    if (
      c.req.method === 'HEAD' ||
      !res.body ||
      res.status < 200 ||
      res.status === 204 ||
      res.status === 206 ||
      res.status === 304 ||
      res.headers.has('Content-Encoding')
    ) {
      return
    }

    const cacheControl = res.headers.get('Cache-Control')
    if (cacheControl && NO_TRANSFORM.test(cacheControl)) return

    const contentType = res.headers.get('Content-Type')
    if (!contentType || !COMPRESSIBLE_MIME.test(contentType)) return

    const contentLength = res.headers.get('Content-Length')
    if (contentLength !== null && Number(contentLength) < threshold) return

    const encoding = selectEncoding(c.req.header('Accept-Encoding'))
    if (!encoding) {
      appendVaryAcceptEncoding(res.headers)
      return
    }

    const raw = Buffer.from(await res.arrayBuffer())
    if (raw.byteLength < threshold) {
      c.res = new Response(new Uint8Array(raw), {
        status: res.status,
        statusText: res.statusText,
        headers: res.headers,
      })
      c.res.headers.set('Content-Length', String(raw.byteLength))
      return
    }

    const compressed = await encodeBuffer(raw, encoding)
    if (compressed.byteLength >= raw.byteLength) {
      c.res = new Response(new Uint8Array(raw), {
        status: res.status,
        statusText: res.statusText,
        headers: res.headers,
      })
      appendVaryAcceptEncoding(c.res.headers)
      c.res.headers.set('Content-Length', String(raw.byteLength))
      return
    }

    c.res = new Response(new Uint8Array(compressed), {
      status: res.status,
      statusText: res.statusText,
      headers: res.headers,
    })
    appendVaryAcceptEncoding(c.res.headers)
    c.res.headers.set('Content-Encoding', encoding)
    c.res.headers.set('Content-Length', String(compressed.byteLength))
    const etag = c.res.headers.get('ETag')
    if (etag && !etag.startsWith('W/')) {
      c.res.headers.set('ETag', `W/${etag}`)
    }
  }
}
