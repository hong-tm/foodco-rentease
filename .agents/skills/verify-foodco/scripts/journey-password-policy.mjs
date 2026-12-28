// Feature journey: every password the reset and change forms accept can be typed into the sign-in form.
// Proves reset refuses a password with no uppercase letter and change refuses one over 32 characters (no request, hash unchanged),
// and the sign-in form sends an older password that breaks today's policy -> 200 + "session" row. Exit 0 = pass.
// Usage: node journey-password-policy.mjs   (after `source $RUN/env`)
import { base, journey, open, sql } from './drive.mjs'

const { step, finish } = journey('password-policy')
const EMAIL = 'user@verify.test'
const PASSWORD = 'Verify-pass-123'
const LEGACY = 'legacypass'
const userId = sql(`select id from "user" where email = '${EMAIL}'`)
const hash = () => sql(`select password from account where "userId" = '${userId}' and "providerId" = 'credential'`)
const sessions = () => Number(sql(`select count(*) from session where "userId" = '${userId}'`))
const post = (path, body) =>
  fetch(`${base}/api/auth/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base, 'x-captcha-response': 'XXXX.DUMMY.TOKEN.XXXX' },
    body: JSON.stringify(body),
  })
const resetToken = async () => {
  await post('request-password-reset', { email: EMAIL, redirectTo: '/reset-password' })
  return sql(
    `select identifier from verification where value = '${userId}' and identifier like 'reset-password:%' order by "createdAt" desc limit 1`,
  ).replace(/^reset-password:/, '')
}
const watch = (page, path) => {
  const sent = []
  page.on('request', (r) => r.url().includes(path) && r.method() === 'POST' && sent.push(r.url()))
  return sent
}

const before = hash()
const anon = await open('anon', `/reset-password?token=${encodeURIComponent(await resetToken())}`)
const resetSent = watch(anon.page, '/api/auth/reset-password')
await anon.page.getByLabel('New Password').fill('abcdefg1!')
await anon.page.getByLabel('Confirm Password').fill('abcdefg1!')
await anon.page.getByRole('button', { name: 'Reset Password' }).click()
const upper = await anon.page.getByText('At least one uppercase character').waitFor({ timeout: 5_000 }).then(() => true, () => false)
step(`reset, no uppercase: message=${upper} requests=${resetSent.length} hash changed=${hash() !== before}`)
step(`screenshot: ${await anon.shot('password-policy-reset')}`)
const resetOk = upper && resetSent.length === 0 && hash() === before
await anon.browser.close()

const legacyRes = await post('reset-password', { newPassword: LEGACY, token: await resetToken() })
step(`legacy password set through the API -> ${legacyRes.status}`)
const signin = await open('anon', '/')
const sessionsBefore = sessions()
await signin.page.getByLabel('Email').fill(EMAIL)
await signin.page.getByLabel('Password', { exact: true }).fill(LEGACY)
const signed = signin.page
  .waitForResponse((r) => r.url().endsWith('/api/auth/sign-in/email') && r.request().method() === 'POST', { timeout: 15_000 })
  .catch(() => null)
await signin.page.getByRole('button', { name: 'Login', exact: true }).click()
const signRes = await signed
step(`sign-in form, legacy password -> ${signRes ? signRes.status() : 'never sent'}; sessions ${sessionsBefore} -> ${sessions()}`)
step(`screenshot: ${await signin.shot('password-policy-signin')}`)
const signinOk = signRes?.status() === 200 && sessions() > sessionsBefore
await signin.browser.close()

await post('reset-password', { newPassword: PASSWORD, token: await resetToken() })
const changeBefore = hash()
const user = await open('user', '/dashboard/change-password')
const changeSent = watch(user.page, '/api/auth/change-password')
const long = `Abcdefg1!${'x'.repeat(24)}`
await user.page.getByLabel('Current Password').fill(PASSWORD)
await user.page.getByLabel('New Password', { exact: true }).fill(long)
await user.page.getByLabel(/^Confirm/).fill(long)
await user.page.getByRole('button', { name: 'Reset Password' }).click()
const capped = await user.page.getByText('Password must have 32 characters or less').waitFor({ timeout: 5_000 }).then(() => true, () => false)
step(`change, 33 characters: message=${capped} requests=${changeSent.length} hash changed=${hash() !== changeBefore}`)
step(`screenshot: ${await user.shot('password-policy-change')}`)
const changeOk = capped && changeSent.length === 0 && hash() === changeBefore
await user.browser.close()

finish(resetOk && signinOk && changeOk, [...anon.errors, ...signin.errors, ...user.errors])
