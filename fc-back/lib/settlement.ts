import Stripe from 'stripe'

import {
  Payment as PaymentTable,
  Stall as StallTable,
  user as UserTable,
} from '../db/userModel.js'
import env from '../env.js'
import { invalidateUserSessions } from './sessionCache.js'

const stripeApi = env.STRIPE_API_URL ? new URL(env.STRIPE_API_URL) : null

export const stripe = new Stripe(env.STRIPE_SECRET_KEY, {
  apiVersion: '2025-02-24.acacia',
  timeout: 10_000,
  ...(stripeApi && {
    host: stripeApi.hostname,
    port: stripeApi.port,
    protocol: stripeApi.protocol === 'http:' ? 'http' : 'https',
  }),
})

export class PaymentRefused extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 404 | 409,
  ) {
    super(message)
  }
}

export const isStallPayment = (intent: Stripe.PaymentIntent) =>
  Boolean(intent.metadata.userId && Number(intent.metadata.stallId))

export class PaymentNeedsReview extends PaymentRefused {
  constructor(message: string) {
    super(message, 409)
  }
}

const isReturned = ({ status }: Stripe.Refund) =>
  status !== 'failed' && status !== 'canceled'

async function isFullyRefunded(intent: Stripe.PaymentIntent) {
  const refunds = await stripe.refunds.list({
    payment_intent: intent.id,
    limit: 100,
  })
  const returned = refunds.data
    .filter(isReturned)
    .reduce((total, { amount }) => total + amount, 0)
  return returned >= intent.amount
}

async function refund(intent: Stripe.PaymentIntent) {
  const created = await stripe.refunds.create(
    { payment_intent: intent.id },
    { idempotencyKey: `refund-${intent.id}` },
  )
  if (!isReturned(created)) {
    throw new Error(`Stripe could not refund ${intent.id}: ${created.status}`)
  }
}

export async function settle(
  intent: Stripe.PaymentIntent,
  paidAt: Date,
  { unattended = false } = {},
) {
  if (await PaymentTable.findByPk(intent.id)) return { isNew: false }
  if (await isFullyRefunded(intent)) {
    throw new PaymentRefused('This payment was refunded.', 409)
  }

  const { isNew, refusal, stale } = await record(intent, paidAt)
  if (!refusal) {
    if (isNew && !intent.metadata.billId && intent.metadata.userId) {
      invalidateUserSessions(intent.metadata.userId)
    }
    return { isNew }
  }
  if (stale || unattended) throw new PaymentNeedsReview(refusal)
  await refund(intent)
  throw new PaymentRefused(`${refusal} Your payment is being refunded.`, 409)
}

function record(
  intent: Stripe.PaymentIntent,
  paidAt: Date,
): Promise<{ isNew: boolean; refusal?: string; stale?: boolean }> {
  const { billId, paymentType, userId, wasTenant } = intent.metadata
  const stallId = Number(intent.metadata.stallId)
  const refuse = (refusal: string) => ({ isNew: false, refusal })
  const paid = { paymentStatus: true, paymentId: intent.id }

  return PaymentTable.sequelize.transaction(async (transaction) => {
    const bill = billId
      ? await PaymentTable.findOne({
          where: { paymentId: billId, userId, paymentStatus: false },
          transaction,
          lock: true,
        })
      : null
    const stall = billId
      ? null
      : await StallTable.findByPk(stallId, { transaction, lock: true })

    if (await PaymentTable.findByPk(intent.id, { transaction })) {
      return { isNew: false }
    }

    if (billId) {
      if (!bill) return refuse('This bill was already paid.')
      await PaymentTable.update(paid, {
        where: { paymentId: billId },
        transaction,
      })
      return { isNew: true }
    }

    if (!stall) return refuse('This stall no longer exists.')
    const isTenant = stall.rentStatus && stall.stallOwner === userId
    if (!isTenant && wasTenant !== 'false') {
      return {
        ...refuse(
          'Your lease changed while you were paying. The admin will review it.',
        ),
        stale: true,
      }
    }
    if (stall.rentStatus && !isTenant) {
      return refuse('Someone else took this stall first.')
    }

    const rent = { userId, stallId, paymentType: 'rental' }
    const openRentBills = await PaymentTable.findAll({
      where: { ...rent, paymentStatus: false },
      transaction,
      lock: true,
    })
    const paidRent = await PaymentTable.findOne({
      where: { ...rent, paymentStatus: true },
      transaction,
    })
    if (paidRent) return refuse('Rent was already paid.')

    const rentBill = openRentBills.find(
      ({ paymentAmount }) =>
        Math.round(Number(paymentAmount) * 100) === intent.amount,
    )
    if (rentBill) {
      await PaymentTable.update(paid, {
        where: { paymentId: rentBill.paymentId },
        transaction,
      })
    } else {
      await PaymentTable.create(
        {
          ...paid,
          stallId,
          userId,
          paymentAmount: (intent.amount / 100).toFixed(2),
          paymentType,
          paymentDate: new Date(intent.created * 1000),
        },
        { transaction },
      )
    }

    const keepsLease = isTenant && stall.startAt && stall.endAt
    const endAt = new Date(paidAt)
    endAt.setFullYear(paidAt.getFullYear() + 1)
    await stall.update(
      keepsLease
        ? { stallOwner: userId, rentStatus: true }
        : { stallOwner: userId, rentStatus: true, startAt: paidAt, endAt },
      { transaction },
    )
    await UserTable.update(
      { role: 'rental' },
      { where: { id: userId, role: 'user' }, transaction },
    )
    return { isNew: true }
  })
}
