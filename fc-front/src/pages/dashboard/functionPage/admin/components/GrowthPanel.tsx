import { fetchUsersQueryOptions } from '@/api/adminApi'
import { fetchStallsQueryOptions } from '@/api/stallApi'
import type { AppPath } from '@/pages/dashboard/components/nav-data'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  addMonths,
  format,
  isSameMonth,
  startOfMonth,
  subMonths,
} from 'date-fns'

import { cn } from '@/lib/utils'

import { Button } from '@/components/ui/button'
import { Panel, PanelError } from '@/components/ui/panel'
import { Skeleton } from '@/components/ui/skeleton'

import { ColumnChart } from './ColumnChart'

function Trend({
  title,
  total,
  note,
  link,
  to,
  series,
  color,
  empty,
}: {
  title: string
  empty: string
  total: number
  note: string
  link: string
  to: AppPath
  series: { label: string; value: number }[]
  color: string
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2 p-4 md:p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="type-section">{title}</h2>
        <Button variant="quiet" render={<Link to={to} />}>
          {link}
        </Button>
      </div>
      <div>
        <p className="type-figure">{total}</p>
        <p className="type-meta text-muted-foreground">{note}</p>
      </div>
      {total === 0 ? (
        <p className="type-meta text-muted-foreground grid h-22 place-items-center text-center">
          {empty}
        </p>
      ) : (
        <ColumnChart
          bare
          data={series}
          series={[{ key: 'value', label: title, color }]}
          colorOf={(point) =>
            point.label === format(new Date(), 'MMM')
              ? color
              : 'var(--chart-1-soft)'
          }
          height={88}
          ticks={[0, Math.max(1, ...series.map((point) => point.value))]}
        />
      )}
    </div>
  )
}

/** Small counts: a figure with six small columns says it, axes would not add. */
export default function GrowthPanel({ className }: { className?: string }) {
  const stalls = useQuery(fetchStallsQueryOptions)
  const users = useQuery(fetchUsersQueryOptions)
  const now = new Date()

  const startMonths = Array.from({ length: 6 }, (_, i) =>
    startOfMonth(addMonths(now, i - 3)),
  )
  const starts = startMonths.map((month) => ({
    label: format(month, 'MMM'),
    value: (stalls.data?.stall ?? []).filter(
      (stall) => stall.startAt && isSameMonth(new Date(stall.startAt), month),
    ).length,
  }))
  const signupMonths = Array.from({ length: 6 }, (_, i) =>
    startOfMonth(subMonths(now, 5 - i)),
  )
  const signups = signupMonths.map((month) => ({
    label: format(month, 'MMM'),
    value: (users.data?.users ?? []).filter((user) =>
      isSameMonth(new Date(user.createdAt), month),
    ).length,
  }))
  const totalOf = (points: { value: number }[]) =>
    points.reduce((sum, point) => sum + point.value, 0)

  if (stalls.isLoading || users.isLoading) {
    return (
      <Panel className={className}>
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-46 md:h-50" />
          <Skeleton className="h-46 md:h-50" />
        </div>
      </Panel>
    )
  }
  if (stalls.error || users.error) {
    return (
      <Panel className={className}>
        <PanelError
          what="growth"
          onRetry={() => {
            stalls.refetch()
            users.refetch()
          }}
        />
      </Panel>
    )
  }

  const startTotal = totalOf(starts)
  const signupTotal = totalOf(signups)
  return (
    <Panel
      className={cn(
        'grid gap-0 divide-y p-0 md:grid-cols-2 md:divide-x md:divide-y-0 md:p-0',
        className,
      )}
    >
      <Trend
        title="New rental starts"
        total={startTotal}
        note={`Lease${startTotal === 1 ? '' : 's'} starting, ${format(startMonths[0], 'MMM')} to ${format(startMonths[5], 'MMM yyyy')}`}
        link="Open tenants"
        to="/dashboard/tenant-information"
        series={starts}
        color="var(--chart-1)"
        empty="No lease starts in this window."
      />
      <Trend
        title="New registrations"
        total={signupTotal}
        note={`Account${signupTotal === 1 ? '' : 's'} created, ${format(signupMonths[0], 'MMM')} to ${format(signupMonths[5], 'MMM yyyy')}`}
        link="Open users"
        to="/dashboard/admin"
        series={signups}
        color="var(--chart-1)"
        empty="No new accounts in this window."
      />
    </Panel>
  )
}
