import { createMiddleware } from 'hono/factory'

import type { AuthType } from './auth.js'

export type SessionUser = NonNullable<AuthType['Variables']['user']>

export function requireSession() {
  return createMiddleware<{
    Variables: { user: SessionUser }
  }>(async (c, next) => {
    if (!c.get('user')) {
      return c.json({ message: 'Sign in first.' }, 401)
    }
    await next()
  })
}

export function adminVerify() {
  return createMiddleware(async (c, next) => {
    const user = c.get('user')

    if (!user) {
      console.error('AdminVerify - No user found in context.')
      return c.json({ error: 'User not authenticated!' }, 401)
    }

    if (user.role !== 'admin') {
      console.error(
        `AdminVerify - User ${user.id} is not an admin (role: ${user.role})`,
      )
      return c.json({ error: 'You are not an Admin!' }, 403)
    }

    console.log(
      'AdminVerify - Admin verification successful for user:',
      user.id,
    )
    await next()
  })
}
