import { describe, it, expect } from 'vitest'
import { parseReviewerFeedback } from '../commands/developer-shared.js'

describe('parseReviewerFeedback', () => {
  it('returns undefined when there are no comments', () => {
    expect(parseReviewerFeedback([])).toBeUndefined()
  })

  it('returns undefined when no comment starts with the needs-work prefix', () => {
    expect(parseReviewerFeedback([
      { body: 'Random user comment' },
      { body: 'Reviewer: APPROVED. Looks good.' },
    ])).toBeUndefined()
  })

  it('returns the body without the prefix when the latest comment is needs-work', () => {
    expect(parseReviewerFeedback([
      { body: 'Reviewer: NEEDS WORK\n\n1. Missing .env.example\n2. Foo bar' },
    ])).toBe('1. Missing .env.example\n2. Foo bar')
  })

  it('returns the LATEST needs-work feedback when multiple exist', () => {
    expect(parseReviewerFeedback([
      { body: 'Reviewer: NEEDS WORK\n\nFirst round of issues' },
      { body: 'Some other comment' },
      { body: 'Reviewer: NEEDS WORK\n\nSecond round of issues' },
    ])).toBe('Second round of issues')
  })

  it('does not return APPROVED comments even if they are the latest', () => {
    expect(parseReviewerFeedback([
      { body: 'Reviewer: NEEDS WORK\n\nFirst round' },
      { body: 'Reviewer: APPROVED. Fixed in latest commit.' },
    ])).toBe('First round')
  })

  it('handles trailing whitespace cleanly', () => {
    expect(parseReviewerFeedback([
      { body: 'Reviewer: NEEDS WORK\n\n  Some feedback  \n\n' },
    ])).toBe('Some feedback')
  })
})
