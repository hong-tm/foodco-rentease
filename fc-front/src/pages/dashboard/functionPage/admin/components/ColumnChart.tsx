import { useState } from 'react'

import { niceTicks } from '@/lib/format'
import { cn } from '@/lib/utils'

export type ColumnSeries = { key: string; label: string; color: string }

function valueOf<T extends { label: string }>(datum: T, key: string) {
  return Number((datum as Record<string, unknown>)[key] ?? 0)
}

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
  const [activeIndex, setActiveIndex] = useState<number | null>(null)

  const max = Math.max(
    0,
    ...data.map((datum) =>
      series.reduce((sum, s) => sum + valueOf(datum, s.key), 0),
    ),
  )
  const yTicks = ticks ?? niceTicks(Math.max(max, 3))
  const yMax = Math.max(yTicks[yTicks.length - 1] ?? 1, 1)
  const colCount = Math.max(data.length, 1)
  const labelFontSize = data.length > 8 ? 10 : 12
  const activeDatum = activeIndex !== null ? data[activeIndex] : undefined
  const showLeftTooltip =
    activeIndex !== null && data.length > 2 && activeIndex >= data.length / 2

  return (
    <div
      className="relative min-w-0 flex-1 select-none"
      style={{ minHeight: height }}
    >
      <div
        role={onSelect ? 'group' : 'img'}
        aria-label={series.map((s) => s.label).join(', ')}
        className="absolute inset-0 flex flex-col"
        onMouseLeave={() => setActiveIndex(null)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setActiveIndex(null)
        }}
      >
        <div className="relative flex min-h-0 flex-1 pt-1">
          {bare ? null : (
            <div aria-hidden="true" className="relative w-9 shrink-0">
              {yTicks.map((tick) => {
                const bottomPct = (tick / yMax) * 100
                return (
                  <span
                    key={tick}
                    className="text-muted-foreground absolute right-2 translate-y-1/2 text-xs leading-none tabular-nums"
                    style={{ bottom: `${bottomPct}%` }}
                  >
                    {formatTick(tick)}
                  </span>
                )
              })}
            </div>
          )}

          <div className="relative min-w-0 flex-1">
            {bare ? null : (
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 size-full overflow-visible"
              >
                {yTicks.map((tick) => {
                  const yPct = 100 - (tick / yMax) * 100
                  return (
                    <line
                      key={tick}
                      x1="0"
                      x2="100%"
                      y1={`${yPct}%`}
                      y2={`${yPct}%`}
                      stroke="var(--border)"
                      strokeOpacity="0.5"
                      strokeWidth="1"
                    />
                  )
                })}
              </svg>
            )}

            <div
              className="relative z-10 grid size-full grid-rows-1"
              style={{
                gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))`,
              }}
            >
              {data.map((datum, index) => {
                const segments = series
                  .map((s) => ({
                    key: s.key,
                    label: s.label,
                    value: Math.max(0, valueOf(datum, s.key)),
                    fill: colorOf ? colorOf(datum) : s.color,
                  }))
                  .filter((seg) => seg.value > 0)
                const total = segments.reduce((sum, seg) => sum + seg.value, 0)
                const totalPct = Math.min(100, (total / yMax) * 100)
                const isActive = activeIndex === index
                const summary = series
                  .map((s) => {
                    const val = valueOf(datum, s.key)
                    return `${s.label} ${formatValue ? formatValue(val) : val.toLocaleString()}`
                  })
                  .join(', ')

                let cursorPct = 100
                const rects = segments.map((seg) => {
                  const segPct = total > 0 ? (seg.value / total) * 100 : 0
                  cursorPct -= segPct
                  return {
                    ...seg,
                    yPct: Math.max(0, cursorPct),
                    hPct: segPct,
                  }
                })

                const barGraphic = (
                  <>
                    <span
                      aria-hidden="true"
                      className={cn(
                        'bg-muted pointer-events-none absolute inset-x-0.5 inset-y-0 rounded-xs transition-opacity',
                        isActive ? 'opacity-60' : 'opacity-0',
                      )}
                    />
                    {total > 0 ? (
                      <div
                        className="relative z-10 w-full overflow-hidden"
                        style={{
                          height: `${totalPct}%`,
                          maxWidth: 48,
                          borderTopLeftRadius: 4,
                          borderTopRightRadius: 4,
                        }}
                      >
                        <svg
                          aria-hidden="true"
                          className="absolute inset-0 block size-full"
                          preserveAspectRatio="none"
                        >
                          {rects.map((rect) => (
                            <rect
                              key={rect.key}
                              x="0"
                              y={`${rect.yPct}%`}
                              width="100%"
                              height={`${rect.hPct}%`}
                              fill={rect.fill}
                            />
                          ))}
                        </svg>
                      </div>
                    ) : null}
                  </>
                )

                const slotClass = cn(
                  'focus-visible:ring-ring relative flex h-full min-h-0 w-full items-end justify-center px-1 outline-none focus-visible:ring-2',
                  onSelect ? 'cursor-pointer' : 'cursor-default',
                )

                if (onSelect) {
                  return (
                    <button
                      key={datum.label}
                      type="button"
                      aria-label={`${datum.label}: ${summary}`}
                      className={slotClass}
                      onClick={() => onSelect(datum)}
                      onMouseEnter={() => setActiveIndex(index)}
                      onFocus={() => setActiveIndex(index)}
                      onBlur={() =>
                        setActiveIndex((cur) => (cur === index ? null : cur))
                      }
                    >
                      {barGraphic}
                    </button>
                  )
                }

                return (
                  <div
                    key={datum.label}
                    tabIndex={0}
                    aria-label={`${datum.label}: ${summary}`}
                    className={slotClass}
                    onMouseEnter={() => setActiveIndex(index)}
                    onFocus={() => setActiveIndex(index)}
                    onBlur={() =>
                      setActiveIndex((cur) => (cur === index ? null : cur))
                    }
                  >
                    {barGraphic}
                  </div>
                )
              })}
            </div>

            {activeDatum && activeIndex !== null ? (
              <div
                role="tooltip"
                className="border-border bg-background type-caption pointer-events-none absolute top-2 z-20 grid min-w-32 items-start gap-1.5 rounded-lg border px-2.5 py-1.5 shadow-xl"
                style={
                  data.length <= 2
                    ? { left: '50%', transform: 'translateX(-50%)' }
                    : showLeftTooltip
                      ? {
                          right: `${((colCount - activeIndex) / colCount) * 100}%`,
                          marginRight: 8,
                        }
                      : {
                          left: `${((activeIndex + 1) / colCount) * 100}%`,
                          marginLeft: 8,
                        }
                }
              >
                <div className="font-medium">{activeDatum.label}</div>
                <div className="grid gap-1">
                  {series.map((s) => {
                    const val = valueOf(activeDatum, s.key)
                    const dotColor = colorOf ? colorOf(activeDatum) : s.color
                    return formatValue ? (
                      <span
                        key={s.key}
                        className="flex w-full justify-between gap-4"
                      >
                        <span className="text-muted-foreground">{s.label}</span>
                        <span className="font-medium tabular-nums">
                          {formatValue(val)}
                        </span>
                      </span>
                    ) : (
                      <div
                        key={s.key}
                        className="flex w-full items-center gap-2"
                      >
                        <span
                          aria-hidden="true"
                          className="size-2.5 shrink-0 rounded-xs"
                          style={{ background: dotColor }}
                        />
                        <span className="text-muted-foreground flex-1">
                          {s.label}
                        </span>
                        <span className="text-foreground font-medium tabular-nums">
                          {val.toLocaleString()}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 pt-2">
          {bare ? null : <div aria-hidden="true" className="w-9 shrink-0" />}
          <div
            className="grid min-w-0 flex-1"
            style={{
              gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))`,
            }}
          >
            {data.map((datum) => (
              <span
                key={datum.label}
                className="text-muted-foreground truncate text-center leading-none"
                style={{ fontSize: labelFontSize }}
              >
                {datum.label}
              </span>
            ))}
          </div>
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
