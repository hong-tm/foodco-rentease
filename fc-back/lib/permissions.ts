import { createAccessControl } from 'better-auth/plugins/access'
import { adminAc, defaultStatements } from 'better-auth/plugins/admin/access'

const statement = {
  ...defaultStatements,
  dashboard: ['create', 'read', 'update', 'delete'],
  stall: ['read', 'readOwner', 'update'],
} as const

const ac = createAccessControl(statement)

export const admin = ac.newRole({
  ...adminAc.statements,
  dashboard: ['create', 'read', 'update', 'delete'],
  stall: ['read', 'readOwner', 'update'],
})
export const user = ac.newRole({ dashboard: ['read'], stall: ['read'] })
export const rental = ac.newRole({
  dashboard: ['read', 'update'],
  stall: ['read'],
})

export { ac }
