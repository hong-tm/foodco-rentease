import { describe, expect, it } from 'vitest'

import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  formatDayShortMonth,
  formatISODate,
  formatLongDate,
  formatLongMonth,
  formatLongMonthYear,
  formatRangeDate,
  formatShortMonth,
  formatShortMonthYear,
  formatYearMonth,
  getCookie,
  isSameMonth,
  parseISODate,
  parseYearMonth,
  startOfDay,
  startOfMonth,
  subMonths,
} from './format'

describe('native date helpers', () => {
  it('computes startOfDay and startOfMonth without mutating input', () => {
    const src = new Date(2026, 11, 25, 17, 42, 33, 500)
    const day = startOfDay(src)
    expect(day.getFullYear()).toBe(2026)
    expect(day.getMonth()).toBe(11)
    expect(day.getDate()).toBe(25)
    expect(day.getHours()).toBe(0)
    expect(day.getMinutes()).toBe(0)
    expect(day.getSeconds()).toBe(0)
    expect(day.getMilliseconds()).toBe(0)
    expect(src.getHours()).toBe(17)

    const month = startOfMonth(src)
    expect(month.getFullYear()).toBe(2026)
    expect(month.getMonth()).toBe(11)
    expect(month.getDate()).toBe(1)
    expect(month.getHours()).toBe(0)
  })

  it('adds days across month, leap-year, and year boundaries', () => {
    expect(formatISODate(addDays(new Date(2024, 1, 28), 1))).toBe('2024-02-29')
    expect(formatISODate(addDays(new Date(2025, 1, 28), 1))).toBe('2025-03-01')
    expect(formatISODate(addDays(new Date(2026, 11, 30), 3))).toBe('2027-01-02')
    expect(formatISODate(addDays(new Date(2026, 0, 2), -5))).toBe('2025-12-28')
  })

  it('adds and subtracts months with end-of-month clamping and leap years', () => {
    expect(formatISODate(addMonths(new Date(2024, 0, 31), 1))).toBe(
      '2024-02-29',
    )
    expect(formatISODate(addMonths(new Date(2025, 0, 31), 1))).toBe(
      '2025-02-28',
    )
    expect(formatISODate(subMonths(new Date(2025, 2, 31), 1))).toBe(
      '2025-02-28',
    )
    expect(formatISODate(addMonths(new Date(2025, 10, 15), 3))).toBe(
      '2026-02-15',
    )
    expect(formatISODate(subMonths(new Date(2026, 1, 15), 5))).toBe(
      '2025-09-15',
    )
    expect(formatISODate(addMonths(new Date(2026, 4, 10), 0))).toBe(
      '2026-05-10',
    )
  })

  it('checks isSameMonth across years', () => {
    expect(isSameMonth(new Date(2026, 5, 1), new Date(2026, 5, 30))).toBe(true)
    expect(isSameMonth(new Date(2026, 5, 30), new Date(2026, 6, 1))).toBe(false)
    expect(isSameMonth(new Date(2025, 5, 15), new Date(2026, 5, 15))).toBe(
      false,
    )
  })

  it('computes calendar day differences including negative and DST/leap spans', () => {
    expect(
      differenceInCalendarDays(
        new Date(2026, 11, 25, 0, 1),
        new Date(2026, 11, 24, 23, 59),
      ),
    ).toBe(1)
    expect(
      differenceInCalendarDays(new Date(2026, 11, 24), new Date(2026, 11, 25)),
    ).toBe(-1)
    expect(
      differenceInCalendarDays(
        new Date(2026, 11, 25, 23, 59),
        new Date(2026, 11, 25, 0, 1),
      ),
    ).toBe(0)
    expect(
      differenceInCalendarDays(new Date(2024, 2, 1), new Date(2024, 1, 1)),
    ).toBe(29)
    expect(
      differenceInCalendarDays(new Date(2025, 2, 1), new Date(2025, 1, 1)),
    ).toBe(28)
    expect(
      differenceInCalendarDays(new Date(2026, 2, 9), new Date(2026, 2, 8)),
    ).toBe(1)
    expect(
      differenceInCalendarDays(new Date(2026, 10, 2), new Date(2026, 10, 1)),
    ).toBe(1)
  })

  it('parses yyyy-MM and ISO date strings into local dates', () => {
    const ym = parseYearMonth('2026-01')
    expect(ym.getFullYear()).toBe(2026)
    expect(ym.getMonth()).toBe(0)
    expect(ym.getDate()).toBe(1)

    const localDay = parseISODate('2026-07-04')
    expect(localDay.getFullYear()).toBe(2026)
    expect(localDay.getMonth()).toBe(6)
    expect(localDay.getDate()).toBe(4)
    expect(localDay.getHours()).toBe(0)

    const localYm = parseISODate('2026-07')
    expect(localYm.getFullYear()).toBe(2026)
    expect(localYm.getMonth()).toBe(6)
    expect(localYm.getDate()).toBe(1)

    const isoTs = parseISODate('2026-07-04T12:30:00.000Z')
    expect(isoTs.toISOString()).toBe('2026-07-04T12:30:00.000Z')
  })

  it('formats all required date patterns with date-fns parity', () => {
    const sample = new Date(2026, 11, 5)
    expect(formatShortMonth(sample)).toBe('Dec')
    expect(formatLongMonth(sample)).toBe('December')
    expect(formatShortMonthYear(sample)).toBe('Dec 2026')
    expect(formatLongMonthYear(sample)).toBe('December 2026')
    expect(formatDayShortMonth(sample)).toBe('5 Dec')
    expect(formatYearMonth(sample)).toBe('2026-12')
    expect(formatISODate(sample)).toBe('2026-12-05')
    expect(formatRangeDate(new Date(2022, 0, 20))).toBe('Jan 20, 2022')
    expect(formatRangeDate(new Date(2022, 1, 9))).toBe('Feb 09, 2022')

    expect(formatLongDate(new Date(2026, 11, 1))).toBe('December 1st, 2026')
    expect(formatLongDate(new Date(2026, 11, 2))).toBe('December 2nd, 2026')
    expect(formatLongDate(new Date(2026, 11, 3))).toBe('December 3rd, 2026')
    expect(formatLongDate(new Date(2026, 11, 4))).toBe('December 4th, 2026')
    expect(formatLongDate(new Date(2026, 11, 11))).toBe('December 11th, 2026')
    expect(formatLongDate(new Date(2026, 11, 12))).toBe('December 12th, 2026')
    expect(formatLongDate(new Date(2026, 11, 13))).toBe('December 13th, 2026')
    expect(formatLongDate(new Date(2026, 11, 21))).toBe('December 21st, 2026')
    expect(formatLongDate(new Date(2026, 11, 22))).toBe('December 22nd, 2026')
    expect(formatLongDate(new Date(2026, 11, 23))).toBe('December 23rd, 2026')
    expect(formatLongDate(new Date(2026, 11, 31))).toBe('December 31st, 2026')
  })

  it('reads cookies natively via getCookie', () => {
    document.cookie = 'sidebar_state=false; path=/'
    document.cookie = 'other_cookie=hello%20world; path=/'
    expect(getCookie('sidebar_state')).toBe('false')
    expect(getCookie('other_cookie')).toBe('hello world')
    expect(getCookie('missing_cookie')).toBeUndefined()
  })
})
