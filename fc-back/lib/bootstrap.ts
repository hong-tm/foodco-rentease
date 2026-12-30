import { brotliCompressSync, constants, gzipSync } from 'node:zlib'

import {
  queryAdminUsersList,
  queryFeedbacks,
  queryNotificationsAdmin,
  queryNotificationsByUser,
  queryPayments,
  queryRentalUsers,
  queryStallsByOwner,
  queryStallsForViewer,
} from './queries.js'
import { resolveSession } from './sessionCache.js'
import { serveCachedAsset, type StaticAssetStore } from './staticAssets.js'

const ROUTE_MANIFEST_KEY: Record<string, string> = {
  '/': 'src/routes/index.tsx?tsr-split=component',
  '/signup': 'src/routes/signup.tsx?tsr-split=component',
  '/forget-password': 'src/routes/forget-password.tsx?tsr-split=component',
  '/reset-password': 'src/routes/reset-password.tsx?tsr-split=component',
  '/email-verified': 'src/routes/email-verified.tsx?tsr-split=component',
  '/dashboard/admin-dashboard':
    'src/routes/dashboard/admin-dashboard.tsx?tsr-split=component',
  '/dashboard/stall-availability':
    'src/routes/dashboard/stall-availability.tsx?tsr-split=component',
  '/dashboard/tenant-information':
    'src/routes/dashboard/tenant-information.tsx?tsr-split=component',
  '/dashboard/feedback':
    'src/routes/dashboard/feedback.tsx?tsr-split=component',
  '/dashboard/rental-dashboard':
    'src/routes/dashboard/rental-dashboard.tsx?tsr-split=component',
  '/dashboard/admin-appointment':
    'src/routes/dashboard/admin-appointment.tsx?tsr-split=component',
  '/dashboard/stall-payment':
    'src/routes/dashboard/stall-payment.tsx?tsr-split=component',
  '/dashboard/admin-report':
    'src/routes/dashboard/admin-report.tsx?tsr-split=component',
  '/dashboard/admin': 'src/routes/dashboard/admin.tsx?tsr-split=component',
  '/dashboard/stall-utilities':
    'src/routes/dashboard/stall-utilities.tsx?tsr-split=component',
  '/dashboard/rental-report':
    'src/routes/dashboard/rental-report.tsx?tsr-split=component',
  '/dashboard/user-appointment':
    'src/routes/dashboard/user-appointment.tsx?tsr-split=component',
  '/dashboard/user-report':
    'src/routes/dashboard/user-report.tsx?tsr-split=component',
  '/dashboard/account': 'src/routes/dashboard/account.tsx?tsr-split=component',
  '/dashboard/change-password':
    'src/routes/dashboard/change-password.tsx?tsr-split=component',
  '/dashboard/send-feedback':
    'src/routes/dashboard/send-feedback.tsx?tsr-split=component',
  '/dashboard/payment-success':
    'src/routes/dashboard/payment-success.tsx?tsr-split=component',
}

const DASHBOARD_LAYOUT_KEY =
  'src/routes/dashboard/route.tsx?tsr-split=component'

const publicHtmlCache = new Map<
  string,
  { raw: Buffer; br: Buffer; gz: Buffer }
>()

function escapeJsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

function preloadTags(hrefs: string[]): string {
  return hrefs
    .map((href) => `<link rel="modulepreload" href="${href}" />`)
    .join('')
}

function buildEncodedHtmlResponse(
  html: string,
  reqHeaders: Headers,
  cacheControl: string,
  vary: string,
): Response {
  const raw = Buffer.from(html, 'utf8')
  const acceptEncoding = reqHeaders.get('accept-encoding') ?? ''
  let body: Buffer = raw
  let encoding: string | null = null

  if (acceptEncoding.includes('br')) {
    body = brotliCompressSync(raw, {
      params: { [constants.BROTLI_PARAM_QUALITY]: 4 },
    })
    encoding = 'br'
  } else if (acceptEncoding.includes('gzip')) {
    body = gzipSync(raw, { level: 4 })
    encoding = 'gzip'
  }

  const headers: Record<string, string> = {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': cacheControl,
    Vary: vary,
    'Content-Length': String(body.byteLength),
  }
  if (encoding) {
    headers['Content-Encoding'] = encoding
  }
  return new Response(new Uint8Array(body), { status: 200, headers })
}

function servePublicRouteHtml(
  pathname: string,
  reqHeaders: Headers,
  assets: StaticAssetStore,
): Response {
  const routeKey = ROUTE_MANIFEST_KEY[pathname]
  if (!routeKey) {
    const fallback = assets.getIndexHtmlAsset()
    return fallback
      ? serveCachedAsset(fallback, reqHeaders)
      : new Response('Not found', { status: 404 })
  }

  let entry = publicHtmlCache.get(pathname)
  if (!entry) {
    const preloads = assets.getModulePreloads([routeKey])
    const html = assets
      .getIndexHtmlText()
      .replace('</head>', `${preloadTags(preloads)}</head>`)
    const raw = Buffer.from(html, 'utf8')
    entry = {
      raw,
      br: brotliCompressSync(raw, {
        params: { [constants.BROTLI_PARAM_QUALITY]: 6 },
      }),
      gz: gzipSync(raw, { level: 6 }),
    }
    publicHtmlCache.set(pathname, entry)
  }

  const acceptEncoding = reqHeaders.get('accept-encoding') ?? ''
  let body = entry.raw
  let encoding: string | null = null
  if (acceptEncoding.includes('br')) {
    body = entry.br
    encoding = 'br'
  } else if (acceptEncoding.includes('gzip')) {
    body = entry.gz
    encoding = 'gzip'
  }

  const headers: Record<string, string> = {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-cache',
    Vary: 'Accept-Encoding',
    'Content-Length': String(body.byteLength),
  }
  if (encoding) headers['Content-Encoding'] = encoding
  return new Response(new Uint8Array(body), { status: 200, headers })
}

export async function renderSpaHtml(
  pathname: string,
  reqHeaders: Headers,
  assets: StaticAssetStore,
): Promise<Response> {
  const fallback = assets.getIndexHtmlAsset()
  if (!fallback) {
    return new Response('Not found', { status: 404 })
  }

  if (!pathname.startsWith('/dashboard')) {
    return servePublicRouteHtml(pathname, reqHeaders, assets)
  }

  const session = await resolveSession(reqHeaders).catch(() => null)
  if (!session?.user) {
    return serveCachedAsset(fallback, reqHeaders)
  }

  const viewer = session.user
  const isAdmin = viewer.role === 'admin'
  const queries: Array<{ key: unknown[]; data: unknown }> = [
    { key: ['user-session'], data: session },
  ]

  const tasks: Array<Promise<void>> = []
  const addQuery = (key: unknown[], promise: Promise<unknown>) => {
    tasks.push(
      promise
        .then((data) => {
          queries.push({ key, data })
        })
        .catch(() => {}),
    )
  }

  if (isAdmin) {
    addQuery(['notification', 'get-notification'], queryNotificationsAdmin())
  }

  if (pathname === '/dashboard/admin-dashboard' && isAdmin) {
    addQuery(
      ['stall', 'get-stall'],
      queryStallsForViewer(viewer).then((stall) => ({ stall })),
    )
    addQuery(['payment', 'get-record'], queryPayments())
    addQuery(['feedback', 'get-feedback'], queryFeedbacks())
    addQuery(
      ['user', 'get-user'],
      queryAdminUsersList().then((users) => ({ users })),
    )
  } else if (pathname === '/dashboard/stall-availability') {
    addQuery(
      ['stall', 'get-stall'],
      queryStallsForViewer(viewer).then((stall) => ({ stall })),
    )
  } else if (pathname === '/dashboard/tenant-information' && isAdmin) {
    addQuery(
      ['user', 'get-rental'],
      queryRentalUsers().then((user) => ({ user })),
    )
  } else if (pathname === '/dashboard/feedback' && isAdmin) {
    addQuery(['feedback', 'get-feedback'], queryFeedbacks())
  } else if (pathname === '/dashboard/admin-appointment' && isAdmin) {
    addQuery(
      ['user', 'get-user'],
      queryAdminUsersList().then((users) => ({ users })),
    )
  } else if (pathname === '/dashboard/stall-payment' && isAdmin) {
    addQuery(['payment', 'get-record'], queryPayments())
    addQuery(
      ['stall', 'get-stall'],
      queryStallsForViewer(viewer).then((stall) => ({ stall })),
    )
  } else if (pathname === '/dashboard/admin-report' && isAdmin) {
    addQuery(['payment', 'get-record'], queryPayments())
  } else if (pathname === '/dashboard/admin' && isAdmin) {
    addQuery(
      ['user', 'get-user'],
      queryAdminUsersList().then((users) => ({ users })),
    )
  } else if (
    pathname === '/dashboard/rental-dashboard' ||
    pathname === '/dashboard/stall-utilities'
  ) {
    addQuery(['stall', viewer.id], queryStallsByOwner(viewer.id))
    addQuery(['payment', 'get-record'], queryPayments(viewer.id))
  } else if (
    pathname === '/dashboard/rental-report' ||
    pathname === '/dashboard/user-report'
  ) {
    addQuery(['payment', 'get-record'], queryPayments(viewer.id))
  } else if (pathname === '/dashboard/user-appointment') {
    addQuery(
      ['get-user-notifications', viewer.id],
      queryNotificationsByUser(viewer.id),
    )
    addQuery(['payment', 'get-record'], queryPayments(viewer.id))
  }

  await Promise.all(tasks)

  const routeKeys = [DASHBOARD_LAYOUT_KEY]
  const pageKey = ROUTE_MANIFEST_KEY[pathname]
  if (pageKey) routeKeys.push(pageKey)
  const preloads = assets.getModulePreloads(routeKeys)

  const bootstrapScript = `<script>window.__FOODCO_BOOTSTRAP__=${escapeJsonForScript({ queries })};</script>`
  const html = assets
    .getIndexHtmlText()
    .replace('</head>', `${preloadTags(preloads)}${bootstrapScript}</head>`)

  return buildEncodedHtmlResponse(
    html,
    reqHeaders,
    'private, no-store',
    'Accept-Encoding, Cookie',
  )
}
