import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod/v4'

import {
  Stall as StallTable,
  StallTier as StallTierTable,
  user as UserTable,
} from '../db/userModel.js'
import type { AuthType } from '../lib/auth.js'
import { updateStallSchema } from '../lib/sharedType.js'
import { canReadStallOwners, stallsVisibleTo } from '../lib/stallAccess.js'
import { tryCatch } from '../lib/try-catch.js'
import { adminVerify, requireSession } from '../lib/verifyuser.js'

const STALL_ATTRIBUTES = [
  'stallNumber',
  'stallName',
  'description',
  'stallImage',
  'stallSize',
  'stallTierNo',
  'stallOwner',
  'rentStatus',
  'startAt',
  'endAt',
] as const

const STALL_TIER_INCLUDE = {
  association: 'stallTierNumber',
  attributes: ['tierId', 'tierName', 'tierPrice'],
}

const STALL_OWNER_INCLUDE = {
  association: 'stallOwnerId',
  attributes: ['id', 'name', 'email'],
}

export const stallsRoute = new Hono<AuthType>()
  .get('/', requireSession(), async (c) => {
    const canReadOwners = await canReadStallOwners(c.var.user)
    const stalls = await StallTable.findAll({
      attributes: [...STALL_ATTRIBUTES],
      order: ['stallNumber'],
      include: canReadOwners
        ? [STALL_TIER_INCLUDE, STALL_OWNER_INCLUDE]
        : [STALL_TIER_INCLUDE],
    })

    if (!stalls) {
      return c.json({ message: 'Stalls not found!' }, 404)
    }

    return c.json(
      { stall: await stallsVisibleTo(c.var.user, stalls, canReadOwners) },
      200,
    )
  })
  .get('/numbers', async (c) => {
    const stalls = await StallTable.findAll({
      attributes: ['stallNumber'],
      order: ['stallNumber'],
      raw: true,
    })

    return c.json(
      { stallNumbers: stalls.map((stall) => stall.stallNumber) },
      200,
    )
  })
  .get('/tierPrices', async (c) => {
    const tierPrice = await StallTierTable.findAll({
      attributes: ['tierId', 'tierName', 'tierPrice'],
      raw: true,
    })

    if (!tierPrice) {
      return c.json({ message: 'Tier prices not found!' }, 404)
    }

    return c.json({ tierPrice }, 200)
  })
  .get('/current-vacancy', requireSession(), async (c) => {
    const canReadOwners = await canReadStallOwners(c.var.user)
    const [totalStalls, rentedStalls] = await Promise.all([
      StallTable.count(),
      StallTable.findAll({
        where: { rentStatus: true },
        attributes: [...STALL_ATTRIBUTES],
        order: ['stallNumber'],
        include: canReadOwners
          ? [STALL_TIER_INCLUDE, STALL_OWNER_INCLUDE]
          : [STALL_TIER_INCLUDE],
      }),
    ])

    if (!rentedStalls) {
      return c.json({ message: 'Rented stalls not found!' }, 404)
    }

    return c.json(
      {
        totalStalls,
        stalls: await stallsVisibleTo(c.var.user, rentedStalls, canReadOwners),
      },
      200,
    )
  })
  .get('/:stallOwner', requireSession(), async (c) => {
    const stallOwner = c.req.param('stallOwner')
    const viewer = c.var.user

    if (viewer.id !== stallOwner && !(await canReadStallOwners(viewer))) {
      return c.json({ message: 'You can only view your own stalls.' }, 403)
    }

    const [user, stalls] = await Promise.all([
      UserTable.findByPk(stallOwner, {
        attributes: ['id', 'name', 'email', 'role'],
      }),
      StallTable.findAll({
        where: {
          stallOwner: stallOwner,
        },
        attributes: [...STALL_ATTRIBUTES],
        include: [STALL_TIER_INCLUDE],
        order: [['stallNumber', 'ASC']],
      }),
    ])
    if (!user) {
      return c.json({ message: 'User not found' }, 404)
    }

    if (!stalls) {
      return c.json({ message: 'Stalls not found!' }, 404)
    }

    return c.json({ stalls, user }, 200)
  })
  .post(
    '/:stallId',
    adminVerify(),
    zValidator('json', updateStallSchema, (result, c) => {
      if (!result.success) {
        return c.json({ message: `Invalid stall data! ${result.error}` }, 400)
      }
    }),
    zValidator('param', z.object({ stallId: z.string() }), (result, c) => {
      if (!result.success) {
        return c.json({ message: 'Invalid stall ID!' }, 400)
      }
    }),
    async (c) => {
      const { stallId } = c.req.valid('param')
      const body = c.req.valid('json')

      const [stall, tenant] = await Promise.all([
        StallTable.findByPk(stallId),
        body.rentStatus
          ? UserTable.findOne({ where: { email: body.stallOwner } })
          : Promise.resolve(null),
      ])

      if (!stall) {
        return c.json({ message: 'Stall not found' }, 404)
      }

      if (body.rentStatus && !tenant) {
        return c.json({ message: 'User not found' }, 404)
      }

      const { data: updatedStall, error } = await tryCatch(
        stall.update({
          stallNumber: body.stallNumber,
          stallName: body.stallName,
          description: body.description,
          stallImage: body.stallImage,
          stallSize: body.stallSize,
          stallOwner: tenant?.id ?? null,
          rentStatus: body.rentStatus,
          startAt: body.rentStatus ? body.startAt : null,
          endAt: body.rentStatus ? body.endAt : null,
          stallTierNo: body.stallTierNumber.tierId,
        }),
      )

      if (error) {
        c.var.logger.error(
          { cause: error.cause, message: error.message },
          'Update Stall Error',
        )
        return c.json({ message: 'Internal Server Error' }, 500)
      }

      if (tenant?.role === 'user') await tenant.update({ role: 'rental' })

      return c.json({ stall: updatedStall }, 200)
    },
  )
