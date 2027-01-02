import { fetchStallsQueryOptions } from '@/api/stallApi'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'

import {
  byEndDate,
  leaseState,
  leaseToneClass,
  timeLeftLabel,
} from '@/lib/stall-lease'
import { cn } from '@/lib/utils'

import { Button } from '@/components/ui/button'
import {
  Panel,
  PanelEmpty,
  PanelError,
  PanelHeader,
  PanelRowsSkeleton,
} from '@/components/ui/panel'

import { TenantActionButton } from './TenantActionButton'

export default function LatestStallExpiryScrollArea({
  className,
}: {
  className?: string
}) {
  const { data, isLoading, error, refetch } = useQuery(fetchStallsQueryOptions)

  const attention = (data?.stall ?? [])
    .filter((stall) => ['past', 'ending'].includes(leaseState(stall)))
    .sort(byEndDate)
  const upcoming = (data?.stall ?? [])
    .filter((stall) => leaseState(stall) === 'let' && stall.endAt)
    .sort(byEndDate)
  const rows = [...attention, ...upcoming].slice(0, 5)
  // The list tops up with the next leases to end; the count says so.
  const nextShown = Math.max(0, rows.length - attention.length)

  return (
    <Panel className={className}>
      <PanelHeader
        title="Leases to act on"
        meta={
          nextShown > 0
            ? `${attention.length} need follow-up, then the next ${nextShown} to end`
            : `${attention.length} past end date or ending within 30 days`
        }
        action={
          <Button
            variant="quiet"
            render={
              <Link
                to="/dashboard/tenant-information"
                search={{ view: 'attention' }}
              />
            }
          >
            View all
          </Button>
        }
      />
      {isLoading ? (
        <PanelRowsSkeleton rows={5} rowClassName="h-18 md:h-16" />
      ) : null}
      {error ? <PanelError what="leases" onRetry={() => refetch()} /> : null}
      {data && rows.length === 0 ? (
        <PanelEmpty>No lease has an end date yet.</PanelEmpty>
      ) : null}
      {rows.length > 0 ? (
        <ul className="-mx-1 flex flex-1 flex-col divide-y px-1">
          {rows.map((stall) => (
            <li
              key={stall.stallNumber}
              className="flex min-h-14 items-center gap-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <p className="type-body flex min-w-0 items-baseline gap-2">
                  <span className="type-id text-muted-foreground">
                    {stall.stallNumber}
                  </span>
                  <span className="truncate font-medium">
                    {stall.stallName}
                  </span>
                </p>
                {stall.stallOwnerId?.name ? (
                  <p className="type-meta text-muted-foreground truncate">
                    {stall.stallOwnerId.name}
                  </p>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span
                  className={cn(
                    'type-meta text-muted-foreground whitespace-nowrap',
                    leaseToneClass(stall.endAt),
                  )}
                >
                  {timeLeftLabel(stall.endAt)}
                </span>
                {stall.stallOwnerId && attention.includes(stall) ? (
                  <TenantActionButton
                    userName={stall.stallOwnerId.name}
                    userEmail={stall.stallOwnerId.email}
                    userStallId={stall.stallNumber}
                    userStallName={stall.stallName}
                    stallEndAt={stall.endAt}
                  />
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </Panel>
  )
}
