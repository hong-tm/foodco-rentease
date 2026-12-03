import { createMiddleware } from 'hono/factory'

import type { Stall } from '../db/userModel.js'
import { auth, type AuthType } from './auth.js'

type SessionUser = NonNullable<AuthType['Variables']['user']>

export async function canReadStallOwners(user: SessionUser) {
  const { success } = await auth.api.userHasPermission({
    body: {
      userId: user.id,
      role: user.role as 'admin' | 'user' | 'rental',
      permissions: { stall: ['readOwner'] },
    },
  })
  return success
}

export function requireSession() {
  return createMiddleware<{
    Variables: { user: SessionUser }
  }>(async (c, next) => {
    if (!c.get('user')) {
      return c.json({ message: 'Sign in to view stalls.' }, 401)
    }
    await next()
  })
}

export async function stallsVisibleTo(user: SessionUser, stalls: Stall[]) {
  if (await canReadStallOwners(user)) {
    return stalls
  }
  for (const stall of stalls) {
    if (stall.stallOwner !== user.id) {
      Reflect.deleteProperty(stall.dataValues, 'stallOwner')
      Reflect.deleteProperty(stall.dataValues, 'stallOwnerId')
    }
  }
  return stalls
}
