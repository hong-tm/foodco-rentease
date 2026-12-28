# Payment settlement

A succeeded Stripe payment becomes a paid bill or a lease, whether or not the tenant's browser comes back. One function, `settle` in `fc-back/lib/settlement.ts`, does it for all three callers.

## Sub-features

- `settle-webhook` `POST /api/payments/webhook`, signed with `STRIPE_WEBHOOK_SECRET`, events `payment_intent.succeeded` and `refund.failed` (reported to Sentry). Checkout stores on the payment whether the payer was the stall's tenant (`wasTenant`). If they were and no longer are, the payment is neither settled nor refunded but reported to Sentry for a person.
- `settle-confirm` `POST /api/payments/confirm`, sent by the browser after checkout.
- `settle-reconcile` on boot and every 24 hours the app lists the payments that succeeded at Stripe in the last 7 days and settles the missed ones, oldest first. It never refunds: a payment it cannot settle is counted as `review` and reported to Sentry. It runs in production and wherever `STRIPE_API_URL` is set.
- `settle-duplicate` a second payment for a paid bill or paid rent is refunded. Rent paid from the stall page closes an open rent bill of the same amount.

## Driving it with journey-payment-settlement.mjs

The journey starts `fake-stripe.mjs` on `$FOODCO_STRIPE_PORT`, creates payments through the app's own API, and signs webhook deliveries itself. It restarts the app with `start-app.sh` to see the reconciliation.

- **Proof.** One paid `"Payments"` row per counted payment, one refund per duplicate, `Pay water` gone from `/dashboard/stall-utilities`, and the `Payment reconciliation:` line in `<run>/app.log`.

## Gotchas

- Other journeys start no fake Stripe, so their `app.log` holds one `Payment reconciliation did not finish` line.
- Paying a bill replaces its `paymentId` with the Stripe payment id.
