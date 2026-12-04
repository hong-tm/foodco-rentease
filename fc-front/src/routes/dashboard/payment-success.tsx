import { PaymentSuccessPage } from '@/pages/dashboard/payment-success'
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/dashboard/payment-success')({
  validateSearch: (
    search: Record<string, unknown>,
  ): { payment_intent?: string } =>
    typeof search.payment_intent === 'string'
      ? { payment_intent: search.payment_intent }
      : {},
  component: PaymentSuccessPage,
})
