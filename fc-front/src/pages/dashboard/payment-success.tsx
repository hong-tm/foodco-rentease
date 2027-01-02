import { useState } from 'react'
import { confirmPaymentQueryOptions } from '@/api/paymentApi'
import { PageHeader } from '@/pages/dashboard/components/PageHeader'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'

import { authClient } from '@/lib/auth-client'
import { formatRM } from '@/lib/format'

import { Button } from '@/components/ui/button'
import { Panel, PanelHeader } from '@/components/ui/panel'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'

export function PaymentSuccessPage() {
  const { payment_intent: paymentIntentId = '' } = useSearch({
    from: '/dashboard/payment-success',
  })
  const { data, error, isLoading, refetch, isFetching } = useQuery(
    confirmPaymentQueryOptions(paymentIntentId),
  )
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [opening, setOpening] = useState(false)

  const openStalls = async () => {
    setOpening(true)
    await authClient.getSession({ query: { disableCookieCache: true } })
    await queryClient.invalidateQueries({ queryKey: ['user-session'] })
    navigate({ to: '/dashboard/rental-dashboard' })
  }

  if (!paymentIntentId) {
    return (
      <PaymentPanel
        title="No payment to check"
        body="This page opens after you pay for a stall. Your appointments list shows what is still due."
      >
        <Button render={<Link to="/dashboard/user-appointment" />}>
          Go to appointments
        </Button>
      </PaymentPanel>
    )
  }

  if (isLoading) {
    return (
      <PaymentPanel
        title="Checking your payment"
        body="Asking Stripe for the result."
      >
        <Skeleton className="h-9 w-40" />
      </PaymentPanel>
    )
  }

  if (error || !data) {
    return (
      <PaymentPanel
        title="We could not confirm this payment"
        body={`${error?.message ?? 'Stripe did not answer.'} If you were charged, the payment shows in your records once Stripe confirms it.`}
      >
        <Button onClick={() => refetch()} disabled={isFetching}>
          {isFetching ? <Spinner /> : null}
          Check again
        </Button>
        <Button
          variant="outline"
          render={<Link to="/dashboard/user-appointment" />}
        >
          Go to appointments
        </Button>
      </PaymentPanel>
    )
  }

  if (data.status === 'processing') {
    return (
      <PaymentPanel
        title="Payment is processing"
        body={`Stripe is still processing ${formatRM(data.amount)} for stall ${data.stallId}. Check again in a minute.`}
      >
        <Button onClick={() => refetch()} disabled={isFetching}>
          {isFetching ? <Spinner /> : null}
          Check again
        </Button>
      </PaymentPanel>
    )
  }

  if (data.status !== 'succeeded') {
    return (
      <PaymentPanel
        title="Payment not completed"
        body={`Nothing was recorded for stall ${data.stallId}. Start the payment again from your appointments.`}
      >
        <Button render={<Link to="/dashboard/user-appointment" />}>
          Go to appointments
        </Button>
      </PaymentPanel>
    )
  }

  return (
    <PaymentPanel
      title="Payment received"
      body={`Stripe confirmed ${formatRM(data.amount)} for stall ${data.stallId}. The receipt is in your payment records.`}
    >
      {data.isBill ? (
        <Button render={<Link to="/dashboard/stall-utilities" />}>
          Back to bills
        </Button>
      ) : (
        <Button onClick={openStalls} disabled={opening}>
          {opening ? <Spinner /> : null}
          Go to your stalls
        </Button>
      )}
    </PaymentPanel>
  )
}

function PaymentPanel({
  title,
  body,
  children,
}: {
  title: string
  body: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <PageHeader title="Payment" />
      <Panel className="max-w-xl">
        <PanelHeader title={title} />
        <p className="type-body text-muted-foreground">{body}</p>
        <div className="mt-4 flex flex-wrap gap-2">{children}</div>
      </Panel>
    </div>
  )
}
