import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod/v4'

import { Feedback as FeedbackTable } from '../db/userModel.js'
import type { AuthType } from '../lib/auth.js'
import {
  createFeedbackSchema,
  restoreFeedbackSchema,
} from '../lib/sharedType.js'
import { tryCatch } from '../lib/try-catch.js'
import { adminVerify } from '../lib/verifyuser.js'

export const feedbacksRoute = new Hono<AuthType>()
  .get('/', adminVerify(), async (c) => {
    const feedbacks = await FeedbackTable.findAll({
      attributes: [
        'id',
        'feedbackContent',
        'happiness',
        'stall',
        ['createdAt', 'createdAt'],
      ],
      order: [['createdAt', 'DESC']],
      raw: true,
    })

    if (!feedbacks) {
      return c.json({ message: 'Feedbacks not found!' }, 404)
    }

    return c.json({ feedback: feedbacks }, 200)
  })
  .post(
    '/',
    zValidator('json', createFeedbackSchema, (result, c) => {
      if (!result.success) {
        return c.json({ message: 'Invalid feedback data!' }, 400)
      }
    }),
    async (c) => {
      const { data: feedback, error } = await tryCatch(
        FeedbackTable.create(c.req.valid('json')),
      )

      if (error) {
        c.var.logger.error(
          { cause: error.cause, message: error.message },
          'Create Feedback Error',
        )
        return c.json({ message: 'Internal Server Error!' }, 500)
      }

      if (!feedback) {
        return c.json({ message: 'Feedback not found!' }, 404)
      }

      return c.json({ feedback: feedback }, 201)
    },
  )
  .post(
    '/restore',
    adminVerify(),
    zValidator('json', restoreFeedbackSchema, (result, c) => {
      if (!result.success) {
        return c.json({ message: 'Invalid feedback data!' }, 400)
      }
    }),
    async (c) => {
      const { data: feedback, error } = await tryCatch(
        FeedbackTable.create({
          ...c.req.valid('json'),
          feedbackContent: c.req.valid('json').feedbackContent ?? undefined,
        }),
      )

      if (error) {
        c.var.logger.error(
          { cause: error.cause, message: error.message },
          'Restore Feedback Error',
        )
        return c.json({ message: 'Internal Server Error!' }, 500)
      }

      return c.json({ feedback: feedback }, 201)
    },
  )
  .delete(
    '/:id',
    zValidator('param', z.object({ id: z.coerce.number() }), (result, c) => {
      if (!result.success) {
        return c.json({ message: 'Invalid feedback id!' }, 400)
      }
    }),
    adminVerify(),
    async (c) => {
      const id = c.req.valid('param').id

      const { data: feedback, error } = await tryCatch(
        FeedbackTable.destroy({
          where: {
            id: id,
          },
        }),
      )

      if (error) {
        c.var.logger.error(
          { cause: error.cause, message: error.message },
          'Delete Feedback Error',
        )
        return c.json({ message: 'Internal Server Error!' }, 500)
      }

      if (!feedback) {
        return c.json({ message: 'Feedback not found!' }, 404)
      }

      return c.json({ feedback: feedback }, 200)
    },
  )
  .get('/get-feedbackHappiness', adminVerify(), async (c) => {
    const { data: feedbacks, error } = await tryCatch(
      FeedbackTable.findAll({
        attributes: [
          'stall',
          [
            FeedbackTable.sequelize!.fn(
              'SUM',
              FeedbackTable.sequelize!.col('happiness'),
            ),
            'totalHappiness',
          ],
          [
            FeedbackTable.sequelize!.fn(
              'COUNT',
              FeedbackTable.sequelize!.col('id'),
            ),
            'totalFeedbacks',
          ],
        ],
        group: ['stall'],
        raw: true,
        order: [['stall', 'ASC']],
      }),
    )

    if (error) {
      c.var.logger.error(
        { cause: error.cause, message: error.message },
        'Get Feedback Happiness Error',
      )
      return c.json({ message: 'Internal Server Error!' }, 500)
    }

    if (!feedbacks) {
      return c.json({ message: 'No feedbacks found!' }, 404)
    }

    return c.json(
      {
        stallHappiness: feedbacks.map((feedback: any) => ({
          stallId: feedback.stall,
          totalHappiness: Number(feedback.totalHappiness),
          totalFeedbacks: feedback.totalFeedbacks,
        })),
      },
      200,
    )
  })
