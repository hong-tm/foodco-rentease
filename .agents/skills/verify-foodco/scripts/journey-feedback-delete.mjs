// Feature journey: admin deletes the seeded feedback #1 and lets the undo window run out.
// Proves UI -> DELETE /api/feedbacks/1 (sent only after the undo countdown) -> row gone. Exit 0 = pass.
// Usage: node journey-feedback-delete.mjs   (after `source $RUN/env`)
import { journey, open, sql } from './drive.mjs'

const { step, finish } = journey('feedback-delete')
const count = () => Number(sql(`select count(*) from "Feedbacks" where id = 1`))

const before = count()
step(`db feedback #1 rows before: ${before}`)
const { browser, page, errors, shot } = await open('admin', '/dashboard/feedback')
const deleted = page
  .waitForResponse((r) => r.url().endsWith('/api/feedbacks/1') && r.request().method() === 'DELETE', { timeout: 20_000 })
  .catch(() => null)
await page.getByRole('button', { name: 'Delete feedback 1' }).click()
const res = await deleted
step(`DELETE /api/feedbacks/1 -> ${res ? res.status() : 'never sent'}`)
step(`screenshot after: ${await shot('feedback-delete-after')}`)
await browser.close()

const after = count()
step(`db feedback #1 rows after: ${after}`)
finish(before === 1 && res?.status() === 200 && after === 0, errors)
