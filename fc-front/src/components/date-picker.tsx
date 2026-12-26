import * as React from 'react'
import { CalendarIcon } from 'lucide-react'

import {
  addDays,
  formatISODate,
  formatRangeDate,
  parseISODate,
} from '@/lib/format'
import { cn } from '@/lib/utils'

import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'

export function DatePickerWithRange({
  className,
}: React.HTMLAttributes<HTMLDivElement>) {
  const [range, setRange] = React.useState<[string, string] | null>([
    '2022-01-20',
    formatISODate(addDays(new Date(2022, 0, 20), 20)),
  ])
  const date = range
    ? { from: parseISODate(range[0]), to: parseISODate(range[1]) }
    : undefined

  return (
    <div className={cn('grid gap-2', className)}>
      <Popover>
        <PopoverTrigger
          render={
            <Button
              id="date"
              variant={'outline'}
              className={cn(
                'w-75 justify-start text-left font-normal',
                !date && 'text-muted-foreground',
              )}
            />
          }
        >
          <CalendarIcon className="mr-2 h-4 w-4" />
          {date?.from ? (
            date.to ? (
              <>
                {formatRangeDate(date.from)} - {formatRangeDate(date.to)}
              </>
            ) : (
              formatRangeDate(date.from)
            )
          ) : (
            <span>Pick a date</span>
          )}
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="range"
            defaultMonth={range?.[0].slice(0, 7)}
            value={range}
            onValueChange={(next) =>
              setRange(
                Array.isArray(next) && next.length === 2
                  ? [next[0], next[1]]
                  : null,
              )
            }
            months={2}
          />
        </PopoverContent>
      </Popover>
    </div>
  )
}
