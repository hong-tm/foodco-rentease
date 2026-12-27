// Feature journey: a signed-out user requests a reset link, opens it, sets a new password, signs in with it.
// Proves UI -> POST /api/auth/request-password-reset -> "verification" row (the emailed token),
// then /reset-password?token= -> POST /api/auth/reset-password -> "account" hash changed, token consumed,
// and the real sign-in endpoint accepts the new password and rejects the old one. Exit 0 = pass.
// Resend is a placeholder here, so the token is read from the database instead of the email.
// Usage: node journey-forgot-password.mjs   (after `source $RUN/env`)
import { base, journey, open, sql } from './drive.mjs'

const { step, finish } = journey('forgot-password')
const EMAIL = 'user@verify.test'
const NEW_PASSWORD = 'Verify-reset-456'
const userId = sql(`select id from "user" where email = '${EMAIL}'`)
const hash = () => sql(`select password from account where "userId" = '${userId}' and "providerId" = 'credential'`)
const tokens = () => sql(`select identifier from verification where value = '${userId}' and identifier like 'reset-password:%'`)
const signIn = async (password) =>
  (await fetch(`${base}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base, 'x-captcha-response': 'XXXX.DUMMY.TOKEN.XXXX' },
    body: JSON.stringify({ email: EMAIL, password }),
  })).status

const hashBefore = hash()
step(`db reset tokens before: ${tokens() || '(none)'}`)
const { browser, page, errors, shot } = await open('anon', '/forget-password')
await page.getByRole('textbox', { name: 'Email' }).fill(EMAIL)
const requested = page
  .waitForResponse((r) => r.url().endsWith('/api/auth/request-password-reset') && r.request().method() === 'POST', { timeout: 15_000 })
  .catch(() => null)
await page.getByRole('button', { name: 'Send Reset Link' }).click()
const reqRes = await requested
step(`POST /api/auth/request-password-reset -> ${reqRes ? reqRes.status() : 'never sent'}`)
const token = tokens().replace(/^reset-password:/, '')
step(`db reset token issued: ${token ? 'yes' : 'no'}`)

await page.goto(`/reset-password?token=${encodeURIComponent(token)}`)
await page.getByLabel('New Password').fill(NEW_PASSWORD)
await page.getByLabel('Confirm Password').fill(NEW_PASSWORD)
const reset = page
  .waitForResponse((r) => r.url().includes('/api/auth/reset-password') && r.request().method() === 'POST', { timeout: 15_000 })
  .catch(() => null)
await page.getByRole('button', { name: 'Reset Password' }).click()
const resetRes = await reset
step(`POST /api/auth/reset-password -> ${resetRes ? resetRes.status() : 'never sent'}`)
if (resetRes?.ok()) await page.waitForURL((u) => u.pathname === '/')
step(`landed on: ${new URL(page.url()).pathname}`)
step(`screenshot after: ${await shot('forgot-password-after')}`)
await browser.close()

const hashChanged = hash() !== hashBefore
const tokenLeft = tokens()
const [newStatus, oldStatus] = [await signIn(NEW_PASSWORD), await signIn('Verify-pass-123')]
step(`db password hash changed: ${hashChanged}; reset token left: ${tokenLeft || '(none)'}`)
step(`sign-in new password -> ${newStatus}; old password -> ${oldStatus}`)
finish(
  reqRes?.ok() && token && resetRes?.ok() && hashChanged && !tokenLeft && newStatus === 200 && oldStatus === 401,
  errors,
)
