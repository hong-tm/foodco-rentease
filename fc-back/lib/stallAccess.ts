import type { Stall } from '../db/userModel.js'
import { admin, rental, user as userRole } from './permissions.js'
import type { SessionUser } from './verifyuser.js'

const roles = { admin, rental, user: userRole } as const

export function canReadStallOwnersSync(viewer: SessionUser): boolean {
  const roleKey = (viewer.role ?? 'user') as keyof typeof roles
  const roleDef = roles[roleKey]
  if (!roleDef) return false
  return roleDef.authorize({ stall: ['readOwner'] }).success
}

export async function canReadStallOwners(viewer: SessionUser) {
  return canReadStallOwnersSync(viewer)
}

export async function stallsVisibleTo(viewer: SessionUser, stalls: Stall[]) {
  if (canReadStallOwnersSync(viewer)) {
    return stalls
  }
  for (const stall of stalls) {
    if (stall.stallOwner !== viewer.id) {
      Reflect.deleteProperty(stall.dataValues, 'stallOwner')
      Reflect.deleteProperty(stall.dataValues, 'stallOwnerId')
    }
  }
  return stalls
}
