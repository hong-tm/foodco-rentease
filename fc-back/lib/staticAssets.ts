import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { extname, join, relative, sep } from 'node:path'
import { brotliCompressSync, constants, gzipSync } from 'node:zlib'

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
}

const COMPRESSIBLE = new Set([
  '.html',
  '.js',
  '.mjs',
  '.css',
  '.json',
  '.svg',
  '.txt',
  '.xml',
  '.webmanifest',
])

type ManifestEntry = {
  file: string
  imports?: string[]
  isEntry?: boolean
}

export type CachedAsset = {
  raw: Buffer
  br: Buffer | null
  gz: Buffer | null
  contentType: string
  etag: string
  cacheControl: string
}

export class StaticAssetStore {
  private readonly files = new Map<string, CachedAsset>()
  private readonly assetNames: string[] = []
  private readonly manifest: Record<string, ManifestEntry> = {}
  private readonly preloadsByRouteKey = new Map<string, string[]>()
  private indexHtmlText = ''
  private indexHtmlAsset: CachedAsset | null = null

  constructor(rootDir: string) {
    if (!existsSync(rootDir)) return
    this.walk(rootDir, rootDir)

    const manifestPath = join(rootDir, '.vite', 'manifest.json')
    if (existsSync(manifestPath)) {
      try {
        Object.assign(
          this.manifest,
          JSON.parse(readFileSync(manifestPath, 'utf8')),
        )
      } catch {}
    }

    const rawIndex = this.files.get('/index.html')
    if (rawIndex) {
      const fontUrl = this.findAssetPath('hanken-grotesk-', '.woff2')
      let html = rawIndex.raw.toString('utf8')
      if (fontUrl) {
        const preload = `<link rel="preload" as="font" type="font/woff2" crossorigin href="${fontUrl}" />`
        html = html.replace('</head>', `${preload}</head>`)
      }
      this.indexHtmlText = html
      this.indexHtmlAsset = this.buildAsset(
        Buffer.from(html, 'utf8'),
        '.html',
        'no-cache',
      )
    }
  }

  private walk(rootDir: string, currentDir: string) {
    for (const entry of readdirSync(currentDir)) {
      if (entry === '.vite') continue
      const fullPath = join(currentDir, entry)
      const stat = statSync(fullPath)
      if (stat.isDirectory()) {
        this.walk(rootDir, fullPath)
      } else {
        const urlPath = '/' + relative(rootDir, fullPath).split(sep).join('/')
        const ext = extname(entry).toLowerCase()
        const isHashedAsset = urlPath.startsWith('/assets/')
        const cacheControl = isHashedAsset
          ? 'public, max-age=31536000, immutable'
          : urlPath === '/index.html'
            ? 'no-cache'
            : 'public, max-age=3600'
        const raw = readFileSync(fullPath)
        this.files.set(urlPath, this.buildAsset(raw, ext, cacheControl))
        if (isHashedAsset) {
          this.assetNames.push(entry)
        }
      }
    }
  }

  private buildAsset(
    raw: Buffer,
    ext: string,
    cacheControl: string,
  ): CachedAsset {
    const contentType = MIME_TYPES[ext] ?? 'application/octet-stream'
    const etag = `"${createHash('sha1').update(raw).digest('base64url').slice(0, 16)}"`
    const shouldCompress = COMPRESSIBLE.has(ext) && raw.length >= 256
    const br = shouldCompress
      ? brotliCompressSync(raw, {
          params: { [constants.BROTLI_PARAM_QUALITY]: 6 },
        })
      : null
    const gz = shouldCompress ? gzipSync(raw, { level: 6 }) : null
    return { raw, br, gz, contentType, etag, cacheControl }
  }

  get(pathname: string): CachedAsset | undefined {
    return this.files.get(pathname)
  }

  getIndexHtmlText(): string {
    return this.indexHtmlText
  }

  getIndexHtmlAsset(): CachedAsset | null {
    return this.indexHtmlAsset
  }

  findAssetPath(prefix: string, suffix: string): string | null {
    const found = this.assetNames.find(
      (name) => name.startsWith(prefix) && name.endsWith(suffix),
    )
    return found ? `/assets/${found}` : null
  }

  getModulePreloads(routeEntries: string[]): string[] {
    const cacheKey = routeEntries.join('|')
    const cached = this.preloadsByRouteKey.get(cacheKey)
    if (cached) return cached

    const seenKeys = new Set<string>()
    const files = new Set<string>()
    const entryFile = this.manifest['index.html']?.file
    if (entryFile) files.add(entryFile)

    const visit = (key: string) => {
      if (seenKeys.has(key)) return
      seenKeys.add(key)
      const entry = this.manifest[key]
      if (!entry) return
      if (entry.file.endsWith('.js')) {
        files.add(entry.file)
      }
      for (const imp of entry.imports ?? []) {
        visit(imp)
      }
    }

    for (const key of routeEntries) {
      visit(key)
    }

    if (entryFile) files.delete(entryFile)
    const result = [...files].map((f) => `/${f}`)
    this.preloadsByRouteKey.set(cacheKey, result)
    return result
  }
}

export function serveCachedAsset(
  asset: CachedAsset,
  reqHeaders: Headers,
): Response {
  const ifNoneMatch = reqHeaders.get('if-none-match')
  if (ifNoneMatch && ifNoneMatch === asset.etag) {
    return new Response(null, {
      status: 304,
      headers: {
        ETag: asset.etag,
        'Cache-Control': asset.cacheControl,
        Vary: 'Accept-Encoding',
      },
    })
  }

  const acceptEncoding = reqHeaders.get('accept-encoding') ?? ''
  let body: Buffer = asset.raw
  let encoding: string | null = null

  if (asset.br && acceptEncoding.includes('br')) {
    body = asset.br
    encoding = 'br'
  } else if (asset.gz && acceptEncoding.includes('gzip')) {
    body = asset.gz
    encoding = 'gzip'
  }

  const headers: Record<string, string> = {
    'Content-Type': asset.contentType,
    'Cache-Control': asset.cacheControl,
    ETag: asset.etag,
    'Content-Length': String(body.byteLength),
    Vary: 'Accept-Encoding',
  }
  if (encoding) {
    headers['Content-Encoding'] = encoding
  }

  return new Response(new Uint8Array(body), { status: 200, headers })
}
