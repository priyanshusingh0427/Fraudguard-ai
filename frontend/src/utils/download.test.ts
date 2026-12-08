import { describe, expect, it } from 'vitest'

import { csvValue, filenameFromHeader, toCsv } from './download'

describe('csvValue', () => {
  it('passes plain values through', () => {
    expect(csvValue('abc')).toBe('abc')
    expect(csvValue(12.5)).toBe('12.5')
    expect(csvValue(null)).toBe('')
    expect(csvValue(undefined)).toBe('')
  })

  it('keeps negative numbers numeric', () => {
    expect(csvValue(-1.25)).toBe('-1.25')
    expect(csvValue('-3')).toBe('-3')
  })

  it('neutralises spreadsheet formula injection', () => {
    expect(csvValue('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)")
    expect(csvValue('+cmd')).toBe("'+cmd")
    expect(csvValue('@x')).toBe("'@x")
    expect(csvValue('-2+3')).toBe("'-2+3")
  })

  it('quotes values containing commas, quotes or newlines', () => {
    expect(csvValue('a,b')).toBe('"a,b"')
    expect(csvValue('say "hi"')).toBe('"say ""hi"""')
    expect(csvValue('a\nb')).toBe('"a\nb"')
  })
})

describe('toCsv', () => {
  it('writes a header row and rows in column order', () => {
    const csv = toCsv(
      [
        { id: 'KG-000001', amount: 10, note: 'x,y' },
        { id: 'SYN-00002', amount: 0 },
      ],
      ['id', 'amount', 'note'],
    )
    expect(csv).toBe('id,amount,note\nKG-000001,10,"x,y"\nSYN-00002,0,')
  })
})

describe('filenameFromHeader', () => {
  it('extracts quoted and unquoted filenames', () => {
    expect(filenameFromHeader('attachment; filename="report.pdf"', 'f')).toBe('report.pdf')
    expect(filenameFromHeader('attachment; filename=data.csv', 'f')).toBe('data.csv')
  })
  it('falls back when missing', () => {
    expect(filenameFromHeader(undefined, 'fallback.csv')).toBe('fallback.csv')
  })
})
