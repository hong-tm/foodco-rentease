import path from 'node:path'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { prettyJSON } from 'hono/pretty-json'
import { serve } from '@hono/node-server'
import type { TurnstileServerValidationResponse } from '@marsidev/react-turnstile'
import Sequelize from '@sequelize/core'
import { PostgresDialect } from '@sequelize/postgres'
import { pinoLogger } from 'hono-pino'
import { rateLimiter } from 'hono-rate-limiter'
import { pino } from 'pino'
import pretty from 'pino-pretty'

import { pgConfig } from './db/pgConfig.js'
import { ensureIndexes } from './db/pgPool.js'
import {
  Feedback,
  Notification,
  Payment,
  Stall,
  StallTier,
  Utilities,
  account,
  session,
  user,
  verification,
} from './db/userModel.js'
import env, { allowedOrigins } from './env.js'
import { initSentry } from './instrument.js'
import { auth, type AuthType } from './lib/auth.js'
import { renderSpaHtml } from './lib/bootstrap.js'
import { fastCompress } from './lib/compression.js'
import { scheduleReconciliation } from './lib/reconcile.js'
import {
  clearSessionCache,
  getCachedSession,
  resolveSession,
  setCachedSession,
} from './lib/sessionCache.js'
import { StaticAssetStore, serveCachedAsset } from './lib/staticAssets.js'
import { feedbacksRoute } from './routes/feedbacksRoute.js'
import { notificationsRoutes } from './routes/notificationsRoutes.js'
import { paymentRoutes } from './routes/paymentRoutes.js'
import { stallsRoute } from './routes/stallsRoute.js'
import { usersRoute } from './routes/usersRoute.js'

const app = new Hono<AuthType>()
const staticAssets = new StaticAssetStore(path.resolve('./webpage'))

if (env.NODE_ENV === 'production') {
  initSentry()
}

app.use('*', async (c, next) => {
  if (c.req.method === 'GET' || c.req.method === 'HEAD') {
    const pathname = c.req.path
    if (pathname.startsWith('/.vite/')) {
      return c.notFound()
    }
    if (pathname.startsWith('/assets/')) {
      const asset = staticAssets.get(pathname)
      return asset ? serveCachedAsset(asset, c.req.raw.headers) : c.notFound()
    }
    if (pathname !== '/' && pathname !== '/index.html') {
      const asset = staticAssets.get(pathname)
      if (asset) {
        return serveCachedAsset(asset, c.req.raw.headers)
      }
    }
  }
  return next()
})

const corsMiddleware = cors({
  origin: (origin) => {
    if (allowedOrigins.includes(origin)) {
      return origin
    }
    return allowedOrigins[0]
  },
  allowHeaders: ['Content-Type', 'Authorization'],
  allowMethods: ['POST', 'GET', 'OPTIONS', 'DELETE'],
  exposeHeaders: ['Content-Length'],
  maxAge: 600,
  credentials: true,
})

const apiLogger = pinoLogger({
  pino: pino(
    {
      level: env.LOG_LEVEL,
    },
    env.NODE_ENV === 'production'
      ? undefined
      : pretty({ translateTime: 'SYS:dd-mm-yyyy HH:MM:ss' }),
  ),
  http: {
    reqId: () => crypto.randomUUID(),
  },
})

const PUBLIC_API_PATHS = new Set([
  '/api',
  '/api/payments/webhook',
  '/api/stalls/numbers',
  '/api/stalls/tierPrices',
])

const sessionMiddleware = async (c: any, next: () => Promise<void>) => {
  const pathname = c.req.path
  if (pathname.startsWith('/api/auth/') || PUBLIC_API_PATHS.has(pathname)) {
    c.set('user', null)
    c.set('session', null)
    return next()
  }

  const current = await resolveSession(c.req.raw.headers)
  if (!current) {
    c.set('user', null)
    c.set('session', null)
    return next()
  }

  c.set('user', current.user)
  c.set('session', current.session)
  return next()
}

app.use('/api/*', fastCompress())
app.use('/api/*', corsMiddleware)
app.use('/api/*', prettyJSON())
app.use('/api/*', sessionMiddleware)
app.use('/session', corsMiddleware)
app.use('/session', sessionMiddleware)

app.get('/api', (c) => {
  return c.text('API is running!')
})

app.get('/session', async (c) => {
  const currentSession = c.get('session')
  const currentUser = c.get('user')

  if (!currentUser) return c.body(null, 401)

  return c.json({
    session: currentSession,
    user: currentUser,
  })
})

app.post('/api/auth/verify', async (c) => {
  try {
    const { token } = await c.req.json()

    if (!token) {
      return c.json({ success: false, error: 'Token is required' }, 400)
    }

    const response = await fetch(env.TURNSTILE_VERIFY_URL, {
      method: 'POST',
      body: `secret=${encodeURIComponent(env.TURNSTILE_SECRET_KEY)}&response=${encodeURIComponent(
        token,
      )}`,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    })

    const data = (await response.json()) as TurnstileServerValidationResponse

    if (!data.success) {
      return c.json(
        {
          success: false,
          message: 'Verification failed.',
        },
        400,
      )
    }

    return c.json(
      {
        success: true,
        message: 'Verification successful!',
        data,
      },
      200,
    )
  } catch (error) {
    console.error('Verification error:', error)
    return c.json({ success: false, error: 'Internal server error' }, 500)
  }
})

app.get('/api/auth/get-session', async (c) => {
  const cached = getCachedSession(c.req.raw.headers)
  if (cached !== undefined) {
    c.header('Cache-Control', 'no-store')
    return c.json(cached, 200)
  }
  const res = await auth.handler(c.req.raw)
  if (res.status === 200) {
    const cloned = res.clone()
    const body = await cloned.json().catch(() => null)
    if (body?.user && body?.session) {
      setCachedSession(c.req.raw.headers, body)
    }
  }
  return res
})

app.on(['POST', 'GET'], '/api/auth/*', async (c) => {
  const res = await auth.handler(c.req.raw)
  if (c.req.method !== 'GET') {
    clearSessionCache()
  }
  return res
})

app.use('/api/*', apiLogger)

app.use(
  '/api/*',
  rateLimiter<AuthType>({
    windowMs: 3 * 60 * 1000,
    limit: 300,
    skip: (c) => c.req.path === '/api/payments/webhook',
    standardHeaders: 'draft-7',
    message: { message: 'Too many requests, please try again later.' },
    keyGenerator: (c) => {
      const currentUser = c.get('user')

      if (!currentUser) {
        return (
          c.req.header('cf-connecting-ip') ??
          c.req.header('x-forwarded-for')?.split(',')[0] ??
          'anonymous'
        )
      }

      return currentUser.id
    },
  }),
)

export const apiRoutes = app
  .basePath('/api')
  .route('/feedbacks', feedbacksRoute)
  .route('/users', usersRoute)
  .route('/stalls', stallsRoute)
  .route('/notifications', notificationsRoutes)
  .route('/payments', paymentRoutes)

app.get('*', (c) => {
  return renderSpaHtml(c.req.path, c.req.raw.headers, staticAssets)
})

const sequelize = new Sequelize({
  dialect: PostgresDialect,
  ...pgConfig,
  pool: {
    max: 10,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
  clientMinMessages: 'notice',
  logging: false,
  models: [
    user,
    account,
    session,
    verification,
    Stall,
    Feedback,
    Payment,
    Utilities,
    Notification,
    StallTier,
  ],
})

try {
  await sequelize.authenticate()
  await ensureIndexes()
  console.log('Connection has been established successfully.')
} catch (error) {
  console.error('Unable to connect to the database:', error)
  process.exit(1)
}

serve(
  {
    fetch: app.fetch,
    port: env.PORT,
  },
  (info) => {
    console.log(`Server is running on http://localhost:${info.port}`)
  },
)

if (env.NODE_ENV === 'production' || env.STRIPE_API_URL) {
  scheduleReconciliation()
} else {
  console.log('Payment reconciliation is off outside production')
}

export type ApiRoutes = typeof apiRoutes
