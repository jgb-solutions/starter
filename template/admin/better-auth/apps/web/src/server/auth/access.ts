import { createAccessControl } from 'better-auth/plugins/access'
import { adminAc, defaultStatements, userAc } from 'better-auth/plugins/admin/access'
import type { Role } from '@__APP_SLUG__/core/roles'

/**
 * What each role may do. `admin` gets Better Auth's user-management permissions; `user` gets none.
 * A project adds its own resources to `statement` and its own roles below (and in core/roles.ts).
 */
export const statement = { ...defaultStatements } as const

export const ac = createAccessControl(statement)

export const roles = {
  user: ac.newRole({ ...userAc.statements }),
  admin: ac.newRole({ ...adminAc.statements }),
} satisfies Record<Role, unknown>
