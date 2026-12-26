import type {
  CreatePaymentRecordRequest,
  PaymentIntentRequest,
  PaymentIntentResponse,
  PaymentRecord,
} from '@server/lib/sharedType'
import type { Stripe } from '@stripe/stripe-js'
import { queryOptions } from '@tanstack/react-query'

import { api } from '@/lib/api'
import { authClient } from '@/lib/auth-client'

export type { PaymentRecord }

let stripePromise: Promise<Stripe | null> | null = null

export function getStripe() {
  if (!stripePromise) {
    stripePromise = import('@stripe/stripe-js').then(({ loadStripe }) =>
      loadStripe(
        'pk_test_51Q0PgoRs6oUNWmV9hY185GXM1BsHqXDjJyvzQVfXtBtc5AFsIyGt4Fm5tDO27Y81CfA0WjfA2jUesfYy6rvvncyi00dzTzDXSX',
        {
          apiVersion: '2024-12-18.acacia',
        },
      ),
    )
  }
  return stripePromise
}

// API Functions
export async function getAllPaymentRecords(): Promise<PaymentRecord[]> {
  const session = await authClient.getSession()
  const token = session?.data?.session?.token

  if (!token) throw new Error('No token found')

  const res = await api.payments.records.$get()

  if (!res.ok) {
    const data = await res.json()
    throw new Error(data.message)
  }

  const data = await res.json()
  return data as PaymentRecord[]
}

export async function createPaymentIntent(
  payload: PaymentIntentRequest,
): Promise<PaymentIntentResponse> {
  const res = await api.payments['create-payment-intent'].$post({
    json: payload,
  })

  if (!res.ok) {
    const data = await res.json()
    throw new Error(data.message)
  }

  return res.json()
}

export async function confirmPayment(paymentIntentId: string) {
  const res = await api.payments.confirm.$post({ json: { paymentIntentId } })

  if (!res.ok) {
    const data = await res.json()
    throw new Error(data.message)
  }

  return res.json()
}

export type ConfirmedPayment = Awaited<ReturnType<typeof confirmPayment>>

export const confirmPaymentQueryOptions = (paymentIntentId: string) =>
  queryOptions({
    queryKey: [...paymentsQueryKey.all, 'confirm', paymentIntentId],
    queryFn: () => confirmPayment(paymentIntentId),
    enabled: Boolean(paymentIntentId),
    retry: false,
  })

export async function createUtilityPaymentRecord(
  data: CreatePaymentRecordRequest,
): Promise<PaymentRecord> {
  const session = await authClient.getSession()
  const token = session?.data?.session?.token

  if (!token) throw new Error('No token found')

  const res = await api.payments['create-utility-payment'].$post({
    json: data,
  })

  if (!res.ok) {
    const data = await res.json()
    throw new Error('message' in data ? data.message : data.error)
  }

  const responseData = await res.json()
  return responseData.payment as PaymentRecord
}

// query key
export const paymentsQueryKey = {
  all: ['payment'],
  record: () => [...paymentsQueryKey.all, 'get-record'],
}

// Query Options
export const getAllPaymentRecordsQueryOptions = queryOptions<PaymentRecord[]>({
  queryKey: paymentsQueryKey.record(),
  queryFn: getAllPaymentRecords,
  staleTime: 1000 * 60 * 1, // 1 minute
})

// Helper Functions
export function removePaymentRecordById(
  records: PaymentRecord[] | undefined,
  id: string,
): PaymentRecord[] {
  return records ? records.filter((record) => record.paymentId !== id) : []
}
