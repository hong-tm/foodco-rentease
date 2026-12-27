// Feature journey: a signed-in user rates stall 2 and leaves a message.
// Proves UI -> POST /api/feedbacks -> new "Feedbacks" row with that stall, mood and text. Exit 0 = pass.
// Usage: node journey-send-feedback.mjs   (after `source $RUN/env`)
import { journey, open, sql } from './drive.mjs'

const { step, finish } = journey('send-feedback')
const MESSAGE = 'Verify journey: queue moved fast'
const rows = () => sql(`select stall, happiness, "feedbackContent" from "Feedbacks" where "feedbackContent" = '${MESSAGE}'`)

step(`db before: ${rows() || '(no matching feedback)'}`)
const { browser, page, errors, shot } = await open('user', '/dashboard/send-feedback')
const form = page.getByRole('main').locator('form')
await form.getByRole('button').first().click()
await form.getByRole('combobox').filter({ hasText: 'Select Stall' }).click()
await page.getByRole('option', { name: 'Stall 2', exact: true }).click()
await form.getByRole('textbox').fill(MESSAGE)
const posted = page
  .waitForResponse((r) => new URL(r.url()).pathname === '/api/feedbacks' && r.request().method() === 'POST', { timeout: 10_000 })
  .catch(() => null)
await form.getByRole('button', { name: 'Submit' }).click()
const res = await posted
step(`POST /api/feedbacks -> ${res ? res.status() : 'never sent'}`)
step(`screenshot after: ${await shot('send-feedback-after')}`)
await browser.close()

const after = rows()
step(`db after: ${after}`)
finish(res?.status() === 201 && after === `2|4|${MESSAGE}`, errors)
