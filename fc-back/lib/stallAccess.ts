import type { Stall } from '../db/userModel.js'
import { auth } from './auth.js'
import type { SessionUser } from './verifyuser.js'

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

export async function stallsVisibleTo(
  user: SessionUser,
  stalls: Stall[],
  canReadOwners?: boolean,
) {
  if (canReadOwners ?? (await canReadStallOwners(user))) {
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
