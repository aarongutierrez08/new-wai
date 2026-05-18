import { describe, it, expect, vi, beforeEach } from 'vitest'
import { execFileSync } from 'child_process'
import { autoMerge } from '../commands/auto-merge.js'

vi.mock('child_process', () => ({
  execFileSync: vi.fn(),
}))

beforeEach(() => {
  vi.mocked(execFileSync).mockReset()
})

function prView(state: string, mergeable: string, checks: object[] = []) {
  return JSON.stringify({ state, mergeable, mergeStateStatus: 'CLEAN', statusCheckRollup: checks })
}

describe('autoMerge', () => {
  it('returns merged if PR is already merged', async () => {
    vi.mocked(execFileSync).mockReturnValueOnce(prView('MERGED', 'MERGEABLE'))
    const result = await autoMerge('u/r', 1, { pollIntervalMs: 10, timeoutMs: 100 })
    expect(result.status).toBe('merged')
  })

  it('returns abandoned if PR is closed without merging', async () => {
    vi.mocked(execFileSync).mockReturnValueOnce(prView('CLOSED', 'MERGEABLE'))
    const result = await autoMerge('u/r', 1, { pollIntervalMs: 10, timeoutMs: 100 })
    expect(result.status).toBe('abandoned')
  })

  it('returns conflicts if PR has merge conflicts', async () => {
    vi.mocked(execFileSync).mockReturnValueOnce(prView('OPEN', 'CONFLICTING'))
    const result = await autoMerge('u/r', 1, { pollIntervalMs: 10, timeoutMs: 100 })
    expect(result.status).toBe('conflicts')
  })

  it('returns checks-failed if any check fails', async () => {
    vi.mocked(execFileSync).mockReturnValueOnce(prView('OPEN', 'MERGEABLE', [
      { conclusion: 'SUCCESS', status: 'COMPLETED' },
      { conclusion: 'FAILURE', status: 'COMPLETED' },
    ]))
    const result = await autoMerge('u/r', 1, { pollIntervalMs: 10, timeoutMs: 100 })
    expect(result.status).toBe('checks-failed')
  })

  it('merges when checks pass and PR is mergeable', async () => {
    vi.mocked(execFileSync)
      .mockReturnValueOnce(prView('OPEN', 'MERGEABLE', [
        { conclusion: 'SUCCESS', status: 'COMPLETED' },
      ]))
      .mockReturnValueOnce('')

    const result = await autoMerge('u/r', 1, { pollIntervalMs: 10, timeoutMs: 1000 })
    expect(result.status).toBe('merged')
    expect(execFileSync).toHaveBeenCalledWith(
      'gh',
      expect.arrayContaining(['pr', 'merge', '1', '--squash', '--delete-branch']),
      expect.anything()
    )
  })

  it('times out if checks never complete', async () => {
    vi.mocked(execFileSync).mockReturnValue(prView('OPEN', 'MERGEABLE', [
      { status: 'IN_PROGRESS' },
    ]))
    const result = await autoMerge('u/r', 1, { pollIntervalMs: 10, timeoutMs: 50 })
    expect(result.status).toBe('timeout')
  })
})
