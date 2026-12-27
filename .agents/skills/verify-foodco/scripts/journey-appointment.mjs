// Feature journey: a user books a viewing for free stall 3 (the first request fails, the retry succeeds), then the admin approves it.
// Proves UI -> POST /api/notifications -> "Notifications" row, then
// approve -> POST /api/notifications/update-appoitmentStatus (after the undo window) -> notificationRead = true.
// Usage: node journey-appointment.mjs   (after `source $RUN/env`)
import { journey, open, sql } from './drive.mjs'

const { step, finish } = journey('appointment')
const row = () =>
  sql(`select n."stallNumber", n."notificationRead", u.email from "Notifications" n join "user" u on u.id = n."userId" where n."stallNumber" = 3`)

step(`db before: ${row() || '(no appointment for stall 3)'}`)
const user = await open('user', '/dashboard/stall-availability')
await user.page.getByRole('button', { name: /^3\s*Vacant/ }).click()
const dialog = user.page.getByRole('dialog', { name: /Stall 3/ })
await dialog.getByRole('button', { name: 'Pick a date' }).click()
await user.page.getByRole('button', { name: 'Next month' }).click()
await user.page.getByRole('grid').getByRole('gridcell', { disabled: false }).last().click()
await user.page.keyboard.press('Escape')
const book = dialog.getByRole('button', { name: 'Make Appointment' })
await user.page.route(
  (url) => url.pathname === '/api/notifications',
  (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 500, json: { message: 'Injected failure' } })
      : route.fallback(),
)
await book.click()
await user.page.getByText('Injected failure').first().waitFor()
const recovered = await book
  .locator('.animate-spin')
  .waitFor({ state: 'detached', timeout: 3_000 })
  .then(() => book.isEnabled(), () => false)
step(`failed booking -> button ${recovered ? 'ready to retry' : 'still spinning'}, db: ${row() || '(no appointment for stall 3)'}`)
step(`screenshot failed: ${await user.shot('appointment-failed')}`)
await user.page.unrouteAll()
user.errors.length = 0
const booked = user.page
  .waitForResponse((r) => new URL(r.url()).pathname === '/api/notifications' && r.request().method() === 'POST', { timeout: 10_000 })
  .catch(() => null)
await book.click()
const bookRes = await booked
step(`user POST /api/notifications -> ${bookRes ? bookRes.status() : 'never sent'}`)
step(`screenshot user: ${await user.shot('appointment-booked')}`)
await user.browser.close()
const afterBook = row()
step(`db after booking: ${afterBook}`)

const admin = await open('admin', '/dashboard/admin-appointment')
const decided = admin.page
  .waitForResponse((r) => r.url().endsWith('/api/notifications/update-appoitmentStatus') && r.request().method() === 'POST', { timeout: 20_000 })
  .catch(() => null)
await admin.page.getByRole('row', { name: /Verify User 3 I want to make appointment for Stall 3/ }).getByRole('button', { name: 'Approve' }).click()
const decideRes = await decided
step(`admin POST /api/notifications/update-appoitmentStatus -> ${decideRes ? decideRes.status() : 'never sent'}`)
step(`screenshot admin: ${await admin.shot('appointment-approved')}`)
await admin.browser.close()
const afterApprove = row()
step(`db after approve: ${afterApprove}`)

finish(
  recovered && bookRes?.status() === 201 && afterBook === '3||user@verify.test' &&
    decideRes?.ok() && afterApprove === '3|t|user@verify.test',
  [...user.errors, ...admin.errors],
)
