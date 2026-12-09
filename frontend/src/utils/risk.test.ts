import { describe, expect, it } from 'vitest'

import { riskCapture } from './risk'

describe('riskCapture', () => {
  it('splits labelled fraud into caught, review and missed', () => {
    const c = riskCapture([
      { category: 'low', count: 284_345, actual_fraud: 39 },
      { category: 'medium', count: 5, actual_fraud: 1 },
      { category: 'high', count: 457, actual_fraud: 452 },
    ])
    expect(c).toMatchObject({ totalFraud: 492, flagged: 457, caught: 452, review: 1, missed: 39 })
    expect(c.captureRate).toBeCloseTo(452 / 492)
    expect(c.alertPrecision).toBeCloseTo(452 / 457)
  })

  it('returns null rates instead of dividing by zero', () => {
    const c = riskCapture([
      { category: 'low', count: 10, actual_fraud: 0 },
      { category: 'medium', count: 0, actual_fraud: 0 },
      { category: 'high', count: 0, actual_fraud: 0 },
    ])
    expect(c.captureRate).toBeNull()
    expect(c.alertPrecision).toBeNull()
  })
})
