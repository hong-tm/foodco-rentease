// Open a page as a seeded role, print its accessibility snapshot, save a screenshot.
// Usage: node drive.mjs <admin|rental|user|anon> <path> [shot-name]   (after `source $RUN/env`)
// For multi-step journeys, import { open, sql, journey } from this file.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const { chromium } = createRequire(import.meta.url)('playwright')
const need = (name) => process.env[name] || (console.error(`${name} is unset: source $RUN/env from launch.sh first`), process.exit(2))
const run = need('FOODCO_VERIFY_RUN')
export const base = `http://localhost:${need('FOODCO_APP_PORT')}`
const pgPort = need('FOODCO_PG_PORT')
export const evidenceDir = need('FOODCO_VERIFY_EVIDENCE')
mkdirSync(evidenceDir, { recursive: true })

export const sql = (q) =>
  execFileSync('psql', ['-h', 'localhost', '-p', pgPort, '-U', 'foodco', '-d', 'foodco', '-tAc', q], { encoding: 'utf8' }).trim()

// The prod Turnstile site key never issues a token on localhost. This stand-in for Cloudflare's
// api.js hands the widget the dummy token that the test secret in env.sh accepts at the real siteverify.
const TURNSTILE_STUB = `(() => {
  const token = 'XXXX.DUMMY.TOKEN.XXXX'
  const widgets = new Map()
  let next = 0
  const issue = (id) => setTimeout(() => widgets.get(id)?.callback?.(token))
  window.turnstile = {
    render(el, opts) { const id = 'verify-' + ++next; widgets.set(id, opts); issue(id); return id },
    reset: issue,
    remove: (id) => widgets.delete(id),
    getResponse: () => token,
    isExpired: () => false,
    execute() {},
  }
  const onload = new URL(document.currentScript.src).searchParams.get('onload')
  if (onload) window[onload]?.()
})()`

export async function open(role, path) {
  const state = `${run}/state-${role}.json`
  if (role !== 'anon' && !existsSync(state)) {
    execFileSync('node', [new URL('./login.mjs', import.meta.url).pathname, role, state], { stdio: 'inherit' })
  }
  const browser = await chromium.launch()
  const context = await browser.newContext({
    baseURL: base,
    viewport: { width: 1440, height: 900 },
    storageState: role === 'anon' ? undefined : state,
  })
  await context.route('https://challenges.cloudflare.com/turnstile/**', (r) =>
    r.fulfill({ contentType: 'text/javascript', body: TURNSTILE_STUB }),
  )
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`))
  page.on('response', (r) => r.url().includes('/api/') && r.status() >= 400 && errors.push(`http ${r.status()} ${r.url()}`))
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  const shot = async (name) => {
    const file = `${evidenceDir}/${new Date().toISOString().replace(/[:.]/g, '-')}-${name}.png`
    await page.screenshot({ path: file, fullPage: true })
    return file
  }
  return { browser, page, errors, shot }
}

// Shared bookkeeping: step() logs, finish() writes <name>.log and exits 0 on PASS.
export function journey(name) {
  const log = []
  const step = (msg) => { log.push(msg); console.log(msg) }
  const finish = (ok, errors = []) => {
    step(errors.length ? `browser errors:\n  ${errors.join('\n  ')}` : 'browser errors: none')
    step(`${ok && errors.length === 0 ? 'PASS' : 'FAIL'} ${name}`)
    writeFileSync(`${evidenceDir}/${name}.log`, `${log.join('\n')}\n`)
    process.exit(ok && errors.length === 0 ? 0 : 1)
  }
  return { step, finish }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [role = 'admin', path = '/dashboard', name] = process.argv.slice(2)
  const { browser, page, errors, shot } = await open(role, path)
  console.log(`url: ${page.url()}`)
  console.log(await page.locator('body').ariaSnapshot())
  if (name) console.log(`screenshot: ${await shot(name)}`)
  if (errors.length) console.log(`errors:\n  ${errors.join('\n  ')}`)
  await browser.close()
}
