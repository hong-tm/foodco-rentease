import * as React from 'react'
import * as CalendarPrimitive from '@ui-sdk/react/calendar'
import { cn } from 'cn'
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from 'lucide-react'

import { buttonVariants, type Button } from '@/components/ui/button'

function Calendar({
  className,
  months = 1,
  showOutsideDays = true,
  captionLayout = 'label',
  buttonVariant = 'ghost',
  weekdayFormat,
  children,
  ...props
}: React.ComponentProps<typeof CalendarPrimitive.Calendar> & {
  captionLayout?: 'label' | 'dropdown'
  buttonVariant?: React.ComponentProps<typeof Button>['variant']
}) {
  return (
    <CalendarPrimitive.Calendar
      months={months}
      showOutsideDays={showOutsideDays}
      weekdayFormat={weekdayFormat}
      className={cn(
        'group/calendar bg-background w-fit max-w-[calc(100vw-1rem)] overflow-x-auto p-3 [--cell-radius:var(--radius-md)] [--cell-size:--spacing(8)] in-data-[slot=card-content]:bg-transparent in-data-[slot=popover-content]:bg-transparent max-[430px]:px-1 pointer-coarse:[--cell-size:--spacing(11)]',
        className,
      )}
      {...props}
    >
      {children ?? (
        <div className="relative flex flex-col gap-4 md:flex-row">
          <div className="absolute inset-x-0 top-0 flex w-full items-center justify-between gap-1">
            <CalendarPrimitive.CalendarPrevious
              className={cn(
                buttonVariants({ variant: buttonVariant }),
                'z-10 size-(--cell-size) p-0 select-none data-disabled:opacity-50',
              )}
            >
              <ChevronLeftIcon className="size-4" />
            </CalendarPrimitive.CalendarPrevious>
            <CalendarPrimitive.CalendarNext
              className={cn(
                buttonVariants({ variant: buttonVariant }),
                'z-10 size-(--cell-size) p-0 select-none data-disabled:opacity-50',
              )}
            >
              <ChevronRightIcon className="size-4" />
            </CalendarPrimitive.CalendarNext>
          </div>
          {Array.from({ length: months }, (_, offset) => (
            <CalendarMonth
              key={offset}
              offset={offset}
              months={months}
              captionLayout={captionLayout}
              shortWeekdays={weekdayFormat === undefined}
            />
          ))}
        </div>
      )}
    </CalendarPrimitive.Calendar>
  )
}

function CalendarMonth({
  offset,
  months,
  captionLayout,
  shortWeekdays,
}: {
  offset: number
  months: number
  captionLayout: 'label' | 'dropdown'
  shortWeekdays: boolean
}) {
  return (
    <CalendarPrimitive.CalendarGrid
      offset={offset}
      className="w-full border-collapse"
    >
      {(grid) => (
        <>
          <caption className="mb-4">
            <div className="flex h-(--cell-size) w-full items-center justify-center px-(--cell-size)">
              {captionLayout === 'dropdown' && offset === 0 ? (
                <span className="flex h-(--cell-size) w-full items-center justify-center gap-1.5 text-sm font-medium">
                  <CalendarDropdown kind="month" />
                  <CalendarDropdown kind="year" />
                </span>
              ) : offset === 0 ? (
                <CalendarPrimitive.CalendarHeading
                  className={cn(
                    'text-sm font-medium select-none',
                    months > 1 && 'sr-only',
                  )}
                />
              ) : null}
              {months > 1 && captionLayout === 'label' && (
                <span
                  aria-hidden="true"
                  className="text-sm font-medium select-none"
                >
                  {grid.label}
                </span>
              )}
            </div>
          </caption>
          <CalendarPrimitive.CalendarWeekdays className="[&>tr]:flex">
            {(index) => (
              <CalendarPrimitive.CalendarWeekday
                index={index}
                className="text-muted-foreground flex-1 rounded-(--cell-radius) text-[0.8rem] font-normal select-none"
              >
                {shortWeekdays ? (state) => state.label.slice(0, 2) : undefined}
              </CalendarPrimitive.CalendarWeekday>
            )}
          </CalendarPrimitive.CalendarWeekdays>
          <CalendarPrimitive.CalendarWeeks className="[&>tr]:mt-2 [&>tr]:flex [&>tr]:w-full [&>tr>td]:flex-1">
            {(cell) => <CalendarDay value={cell.date} />}
          </CalendarPrimitive.CalendarWeeks>
        </>
      )}
    </CalendarPrimitive.CalendarGrid>
  )
}

function CalendarDropdown({ kind }: { kind: 'month' | 'year' }) {
  const Select =
    kind === 'month'
      ? CalendarPrimitive.CalendarMonthSelect
      : CalendarPrimitive.CalendarYearSelect

  return (
    <Select
      aria-label={kind === 'month' ? 'Month' : 'Year'}
      className="bg-popover absolute inset-0 opacity-0"
      render={(props, state) => (
        <span className="border-input has-focus:border-ring has-focus:ring-ring/50 relative rounded-(--cell-radius) border shadow-xs has-focus:ring-3">
          <select {...props} />
          <span
            aria-hidden="true"
            className="[&>svg]:text-muted-foreground flex h-8 items-center gap-1 rounded-(--cell-radius) pr-1 pl-2 text-sm font-medium select-none [&>svg]:size-3.5"
          >
            {state.options.find((option) => option.value === state.value)
              ?.label ?? state.value}
            <ChevronDownIcon className="size-4" />
          </span>
        </span>
      )}
    />
  )
}

function CalendarDay({
  className,
  children,
  ...props
}: React.ComponentProps<typeof CalendarPrimitive.CalendarDay>) {
  return (
    <CalendarPrimitive.CalendarDay
      className={cn(
        'group/day relative aspect-square h-full w-full rounded-(--cell-radius) p-0 text-center outline-none select-none',
        '[&:first-child[data-selected]>span]:rounded-l-(--cell-radius) [&:last-child[data-selected]>span]:rounded-r-(--cell-radius)',
        'data-today:bg-accent data-today:text-accent-foreground data-today:rounded-(--cell-radius) data-today:data-[selected]:rounded-none',
        'data-range-start:bg-accent data-range-start:rounded-l-(--cell-radius)',
        'data-range-middle:rounded-none',
        'data-range-end:bg-accent data-range-end:rounded-r-(--cell-radius)',
        'data-outside:text-muted-foreground',
        'data-disabled:text-muted-foreground data-disabled:opacity-50 data-unavailable:line-through',
        className,
      )}
      {...props}
    >
      {(state) => {
        const isRange = state.rangeStart || state.rangeEnd || state.inRange
        const isMiddle = state.inRange && !state.rangeStart && !state.rangeEnd

        return (
          <span
            data-selected-single={state.selected && !isRange}
            data-range-start={state.rangeStart}
            data-range-end={state.rangeEnd}
            data-range-middle={isMiddle}
            className={cn(
              buttonVariants({ variant: 'ghost', size: 'icon' }),
              'group-focus-visible/day:border-ring group-focus-visible/day:ring-ring/50 data-[range-end=true]:bg-primary data-[range-end=true]:text-primary-foreground data-[range-middle=true]:bg-accent data-[range-middle=true]:text-accent-foreground data-[range-start=true]:bg-primary data-[range-start=true]:text-primary-foreground data-[selected-single=true]:bg-primary data-[selected-single=true]:text-primary-foreground dark:hover:text-accent-foreground relative isolate z-10 flex aspect-square size-auto w-full min-w-(--cell-size) flex-col gap-1 border-0 leading-none font-normal group-focus-visible/day:relative group-focus-visible/day:z-10 group-focus-visible/day:ring-[3px] data-[range-end=true]:rounded-(--cell-radius) data-[range-end=true]:rounded-r-(--cell-radius) data-[range-middle=true]:rounded-none data-[range-start=true]:rounded-(--cell-radius) data-[range-start=true]:rounded-l-(--cell-radius) [&>span]:text-xs [&>span]:opacity-70',
            )}
          >
            {typeof children === 'function'
              ? children(state)
              : (children ?? state.label)}
          </span>
        )
      }}
    </CalendarPrimitive.CalendarDay>
  )
}

export { Calendar, CalendarDay }
