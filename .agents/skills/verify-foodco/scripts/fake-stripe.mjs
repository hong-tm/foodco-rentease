// In-memory Stripe for journeys: payment intents, refunds and signed webhook deliveries.
// The app reaches it through STRIPE_API_URL (see env.sh). Nothing here talks to the real Stripe.
import { createHmac } from 'node:crypto'
import { createServer } from 'node:http'

const WEBHOOK_SECRET = 'whsec_placeholder'

export async function fakeStripe(appBase) {
  const intents = new Map()
  const refunds = []
  const paidAt = new Map()
  const now = () => Math.floor(Date.now() / 1000)
  let onRefundLookup = () => {}
  let refundStatus = 'succeeded'

  const metadataOf = (form) =>
    Object.fromEntries([...form].flatMap(([k, v]) => (k.match(/^metadata\[(.+)\]$/) ? [[k.slice(9, -1), v]] : [])))

  const eventOf = (id) => ({
    id: `evt_${id}`, object: 'event', type: 'payment_intent.succeeded', created: paidAt.get(id), data: { object: intents.get(id) },
  })

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://stripe')
    let body = ''
    for await (const chunk of req) body += chunk
    const form = new URLSearchParams(body)
    const list = (data) => {
      const since = Number(url.searchParams.get('created[gte]') ?? 0)
      const newestFirst = data.filter((row) => row.created >= since).reverse()
      const start = newestFirst.findIndex((row) => row.id === url.searchParams.get('starting_after')) + 1
      return { object: 'list', data: newestFirst.slice(start, start + 5), has_more: newestFirst.length > start + 5, url: url.pathname }
    }
    const answer = () => {
      const id = url.pathname.match(/^\/v1\/payment_intents\/(\w+)$/)?.[1]
      if (id) return { ...intents.get(id), latest_charge: { object: 'charge', created: paidAt.get(id) } }
      if (url.pathname === '/v1/payment_intents' && req.method === 'GET') return list([...intents.values()])
      if (url.pathname === '/v1/events') return list([...paidAt.keys()].map(eventOf).sort((a, b) => a.created - b.created))
      if (url.pathname === '/v1/payment_intents') {
        const next = `pi_verify${intents.size + 1}`
        const intent = {
          id: next, object: 'payment_intent', status: 'requires_payment_method', currency: 'myr',
          amount: Number(form.get('amount')), created: Math.floor(Date.now() / 1000),
          client_secret: `${next}_secret_verify`, metadata: metadataOf(form),
        }
        intents.set(next, intent)
        return intent
      }
      if (url.pathname === '/v1/refunds' && req.method === 'GET') {
        onRefundLookup(url.searchParams.get('payment_intent'))
        return list(refunds.filter((r) => r.payment_intent === url.searchParams.get('payment_intent')))
      }
      if (url.pathname === '/v1/refunds') {
        const known = refunds.find((r) => r.key === req.headers['idempotency-key'])
        if (known) return known
        const refund = {
          id: `re_verify${refunds.length + 1}`, object: 'refund', status: refundStatus, created: now(),
          amount: intents.get(form.get('payment_intent')).amount,
          payment_intent: form.get('payment_intent'), key: req.headers['idempotency-key'],
        }
        refunds.push(refund)
        return refund
      }
    }
    const reply = answer()
    res.writeHead(reply ? 200 : 404, { 'content-type': 'application/json' })
    res.end(JSON.stringify(reply ?? { error: { type: 'invalid_request_error', message: 'No such resource' } }))
  })
  await new Promise((done, fail) => server.once('error', fail).listen(Number(process.env.FOODCO_STRIPE_PORT), '127.0.0.1', done))

  return {
    refundsOf: (id) => refunds.filter((r) => r.payment_intent === id).length,
    succeed(id, { openedDaysAgo = 0, paidDaysAgo = 0 } = {}) {
      paidAt.set(id, now() - paidDaysAgo * 86400)
      Object.assign(intents.get(id), { status: 'succeeded', created: now() - openedDaysAgo * 86400 })
    },
    refundPart: (id, amount) =>
      refunds.push({ id: `re_part${refunds.length + 1}`, object: 'refund', status: 'succeeded', created: now(), payment_intent: id, amount }),
    refundsEndAs: (status) => { refundStatus = status },
    onRefundLookup: (run) => { onRefundLookup = run },
    close: () => { server.closeAllConnections(); server.close() },
    deliver(id, secret) { return this.send(eventOf(id), secret) },
    failRefund: (id) => {
      const refund = { ...refunds.find((r) => r.payment_intent === id), status: 'failed' }
      return { id: `evt_${refund.id}`, object: 'event', type: 'refund.failed', created: now(), data: { object: refund } }
    },
    async send(event, secret = WEBHOOK_SECRET) {
      const payload = JSON.stringify(event)
      const t = now()
      const v1 = createHmac('sha256', secret).update(`${t}.${payload}`).digest('hex')
      const res = await fetch(`${appBase}/api/payments/webhook`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'stripe-signature': `t=${t},v1=${v1}` },
        body: payload,
      })
      return res.status
    },
  }
}
