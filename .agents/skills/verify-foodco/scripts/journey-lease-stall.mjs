// Feature journey: admin leases free stall 2 to the seeded rental user.
// Proves UI -> POST /api/stalls/2 -> Postgres row -> UI state. Exit 0 = pass.
// Usage: node journey-lease-stall.mjs   (after `source $RUN/env`)
import { journey, open, sql } from './drive.mjs'

const { step, finish } = journey('lease-stall')
const stallRow = () =>
  sql(`select s."stallName", s."rentStatus", u.email from "Stalls" s join "user" u on u.id = s."stallOwner" where s."stallNumber" = 2`)

step(`db before: ${stallRow()}`)
const { browser, page, errors, shot } = await open('admin', '/dashboard/stall-availability')
step(`screenshot before: ${await shot('lease-stall-before')}`)

await page.getByRole('button', { name: /^2\s*Vacant/ }).click()
const dialog = page.getByRole('dialog', { name: /Stall 2/ })
await dialog.getByRole('textbox', { name: 'Stall Name' }).fill('Verify Satay Corner')
await dialog.getByRole('checkbox', { name: 'Rented out' }).check()
await dialog.getByRole('combobox').filter({ hasText: 'admin@verify.test' }).click()
await page.getByRole('option', { name: 'rental@verify.test' }).click()
// Day cells in the calendar grid; 10 -> 20 of the visible month keeps end > start on any run date.
await dialog.getByRole('combobox').filter({ hasText: 'admin@verify.test' }).click()
await page.getByRole('option', { name: 'rental@verify.test' }).click()
// Day cells in the calendar grid; 10 -> 20 of the visible month keeps end > start on any run date.
for (const [field, day] of [['Start Date', '10'], ['End Date', '20']]) {
  await dialog.getByRole('button', { name: field }).click()
  await page.getByRole('grid').getByRole('gridcell', { name: new RegExp(` ${day}, \\d{4}$`) }).click()
  await page.getByRole('grid').waitFor({ state: 'detached' })
}
const saved = page
  .waitForResponse((r) => r.url().endsWith('/api/stalls/2') && r.request().method() === 'POST', { timeout: 10_000 })
  .catch(() => null)
await dialog.getByRole('button', { name: 'Update Stall' }).click()
const res = await saved
step(`POST /api/stalls/2 -> ${res ? res.status() : 'never sent'}`)
if (res) {
  await page.getByRole('tab', { name: /On lease/ }).click()
  await page.getByRole('button', { name: /Stall 2, Verify Satay Corner/ }).waitFor()
}
step(`screenshot after: ${await shot('lease-stall-after')}`)

const after = stallRow()
step(`db after: ${after}`)
await browser.close()
finish(res?.status() === 200 && after === 'Verify Satay Corner|t|rental@verify.test', errors)
