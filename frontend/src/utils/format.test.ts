import { describe, expect, it } from 'vitest'

import {
  fmtAmount,
  fmtCompactAmount,
  fmtDuration,
  fmtElapsed,
  fmtInt,
  fmtNum,
  fmtPct,
  fmtProb,
  fmtShare,
} from './format'

describe('number formatters', () => {
  it('formats integers and amounts', () => {
    expect(fmtInt(284807)).toBe('284,807')
    expect(fmtAmount(1234.5)).toBe('1,234.50')
    expect(fmtInt(null)).toBe('—')
  })

  it('formats percentages and fixed decimals', () => {
    expect(fmtPct(0.001727)).toBe('0.17%')
    expect(fmtPct(0.5, 0)).toBe('50%')
    expect(fmtPct(Number.NaN)).toBe('—')
    expect(fmtNum(0.80581, 3)).toBe('0.806')
  })

  it('shortens large money totals but keeps small ones exact', () => {
    expect(fmtCompactAmount(25_162_590.01)).toBe('25.16M')
    expect(fmtCompactAmount(60_127.97)).toBe('60.13K')
    expect(fmtCompactAmount(9_999.5)).toBe('9,999.50')
    expect(fmtCompactAmount(null)).toBe('—')
  })

  it('never shows a non-zero share as 0.00% or a partial share as 100.00%', () => {
    expect(fmtShare(5 / 284_807)).toBe('<0.01%')
    expect(fmtShare(284_345 / 284_807)).toBe('99.84%')
    expect(fmtShare(0.999_99)).toBe('>99.99%')
    expect(fmtShare(0)).toBe('0.00%')
    expect(fmtShare(1)).toBe('100.00%')
  })

  it('keeps tiny and near-certain probabilities readable', () => {
    expect(fmtProb(0.00001)).toBe('<0.01%')
    expect(fmtProb(0.999999)).toBe('>99.99%')
    expect(fmtProb(0.05)).toBe('5.00%')
    expect(fmtProb(0.85)).toBe('85.0%')
    expect(fmtProb(0)).toBe('0.00%')
    expect(fmtProb(1)).toBe('100.0%')
  })

  it('formats elapsed seconds as dataset day and clock time', () => {
    expect(fmtElapsed(0)).toBe('Day 1 · 00:00:00')
    expect(fmtElapsed(86400 + 3661)).toBe('Day 2 · 01:01:01')
  })

  it('formats durations across units', () => {
    expect(fmtDuration(0.25)).toBe('250 µs')
    expect(fmtDuration(4.5)).toBe('4.50 ms')
    expect(fmtDuration(250)).toBe('250 ms')
    expect(fmtDuration(2500)).toBe('2.5 s')
    expect(fmtDuration(125000)).toBe('2m 5s')
  })
})
