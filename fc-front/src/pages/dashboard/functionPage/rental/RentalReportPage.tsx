import { useSession } from '@/api/adminApi'
import { getAllPaymentRecordsQueryOptions } from '@/api/paymentApi'
import { fetchStallCurrentQueryOptions } from '@/api/stallApi'
import { useQuery } from '@tanstack/react-query'

import { PaymentRecordsTable } from '@/components/PaymentRecordsTable'

import { stallBills } from './bills'

export function RentalReportPage() {
  const { data: session } = useSession()
  const userId = session?.user?.id ?? ''
  const { data: records, isLoading } = useQuery(
    getAllPaymentRecordsQueryOptions,
  )
  const { data: leased } = useQuery({
    ...fetchStallCurrentQueryOptions(userId),
    enabled: Boolean(userId),
  })

  const userRecords =
    records?.filter((record) => record.userId === userId) || []
  const firstRent = (leased?.stalls ?? [])
    .filter((stall) => stall.rentStatus)
    .flatMap((stall) => stallBills(stall, userRecords, userId))
    .filter((bill) => bill.kind === 'rental' && !bill.record)
    .reduce((sum, bill) => sum + bill.unpaidTotal, 0)

  return (
    <PaymentRecordsTable
      title="Payment records"
      description="Monthly rental records for your stalls"
      records={userRecords}
      showMonthFilter={true}
      isLoading={isLoading}
      unbilledRent={firstRent}
    />
  )
}
