import { describe, it, expect, vi, beforeEach } from 'vitest'
import { execFileSync } from 'child_process'
import { mkdirSync, readFileSync, rmSync } from 'fs'
import { setupAgentFiles } from '../agents/setup.js'
import { join } from 'path'
import { tmpdir } from 'os'

vi.mock('child_process', () => ({
  execFileSync: vi.fn(),
}))

const testDir = join(tmpdir(), 'new-wai-agent-setup-test')

describe('setupAgentFiles', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    rmSync(testDir, { recursive: true, force: true })
    mkdirSync(testDir, { recursive: true })
  })

  it('writes files to the repo directory', async () => {
    const files = [
      { path: '.github/workflows/test.yml', content: 'name: Test' },
      { path: '.github/scripts/test.mjs', content: 'console.log("hi")' },
    ]

    await setupAgentFiles(testDir, files, 'Add test agent')

    expect(readFileSync(join(testDir, '.github/workflows/test.yml'), 'utf-8')).toBe('name: Test')
    expect(readFileSync(join(testDir, '.github/scripts/test.mjs'), 'utf-8')).toBe('console.log("hi")')
  })

  it('stages file paths and commits', async () => {
    const files = [
      { path: '.github/workflows/test.yml', content: 'name: Test' },
    ]

    await setupAgentFiles(testDir, files, 'Add test agent')

    expect(execFileSync).toHaveBeenCalledWith(
      'git', ['add', '.github/workflows/test.yml'], expect.objectContaining({ cwd: testDir })
    )
    expect(execFileSync).toHaveBeenCalledWith(
      'git', ['commit', '-m', 'Add test agent'], expect.objectContaining({ cwd: testDir })
    )
    expect(execFileSync).toHaveBeenCalledWith(
      'git', ['push'], expect.objectContaining({ cwd: testDir })
    )
  })

  it('stages extra paths when provided', async () => {
    const files = [
      { path: '.github/workflows/test.yml', content: 'name: Test' },
    ]

    await setupAgentFiles(testDir, files, 'Setup', ['wai.config.json'])

    expect(execFileSync).toHaveBeenCalledWith(
      'git', ['add', '.github/workflows/test.yml', 'wai.config.json'], expect.objectContaining({ cwd: testDir })
    )
  })

  it('throws with clear message on push failure', async () => {
    vi.mocked(execFileSync).mockImplementation((cmd, args) => {
      if (cmd === 'git' && (args as string[])[0] === 'push') {
        throw new Error('remote rejected')
      }
      return ''
    })

    await expect(
      setupAgentFiles(testDir, [{ path: '.github/workflows/test.yml', content: 'x' }], 'msg')
    ).rejects.toThrow('Failed to push agent files')
  })
})
