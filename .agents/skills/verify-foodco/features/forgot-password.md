# Forgot and reset password

A signed-out user asks for a reset link, opens it, and sets a new password. Broke in production once (fixed in 3643b3e): the reset page never sent the token, so every link answered 400 `INVALID_TOKEN`.

## Sub-features

- `reset-request` `/forget-password`, Turnstile-gated.
- `reset-apply` `/reset-password?token=…`.

## How to get to it (user POV)

- Sign-in page link `Forgot your password?` → `/forget-password`; the emailed link opens `/reset-password?token=…`.

## Driving it with journey-forgot-password.mjs

Preconditions: doctor OK, fresh seed.

- **Request.** As `anon` on `/forget-password`: textbox `Email` = `user@verify.test`, button `Send Reset Link` (enabled once the Turnstile stub issues its token). Expect `POST /api/auth/request-password-reset` 200 and a `verification` row `reset-password:<token>` whose value is the user id.
- **Apply.** Open `/reset-password?token=<token>`; fields `New Password` / `Confirm Password`; button `Reset Password`. Expect `POST /api/auth/reset-password` 200 and a redirect to `/`.
- **Proof.** The credential `account.password` hash changed, the `verification` row is gone, `/api/auth/sign-in/email` answers 200 for the new password and 401 for the old one. Script prints `PASS forgot-password`.

## Driving it with journey-password-policy.mjs

Preconditions: doctor OK, fresh seed. Every password the reset and change forms accept must also pass the sign-in form.

- **Reset.** `abcdefg1!` shows `At least one uppercase character`, sends no request and leaves the hash unchanged.
- **Sign-in.** The older password `legacypass`, set through the API, gets 200 and adds a `session` row.
- **Change.** As `user` on `/dashboard/change-password`, 33 characters show `Password must have 32 characters or less`, send no request and leave the hash unchanged.

## Gotchas

- Resend has a placeholder key, so the email is never delivered; better-auth still answers 200 and stores the token, which the journey reads from the database.
- Turnstile is stubbed in `drive.mjs`; the backend still verifies the dummy token against Cloudflare's real siteverify (needs internet).
