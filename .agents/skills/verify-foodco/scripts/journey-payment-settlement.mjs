// Feature journey: a tenant pays and the browser never comes back to confirm.
// Proves the signed Stripe webhook, the refund of a second payment, and the reconciliation on boot
// against the Payments and Stalls rows. Stripe is fake-stripe.mjs. Exit 0 = pass.
// Usage: node journey-payment-settlement.mjs   (after `source $RUN/env`)
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

import { base, journey, open, sql } from './drive.mjs'
import { fakeStripe } from './fake-stripe.mjs'

const { step, finish } = journey('payment-settlement')
let ok = true
const check = (what, actual, expected) => {
  const same = JSON.stringify(actual) === JSON.stringify(expected)
  ok &&= same
  step(`${same ? 'ok  ' : 'FAIL'} ${what}: ${JSON.stringify(actual)}${same ? '' : `, expected ${JSON.stringify(expected)}`}`)
}

const stripe = await fakeStripe(base)
const idOf = (role) => sql(`select id from "user" where email = '${role}@verify.test'`)
const tenant = idOf('rental')
const newcomer = idOf('user')
const addBill = (id, amount, { type = 'water', stall = 1, owner = tenant } = {}) =>
  sql(`insert into "Payments" ("paymentId", "paymentType", "paymentAmount", "paymentStatus", "paymentDate", "stallId", "userId", "createdAt", "updatedAt")
       values ('${id}', '${type}', '${amount}', false, now(), ${stall}, '${owner}', now(), now())`)
const paidRows = (where) => Number(sql(`select count(*) from "Payments" where "paymentStatus" and ${where}`))
const pay = async (page, json, when, whilePaying = () => {}) => {
  const res = await page.request.post('/api/payments/create-payment-intent', { data: json })
  if (res.status() !== 201) throw new Error(`create-payment-intent -> ${res.status()} ${await res.text()}`)
  const id = (await res.json()).clientSecret.split('_secret_')[0]
  whilePaying()
  stripe.succeed(id, when)
  return id
}
const confirm = async (page, id) => (await page.request.post('/api/payments/confirm', { data: { paymentIntentId: id } })).status()

addBill('bill-water', '42.50')
const rental = await open('rental', '/dashboard/stall-utilities')
const payWater = rental.page.getByRole('button', { name: 'Pay water' })
await payWater.waitFor()
step(`screenshot before: ${await rental.shot('settlement-before')}`)
const [first, second] = [
  await pay(rental.page, { stallId: 1, billId: 'bill-water' }),
  await pay(rental.page, { stallId: 1, billId: 'bill-water' }),
]

check('forged webhook status', await stripe.deliver(first, 'whsec_wrong'), 400)
check('bill rows paid after a forged webhook', paidRows(`"paymentAmount"::numeric = 42.50`), 0)
check('webhook status, browser gone', await stripe.deliver(first), 200)
check('bill settled by that payment', paidRows(`"paymentId" = '${first}'`), 1)
await rental.page.reload()
await rental.page.getByText('RM 42.50').waitFor()
check('tenant is still asked to pay', await payWater.isVisible(), false)
step(`screenshot after: ${await rental.shot('settlement-after')}`)

check('webhook for a second payment of the same bill', await stripe.deliver(second), 200)
check('refunds of the second payment', stripe.refundsOf(second), 1)
check('confirm of the second payment', await confirm(rental.page, second), 409)
check('refunds after confirming it again', stripe.refundsOf(second), 1)

addBill('bill-race', '8.75')
const race = await pay(rental.page, { stallId: 1, billId: 'bill-race' })
check('webhook, confirm and a repeat at once', await Promise.all([stripe.deliver(race), confirm(rental.page, race), stripe.deliver(race)]), [200, 200, 200])
check('rows and refunds for that payment', [paidRows(`"paymentId" = '${race}'`), stripe.refundsOf(race)], [1, 0])

const approve = (who, stall) =>
  sql(`insert into "Notifications" ("userId", "notificationMessage", "notificationRead", "appointmentDate", "stallNumber", "createdAt", "updatedAt")
       values ('${who}', 'verify', true, now(), ${stall}, now(), now())`)
const leasedTo = (stall) => sql(`select "stallOwner" from "Stalls" where "stallNumber" = ${stall} and "rentStatus"`)

addBill('bill-twice', '9.10')
const twice = [await pay(rental.page, { stallId: 1, billId: 'bill-twice' }), await pay(rental.page, { stallId: 1, billId: 'bill-twice' })]
check('two payments of one bill at once', await Promise.all(twice.map((id) => stripe.deliver(id))), [200, 200])
check('refunds across both bill payments', twice.reduce((n, id) => n + stripe.refundsOf(id), 0), 1)

addBill('bill-part', '20.00')
const part = await pay(rental.page, { stallId: 1, billId: 'bill-part' })
stripe.refundPart(part, 500)
check('webhook for a partly refunded payment', await stripe.deliver(part), 200)
check('partly refunded payment is recorded', paidRows(`"paymentId" = '${part}'`), 1)

addBill('bill-lock', '6.60')
const locked = await pay(rental.page, { stallId: 1, billId: 'bill-lock' })
let rowDuringLookup = 'no lookup'
stripe.onRefundLookup((id) => {
  if (id !== locked) return
  try { rowDuringLookup = sql(`select 'free' from "Payments" where "paymentId" = 'bill-lock' for update nowait`) } catch { rowDuringLookup = 'locked' }
})
await stripe.deliver(locked)
check('bill row while Stripe answers', rowDuringLookup, 'free')

addBill('bill-fail', '7.70')
const [kept, unreturned] = [await pay(rental.page, { stallId: 1, billId: 'bill-fail' }), await pay(rental.page, { stallId: 1, billId: 'bill-fail' })]
await stripe.deliver(kept)
stripe.refundsEndAs('failed')
check('webhook when Stripe fails the refund', await stripe.deliver(unreturned), 500)
stripe.refundsEndAs('succeeded')

approve(newcomer, 2)
const user = await open('user', '/dashboard')
const rents = [await pay(user.page, { stallId: 2 }), await pay(user.page, { stallId: 2 })]
check('two rent payments delivered at once', await Promise.all(rents.map((id) => stripe.deliver(id))), [200, 200])
check('rent rows for stall 2', paidRows(`"stallId" = 2 and "paymentType" = 'rental'`), 1)
check('refunds across both rent payments', rents.reduce((n, id) => n + stripe.refundsOf(id), 0), 1)
check('stall 2 is leased to the payer', leasedTo(2), newcomer)
check('the payer became a tenant', sql(`select role from "user" where id = '${newcomer}'`), 'rental')

approve(newcomer, 3)
const openRent = await pay(user.page, { stallId: 3 })
addBill('bill-rent', '8400.00', { type: 'rental', stall: 3, owner: newcomer })
const billRent = await pay(user.page, { stallId: 3, billId: 'bill-rent' })
check('first rent paid by checkout and by bill', [await stripe.deliver(openRent), await stripe.deliver(billRent)], [200, 200])
check('rent kept and refunded for stall 3', [paidRows(`"stallId" = 3`), stripe.refundsOf(openRent), stripe.refundsOf(billRent)], [1, 0, 1])
check('open rent bills left for stall 3', sql(`select count(*) from "Payments" where "stallId" = 3 and not "paymentStatus"`), '0')

approve(newcomer, 4)
approve(tenant, 4)
const rivals = [await pay(user.page, { stallId: 4 }), await pay(rental.page, { stallId: 4 })]
await Promise.all(rivals.map((id) => stripe.deliver(id)))
check('two tenants pay for stall 4', [paidRows(`"stallId" = 4`), rivals.reduce((n, id) => n + stripe.refundsOf(id), 0)], [1, 1])

const lease = (stall, owner, ago) =>
  sql(`update "Stalls" set "stallOwner" = ${owner ? `'${owner}'` : 'null'}, "rentStatus" = ${Boolean(owner)}, "updatedAt" = now() - interval '${ago}' where "stallNumber" = ${stall}`)
lease(7, newcomer, '1 hour')
const late = await pay(user.page, { stallId: 7 }, {}, () => lease(7, null, '5 seconds'))
check('webhook and confirm for a stall released while paying', [await stripe.deliver(late), await confirm(user.page, late)], [200, 409])
check('stall 7 stays free, payment kept for review', [leasedTo(7), stripe.refundsOf(late)], ['', 0])

lease(8, newcomer, '1 hour')
const moved = await pay(user.page, { stallId: 8 }, {}, () => lease(8, tenant, '5 seconds'))
check('webhook for a stall given to someone else while paying', await stripe.deliver(moved), 200)
check('stall 8 keeps its new tenant, payment kept for review', [leasedTo(8) === tenant, stripe.refundsOf(moved)], [true, 0])
approve(newcomer, 6)
const slow = await pay(user.page, { stallId: 6 }, { openedDaysAgo: 2, paidDaysAgo: 2 }, () => lease(6, null, '5 seconds'))
check('late confirm after the admin saved a vacant stall', await confirm(user.page, slow), 200)
check('stall 6 is leased from the day of payment', [leasedTo(6) === newcomer, sql(`select (now()::date - "startAt"::date) from "Stalls" where "stallNumber" = 6`)], [true, '2'])

const appLog = () => readFileSync(`${process.env.FOODCO_VERIFY_RUN}/app.log`, 'utf8')
check('webhook for a refund that failed later', await stripe.send(stripe.failRefund(second)), 200)
check('failed refund is reported', appLog().includes(`Stripe could not refund ${second}`), true)

await Promise.all(Array.from({ length: 310 }, () => stripe.deliver(first, 'whsec_wrong')))
check('webhook after a burst of anonymous requests', await stripe.deliver(first), 200)

addBill('bill-missed', '17.25')
const missed = await pay(rental.page, { stallId: 1, billId: 'bill-missed' }, { openedDaysAgo: 8 })
addBill('bill-old', '3.30')
const old = await pay(rental.page, { stallId: 1, billId: 'bill-old' }, { openedDaysAgo: 9, paidDaysAgo: 9 })

approve(newcomer, 5)
approve(tenant, 5)
const earlier = await pay(user.page, { stallId: 5 }, { openedDaysAgo: 3, paidDaysAgo: 3 })
const later = await pay(rental.page, { stallId: 5 }, { openedDaysAgo: 2, paidDaysAgo: 2 })
await Promise.all([rental.browser.close(), user.browser.close()])
const boot = async () => {
  execFileSync(new URL('./start-app.sh', import.meta.url).pathname, { stdio: 'pipe' })
  const summary = () => appLog().match(/Payment reconciliation: .*/)?.[0]
  for (let i = 0; i < 40 && !summary(); i++) await new Promise((r) => setTimeout(r, 250))
  return summary()
}
const summary = await boot()
step(summary)
check('payments recovered on boot', summary?.match(/recovered=\d+/)?.[0], 'recovered=2')
check('bill opened 8 days ago, paid today', paidRows(`"paymentId" = '${missed}'`), 1)
check('payment outside the window', paidRows(`"paymentId" = '${old}'`), 0)
check('stall 5 goes to whoever paid first', leasedTo(5), newcomer)
check('its lease starts on the day of payment', sql(`select (now()::date - "startAt"::date) from "Stalls" where "stallNumber" = 5`), '3')
check('refunds made by the reconciliation', [later, late, moved, unreturned].map((id) => stripe.refundsOf(id)), [0, 0, 0, 1])
check('payments left for a person', summary?.match(/review=\d+/)?.[0], 'review=4')
check('second boot recovers nothing', (await boot())?.match(/recovered=\d+/)?.[0], 'recovered=0')
stripe.close()

finish(ok, [...rental.errors, ...user.errors])
