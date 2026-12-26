import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { Parser } from '@json2csv/plainjs'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import Stripe from 'stripe'

import {
  Notification as NotificationTable,
  Payment as PaymentTable,
  Stall as StallTable,
  user as UserTable,
} from '../db/userModel.js'
import env from '../env.js'
import type { AuthType } from '../lib/auth.js'
import {
  confirmPaymentSchema,
  createPaymentRecordSchema,
  paymentIntentSchema,
} from '../lib/sharedType.js'
import type { PaymentIntentResponse } from '../lib/sharedType.js'
import { tryCatch } from '../lib/try-catch.js'
import {
  adminVerify,
  requireSession,
  type SessionUser,
} from '../lib/verifyuser.js'

const PAYMENT_ATTRIBUTES = [
  'paymentId',
  'stallId',
  'userId',
  'paymentType',
  'paymentAmount',
  'paymentStatus',
  'paymentDate',
] as const

const findPayments = (
  where?: { userId: string },
  userAttributes: string[] = ['id', 'name', 'email', 'image'],
) =>
  PaymentTable.findAll({
    where,
    attributes: [...PAYMENT_ATTRIBUTES],
    order: [['paymentDate', 'DESC']],
    include: [{ association: 'paymentUser', attributes: userAttributes }],
  })

function logFailure(
  c: { var: Pick<AuthType['Variables'], 'logger'> },
  error: any,
  label: string,
) {
  c.var.logger.error({ cause: error.cause, message: error.message }, label)
}

const stripeApi = env.STRIPE_API_URL ? new URL(env.STRIPE_API_URL) : null

const stripe = new Stripe(env.STRIPE_SECRET_KEY, {
  apiVersion: '2025-02-24.acacia',
  ...(stripeApi && {
    host: stripeApi.hostname,
    port: stripeApi.port,
    protocol: stripeApi.protocol === 'http:' ? 'http' : 'https',
  }),
})

class PaymentRefused extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 404 | 409,
  ) {
    super(message)
  }
}

async function chargeFor(
  viewer: SessionUser,
  stallId: number,
  billId: string | undefined,
) {
  if (billId) {
    const bill = await PaymentTable.findOne({
      where: { paymentId: billId, userId: viewer.id, paymentStatus: false },
    })
    if (!bill) throw new PaymentRefused('This bill is already paid.', 404)
    return {
      amount: Number(bill.paymentAmount),
      stallId: bill.stallId,
      paymentType: bill.paymentType,
    }
  }

  const [stall, paidRent, approved] = await Promise.all([
    StallTable.findByPk(stallId, {
      attributes: ['stallNumber', 'stallSize', 'rentStatus', 'stallOwner'],
      include: [{ association: 'stallTierNumber', attributes: ['tierPrice'] }],
    }),
    PaymentTable.findOne({
      attributes: ['paymentId'],
      where: {
        userId: viewer.id,
        stallId,
        paymentType: 'rental',
        paymentStatus: true,
      },
    }),
    NotificationTable.findOne({
      attributes: ['notificationId'],
      where: {
        userId: viewer.id,
        stallNumber: stallId,
        notificationRead: true,
      },
    }),
  ])
  if (!stall?.stallTierNumber) {
    throw new PaymentRefused('This stall has no rental tier yet.', 404)
  }
  if (paidRent) throw new PaymentRefused('Rent is already paid.', 409)

  const assigned = stall.rentStatus && stall.stallOwner === viewer.id
  if (!assigned && !(approved && !stall.rentStatus)) {
    throw new PaymentRefused('This stall is not approved for you.', 403)
  }

  return {
    amount: Number(stall.stallTierNumber.tierPrice) * Number(stall.stallSize),
    stallId,
    paymentType: 'rental',
  }
}

async function settle(intent: Stripe.PaymentIntent, viewer: SessionUser) {
  const { billId, paymentType } = intent.metadata
  const stallId = Number(intent.metadata.stallId)

  return PaymentTable.sequelize.transaction(async (transaction) => {
    const existing = await PaymentTable.findByPk(intent.id, { transaction })
    if (existing) return existing

    if (billId) {
      await PaymentTable.update(
        { paymentStatus: true, paymentId: intent.id },
        { where: { paymentId: billId, userId: viewer.id }, transaction },
      )
      return PaymentTable.findByPk(intent.id, { transaction })
    }

    const refunds = await stripe.refunds.list({
      payment_intent: intent.id,
      limit: 1,
    })
    if (refunds.data.length > 0) {
      throw new PaymentRefused('This payment was refunded.', 409)
    }

    const stall = await StallTable.findByPk(stallId, {
      transaction,
      lock: true,
    })
    if (!stall) throw new PaymentRefused('This stall no longer exists.', 404)
    if (stall.rentStatus && stall.stallOwner !== viewer.id) {
      await stripe.refunds.create(
        { payment_intent: intent.id },
        { idempotencyKey: `refund-${intent.id}` },
      )
      throw new PaymentRefused(
        'Someone else took this stall first. Your payment was refunded.',
        409,
      )
    }

    const payment = await PaymentTable.create(
      {
        paymentId: intent.id,
        stallId,
        userId: viewer.id,
        paymentAmount: (intent.amount / 100).toFixed(2),
        paymentType,
        paymentStatus: true,
        paymentDate: new Date(intent.created * 1000),
      },
      { transaction },
    )

    const keepsLease =
      stall.stallOwner === viewer.id && stall.startAt && stall.endAt
    const today = new Date()
    const endAt = new Date(today)
    endAt.setFullYear(today.getFullYear() + 1)
    await stall.update(
      keepsLease
        ? { stallOwner: viewer.id, rentStatus: true }
        : { stallOwner: viewer.id, rentStatus: true, startAt: today, endAt },
      { transaction },
    )
    await UserTable.update(
      { role: 'rental' },
      { where: { id: viewer.id, role: 'user' }, transaction },
    )
    return payment
  })
}

export const paymentRoutes = new Hono<AuthType>()
  .get('/records', requireSession(), async (c) => {
    const viewer = c.var.user
    try {
      const payments = await findPayments(
        viewer.role === 'admin' ? undefined : { userId: viewer.id },
      )

      return c.json(payments, 200)
    } catch (error: any) {
      logFailure(c, error, 'Get Payment Records Error')
      return c.json({ message: 'Internal Server Error' }, 500)
    }
  })

  .post(
    '/create-payment-intent',
    requireSession(),
    zValidator('json', paymentIntentSchema),
    async (c) => {
      const viewer = c.var.user
      const { stallId, billId } = c.req.valid('json')
      const { data: charge, error: refused } = await tryCatch(
        chargeFor(viewer, stallId, billId),
      )
      if (refused) {
        if (refused instanceof PaymentRefused) {
          return c.json({ message: refused.message }, refused.status)
        }
        logFailure(c, refused, 'Create Payment Intent Error')
        return c.json({ message: 'Internal Server Error!' }, 500)
      }

      try {
        const paymentIntent = await stripe.paymentIntents.create({
          amount: Math.round(charge.amount * 100),
          currency: 'myr',
          metadata: {
            stallId: charge.stallId.toString(),
            userId: viewer.id,
            paymentType: charge.paymentType,
            billId: billId ?? '',
          },
        })

        const response: PaymentIntentResponse = {
          clientSecret: paymentIntent.client_secret || '',
          amount: charge.amount,
        }
        return c.json(response, 201)
      } catch (error: any) {
        logFailure(c, error, 'Create Payment Intent Error')
        return c.json({ message: 'Internal Server Error!' }, 500)
      }
    },
  )

  .post(
    '/confirm',
    requireSession(),
    zValidator('json', confirmPaymentSchema),
    async (c) => {
      const viewer = c.var.user
      const { paymentIntentId } = c.req.valid('json')

      const { data: intent, error: lookupError } = await tryCatch(
        stripe.paymentIntents.retrieve(paymentIntentId),
      )
      if (lookupError) {
        logFailure(c, lookupError, 'Confirm Payment Lookup Error')
        return c.json({ message: 'Stripe has no such payment.' }, 404)
      }
      if (intent.metadata.userId !== viewer.id) {
        return c.json({ message: 'This payment is not yours.' }, 403)
      }

      const summary = {
        status: intent.status,
        amount: intent.amount / 100,
        stallId: Number(intent.metadata.stallId),
        paymentType: intent.metadata.paymentType ?? 'rental',
        isBill: Boolean(intent.metadata.billId),
      }
      if (intent.status !== 'succeeded') {
        return c.json(summary, 200)
      }

      const { error } = await tryCatch(settle(intent, viewer))
      if (error instanceof PaymentRefused) {
        return c.json({ message: error.message }, error.status)
      }
      if (error) {
        logFailure(c, error, 'Confirm Payment Error')
        return c.json({ message: 'Internal Server Error' }, 500)
      }
      return c.json(summary, 200)
    },
  )
  .post(
    '/create-utility-payment',
    adminVerify(),
    zValidator('json', createPaymentRecordSchema, (result, c) => {
      if (!result.success) {
        return c.json({ message: 'Invalid payment data!' }, 400)
      }
    }),
    async (c) => {
      const data = c.req.valid('json')
      const payment = await PaymentTable.create({
        ...data,
        paymentDate: new Date(data.paymentDate),
      })

      if (!payment) {
        return c.json({ message: 'Payment not found!' }, 404)
      }

      return c.json({ payment: payment }, 201)
    },
  )
  .get('/download-pdf', adminVerify(), async (c) => {
    const { data: payments, error } = await tryCatch(
      findPayments(undefined, ['name']),
    )

    if (error) {
      logFailure(c, error, 'Download PDF Error')
      return c.json({ message: 'Internal Server Error' }, 500)
    }

    return await generatePDF(payments)
  })
  .get('/download-csv', adminVerify(), async (c) => {
    try {
      const payments = await findPayments(undefined, ['name'])

      return await generateCSV(payments)
    } catch (error: any) {
      logFailure(c, error, 'Download CSV Error')
      return c.json({ message: 'Internal Server Error' }, 500)
    }
  })
  .get('/download-rental-pdf', async (c) => {
    try {
      const userId = c.get('user')?.id
      if (!userId) return c.json({ error: 'User not found' }, 401)

      const payments = await findPayments({ userId }, ['name'])

      return await generatePDF(payments)
    } catch (error: any) {
      logFailure(c, error, 'Download Rental PDF Error')
      return c.json({ message: 'Internal Server Error' }, 500)
    }
  })
  .get('/download-rental-csv', async (c) => {
    try {
      const userId = c.get('user')?.id
      if (!userId) return c.json({ error: 'User not found' }, 401)

      const payments = await findPayments({ userId }, ['name'])

      return await generateCSV(payments)
    } catch (error: any) {
      logFailure(c, error, 'Download Rental CSV Error')
      return c.json({ message: 'Internal Server Error' }, 500)
    }
  })

// Helper functions for generating PDF and CSV
async function generatePDF(payments: any[]) {
  const pdfDoc = await PDFDocument.create()
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica)
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold)
  let currentPage = pdfDoc.addPage([1100, 850]) // Landscape orientation
  const { height } = currentPage.getSize()

  let yOffset = height - 50
  const lineHeight = 25

  // Define column layout with more space for Payment ID
  const columns = [
    { text: 'Payment ID', x: 50, width: 250 },
    { text: 'User', x: 310, width: 150 },
    { text: 'Stall No.', x: 470, width: 80 },
    { text: 'Type', x: 560, width: 80 },
    { text: 'Amount (RM)', x: 650, width: 100 },
    { text: 'Status', x: 760, width: 80 },
    { text: 'Date', x: 850, width: 100 },
  ]

  // Draw headers and initial content for first page
  const drawPageHeader = (page: typeof currentPage) => {
    yOffset = height - 50

    // Title
    page.drawText('Payment Records Report', {
      x: 50,
      y: yOffset,
      size: 24,
      font: boldFont,
    })
    yOffset -= lineHeight * 2

    // Date
    page.drawText(`Generated on: ${new Date().toLocaleDateString()}`, {
      x: 50,
      y: yOffset,
      size: 12,
      font,
    })
    yOffset -= lineHeight * 2

    // Draw column headers
    columns.forEach((col) => {
      page.drawText(col.text, {
        x: col.x,
        y: yOffset,
        size: 12,
        font: boldFont,
      })
    })
    yOffset -= lineHeight

    // Header separator line
    page.drawLine({
      start: { x: 50, y: yOffset + 10 },
      end: { x: 950, y: yOffset + 10 },
      thickness: 1,
      color: rgb(0.8, 0.8, 0.8),
    })
    yOffset -= 10
  }

  drawPageHeader(currentPage)

  for (const payment of payments) {
    // Check if we need a new page
    if (yOffset < 50) {
      currentPage = pdfDoc.addPage([1100, 850]) // Landscape orientation
      drawPageHeader(currentPage)
    }

    // Payment ID (full length)
    currentPage.drawText(payment.paymentId, {
      x: columns[0].x,
      y: yOffset,
      size: 8,
      font,
    })

    // User Name
    const userName = payment.paymentUser?.name || 'Unknown'
    const encodedName = userName.replace(/[^\x00-\x7F]/g, '?')
    currentPage.drawText(encodedName, {
      x: columns[1].x,
      y: yOffset,
      size: 10,
      font,
    })

    // Stall
    currentPage.drawText(`Stall ${payment.stallId}`, {
      x: columns[2].x,
      y: yOffset,
      size: 10,
      font,
    })

    // Payment Type
    currentPage.drawText(payment.paymentType, {
      x: columns[3].x,
      y: yOffset,
      size: 10,
      font,
      color:
        payment.paymentType === 'rental'
          ? rgb(0, 0, 0.8)
          : payment.paymentType === 'electric'
            ? rgb(0.8, 0.6, 0)
            : rgb(0, 0.6, 0.8),
    })

    // Amount
    currentPage.drawText(payment.paymentAmount.toString(), {
      x: columns[4].x,
      y: yOffset,
      size: 10,
      font,
    })

    // Status
    currentPage.drawText(payment.paymentStatus ? 'Paid' : 'Pending', {
      x: columns[5].x,
      y: yOffset,
      size: 10,
      font,
      color: payment.paymentStatus ? rgb(0, 0.5, 0) : rgb(0.8, 0, 0),
    })

    // Date
    const date = new Date(payment.paymentDate)
    const formattedDate = `${date.getFullYear()}/${(date.getMonth() + 1)
      .toString()
      .padStart(2, '0')}/${date.getDate().toString().padStart(2, '0')}`
    currentPage.drawText(formattedDate, {
      x: columns[6].x,
      y: yOffset,
      size: 10,
      font,
    })

    yOffset -= lineHeight

    // Record separator line
    currentPage.drawLine({
      start: { x: 50, y: yOffset + 10 },
      end: { x: 950, y: yOffset + 10 },
      thickness: 0.5,
      color: rgb(0.9, 0.9, 0.9),
    })
  }

  const pdfBytes = await pdfDoc.save()
  const normalizedBytes = new Uint8Array(pdfBytes)

  return new Response(normalizedBytes, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename=payment-records.pdf',
    },
  })
}

async function generateCSV(payments: any[]) {
  const csvData = payments.map((payment) => ({
    payment_id: payment.paymentId,
    user_name: payment.paymentUser?.name || 'Unknown',
    stall_number: payment.stallId,
    amount: payment.paymentAmount,
    status: payment.paymentStatus ? 'Paid' : 'Pending',
    date: new Date(payment.paymentDate).toLocaleDateString(),
    payment_type: payment.paymentType,
  }))

  const parser = new Parser({
    fields: [
      { label: 'Payment ID', value: 'payment_id' },
      { label: 'User Name', value: 'user_name' },
      { label: 'Stall Number', value: 'stall_number' },
      { label: 'Amount (RM)', value: 'amount' },
      { label: 'Status', value: 'status' },
      { label: 'Date', value: 'date' },
      { label: 'Payment Type', value: 'payment_type' },
    ],
  })

  const csv = parser.parse(csvData)

  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv',
      'Content-Disposition': 'attachment; filename=payment-records.csv',
    },
  })
}
