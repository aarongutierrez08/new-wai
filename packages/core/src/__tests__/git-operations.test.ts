import { describe, it, expect, vi, beforeEach } from 'vitest'
import { execFileSync } from 'child_process'
import { commitAndPush } from '../providers/git/operations.js'

vi.mock('child_process', () => ({
  execFileSync: vi.fn(),
}))

describe('commitAndPush', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('stages the specified paths', () => {
    commitAndPush('/tmp/repo', ['.github'], 'test commit')

    expect(execFileSync).toHaveBeenCalledWith(
      'git', ['add', '.github'], expect.objectContaining({ cwd: '/tmp/repo' })
    )
  })

  it('stages multiple paths', () => {
    commitAndPush('/tmp/repo', ['.github', '.claude'], 'test commit')

    expect(execFileSync).toHaveBeenCalledWith(
      'git', ['add', '.github', '.claude'], expect.objectContaining({ cwd: '/tmp/repo' })
    )
  })

  it('commits with the given message', () => {
    commitAndPush('/tmp/repo', ['.github'], 'Add refiner workflow')

    expect(execFileSync).toHaveBeenCalledWith(
      'git', ['commit', '-m', 'Add refiner workflow'], expect.objectContaining({ cwd: '/tmp/repo' })
    )
  })

  it('pushes to remote', () => {
    commitAndPush('/tmp/repo', ['.github'], 'test commit')

    expect(execFileSync).toHaveBeenCalledWith(
      'git', ['push'], expect.objectContaining({ cwd: '/tmp/repo' })
    )
  })
})
