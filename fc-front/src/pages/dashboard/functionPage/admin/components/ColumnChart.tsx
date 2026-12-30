import { useState } from 'react'

import { niceTicks } from '@/lib/format'
import { cn } from '@/lib/utils'

export type ColumnSeries = { key: string; label: string; color: string }

export function ColumnChart<T extends { label: string }>({
  data,
  series,
  colorOf,
  ticks,
  formatTick = String,
  formatValue,
  height = 168,
  onSelect,
  bare = false,
}: {
  data: T[]
  series: ColumnSeries[]
  colorOf?: (datum: T) => string
  ticks?: number[]
  formatTick?: (value: number) => string
  formatValue?: (value: number) => string
  height?: number
  onSelect?: (datum: T) => void
  bare?: boolean
}) {
  const [hovered, setHovered] = useState<number | null>(null)

  const max = Math.max(
    0,
    ...data.map((datum) =>
      series.reduce(
        (sum, s) =>
          sum + Number((datum as Record<string, unknown>)[s.key] ?? 0),
        0,
      ),
    ),
  )
  const yTicks = ticks ?? niceTicks(Math.max(max, 3))
  const yMax = Math.max(yTicks[yTicks.length - 1] ?? 1, 1)
  const plotHeight = Math.max(height - 28, 48)
  const hoveredDatum = hovered !== null ? data[hovered] : null

  return (
    <div
      className="relative flex min-w-0 flex-1 flex-col select-none"
      style={{ minHeight: height }}
      onMouseLeave={() => setHovered(null)}
    >
      <div className="flex min-w-0 flex-1">
        {bare ? null : (
          <div
            className="type-caption text-muted-foreground relative mr-2 w-9 shrink-0 tabular-nums"
            style={{ height: plotHeight }}
          >
            {yTicks.map((tick) => {
              const pct = (tick / yMax) * 100
              return (
                <span
                  key={tick}
                  className="absolute right-0 -translate-y-1/2 leading-none"
                  style={{ bottom: `${pct}%`, transform: 'translateY(50%)' }}
                >
                  {formatTick(tick)}
                </span>
              )
            })}
          </div>
        )}
        <div
          className="relative flex min-w-0 flex-1 items-end gap-1"
          style={{ height: plotHeight }}
        >
          {bare
            ? null
            : yTicks.map((tick) => (
                <div
                  key={tick}
                  aria-hidden="true"
                  className="border-border pointer-events-none absolute inset-x-0 border-t"
                  style={{ bottom: `${(tick / yMax) * 100}%` }}
                />
              ))}
          {data.map((datum, index) => {
            const values = series.map((s) =>
              Math.max(
                0,
                Number((datum as Record<string, unknown>)[s.key] ?? 0),
              ),
            )
            const topIndex = values.reduce(
              (last, v, i) => (v > 0 ? i : last),
              -1,
            )
            const isHovered = hovered === index
            return (
              <div
                key={`${datum.label}-${index}`}
                className={cn(
                  'relative z-10 flex h-full min-w-0 flex-1 flex-col justify-end px-1',
                  isHovered && 'bg-muted/60 rounded-sm',
                  onSelect && 'cursor-pointer',
                )}
                onMouseEnter={() => setHovered(index)}
                onClick={onSelect ? () => onSelect(datum) : undefined}
              >
                <div className="mx-auto flex h-full w-full max-w-12 flex-col-reverse">
                  {series.map((s, sIndex) => {
                    const val = values[sIndex]
                    if (val <= 0) return null
                    const pct = Math.min(100, (val / yMax) * 100)
                    const fill =
                      series.length === 1 && colorOf ? colorOf(datum) : s.color
                    return (
                      <div
                        key={s.key}
                        className={cn(
                          'w-full shrink-0',
                          sIndex === topIndex && 'rounded-t-sm',
                        )}
                        style={{
                          height: `${pct}%`,
                          backgroundColor: fill,
                        }}
                      />
                    )
                  })}
                </div>
              </div>
            )
          })}
          {hoveredDatum !== null && hovered !== null ? (
            <div
              role="tooltip"
              className="bg-background border-border pointer-events-none absolute top-1 z-20 min-w-32 rounded-lg border px-2.5 py-1.5 shadow-md"
              style={{
                left: `${((hovered + 0.5) / Math.max(data.length, 1)) * 100}%`,
                transform:
                  hovered > data.length / 2
                    ? 'translateX(-100%)'
                    : 'translateX(0%)',
              }}
            >
              <p className="type-caption text-foreground mb-1 font-medium">
                {hoveredDatum.label}
              </p>
              <div className="flex flex-col gap-1">
                {series.map((s) => {
                  const val = Number(
                    (hoveredDatum as Record<string, unknown>)[s.key] ?? 0,
                  )
                  const dotColor =
                    series.length === 1 && colorOf
                      ? colorOf(hoveredDatum)
                      : s.color
                  return (
                    <div
                      key={s.key}
                      className="type-caption flex items-center justify-between gap-4 tabular-nums"
                    >
                      <span className="text-muted-foreground flex items-center gap-1.5">
                        <span
                          aria-hidden="true"
                          className="size-2 shrink-0 rounded-xs"
                          style={{ backgroundColor: dotColor }}
                        />
                        {s.label}
                      </span>
                      <span className="text-foreground font-medium">
                        {formatValue ? formatValue(val) : String(val)}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : null}
        </div>
      </div>
      <div className="mt-2 flex min-w-0">
        {bare ? null : <div className="mr-2 w-9 shrink-0" />}
        <div className="flex min-w-0 flex-1 gap-1">
          {data.map((datum, index) => (
            <span
              key={`${datum.label}-${index}`}
              className="type-caption text-muted-foreground min-w-0 flex-1 truncate text-center leading-none"
            >
              {datum.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

export function ChartLegend({ series }: { series: ColumnSeries[] }) {
  return (
    <ul className="type-meta text-muted-foreground flex flex-wrap gap-x-3 gap-y-1">
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="size-2.5 rounded-xs"
            style={{ background: s.color }}
          />
          {s.label}
        </li>
      ))}
    </ul>
  )
}
