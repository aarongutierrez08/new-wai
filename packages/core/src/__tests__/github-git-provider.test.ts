import { describe, it, expect, vi, beforeEach } from 'vitest'
import { execFileSync } from 'child_process'
import { mkdirSync, rmSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { GitHubGitProvider } from '../providers/git/github/github-git-provider.js'
import type { IGitProvider } from '../providers/git/interface.js'

vi.mock('child_process', () => ({
  execFileSync: vi.fn(),
}))

describe('GitHubGitProvider', () => {
  let provider: IGitProvider

  beforeEach(() => {
    vi.resetAllMocks()
    provider = new GitHubGitProvider()
  })

  it('implements IGitProvider interface', () => {
    expect(typeof provider.createRepository).toBe('function')
  })

  it('creates the repo using execFileSync with array args (no injection)', async () => {
    vi.mocked(execFileSync)
      .mockReturnValueOnce('https://github.com/user/my-app\n')
      .mockReturnValueOnce('')

    await provider.createRepository('my-app', 'My awesome app', '/tmp/test')

    expect(execFileSync).toHaveBeenCalledWith(
      'gh',
      ['repo', 'create', 'my-app', '--public', '--description', 'My awesome app'],
      { encoding: 'utf-8' }
    )
  })

  it('clones the repo using execFileSync with array args', async () => {
    vi.mocked(execFileSync)
      .mockReturnValueOnce('https://github.com/user/my-app\n')
      .mockReturnValueOnce('')

    await provider.createRepository('my-app', 'My awesome app', '/tmp/test')

    expect(execFileSync).toHaveBeenCalledWith(
      'gh',
      ['repo', 'clone', 'user/my-app', '/tmp/test/my-app'],
      { encoding: 'utf-8' }
    )
  })

  it('returns the repository URL', async () => {
    vi.mocked(execFileSync)
      .mockReturnValueOnce('https://github.com/user/my-app\n')
      .mockReturnValueOnce('')

    const result = await provider.createRepository('my-app', 'My awesome app', '/tmp/test')

    expect(result).toBe('https://github.com/user/my-app')
  })

  it('throws if gh command fails', async () => {
    vi.mocked(execFileSync).mockImplementation(() => {
      throw new Error('gh: not found')
    })

    await expect(provider.createRepository('my-app', 'desc', '/tmp/test')).rejects.toThrow()
  })

  it('throws if destination directory already exists', async () => {
    const tmpDir = join(tmpdir(), 'new-wai-git-provider-test')
    const destDir = join(tmpDir, 'my-app')
    mkdirSync(destDir, { recursive: true })

    await expect(provider.createRepository('my-app', 'desc', tmpDir))
      .rejects.toThrow('already exists')

    rmSync(tmpDir, { recursive: true, force: true })
  })
})
