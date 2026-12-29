import * as Sentry from '@sentry/node'

import {
  PaymentNeedsReview,
  PaymentRefused,
  isStallPayment,
  settle,
  stripe,
} from './settlement.js'
import { tryCatch } from './try-catch.js'

const DAY_MS = 24 * 60 * 60 * 1000
const WINDOW_DAYS = 7

async function findPayments() {
  const since = Math.floor((Date.now() - WINDOW_DAYS * DAY_MS) / 1000)
  const found = []
  for await (const event of stripe.events.list({
    type: 'payment_intent.succeeded',
    created: { gte: since },
    limit: 100,
  })) {
    if (event.type !== 'payment_intent.succeeded') continue
    if (!isStallPayment(event.data.object)) continue
    found.push({
      intent: event.data.object,
      paidAt: new Date(event.created * 1000),
    })
  }
  return found.sort((a, b) => a.paidAt.getTime() - b.paidAt.getTime())
}

async function reconcilePayments() {
  const report = { checked: 0, recovered: 0, refused: 0, review: 0, failed: 0 }

  for (const { intent, paidAt } of await findPayments()) {
    report.checked += 1
    const { data, error } = await tryCatch(
      settle(intent, paidAt, { unattended: true }),
    )
    if (error instanceof PaymentNeedsReview) {
      report.review += 1
      console.error(`Payment ${intent.id} needs a person: ${error.message}`)
    } else if (error instanceof PaymentRefused) report.refused += 1
    else if (error) {
      report.failed += 1
      console.error(`Payment reconciliation failed for ${intent.id}:`, error)
      Sentry.captureException(error, { extra: { paymentIntentId: intent.id } })
    } else if (data.isNew) report.recovered += 1
  }
  return report
}

async function runReconciliation() {
  const { data: report, error } = await tryCatch(reconcilePayments())
  if (error) {
    console.error('Payment reconciliation did not finish:', error)
    Sentry.captureException(error)
    return
  }
  const summary = `Payment reconciliation: checked=${report.checked} recovered=${report.recovered} refused=${report.refused} review=${report.review} failed=${report.failed}`
  console.log(summary)
  if (report.recovered + report.review + report.failed > 0) {
    Sentry.captureMessage(summary, 'error')
  }
}

export function scheduleReconciliation() {
  void runReconciliation()
  setInterval(() => void runReconciliation(), DAY_MS).unref()
}
