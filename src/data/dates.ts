import { fold } from '../lib/text'

/** "1938", "1938-04" or "1938-04-12": how dates are kept. */
const STORED = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const FULL_MONTHS = [
  'janeiro',
  'fevereiro',
  'marco',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

/** The number of a month written in words, in full or by its first three letters; 0 when it is not one. */
function monthNumber(word: string): number {
  const plain = word.replace(/\.$/, '')
  return FULL_MONTHS.indexOf(plain) + 1 || MONTHS.indexOf(plain) + 1
}

/** The date as it is kept, or null when there is no such day. */
function stored(year: string, month?: number, day?: number): string | null {
  if (month === undefined) return year
  if (month < 1 || month > 12) return null
  const pad = (n: number) => String(n).padStart(2, '0')
  if (day === undefined) return `${year}-${pad(month)}`
  // Day 0 of the next month is the last of this one. (A year before 100 would be read as 19xx.)
  const last = new Date(Date.UTC(2000, 0, 1))
  last.setUTCFullYear(Number(year), month, 0)
  return day >= 1 && day <= last.getUTCDate() ? `${year}-${pad(month)}-${pad(day)}` : null
}

/** Whether this is a date as they are kept, and one that exists. */
export function isDate(value: string): boolean {
  const [, year, month, day] = STORED.exec(value) ?? []
  return year !== undefined && stored(year, month ? Number(month) : undefined, day ? Number(day) : undefined) === value
}

/**
 * Reads a date the way people write it, the day first: "1938", "04/1938", "12/04/1938", "12-4-1938",
 * "12 de abril de 1938", "abr 1938", or as it is kept. Null when it is not a date. The year always
 * needs its four digits: in a family tree "38" could be any century.
 */
export function parseDate(text: string): string | null {
  const parts = fold(text)
    .trim()
    .replace(/\bde\b/g, ' ')
    .split(/[\s/.-]+/)
    .filter(Boolean)
  const isYear = (part: string) => /^\d{4}$/.test(part)
  if (parts.length < 1 || parts.length > 3) return null
  // Year first, as in "1938-04-12"; otherwise it comes last.
  if (parts.length > 1 && isYear(parts[0])) parts.reverse()
  const year = parts.pop()!
  if (!isYear(year)) return null
  const small = (part: string) => (/^\d{1,2}$/.test(part) ? Number(part) : NaN)
  const month = parts.pop()
  if (month === undefined) return stored(year)
  const monthAt = small(month) || monthNumber(month)
  const day = parts.pop()
  if (day === undefined) return stored(year, monthAt)
  const dayAt = small(day)
  return Number.isNaN(dayAt) ? null : stored(year, monthAt, dayAt)
}

/** A date as it is kept, the way it is typed: "12/04/1938", "04/1938" or "1938". */
export const typedDate = (value: string): string => (isDate(value) ? value.split('-').reverse().join('/') : value)
