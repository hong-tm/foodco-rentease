import { readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { brotliCompress, constants, gzip } from 'node:zlib'

const brotliAsync = promisify(brotliCompress)
const gzipAsync = promisify(gzip)

const THRESHOLD = 512
const EXTENSIONS = new Set(['.js', '.css', '.html', '.svg'])

const distDir = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../fc-back/webpage',
)

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  const nested = await Promise.all(
    entries.map((entry) => {
      const full = join(dir, entry.name)
      return entry.isDirectory() ? walk(full) : [full]
    }),
  )
  return nested.flat()
}

async function compressFile(filePath) {
  if (!EXTENSIONS.has(extname(filePath).toLowerCase())) return null
  const info = await stat(filePath)
  if (info.size < THRESHOLD) return null

  const raw = await readFile(filePath)
  const [br, gz] = await Promise.all([
    brotliAsync(raw, {
      params: {
        [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT,
        [constants.BROTLI_PARAM_QUALITY]: 11,
        [constants.BROTLI_PARAM_SIZE_HINT]: raw.byteLength,
      },
    }),
    gzipAsync(raw, { level: 9 }),
  ])

  const writes = []
  if (br.byteLength < raw.byteLength)
    writes.push(writeFile(`${filePath}.br`, br))
  if (gz.byteLength < raw.byteLength)
    writes.push(writeFile(`${filePath}.gz`, gz))
  await Promise.all(writes)
  return { raw: raw.byteLength, br: br.byteLength, gz: gz.byteLength }
}

const files = await walk(distDir)
const results = (await Promise.all(files.map(compressFile))).filter(Boolean)
const totals = results.reduce(
  (acc, item) => ({
    raw: acc.raw + item.raw,
    br: acc.br + item.br,
    gz: acc.gz + item.gz,
  }),
  { raw: 0, br: 0, gz: 0 },
)

console.log(
  `compress-dist: ${results.length} files | raw ${(totals.raw / 1024).toFixed(1)} KB -> gz ${(totals.gz / 1024).toFixed(1)} KB -> br ${(totals.br / 1024).toFixed(1)} KB`,
)
