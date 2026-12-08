// Feature journey: admin creates a water bill for leased stall 1.
// Proves UI -> POST /api/payments/... -> Payments row -> table row. Exit 0 = pass.
// Usage: node journey-utility-bill.mjs   (after `source $RUN/env`)
import { journey, open, sql } from './drive.mjs'

const { step, finish } = journey('utility-bill')
const bills = () => sql(`select count(*) from "Payments" where "stallId" = 1 and "paymentType" = 'water' and "paymentAmount"::numeric = 42.50`)

const before = Number(bills())
step(`db water bills before: ${before}`)
const { browser, page, errors, shot } = await open('admin', '/dashboard/stall-payment')
await page.getByRole('button', { name: 'New bill' }).click()
const dialog = page.getByRole('dialog', { name: 'New bill' })
await dialog.getByRole('combobox', { name: 'Stall' }).click()
await page.getByRole('option', { name: /^1\b|Verify Noodle House/ }).first().click()
await dialog.getByRole('combobox', { name: 'Type' }).click()
await page.getByRole('option', { name: /water/i }).click()
await dialog.getByRole('spinbutton', { name: 'Amount (RM)' }).fill('42.50')
await dialog.getByRole('button', { name: 'Bill date' }).click()
await page.getByRole('grid').getByRole('button', { name: /\b10(st|nd|rd|th)?\b/ }).first().click()

const posted = page
  .waitForResponse((r) => r.url().includes('/api/payments') && r.request().method() === 'POST', { timeout: 10_000 })
  .catch(() => null)
await dialog.getByRole('button', { name: 'Create bill' }).click()
const res = await posted
step(`POST ${res ? `${new URL(res.url()).pathname} -> ${res.status()}` : '/api/payments -> never sent'}`)
if (res) await page.getByRole('row', { name: /42\.50/ }).first().waitFor()
step(`screenshot after: ${await shot('utility-bill-after')}`)

const after = bills()
step(`db water bills after: ${after}`)
await browser.close()

finish(res?.ok() && Number(after) === before + 1, errors)
