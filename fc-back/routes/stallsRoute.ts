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

export const stallsRoute = new Hono<AuthType>()
  .get('/', requireSession(), async (c) => {
    const stalls = await StallTable.findAll({
      order: ['stallNumber'],
      include: [
        {
          association: 'stallTierNumber',
        },
        {
          association: 'stallOwnerId',
        },
      ],
    })

    if (!stalls) {
      return c.json({ message: 'Stalls not found!' }, 404)
    }

    return c.json({ stall: await stallsVisibleTo(c.var.user, stalls) }, 200)
  })
  .get('/numbers', async (c) => {
    const stalls = await StallTable.findAll({
      attributes: ['stallNumber'],
      order: ['stallNumber'],
    })

    return c.json(
      { stallNumbers: stalls.map((stall) => stall.stallNumber) },
      200,
    )
  })
  .get('/tierPrices', async (c) => {
    const tierPrice = await StallTierTable.findAll()

    if (!tierPrice) {
      return c.json({ message: 'Tier prices not found!' }, 404)
    }

    const validatedTierPrice = tierPrice.map((row) => row.get({ plain: true }))

    return c.json({ tierPrice: validatedTierPrice }, 200)
  })
  .get('/current-vacancy', requireSession(), async (c) => {
    const allStalls = await StallTable.findAll({
      order: ['stallNumber'],
      include: [
        {
          association: 'stallTierNumber',
        },
        {
          association: 'stallOwnerId',
        },
      ],
    })

    const rentedStalls = allStalls.filter((stall) => stall.rentStatus)

    if (!rentedStalls) {
      return c.json({ message: 'Rented stalls not found!' }, 404)
    }

    return c.json(
      {
        totalStalls: allStalls.length,
        stalls: await stallsVisibleTo(c.var.user, rentedStalls),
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

    const user = await UserTable.findByPk(stallOwner)
    if (!user) {
      return c.json({ message: 'User not found' }, 404)
    }

    const stalls = await StallTable.findAll({
      where: {
        stallOwner: stallOwner,
      },
      include: [
        {
          association: 'stallTierNumber',
        },
        {
          association: 'user',
        },
      ],
      order: [['stallNumber', 'ASC']],
    })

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

      const stall = await StallTable.findByPk(stallId)

      if (!stall) {
        return c.json({ message: 'Stall not found' }, 404)
      }

      const tenant = body.rentStatus
        ? await UserTable.findOne({ where: { email: body.stallOwner } })
        : null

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
