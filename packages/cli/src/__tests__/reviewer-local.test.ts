import { describe, it, expect } from 'vitest'
import { parseReviewVerdict } from '../commands/reviewer-local.js'

describe('parseReviewVerdict', () => {
  it('returns approved when only the approved label is present', () => {
    expect(parseReviewVerdict(['approved'])).toEqual({ status: 'approved' })
    expect(parseReviewVerdict(['feat', 'size/M', 'approved'])).toEqual({ status: 'approved' })
  })

  it('returns needs-work when only the needs-work label is present', () => {
    expect(parseReviewVerdict(['needs-work'])).toEqual({ status: 'needs-work' })
    expect(parseReviewVerdict(['feat', 'needs-work'])).toEqual({ status: 'needs-work' })
  })

  it('returns unknown when neither verdict label is present', () => {
    expect(parseReviewVerdict([])).toEqual({ status: 'unknown' })
    expect(parseReviewVerdict(['feat', 'size/L'])).toEqual({ status: 'unknown' })
  })

  it('treats both verdict labels present as needs-work (safer default)', () => {
    expect(parseReviewVerdict(['approved', 'needs-work'])).toEqual({ status: 'needs-work' })
  })
})
