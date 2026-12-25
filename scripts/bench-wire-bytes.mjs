#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const VERIFY_SCRIPTS = join(ROOT, '.agents', 'skills', 'verify-foodco', 'scripts')

function loadPlaywright() {
  const req = createRequire(import.meta.url)
  for (const id of ['playwright', '/usr/local/lib/node_modules/playwright']) {
    try {
      return req(id)
    } catch {}
  }
  throw new Error('Playwright not found. Set NODE_PATH=/usr/local/lib/node_modules.')
}

function parseArgs(argv) {
  const opts = {
    baseUrl: process.env.BASE_URL ?? `http://localhost:${process.env.FOODCO_APP_PORT ?? 3100}`,
    runs: 3,
    warmup: 1,
    launch: false,
    noBuild: false,
    jsonPath: null,
    comparePath: null,
    inputPath: null,
    quietMs: 600,
    timeoutMs: 25_000,
    help: false,
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--help' || a === '-h') opts.help = true
    else if (a === '--launch') opts.launch = true
    else if (a === '--no-build') opts.noBuild = true
    else if (a === '--base-url' && argv[i + 1]) opts.baseUrl = argv[++i]
    else if (a === '--runs' && argv[i + 1]) opts.runs = Math.max(1, Number(argv[++i]))
    else if (a === '--warmup' && argv[i + 1]) opts.warmup = Math.max(0, Number(argv[++i]))
    else if (a === '--json' && argv[i + 1]) opts.jsonPath = argv[++i]
    else if (a === '--compare' && argv[i + 1]) opts.comparePath = argv[++i]
    else if (a === '--input' && argv[i + 1]) opts.inputPath = argv[++i]
    else if (a === '--quiet-ms' && argv[i + 1]) opts.quietMs = Math.max(100, Number(argv[++i]))
    else if (a === '--timeout-ms' && argv[i + 1]) opts.timeoutMs = Math.max(1000, Number(argv[++i]))
    else throw new Error(`Unknown argument: ${a}`)
  }
  opts.baseUrl = opts.baseUrl.replace(/\/+$/, '')
  return opts
}

function printUsage() {
  console.log(
    [
      'Usage: node scripts/bench-wire-bytes.mjs [options]',
      '',
      'Options:',
      '  --base-url <url>      Target server URL (default: $BASE_URL or http://localhost:${FOODCO_APP_PORT:-3100})',
      '  --launch              Launch isolated verify-foodco server before benchmarking and tear it down after',
      '  --no-build            With --launch, pass --no-build to launch.sh',
      '  --runs <n>            Measured runs per journey for median (default: 3)',
      '  --warmup <n>          Warmup passes before measured runs (default: 1)',
      '  --json <path>         Write full JSON benchmark report to <path>',
      '  --compare <file>      Compare against baseline JSON and print Markdown diff tables',
      '  --input <file>        With --compare, compare two saved JSON files without running browser',
      '  --quiet-ms <ms>       Same-origin network quiet window (default: 600)',
      '  --timeout-ms <ms>     Per-step timeout in ms (default: 25000)',
      '  -h, --help            Show this help message',
    ].join('\n')
  )
}

function gitMeta() {
  const run = (args) => {
    try {
      return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim()
    } catch {
      return 'unknown'
    }
  }
  return {
    sha: run(['rev-parse', '--short', 'HEAD']),
    fullSha: run(['rev-parse', 'HEAD']),
    branch: run(['rev-parse', '--abbrev-ref', 'HEAD']),
    dirty: run(['status', '--porcelain']).length > 0,
  }
}

function computeRequestWireBytes(method, urlStr, headers, postData) {
  let pathWithQuery = '/'
  try {
    const u = new URL(urlStr)
    pathWithQuery = `${u.pathname}${u.search}` || '/'
  } catch {}
  let bytes = 0
  const hdrs = headers ?? {}
  const keys = Object.keys(hdrs)
  const isHttp2 = keys.some((k) => k.startsWith(':'))
  if (!isHttp2) {
    bytes += Buffer.byteLength(`${method || 'GET'} ${pathWithQuery} HTTP/1.1\r\n`, 'utf8')
  }
  let declaredContentLength = 0
  for (const [k, v] of Object.entries(hdrs)) {
    const val = String(v ?? '')
    bytes += Buffer.byteLength(`${k}: ${val}\r\n`, 'utf8')
    if (k.toLowerCase() === 'content-length') {
      const parsed = Number(val)
      if (Number.isFinite(parsed) && parsed > 0) declaredContentLength = parsed
    }
  }
  bytes += 2
  const bodyBytes = postData ? Buffer.byteLength(postData, 'utf8') : declaredContentLength
  return bytes + bodyBytes
}

function headerValue(headers, name) {
  if (!headers) return ''
  const target = name.toLowerCase()
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) return String(v ?? '')
  }
  return ''
}

function isHttpUrl(url) {
  return typeof url === 'string' && (url.startsWith('http://') || url.startsWith('https://'))
}

function isApiPath(pathname) {
  return pathname === '/api' || pathname.startsWith('/api/') || pathname === '/session'
}

function createNetworkTracker(cdp, baseOrigin, onAuthRequest) {
  const active = new Map()
  const byRequestId = new Map()
  const finished = []
  let inFlightSameOrigin = 0
  let lastSameOriginActivity = Date.now()

  const touchSameOrigin = (url) => {
    if (!isHttpUrl(url)) return false
    try {
      const parsed = new URL(url)
      if (parsed.origin === baseOrigin) {
        lastSameOriginActivity = Date.now()
        return true
      }
    } catch {}
    return false
  }

  const recordAuthIfNeeded = (url) => {
    if (!onAuthRequest || !isHttpUrl(url)) return
    try {
      const parsed = new URL(url)
      if (parsed.origin === baseOrigin && parsed.pathname.startsWith('/api/auth/')) {
        onAuthRequest(parsed.pathname, Date.now())
      }
    } catch {}
  }

  const finalizeHop = (entry, extra = {}) => {
    Object.assign(entry, extra)
    if (entry.countedInFlight) {
      inFlightSameOrigin = Math.max(0, inFlightSameOrigin - 1)
      entry.countedInFlight = false
      lastSameOriginActivity = Date.now()
    }
    if (isHttpUrl(entry.url)) finished.push(entry)
  }

  const onRequestWillBeSent = (e) => {
    if (e.redirectResponse && active.has(e.requestId)) {
      const prev = active.get(e.requestId)
      const redirStatus = e.redirectResponse.status
      finalizeHop(prev, {
        status: redirStatus,
        fromDiskCache: !!e.redirectResponse.fromDiskCache,
        fromPrefetchCache: !!e.redirectResponse.fromPrefetchCache,
        responseHeaders: e.redirectResponse.headers ?? prev.responseHeaders,
        loadingFinishedEncodedLength: prev.loadingFinishedEncodedLength || e.redirectResponse.encodedDataLength || 0,
        endTime: e.timestamp,
        isRedirect: true,
        done: true,
      })
      active.delete(e.requestId)
    }
    const sameOrigin = touchSameOrigin(e.request.url)
    if (sameOrigin) inFlightSameOrigin++
    recordAuthIfNeeded(e.request.url)
    const entry = {
      requestId: e.requestId,
      url: e.request.url,
      method: e.request.method,
      resourceType: e.type || 'Other',
      requestHeaders: e.request.headers ?? {},
      wireRequestHeaders: null,
      postData: e.request.postData ?? '',
      startTime: e.timestamp,
      endTime: e.timestamp,
      sentOverNetwork: false,
      receivedFromNetwork: false,
      fromMemoryCache: false,
      fromDiskCache: false,
      fromServiceWorker: false,
      fromPrefetchCache: false,
      status: 0,
      extraStatus: 0,
      responseHeaders: {},
      responseHeaderWireBytes: 0,
      responseEncodedDataLength: 0,
      decodedDataLength: 0,
      encodedChunkLength: 0,
      loadingFinishedEncodedLength: 0,
      isRedirect: false,
      done: false,
      failed: false,
      errorText: '',
      countedInFlight: sameOrigin,
    }
    active.set(e.requestId, entry)
    byRequestId.set(e.requestId, entry)
  }

  const onRequestWillBeSentExtraInfo = (e) => {
    const entry = byRequestId.get(e.requestId)
    if (!entry) return
    entry.sentOverNetwork = true
    entry.wireRequestHeaders = e.headers ?? entry.wireRequestHeaders
  }

  const onRequestServedFromCache = (e) => {
    const entry = byRequestId.get(e.requestId)
    if (!entry) return
    entry.fromMemoryCache = true
  }

  const onResponseReceivedExtraInfo = (e) => {
    const entry = byRequestId.get(e.requestId)
    if (!entry) return
    entry.receivedFromNetwork = true
    entry.extraStatus = e.statusCode ?? entry.extraStatus
    if (typeof e.headersText === 'string' && e.headersText.length > 0) {
      entry.responseHeaderWireBytes = Buffer.byteLength(e.headersText, 'utf8')
    }
    if (e.headers) {
      entry.responseHeaders = { ...entry.responseHeaders, ...e.headers }
    }
  }

  const onResponseReceived = (e) => {
    const entry = byRequestId.get(e.requestId)
    if (!entry) return
    touchSameOrigin(entry.url)
    entry.status = e.response.status
    entry.resourceType = e.type || entry.resourceType
    entry.fromDiskCache = !!e.response.fromDiskCache
    entry.fromServiceWorker = !!e.response.fromServiceWorker
    entry.fromPrefetchCache = !!e.response.fromPrefetchCache
    entry.responseEncodedDataLength = e.response.encodedDataLength || 0
    if (e.response.headers) {
      entry.responseHeaders = { ...e.response.headers, ...entry.responseHeaders }
    }
    if (!entry.responseHeaderWireBytes && e.response.encodedDataLength > 0 && !entry.fromMemoryCache && !entry.fromDiskCache) {
      entry.responseHeaderWireBytes = e.response.encodedDataLength
    }
  }

  const onDataReceived = (e) => {
    const entry = byRequestId.get(e.requestId)
    if (!entry) return
    touchSameOrigin(entry.url)
    entry.decodedDataLength += e.dataLength || 0
    entry.encodedChunkLength += e.encodedDataLength || 0
  }

  const onLoadingFinished = (e) => {
    const entry = active.get(e.requestId)
    if (!entry) return
    entry.loadingFinishedEncodedLength = e.encodedDataLength || 0
    finalizeHop(entry, { endTime: e.timestamp, done: true })
    active.delete(e.requestId)
  }

  const onLoadingFailed = (e) => {
    const entry = active.get(e.requestId)
    if (!entry) return
    finalizeHop(entry, {
      endTime: e.timestamp,
      done: true,
      failed: true,
      errorText: e.errorText || 'failed',
    })
    active.delete(e.requestId)
  }

  cdp.on('Network.requestWillBeSent', onRequestWillBeSent)
  cdp.on('Network.requestWillBeSentExtraInfo', onRequestWillBeSentExtraInfo)
  cdp.on('Network.requestServedFromCache', onRequestServedFromCache)
  cdp.on('Network.responseReceivedExtraInfo', onResponseReceivedExtraInfo)
  cdp.on('Network.responseReceived', onResponseReceived)
  cdp.on('Network.dataReceived', onDataReceived)
  cdp.on('Network.loadingFinished', onLoadingFinished)
  cdp.on('Network.loadingFailed', onLoadingFailed)

  const reset = () => {
    active.clear()
    byRequestId.clear()
    finished.length = 0
    inFlightSameOrigin = 0
    lastSameOriginActivity = Date.now()
  }

  const waitForSameOriginIdle = async (quietMs, timeoutMs) => {
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
      if (inFlightSameOrigin === 0 && Date.now() - lastSameOriginActivity >= quietMs) {
        return
      }
      await new Promise((r) => setTimeout(r, 40))
    }
  }

  const summarize = () => {
    const records = [...finished]
    for (const entry of active.values()) {
      if (isHttpUrl(entry.url) && (entry.status > 0 || entry.receivedFromNetwork)) {
        records.push(entry)
      }
    }

    const emptyBucket = () => ({
      requests: 0,
      networkRequests: 0,
      cacheHits: 0,
      notModifiedCount: 0,
      rawPayloadBytes: 0,
      encodedWireBytes: 0,
      encodedBodyBytes: 0,
      requestWireBytes: 0,
      totalWireBytes: 0,
      cachedDecodedBytes: 0,
    })

    const sameAsset = emptyBucket()
    const sameApi = emptyBucket()
    const thirdParty = emptyBucket()
    const apiLatenciesMs = []
    const httpErrors = []
    const endpointMap = new Map()
    const assetMap = new Map()

    for (const entry of records) {
      let parsed
      try {
        parsed = new URL(entry.url)
      } catch {
        continue
      }

      const sameOrigin = parsed.origin === baseOrigin
      const api = sameOrigin && isApiPath(parsed.pathname)
      const bucket = !sameOrigin ? thirdParty : api ? sameApi : sameAsset

      const fromCache =
        entry.fromMemoryCache ||
        entry.fromDiskCache ||
        entry.fromPrefetchCache

      const isNotModified =
        !fromCache &&
        (entry.extraStatus === 304 || entry.status === 304)

      const effectiveStatus = isNotModified ? 304 : entry.extraStatus || entry.status

      if (sameOrigin && effectiveStatus >= 400) {
        httpErrors.push(`${effectiveStatus} ${entry.method} ${parsed.pathname}${parsed.search}`)
      }

      let rawPayloadBytes = 0
      let encodedWireBytes = 0
      let encodedBodyBytes = 0
      let requestWireBytes = 0
      let cachedDecodedBytes = 0

      if (fromCache) {
        cachedDecodedBytes = entry.decodedDataLength
      } else if (isNotModified) {
        encodedWireBytes =
          entry.loadingFinishedEncodedLength > 0
            ? entry.loadingFinishedEncodedLength
            : entry.responseHeaderWireBytes
        requestWireBytes = computeRequestWireBytes(
          entry.method,
          entry.url,
          entry.wireRequestHeaders ?? entry.requestHeaders,
          entry.postData
        )
      } else if (effectiveStatus > 0 || entry.receivedFromNetwork) {
        rawPayloadBytes = entry.isRedirect ? 0 : entry.decodedDataLength
        if (entry.loadingFinishedEncodedLength > 0) {
          encodedWireBytes = entry.loadingFinishedEncodedLength
        } else {
          encodedWireBytes = entry.responseHeaderWireBytes + entry.encodedChunkLength
        }
        if (entry.responseHeaderWireBytes > 0) {
          encodedBodyBytes = Math.max(0, encodedWireBytes - entry.responseHeaderWireBytes)
        } else {
          encodedBodyBytes = entry.encodedChunkLength
        }
        requestWireBytes = computeRequestWireBytes(
          entry.method,
          entry.url,
          entry.wireRequestHeaders ?? entry.requestHeaders,
          entry.postData
        )
      } else {
        continue
      }

      bucket.requests += 1
      if (fromCache) {
        bucket.cacheHits += 1
        bucket.cachedDecodedBytes += cachedDecodedBytes
      } else {
        bucket.networkRequests += 1
        if (isNotModified) bucket.notModifiedCount += 1
        bucket.rawPayloadBytes += rawPayloadBytes
        bucket.encodedWireBytes += encodedWireBytes
        bucket.encodedBodyBytes += encodedBodyBytes
        bucket.requestWireBytes += requestWireBytes
        bucket.totalWireBytes += encodedWireBytes + requestWireBytes
      }

      const durationMs = Math.max(0, (entry.endTime - entry.startTime) * 1000)
      if (api && !fromCache) {
        apiLatenciesMs.push(durationMs)
      }

      if (sameOrigin) {
        const key = api ? `${entry.method} ${parsed.pathname}` : parsed.pathname
        const map = api ? endpointMap : assetMap
        const prev = map.get(key) ?? {
          key,
          count: 0,
          cacheHits: 0,
          notModified: 0,
          rawPayloadBytes: 0,
          encodedWireBytes: 0,
          requestWireBytes: 0,
          contentEncoding: headerValue(entry.responseHeaders, 'content-encoding') || 'identity',
        }
        prev.count += 1
        if (fromCache) prev.cacheHits += 1
        if (isNotModified) prev.notModified += 1
        prev.rawPayloadBytes += rawPayloadBytes
        prev.encodedWireBytes += encodedWireBytes
        prev.requestWireBytes += requestWireBytes
        map.set(key, prev)
      }
    }

    const addBuckets = (a, b) => ({
      requests: a.requests + b.requests,
      networkRequests: a.networkRequests + b.networkRequests,
      cacheHits: a.cacheHits + b.cacheHits,
      notModifiedCount: a.notModifiedCount + b.notModifiedCount,
      rawPayloadBytes: a.rawPayloadBytes + b.rawPayloadBytes,
      encodedWireBytes: a.encodedWireBytes + b.encodedWireBytes,
      encodedBodyBytes: a.encodedBodyBytes + b.encodedBodyBytes,
      requestWireBytes: a.requestWireBytes + b.requestWireBytes,
      totalWireBytes: a.totalWireBytes + b.totalWireBytes,
      cachedDecodedBytes: a.cachedDecodedBytes + b.cachedDecodedBytes,
    })

    const sameTotal = addBuckets(sameAsset, sameApi)
    const allTotal = addBuckets(sameTotal, thirdParty)
    const apiTotalLatencyMs = round2(apiLatenciesMs.reduce((s, v) => s + v, 0))
    const apiP50LatencyMs = round2(median(apiLatenciesMs))

    return {
      sameOrigin: {
        total: sameTotal,
        asset: sameAsset,
        api: {
          ...sameApi,
          apiP50LatencyMs,
          apiTotalLatencyMs,
        },
      },
      thirdParty,
      allOrigins: allTotal,
      httpErrors,
      topApis: [...endpointMap.values()].sort((a, b) => b.encodedWireBytes - a.encodedWireBytes),
      topAssets: [...assetMap.values()].sort((a, b) => b.encodedWireBytes - a.encodedWireBytes).slice(0, 12),
    }
  }

  return { reset, waitForSameOriginIdle, summarize }
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100
}

function median(values) {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

async function loginRole(baseUrl, role) {
  const email = `${role}@verify.test`
  const res = await fetch(`${baseUrl}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: baseUrl,
      'x-captcha-response': 'XXXX.DUMMY.TOKEN.XXXX',
    },
    body: JSON.stringify({ email, password: 'Verify-pass-123' }),
  })
  if (!res.ok) {
    throw new Error(`Failed login for ${email}: HTTP ${res.status} ${await res.text()}`)
  }
  const host = new URL(baseUrl).hostname
  const cookies = res.headers.getSetCookie().map((c) => {
    const [pair] = c.split(';')
    const i = pair.indexOf('=')
    return {
      name: pair.slice(0, i),
      value: pair.slice(i + 1),
      domain: host,
      path: '/',
      httpOnly: true,
      secure: baseUrl.startsWith('https://'),
      sameSite: 'Lax',
      expires: -1,
    }
  })
  return { cookies, origins: [] }
}

async function readNavTiming(page) {
  return page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0]
    if (!nav) return { domContentLoadedMs: 0, loadEventMs: 0 }
    return {
      domContentLoadedMs: Math.round(nav.domContentLoadedEventEnd * 100) / 100,
      loadEventMs: Math.round(nav.loadEventEnd * 100) / 100,
    }
  })
}

async function waitForPageReady(page, spec, timeoutMs) {
  if (spec.expectPath) {
    await page.waitForURL((u) => new URL(u).pathname === spec.expectPath, { timeout: timeoutMs })
  }
  if (spec.expectH1) {
    await page
      .locator('h1')
      .filter({ hasText: spec.expectH1 })
      .first()
      .waitFor({ state: 'visible', timeout: timeoutMs })
  } else if (spec.expectSelector) {
    await page.locator(spec.expectSelector).first().waitFor({ state: 'visible', timeout: timeoutMs })
  }
}

const JOURNEYS = [
  {
    id: 'cold:public-landing',
    group: 'cold',
    role: 'anon',
    kind: 'cold',
    path: '/',
    expectSelector: 'input[type="email"], input[name="email"], button',
  },
  {
    id: 'cold:admin-overview',
    group: 'cold',
    role: 'admin',
    kind: 'cold',
    path: '/dashboard',
    expectPath: '/dashboard/admin-dashboard',
    expectH1: 'Overview',
  },
  {
    id: 'cold:admin-availability',
    group: 'cold',
    role: 'admin',
    kind: 'cold',
    path: '/dashboard/stall-availability',
    expectH1: 'Stall availability',
  },
  {
    id: 'cold:admin-tenants',
    group: 'cold',
    role: 'admin',
    kind: 'cold',
    path: '/dashboard/tenant-information',
    expectH1: 'Tenants',
  },
  {
    id: 'cold:admin-utilities',
    group: 'cold',
    role: 'admin',
    kind: 'cold',
    path: '/dashboard/stall-payment',
    expectH1: 'Utilities',
  },
  {
    id: 'cold:admin-feedback',
    group: 'cold',
    role: 'admin',
    kind: 'cold',
    path: '/dashboard/feedback',
    expectH1: 'Feedback',
  },
  {
    id: 'cold:rental-dashboard',
    group: 'cold',
    role: 'rental',
    kind: 'cold',
    path: '/dashboard/rental-dashboard',
    expectH1: 'Your stalls',
  },
  {
    id: 'cold:rental-utilities',
    group: 'cold',
    role: 'rental',
    kind: 'cold',
    path: '/dashboard/stall-utilities',
    expectH1: 'Utilities',
  },
  {
    id: 'cold:user-dashboard',
    group: 'cold',
    role: 'user',
    kind: 'cold',
    path: '/dashboard',
    expectPath: '/dashboard/stall-availability',
    expectH1: 'Stall availability',
  },
  {
    id: 'cold:user-appointments',
    group: 'cold',
    role: 'user',
    kind: 'cold',
    path: '/dashboard/user-appointment',
    expectH1: 'Appointments',
  },
  {
    id: 'warm:admin-overview-reload',
    group: 'warm',
    role: 'admin',
    kind: 'warm-reload',
    path: '/dashboard/admin-dashboard',
    expectH1: 'Overview',
  },
  {
    id: 'warm:rental-dashboard-reload',
    group: 'warm',
    role: 'rental',
    kind: 'warm-reload',
    path: '/dashboard/rental-dashboard',
    expectH1: 'Your stalls',
  },
  {
    id: 'warm:admin-overview-new-tab',
    group: 'warm',
    role: 'admin',
    kind: 'warm-new-tab',
    path: '/dashboard/admin-dashboard',
    expectH1: 'Overview',
  },
  {
    id: 'flow:admin-spa-walk',
    group: 'flow',
    role: 'admin',
    kind: 'spa-flow',
    path: '/dashboard/admin-dashboard',
    expectH1: 'Overview',
    steps: [
      { path: '/dashboard/stall-availability', expectH1: 'Stall availability' },
      { path: '/dashboard/tenant-information', expectH1: 'Tenants' },
      { path: '/dashboard/stall-payment', expectH1: 'Utilities' },
      { path: '/dashboard/admin-report', expectH1: 'Financial report' },
      { path: '/dashboard/feedback', expectH1: 'Feedback' },
      { path: '/dashboard/admin-dashboard', expectH1: 'Overview' },
    ],
  },
  {
    id: 'flow:rental-spa-walk',
    group: 'flow',
    role: 'rental',
    kind: 'spa-flow',
    path: '/dashboard/rental-dashboard',
    expectH1: 'Your stalls',
    steps: [
      { path: '/dashboard/stall-utilities', expectH1: 'Utilities' },
      { path: '/dashboard/user-appointment', expectH1: 'Appointments' },
      { path: '/dashboard/rental-report', expectH1: 'Payment records' },
      { path: '/dashboard/rental-dashboard', expectH1: 'Your stalls' },
    ],
  },
  {
    id: 'flow:user-spa-walk',
    group: 'flow',
    role: 'user',
    kind: 'spa-flow',
    path: '/dashboard/stall-availability',
    expectH1: 'Stall availability',
    steps: [
      { path: '/dashboard/user-appointment', expectH1: 'Appointments' },
      { path: '/dashboard/user-report', expectH1: 'Payment records' },
      { path: '/dashboard/stall-availability', expectH1: 'Stall availability' },
    ],
  },
]

async function runSingleJourney(browser, journey, states, opts, onAuthRequest) {
  const baseOrigin = new URL(opts.baseUrl).origin
  const context = await browser.newContext({
    baseURL: opts.baseUrl,
    viewport: { width: 1440, height: 900 },
    storageState: journey.role === 'anon' ? undefined : states[journey.role],
  })

  const pageErrors = []
  let tracker = null
  try {
    const recordPageError = (e) => {
      if (!e.message.includes('[Cloudflare Turnstile]')) pageErrors.push(e.message)
    }
    let page = await context.newPage()
    page.on('pageerror', recordPageError)
    let cdp = await context.newCDPSession(page)
    await cdp.send('Network.enable')
    tracker = createNetworkTracker(cdp, baseOrigin, onAuthRequest)

    let wallTimeMs = 0
    let navTiming = { domContentLoadedMs: 0, loadEventMs: 0 }

    if (journey.kind === 'cold') {
      const t0 = performance.now()
      await page.goto(journey.path, { waitUntil: 'load', timeout: opts.timeoutMs })
      await waitForPageReady(page, journey, opts.timeoutMs)
      await tracker.waitForSameOriginIdle(opts.quietMs, opts.timeoutMs)
      wallTimeMs = round2(performance.now() - t0)
      navTiming = await readNavTiming(page)
    } else if (journey.kind === 'warm-reload') {
      await page.goto(journey.path, { waitUntil: 'load', timeout: opts.timeoutMs })
      await waitForPageReady(page, journey, opts.timeoutMs)
      await tracker.waitForSameOriginIdle(opts.quietMs, opts.timeoutMs)

      tracker.reset()
      const t0 = performance.now()
      await page.reload({ waitUntil: 'load', timeout: opts.timeoutMs })
      await waitForPageReady(page, journey, opts.timeoutMs)
      await tracker.waitForSameOriginIdle(opts.quietMs, opts.timeoutMs)
      wallTimeMs = round2(performance.now() - t0)
      navTiming = await readNavTiming(page)
    } else if (journey.kind === 'warm-new-tab') {
      await page.goto(journey.path, { waitUntil: 'load', timeout: opts.timeoutMs })
      await waitForPageReady(page, journey, opts.timeoutMs)
      await tracker.waitForSameOriginIdle(opts.quietMs, opts.timeoutMs)
      await page.close()

      page = await context.newPage()
      page.on('pageerror', recordPageError)
      cdp = await context.newCDPSession(page)
      await cdp.send('Network.enable')
      tracker = createNetworkTracker(cdp, baseOrigin, onAuthRequest)

      const t0 = performance.now()
      await page.goto(journey.path, { waitUntil: 'load', timeout: opts.timeoutMs })
      await waitForPageReady(page, journey, opts.timeoutMs)
      await tracker.waitForSameOriginIdle(opts.quietMs, opts.timeoutMs)
      wallTimeMs = round2(performance.now() - t0)
      navTiming = await readNavTiming(page)
    } else if (journey.kind === 'spa-flow') {
      await page.goto(journey.path, { waitUntil: 'load', timeout: opts.timeoutMs })
      await waitForPageReady(page, journey, opts.timeoutMs)
      await tracker.waitForSameOriginIdle(opts.quietMs, opts.timeoutMs)

      tracker.reset()
      const t0 = performance.now()
      for (const step of journey.steps) {
        const link = page.locator(`a[href="${step.path}"]`).first()
        await link.waitFor({ state: 'visible', timeout: opts.timeoutMs })
        await link.click()
        await waitForPageReady(page, { expectPath: step.path, expectH1: step.expectH1 }, opts.timeoutMs)
        await tracker.waitForSameOriginIdle(opts.quietMs, opts.timeoutMs)
      }
      wallTimeMs = round2(performance.now() - t0)
    }

    const summary = tracker.summarize()
    if (pageErrors.length > 0 || summary.httpErrors.length > 0) {
      throw new Error(
        `Journey ${journey.id} had errors: ${[...pageErrors.map((e) => `pageerror:${e}`), ...summary.httpErrors].join('; ')}`
      )
    }

    return {
      wallTimeMs,
      domContentLoadedMs: navTiming.domContentLoadedMs,
      loadEventMs: navTiming.loadEventMs,
      sameOrigin: summary.sameOrigin,
      thirdParty: summary.thirdParty,
      allOrigins: summary.allOrigins,
      topApis: summary.topApis,
      topAssets: summary.topAssets,
    }
  } catch (err) {
    const summary = tracker?.summarize?.()
    const extra = summary?.httpErrors?.length ? ` (httpErrors: ${summary.httpErrors.join('; ')})` : ''
    throw new Error(`${journey.id}: ${err.message}${extra}`)
  } finally {
    await context.close()
  }
}

function medianBucket(buckets) {
  const keys = [
    'requests',
    'networkRequests',
    'cacheHits',
    'notModifiedCount',
    'rawPayloadBytes',
    'encodedWireBytes',
    'encodedBodyBytes',
    'requestWireBytes',
    'totalWireBytes',
    'cachedDecodedBytes',
  ]
  const out = {}
  for (const k of keys) {
    out[k] = Math.round(median(buckets.map((b) => b[k] ?? 0)))
  }
  return out
}

function aggregateJourneyRuns(journey, runs) {
  const medWall = round2(median(runs.map((r) => r.wallTimeMs)))
  let rep = runs[0]
  let bestDist = Infinity
  for (const r of runs) {
    const d = Math.abs(r.wallTimeMs - medWall)
    if (d < bestDist) {
      bestDist = d
      rep = r
    }
  }
  return {
    id: journey.id,
    group: journey.group,
    role: journey.role,
    kind: journey.kind,
    path: journey.path,
    median: {
      wallTimeMs: medWall,
      domContentLoadedMs: round2(median(runs.map((r) => r.domContentLoadedMs))),
      loadEventMs: round2(median(runs.map((r) => r.loadEventMs))),
      sameOrigin: {
        total: medianBucket(runs.map((r) => r.sameOrigin.total)),
        asset: medianBucket(runs.map((r) => r.sameOrigin.asset)),
        api: {
          ...medianBucket(runs.map((r) => r.sameOrigin.api)),
          apiP50LatencyMs: round2(median(runs.map((r) => r.sameOrigin.api.apiP50LatencyMs))),
          apiTotalLatencyMs: round2(median(runs.map((r) => r.sameOrigin.api.apiTotalLatencyMs))),
        },
      },
      thirdParty: medianBucket(runs.map((r) => r.thirdParty)),
      allOrigins: medianBucket(runs.map((r) => r.allOrigins)),
    },
    topApis: rep.topApis,
    topAssets: rep.topAssets,
    runs: runs.map((r) => ({
      wallTimeMs: r.wallTimeMs,
      domContentLoadedMs: r.domContentLoadedMs,
      loadEventMs: r.loadEventMs,
      sameOriginRawBytes: r.sameOrigin.total.rawPayloadBytes,
      sameOriginWireBytes: r.sameOrigin.total.encodedWireBytes,
      sameOriginReqWireBytes: r.sameOrigin.total.requestWireBytes,
      sameOriginRequests: r.sameOrigin.total.requests,
      thirdPartyWireBytes: r.thirdParty.encodedWireBytes,
    })),
  }
}

function sumBuckets(buckets) {
  const keys = [
    'requests',
    'networkRequests',
    'cacheHits',
    'notModifiedCount',
    'rawPayloadBytes',
    'encodedWireBytes',
    'encodedBodyBytes',
    'requestWireBytes',
    'totalWireBytes',
    'cachedDecodedBytes',
  ]
  const out = {}
  for (const k of keys) {
    out[k] = buckets.reduce((s, b) => s + (b[k] ?? 0), 0)
  }
  return out
}

function summarizeGroup(items) {
  const sameTotal = sumBuckets(items.map((j) => j.median.sameOrigin.total))
  const sameAsset = sumBuckets(items.map((j) => j.median.sameOrigin.asset))
  const sameApi = sumBuckets(items.map((j) => j.median.sameOrigin.api))
  const thirdParty = sumBuckets(items.map((j) => j.median.thirdParty))
  const allOrigins = sumBuckets(items.map((j) => j.median.allOrigins))
  const totalWallTimeMs = round2(items.reduce((s, j) => s + j.median.wallTimeMs, 0))
  const avgWallTimeMs = items.length ? round2(totalWallTimeMs / items.length) : 0
  const navItems = items.filter((j) => j.median.domContentLoadedMs > 0)
  const avgDomContentLoadedMs = navItems.length
    ? round2(navItems.reduce((s, j) => s + j.median.domContentLoadedMs, 0) / navItems.length)
    : 0
  const avgLoadEventMs = navItems.length
    ? round2(navItems.reduce((s, j) => s + j.median.loadEventMs, 0) / navItems.length)
    : 0
  const apiTotalLatencyMs = round2(
    items.reduce((s, j) => s + (j.median.sameOrigin.api.apiTotalLatencyMs ?? 0), 0)
  )
  const apiP50LatencyMs = round2(
    median(items.map((j) => j.median.sameOrigin.api.apiP50LatencyMs).filter((v) => v > 0))
  )

  return {
    journeyCount: items.length,
    sameOrigin: {
      total: sameTotal,
      asset: sameAsset,
      api: {
        ...sameApi,
        apiP50LatencyMs,
        apiTotalLatencyMs,
      },
    },
    thirdParty,
    allOrigins,
    timing: {
      totalWallTimeMs,
      avgWallTimeMs,
      avgDomContentLoadedMs,
      avgLoadEventMs,
    },
  }
}

function buildReport(journeys, opts) {
  const cold = journeys.filter((j) => j.group === 'cold')
  const warm = journeys.filter((j) => j.group === 'warm')
  const flow = journeys.filter((j) => j.group === 'flow')
  return {
    schemaVersion: 1,
    timestamp: new Date().toISOString(),
    git: gitMeta(),
    config: {
      baseUrl: opts.baseUrl,
      runs: opts.runs,
      warmup: opts.warmup,
      quietMs: opts.quietMs,
    },
    summary: {
      cold: summarizeGroup(cold),
      warm: summarizeGroup(warm),
      flow: summarizeGroup(flow),
      overall: summarizeGroup(journeys),
    },
    journeys,
  }
}

function fmtBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${bytes} B`
}

function fmtDelta(before, after, unit = 'bytes') {
  const diff = after - before
  const sign = diff > 0 ? '+' : diff < 0 ? '-' : ''
  const pct =
    before === 0
      ? after === 0
        ? '0.0%'
        : 'n/a'
      : `${diff > 0 ? '+' : ''}${(((after - before) / before) * 100).toFixed(1)}%`
  const mag =
    unit === 'bytes'
      ? fmtBytes(Math.abs(diff))
      : unit === 'ms'
        ? `${round2(Math.abs(diff))} ms`
        : `${Math.abs(diff)}`
  return `${sign}${mag} (${pct})`
}

function printMarkdownTable(headers, rows) {
  const widths = headers.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i]).length)))
  const line = (cols) => `| ${cols.map((c, i) => String(c).padEnd(widths[i])).join(' | ')} |`
  console.log(line(headers))
  console.log(`| ${widths.map((w) => '-'.repeat(w)).join(' | ')} |`)
  for (const r of rows) console.log(line(r))
}

function printReport(report) {
  console.log(
    `\n# FoodCo RentEase Wire-Byte Benchmark (${report.git.branch}@${report.git.sha}, runs=${report.config.runs})\n`
  )
  console.log('## Aggregate Summary (Same-Origin Asset vs API + Third-Party)\n')

  const aggRows = []
  for (const [label, g] of [
    ['Cold Load — Total (Same-Origin)', report.summary.cold.sameOrigin.total],
    ['  Cold Load — Assets', report.summary.cold.sameOrigin.asset],
    ['  Cold Load — API', report.summary.cold.sameOrigin.api],
    ['  Cold Load — Third-Party', report.summary.cold.thirdParty],
    ['Warm Reload — Total (Same-Origin)', report.summary.warm.sameOrigin.total],
    ['  Warm Reload — Assets', report.summary.warm.sameOrigin.asset],
    ['  Warm Reload — API', report.summary.warm.sameOrigin.api],
    ['  Warm Reload — Third-Party', report.summary.warm.thirdParty],
    ['Core API Flows — Total (Same-Origin)', report.summary.flow.sameOrigin.total],
    ['  Core API Flows — Assets', report.summary.flow.sameOrigin.asset],
    ['  Core API Flows — API', report.summary.flow.sameOrigin.api],
    ['  Core API Flows — Third-Party', report.summary.flow.thirdParty],
    ['ALL JOURNEYS — Same-Origin Total', report.summary.overall.sameOrigin.total],
    ['ALL JOURNEYS — All-Origins Total', report.summary.overall.allOrigins],
  ]) {
    aggRows.push([
      label,
      fmtBytes(g.rawPayloadBytes),
      fmtBytes(g.encodedWireBytes),
      fmtBytes(g.requestWireBytes),
      `${g.networkRequests}/${g.requests}`,
      `${g.cacheHits} / ${g.notModifiedCount}`,
    ])
  }
  printMarkdownTable(
    ['Category', 'Raw Payload', 'Encoded Wire', 'Req Wire', 'Net/Tot Reqs', 'Cache / 304'],
    aggRows
  )

  console.log('\n## Timing Summary\n')
  const timingRows = [
    ['Cold Load', report.summary.cold],
    ['Warm Reload', report.summary.warm],
    ['Core API Flows', report.summary.flow],
    ['Overall', report.summary.overall],
  ].map(([label, g]) => [
    label,
    g.journeyCount,
    `${g.timing.totalWallTimeMs} ms`,
    `${g.timing.avgWallTimeMs} ms`,
    g.timing.avgDomContentLoadedMs ? `${g.timing.avgDomContentLoadedMs} ms` : '-',
    `${g.sameOrigin.api.apiP50LatencyMs} ms`,
    `${g.sameOrigin.api.apiTotalLatencyMs} ms`,
  ])
  printMarkdownTable(
    ['Group', 'Journeys', 'Total Wall', 'Avg Wall', 'Avg DCL', 'API p50', 'API Total'],
    timingRows
  )

  console.log('\n## Per-Journey Breakdown (Median of Runs, Same-Origin)\n')
  const jRows = report.journeys.map((j) => {
    const m = j.median
    return [
      j.id,
      fmtBytes(m.sameOrigin.total.rawPayloadBytes),
      fmtBytes(m.sameOrigin.total.encodedWireBytes),
      fmtBytes(m.sameOrigin.asset.rawPayloadBytes),
      fmtBytes(m.sameOrigin.api.rawPayloadBytes),
      fmtBytes(m.sameOrigin.api.encodedWireBytes),
      fmtBytes(m.thirdParty.encodedWireBytes),
      `${m.sameOrigin.total.networkRequests}/${m.sameOrigin.total.requests}`,
      `${m.sameOrigin.api.networkRequests}`,
      `${m.wallTimeMs} ms`,
    ]
  })
  printMarkdownTable(
    [
      'Journey',
      'Raw Total',
      'Wire Total',
      'Asset Raw',
      'API Raw',
      'API Wire',
      '3P Wire',
      'Net/Tot',
      'API Reqs',
      'Wall Time',
    ],
    jRows
  )
}

function printComparison(baseline, current) {
  console.log(
    `\n## Before vs After Comparison (${baseline.git.branch}@${baseline.git.sha} -> ${current.git.branch}@${current.git.sha})\n`
  )
  const pairs = [
    ['Cold Load — Same-Origin Total', baseline.summary.cold.sameOrigin.total, current.summary.cold.sameOrigin.total],
    ['  Cold Load — Assets', baseline.summary.cold.sameOrigin.asset, current.summary.cold.sameOrigin.asset],
    ['  Cold Load — API', baseline.summary.cold.sameOrigin.api, current.summary.cold.sameOrigin.api],
    ['  Cold Load — Third-Party', baseline.summary.cold.thirdParty, current.summary.cold.thirdParty],
    ['Warm Reload — Same-Origin Total', baseline.summary.warm.sameOrigin.total, current.summary.warm.sameOrigin.total],
    ['  Warm Reload — Assets', baseline.summary.warm.sameOrigin.asset, current.summary.warm.sameOrigin.asset],
    ['  Warm Reload — API', baseline.summary.warm.sameOrigin.api, current.summary.warm.sameOrigin.api],
    ['Core API Flows — Same-Origin Total', baseline.summary.flow.sameOrigin.total, current.summary.flow.sameOrigin.total],
    ['  Core API Flows — Assets', baseline.summary.flow.sameOrigin.asset, current.summary.flow.sameOrigin.asset],
    ['  Core API Flows — API', baseline.summary.flow.sameOrigin.api, current.summary.flow.sameOrigin.api],
    ['ALL JOURNEYS — Same-Origin Total', baseline.summary.overall.sameOrigin.total, current.summary.overall.sameOrigin.total],
    ['ALL JOURNEYS — All-Origins Total', baseline.summary.overall.allOrigins, current.summary.overall.allOrigins],
  ]

  const rows = pairs.map(([label, b, c]) => [
    label,
    fmtBytes(b.rawPayloadBytes),
    fmtBytes(c.rawPayloadBytes),
    fmtDelta(b.rawPayloadBytes, c.rawPayloadBytes, 'bytes'),
    fmtBytes(b.encodedWireBytes),
    fmtBytes(c.encodedWireBytes),
    fmtDelta(b.encodedWireBytes, c.encodedWireBytes, 'bytes'),
    `${b.networkRequests} -> ${c.networkRequests}`,
  ])
  printMarkdownTable(
    ['Category', 'Raw Before', 'Raw After', 'Raw Delta', 'Wire Before', 'Wire After', 'Wire Delta', 'Net Reqs'],
    rows
  )

  console.log('\n### Per-Journey Delta (Same-Origin)\n')
  const baseMap = new Map(baseline.journeys.map((j) => [j.id, j]))
  const jRows = current.journeys
    .filter((j) => baseMap.has(j.id))
    .map((j) => {
      const b = baseMap.get(j.id).median
      const c = j.median
      return [
        j.id,
        fmtDelta(b.sameOrigin.total.rawPayloadBytes, c.sameOrigin.total.rawPayloadBytes, 'bytes'),
        fmtDelta(b.sameOrigin.total.encodedWireBytes, c.sameOrigin.total.encodedWireBytes, 'bytes'),
        fmtDelta(b.sameOrigin.api.rawPayloadBytes, c.sameOrigin.api.rawPayloadBytes, 'bytes'),
        fmtDelta(b.wallTimeMs, c.wallTimeMs, 'ms'),
      ]
    })
  printMarkdownTable(['Journey', 'Raw Delta', 'Wire Delta', 'API Raw Delta', 'Wall Time Delta'], jRows)
}

function manageVerifyServer(opts) {
  const runDir = process.env.FOODCO_VERIFY_RUN ?? `/tmp/foodco-bench-${process.pid}`
  const customEvidence = Boolean(process.env.FOODCO_VERIFY_EVIDENCE)
  const evidenceDir = process.env.FOODCO_VERIFY_EVIDENCE ?? `${runDir}-evidence`
  const pgPort = process.env.FOODCO_PG_PORT ?? '55452'
  const appPort = process.env.FOODCO_APP_PORT ?? '3120'
  if (!opts.noBuild) {
    const buildEnv = { ...process.env }
    delete buildEnv.NODE_ENV
    execFileSync('pnpm', ['-C', join(ROOT, 'fc-front'), 'build'], {
      cwd: ROOT,
      env: buildEnv,
      stdio: 'inherit',
    })
    execFileSync('pnpm', ['-C', join(ROOT, 'fc-back'), 'build'], {
      cwd: ROOT,
      env: buildEnv,
      stdio: 'inherit',
    })
  }
  const env = {
    ...process.env,
    FOODCO_VERIFY_RUN: runDir,
    FOODCO_VERIFY_EVIDENCE: evidenceDir,
    FOODCO_PG_PORT: pgPort,
    FOODCO_APP_PORT: appPort,
  }
  execFileSync(join(VERIFY_SCRIPTS, 'launch.sh'), ['--no-build'], { cwd: ROOT, env, stdio: 'inherit' })
  let tornDown = false
  const teardown = () => {
    if (tornDown) return
    tornDown = true
    try {
      execFileSync(join(VERIFY_SCRIPTS, 'teardown.sh'), [], { cwd: ROOT, env, stdio: 'inherit' })
    } catch {}
    if (!customEvidence) {
      try {
        rmSync(evidenceDir, { recursive: true, force: true })
      } catch {}
    }
  }
  return { baseUrl: `http://localhost:${appPort}`, teardown }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    printUsage()
    process.exit(0)
  }

  if (opts.inputPath) {
    const current = JSON.parse(readFileSync(opts.inputPath, 'utf8'))
    printReport(current)
    if (opts.comparePath) {
      const baseline = JSON.parse(readFileSync(opts.comparePath, 'utf8'))
      printComparison(baseline, current)
    }
    return
  }

  let serverHandle = null
  const onSignal = () => {
    serverHandle?.teardown()
    process.exit(130)
  }
  if (opts.launch) {
    process.on('SIGINT', onSignal)
    process.on('SIGTERM', onSignal)
    serverHandle = manageVerifyServer(opts)
    opts.baseUrl = serverHandle.baseUrl
  }

  try {
    const health = await fetch(`${opts.baseUrl}/api`)
    if (!health.ok) {
      throw new Error(`Target ${opts.baseUrl}/api returned HTTP ${health.status}`)
    }

    const authBuckets = new Map()
    const onAuthRequest = (pathname, ts) => {
      const prev = authBuckets.get(pathname)
      if (!prev || ts - prev.lastRequest >= 61_000) {
        authBuckets.set(pathname, { count: 1, lastRequest: ts })
      } else {
        prev.count += 1
        prev.lastRequest = ts
      }
    }
    const paceAuthRateLimit = async (maxBeforeReset = 72) => {
      const windowMs = 61_500
      const now = Date.now()
      let maxWait = 0
      let triggerPath = ''
      let triggerCount = 0
      for (const [pathname, b] of authBuckets.entries()) {
        if (now - b.lastRequest >= windowMs) {
          authBuckets.delete(pathname)
          continue
        }
        if (b.count >= maxBeforeReset) {
          const wait = b.lastRequest + windowMs - now
          if (wait > maxWait) {
            maxWait = wait
            triggerPath = pathname
            triggerCount = b.count
          }
        }
      }
      if (maxWait > 0) {
        process.stderr.write(
          `[bench] waiting ${(maxWait / 1000).toFixed(1)}s for 60s auth rate-limit reset on ${triggerPath} (${triggerCount}/100)\n`
        )
        await new Promise((r) => setTimeout(r, maxWait))
        authBuckets.clear()
      }
    }

    const states = {
      admin: await loginRole(opts.baseUrl, 'admin'),
      rental: await loginRole(opts.baseUrl, 'rental'),
      user: await loginRole(opts.baseUrl, 'user'),
    }

    const { chromium } = loadPlaywright()
    const browser = await chromium.launch()
    try {
      for (let w = 0; w < opts.warmup; w++) {
        await paceAuthRateLimit()
        await runSingleJourney(browser, JOURNEYS[1], states, opts, onAuthRequest)
      }

      const runsByJourney = new Map(JOURNEYS.map((j) => [j.id, []]))
      for (let r = 0; r < opts.runs; r++) {
        process.stderr.write(`[bench] pass ${r + 1}/${opts.runs}\n`)
        for (const journey of JOURNEYS) {
          await paceAuthRateLimit()
          const result = await runSingleJourney(browser, journey, states, opts, onAuthRequest)
          runsByJourney.get(journey.id).push(result)
        }
      }

      const results = JOURNEYS.map((journey) =>
        aggregateJourneyRuns(journey, runsByJourney.get(journey.id))
      )

      const report = buildReport(results, opts)
      printReport(report)

      if (opts.jsonPath) {
        const abs = resolve(opts.jsonPath)
        mkdirSync(dirname(abs), { recursive: true })
        writeFileSync(abs, JSON.stringify(report, null, 2) + '\n')
        console.log(`\nSaved JSON report: ${abs}`)
      }

      if (opts.comparePath) {
        if (!existsSync(opts.comparePath)) {
          throw new Error(`Baseline file not found: ${opts.comparePath}`)
        }
        const baseline = JSON.parse(readFileSync(opts.comparePath, 'utf8'))
        printComparison(baseline, report)
      }
    } finally {
      await browser.close()
    }
  } finally {
    serverHandle?.teardown()
  }
}

await main()
