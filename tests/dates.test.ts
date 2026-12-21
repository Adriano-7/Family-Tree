import { describe, expect, it } from 'vitest'
import { isDate, parseDate, typedDate } from '../src/data/dates'

describe('parseDate', () => {
  it('reads the ways a date is written, the day first', () => {
    for (const text of [
      '12/04/1938',
      '12/4/1938',
      '12-04-1938',
      '12.4.1938',
      ' 12 04 1938 ',
      '1938-04-12',
      '1938/4/12',
      '12 de abril de 1938',
      '12 Abril 1938',
      '12 abr. 1938',
    ])
      expect([text, parseDate(text)]).toEqual([text, '1938-04-12'])
    expect(parseDate('1 de março de 2001')).toBe('2001-03-01')
  })

  it('reads a month or a year alone', () => {
    for (const text of ['04/1938', '4-1938', '1938-04', 'abril de 1938', 'abr 1938'])
      expect([text, parseDate(text)]).toEqual([text, '1938-04'])
    expect(parseDate(' 1938 ')).toBe('1938')
  })

  it('refuses what is not a date, or a day that does not exist', () => {
    for (const text of [
      '',
      'ontem',
      '12/04/38',
      '31/02/1938',
      '04/13/1938',
      '0/4/1938',
      '12/abc/1938',
      '1938-00',
      '12/04/1938/1',
      '19380412',
    ])
      expect([text, parseDate(text)]).toEqual([text, null])
    expect(parseDate('29/02/2000')).toBe('2000-02-29')
    expect(parseDate('29/02/1900')).toBeNull()
  })
})

describe('kept dates', () => {
  it('are recognised, and typed back the way they are read', () => {
    for (const date of ['1938', '1938-04', '1938-04-12']) {
      expect(isDate(date)).toBe(true)
      expect(parseDate(typedDate(date))).toBe(date)
    }
    expect(typedDate('1938-04-12')).toBe('12/04/1938')
    expect(typedDate('cerca de 1900')).toBe('cerca de 1900')
    for (const date of ['12/04/1938', '1938-4-12', '1938-02-31', '']) expect(isDate(date)).toBe(false)
  })
})
