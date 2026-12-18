import { auth, type Session } from './auth.js'

const SESSION_CACHE_TTL_MS = 30_000
const SESSION_CACHE_MAX = 500

type CachedEntry = {
  value: Session | null
  expiresAt: number
}

const sessionCache = new Map<string, CachedEntry>()

function extractAuthCookies(cookieHeader: string | null): string {
  if (!cookieHeader || !cookieHeader.includes('better-auth.')) return ''
  return cookieHeader
    .split(';')
    .map((part) => part.trim())
    .filter(
      (part) =>
        part.startsWith('better-auth.') ||
        part.startsWith('__Secure-better-auth.'),
    )
    .sort()
    .join(';')
}

function cacheKeyFromHeaders(headers: Headers): string | null {
  const authCookies = extractAuthCookies(headers.get('cookie'))
  const authorization = headers.get('authorization') ?? ''
  if (!authCookies && !authorization) return null
  return `${authCookies}|${authorization}`
}

export function getCachedSession(headers: Headers): Session | null | undefined {
  const key = cacheKeyFromHeaders(headers)
  if (!key) return undefined

  const cached = sessionCache.get(key)
  if (!cached) return undefined
  if (cached.expiresAt > Date.now()) return cached.value
  sessionCache.delete(key)
  return undefined
}

export function setCachedSession(headers: Headers, session: Session | null) {
  const key = cacheKeyFromHeaders(headers)
  if (!key || !session) return
  const now = Date.now()
  const sessionExpMs = session.session?.expiresAt
    ? new Date(session.session.expiresAt).getTime()
    : now + SESSION_CACHE_TTL_MS
  const expiresAt = Math.min(now + SESSION_CACHE_TTL_MS, sessionExpMs)
  if (expiresAt <= now) return
  if (sessionCache.size >= SESSION_CACHE_MAX) {
    const oldest = sessionCache.keys().next().value
    if (oldest !== undefined) sessionCache.delete(oldest)
  }
  sessionCache.set(key, { value: session, expiresAt })
}

export async function resolveSession(
  headers: Headers,
): Promise<Session | null> {
  const key = cacheKeyFromHeaders(headers)
  if (!key) return null

  const cached = getCachedSession(headers)
  if (cached !== undefined) return cached

  const session = await auth.api.getSession({ headers })
  if (session) {
    setCachedSession(headers, session)
  }
  return session ?? null
}

export function clearSessionCache() {
  sessionCache.clear()
}

export function invalidateUserSessions(userId: string) {
  for (const [key, entry] of sessionCache) {
    if (entry.value?.user?.id === userId) {
      sessionCache.delete(key)
    }
  }
}
