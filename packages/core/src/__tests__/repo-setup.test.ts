import { describe, it, expect, vi, beforeEach } from 'vitest'
import { execFileSync } from 'child_process'
import { mkdirSync, rmSync } from 'fs'
import { setupRepository } from '../agents/issue-refiner/repo-setup.js'
import { join } from 'path'
import { tmpdir } from 'os'

vi.mock('child_process', () => ({
  execFileSync: vi.fn(),
}))

const testDir = join(tmpdir(), 'new-wai-repo-setup-test')

describe('setupRepository', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    rmSync(testDir, { recursive: true, force: true })
    mkdirSync(testDir, { recursive: true })
  })

  it('sets the GEMINI_API_KEY secret using array args', async () => {
    await setupRepository('user/my-app', 'fake-key', 'gemini-2.5-flash', 'my-app', 'A test project', testDir)

    expect(execFileSync).toHaveBeenCalledWith(
      'gh',
      ['secret', 'set', 'GEMINI_API_KEY', '--body', 'fake-key', '--repo', 'user/my-app'],
      { encoding: 'utf-8' }
    )
  })

  it('commits workflow, script and config files', async () => {
    await setupRepository('user/my-app', 'fake-key', 'gemini-2.5-flash', 'my-app', 'A test project', testDir)

    expect(execFileSync).toHaveBeenCalledWith(
      'git',
      ['add', '.github/workflows/refiner.yml', '.github/scripts/refiner.mjs', '.github/workflows/developer.yml', '.github/scripts/developer.mjs', 'README.md', '.gitignore', 'package.json', 'tsconfig.json', 'AGENTS.md', 'wai.config.json'],
      expect.objectContaining({ cwd: testDir })
    )
    expect(execFileSync).toHaveBeenCalledWith(
      'git', ['commit', '-m', 'Initial project setup'], expect.objectContaining({ cwd: testDir })
    )
    expect(execFileSync).toHaveBeenCalledWith(
      'git', ['push'], expect.objectContaining({ cwd: testDir })
    )
  })

  it('creates the required labels in the repo', async () => {
    await setupRepository('user/my-app', 'fake-key', 'gemini-2.5-flash', 'my-app', 'A test project', testDir)

    expect(execFileSync).toHaveBeenCalledWith(
      'gh', ['label', 'create', 'ready', '--repo', 'user/my-app', '--color', '0E8A16', '--force'],
      { encoding: 'utf-8' }
    )
    expect(execFileSync).toHaveBeenCalledWith(
      'gh', ['label', 'create', 'in-progress', '--repo', 'user/my-app', '--color', 'FBCA04', '--force'],
      { encoding: 'utf-8' }
    )
    expect(execFileSync).toHaveBeenCalledWith(
      'gh', ['label', 'create', 'in-review', '--repo', 'user/my-app', '--color', '1D76DB', '--force'],
      { encoding: 'utf-8' }
    )
  })

  it('creates needs-clarification label', async () => {
    await setupRepository('user/my-app', 'fake-key', 'gemini-2.5-flash', 'my-app', 'A test project', testDir)

    expect(execFileSync).toHaveBeenCalledWith(
      'gh', ['label', 'create', 'needs-clarification', '--repo', 'user/my-app', '--color', 'D93F0B', '--force'],
      { encoding: 'utf-8' }
    )
  })

  it('creates size labels S, M, L', async () => {
    await setupRepository('user/my-app', 'fake-key', 'gemini-2.5-flash', 'my-app', 'A test project', testDir)

    expect(execFileSync).toHaveBeenCalledWith(
      'gh', ['label', 'create', 'size/S', '--repo', 'user/my-app', '--color', 'C2E0C6', '--force'],
      { encoding: 'utf-8' }
    )
    expect(execFileSync).toHaveBeenCalledWith(
      'gh', ['label', 'create', 'size/M', '--repo', 'user/my-app', '--color', 'FEF2C0', '--force'],
      { encoding: 'utf-8' }
    )
    expect(execFileSync).toHaveBeenCalledWith(
      'gh', ['label', 'create', 'size/L', '--repo', 'user/my-app', '--color', 'F9D0C4', '--force'],
      { encoding: 'utf-8' }
    )
  })

  it('creates issue type labels', async () => {
    await setupRepository('user/my-app', 'fake-key', 'gemini-2.5-flash', 'my-app', 'A test project', testDir)

    expect(execFileSync).toHaveBeenCalledWith(
      'gh', ['label', 'create', 'feat', '--repo', 'user/my-app', '--color', '0075CA', '--force'],
      { encoding: 'utf-8' }
    )
    expect(execFileSync).toHaveBeenCalledWith(
      'gh', ['label', 'create', 'fix', '--repo', 'user/my-app', '--color', 'D73A4A', '--force'],
      { encoding: 'utf-8' }
    )
    expect(execFileSync).toHaveBeenCalledWith(
      'gh', ['label', 'create', 'chore', '--repo', 'user/my-app', '--color', 'E4E669', '--force'],
      { encoding: 'utf-8' }
    )
  })

  it('throws with clear message if git push fails', async () => {
    vi.mocked(execFileSync).mockImplementation((cmd, args) => {
      if (cmd === 'git' && (args as string[])[0] === 'push') {
        throw new Error('remote rejected')
      }
      return ''
    })

    await expect(setupRepository('user/my-app', 'fake-key', 'gemini-2.5-flash', 'my-app', 'A test project', testDir))
      .rejects.toThrow('Failed to push agent files')
  })

  it('throws with clear message if secret set fails', async () => {
    vi.mocked(execFileSync).mockImplementation((cmd, args) => {
      if (cmd === 'gh' && (args as string[])[0] === 'secret') {
        throw new Error('permission denied')
      }
      return ''
    })

    await expect(setupRepository('user/my-app', 'fake-key', 'gemini-2.5-flash', 'my-app', 'A test project', testDir))
      .rejects.toThrow('Failed to set GEMINI_API_KEY secret')
  })
})
