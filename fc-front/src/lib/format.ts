const moneyFormat = new Intl.NumberFormat('en-MY', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** "RM 7,096.00" */
export function formatRM(value: number) {
  return `RM ${moneyFormat.format(value)}`
}

/** "+RM 12.00", "−RM 135.50" with a true minus sign */
export function formatSignedRM(value: number) {
  return `${value < 0 ? '−' : '+'}RM ${moneyFormat.format(Math.abs(value))}`
}

/** "+4.2%", "−1.9%" */
export function formatSignedPercent(value: number) {
  return `${value < 0 ? '−' : '+'}${Math.abs(value).toFixed(1)}%`
}

export function countLabel(
  n: number,
  singular: string,
  plural = `${singular}s`,
) {
  return `${n} ${n === 1 ? singular : plural}`
}

/** "5 Dec 2026" */
export function formatDate(value: Date | string | number) {
  return new Date(value).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

/** Round, even axis ticks from zero with the top tick above the maximum. */
export function niceTicks(max: number, intervals = 4) {
  if (max <= 0) return [0, 1]
  const rough = max / intervals
  const power = 10 ** Math.floor(Math.log10(rough))
  const step =
    [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s * intervals > max) ??
    10 * power
  const count = Math.floor(max / step) + 1
  return Array.from({ length: count + 1 }, (_, i) => i * step)
}

export function initials(name?: string | null) {
  if (!name) return '?'
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('')
}

/** "8 m²", or a dash when the stall has no size yet */
export function formatSize(size?: string | number | null) {
  const value = Number(size)
  return value ? `${value} m²` : '—'
}

export type DateInput = Date | string | number

const shortMonthFormat = new Intl.DateTimeFormat('en-US', { month: 'short' })
const longMonthFormat = new Intl.DateTimeFormat('en-US', { month: 'long' })

function toDate(value: DateInput): Date {
  return value instanceof Date ? new Date(value.getTime()) : new Date(value)
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function pad4(value: number): string {
  return String(value).padStart(4, '0')
}

function ordinal(day: number): string {
  const mod100 = day % 100
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`
  if (day % 10 === 1) return `${day}st`
  if (day % 10 === 2) return `${day}nd`
  if (day % 10 === 3) return `${day}rd`
  return `${day}th`
}

export function startOfDay(value: DateInput): Date {
  const date = toDate(value)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0)
}

export function startOfMonth(value: DateInput): Date {
  const date = toDate(value)
  return new Date(date.getFullYear(), date.getMonth(), 1, 0, 0, 0, 0)
}

export function addDays(value: DateInput, amount: number): Date {
  const date = toDate(value)
  date.setDate(date.getDate() + amount)
  return date
}

export function addMonths(value: DateInput, amount: number): Date {
  const date = toDate(value)
  if (!amount) return date
  const dayOfMonth = date.getDate()
  const endOfDesiredMonth = new Date(date.getTime())
  endOfDesiredMonth.setMonth(date.getMonth() + amount + 1, 0)
  const daysInMonth = endOfDesiredMonth.getDate()
  if (dayOfMonth >= daysInMonth) return endOfDesiredMonth
  date.setFullYear(
    endOfDesiredMonth.getFullYear(),
    endOfDesiredMonth.getMonth(),
    dayOfMonth,
  )
  return date
}

export function subMonths(value: DateInput, amount: number): Date {
  return addMonths(value, -amount)
}

export function isSameMonth(left: DateInput, right: DateInput): boolean {
  const a = toDate(left)
  const b = toDate(right)
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()
}

export function differenceInCalendarDays(
  left: DateInput,
  right: DateInput,
): number {
  const a = toDate(left)
  const b = toDate(right)
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())
  return Math.round((utcA - utcB) / 86_400_000)
}

export function parseYearMonth(value: string): Date {
  const [year, month] = value.split('-').map(Number)
  return new Date(year, month - 1, 1)
}

export function parseISODate(value: string): Date {
  const match = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(value.trim())
  if (match) {
    return new Date(
      Number(match[1]),
      Number(match[2]) - 1,
      match[3] ? Number(match[3]) : 1,
    )
  }
  return new Date(value)
}

export function formatShortMonth(value: DateInput): string {
  return shortMonthFormat.format(toDate(value))
}

export function formatLongMonth(value: DateInput): string {
  return longMonthFormat.format(toDate(value))
}

export function formatShortMonthYear(value: DateInput): string {
  const date = toDate(value)
  return `${shortMonthFormat.format(date)} ${pad4(date.getFullYear())}`
}

export function formatLongMonthYear(value: DateInput): string {
  const date = toDate(value)
  return `${longMonthFormat.format(date)} ${pad4(date.getFullYear())}`
}

export function formatDayShortMonth(value: DateInput): string {
  const date = toDate(value)
  return `${date.getDate()} ${shortMonthFormat.format(date)}`
}

export function formatYearMonth(value: DateInput): string {
  const date = toDate(value)
  return `${pad4(date.getFullYear())}-${pad2(date.getMonth() + 1)}`
}

export function formatISODate(value: DateInput): string {
  const date = toDate(value)
  return `${pad4(date.getFullYear())}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

export function formatLongDate(value: DateInput): string {
  const date = toDate(value)
  return `${longMonthFormat.format(date)} ${ordinal(date.getDate())}, ${pad4(date.getFullYear())}`
}

export function formatRangeDate(value: DateInput): string {
  const date = toDate(value)
  return `${shortMonthFormat.format(date)} ${pad2(date.getDate())}, ${date.getFullYear()}`
}

export function getCookie(name: string): string | undefined {
  if (typeof document === 'undefined' || !document.cookie) return undefined
  const prefix = `${encodeURIComponent(name)}=`
  for (const part of document.cookie.split(';')) {
    const trimmed = part.trim()
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length))
    }
  }
  return undefined
}
