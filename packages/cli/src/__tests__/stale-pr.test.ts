import { describe, it, expect, vi, beforeEach } from 'vitest'
import { execFileSync } from 'child_process'
import {
  extractClosedIssueNumber,
  findStaleNeedsWorkPr,
  findStalePendingReviewPr,
} from '../commands/developer-shared.js'

vi.mock('child_process', () => ({
  execFileSync: vi.fn(),
  spawn: vi.fn(),
}))

beforeEach(() => {
  vi.mocked(execFileSync).mockReset()
})

describe('extractClosedIssueNumber', () => {
  it('extracts the issue number from a "Closes #N" line', () => {
    expect(extractClosedIssueNumber('Closes #42\n\nSome body.')).toBe(42)
  })

  it('matches case-insensitively', () => {
    expect(extractClosedIssueNumber('closes #7')).toBe(7)
    expect(extractClosedIssueNumber('CLOSES #99')).toBe(99)
  })

  it('returns undefined when there is no Closes reference', () => {
    expect(extractClosedIssueNumber('Some PR body without a closing line.')).toBeUndefined()
  })

  it('returns undefined for an empty body', () => {
    expect(extractClosedIssueNumber('')).toBeUndefined()
  })

  it('returns the first match when multiple appear', () => {
    expect(extractClosedIssueNumber('Closes #10 and Closes #20')).toBe(10)
  })
})

describe('findStaleNeedsWorkPr', () => {
  it('returns undefined when gh returns an empty list', () => {
    vi.mocked(execFileSync).mockReturnValueOnce(JSON.stringify([]))
    expect(findStaleNeedsWorkPr('u/r')).toBeUndefined()
  })

  it('returns the first PR with its linked issue number', () => {
    vi.mocked(execFileSync).mockReturnValueOnce(JSON.stringify([
      { number: 124, title: 'feat: do thing', body: 'Closes #123\n\nDetails' },
    ]))
    expect(findStaleNeedsWorkPr('u/r')).toEqual({
      prNumber: 124,
      issueNumber: 123,
      title: 'feat: do thing',
    })
  })

  it('returns undefined when the PR body has no Closes reference', () => {
    vi.mocked(execFileSync).mockReturnValueOnce(JSON.stringify([
      { number: 124, title: 'feat: orphan', body: 'No closing reference here' },
    ]))
    expect(findStaleNeedsWorkPr('u/r')).toBeUndefined()
  })

  it('returns undefined when gh fails (e.g. label not present)', () => {
    vi.mocked(execFileSync).mockImplementationOnce(() => { throw new Error('label not found') })
    expect(findStaleNeedsWorkPr('u/r')).toBeUndefined()
  })
})

describe('findStalePendingReviewPr', () => {
  function pr(number: number, body: string, labelNames: string[]) {
    return { number, title: `pr-${number}`, body, labels: labelNames.map((name) => ({ name })) }
  }

  it('returns the first PR with in-review label and no verdict label', () => {
    vi.mocked(execFileSync).mockReturnValueOnce(JSON.stringify([
      pr(200, 'Closes #199', ['in-review']),
    ]))
    expect(findStalePendingReviewPr('u/r')).toEqual({
      prNumber: 200,
      issueNumber: 199,
      title: 'pr-200',
    })
  })

  it('skips PRs that already have approved/needs-work/review-skipped', () => {
    vi.mocked(execFileSync).mockReturnValueOnce(JSON.stringify([
      pr(201, 'Closes #100', ['in-review', 'approved']),
      pr(202, 'Closes #101', ['in-review', 'needs-work']),
      pr(203, 'Closes #102', ['in-review', 'review-skipped']),
      pr(204, 'Closes #103', ['in-review']),
    ]))
    expect(findStalePendingReviewPr('u/r')).toEqual({
      prNumber: 204,
      issueNumber: 103,
      title: 'pr-204',
    })
  })

  it('skips PRs without in-review label', () => {
    vi.mocked(execFileSync).mockReturnValueOnce(JSON.stringify([
      pr(210, 'Closes #50', ['ready']),
    ]))
    expect(findStalePendingReviewPr('u/r')).toBeUndefined()
  })

  it('returns undefined when no Closes #N is in the body', () => {
    vi.mocked(execFileSync).mockReturnValueOnce(JSON.stringify([
      pr(220, 'No closing reference', ['in-review']),
    ]))
    expect(findStalePendingReviewPr('u/r')).toBeUndefined()
  })

  it('returns undefined when gh fails', () => {
    vi.mocked(execFileSync).mockImplementationOnce(() => { throw new Error('boom') })
    expect(findStalePendingReviewPr('u/r')).toBeUndefined()
  })

  it('returns undefined when the list is empty', () => {
    vi.mocked(execFileSync).mockReturnValueOnce(JSON.stringify([]))
    expect(findStalePendingReviewPr('u/r')).toBeUndefined()
  })
})
