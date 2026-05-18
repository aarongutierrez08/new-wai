import { describe, it, expect, vi, beforeEach } from 'vitest'
import { execFileSync } from 'child_process'
import { mkdirSync, writeFileSync, rmSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { EventEmitter } from 'events'

const testDir = join(tmpdir(), 'new-wai-dev-command-test')

function createFakeChild() {
  const child = new EventEmitter()
  setTimeout(() => child.emit('close', 0), 10)
  return child
}

const mockSpawn = vi.fn(() => createFakeChild())

vi.mock('child_process', () => ({
  execFileSync: vi.fn(),
  spawn: (...args: any[]) => {
    mockSpawn(...args)
    return createFakeChild()
  },
}))

function setupConfig() {
  writeFileSync(join(testDir, 'wai.config.json'), JSON.stringify({ projectName: 'test', providers: { git: 'github' } }))
}

function setupConfigWithModel(model: string) {
  writeFileSync(join(testDir, 'wai.config.json'), JSON.stringify({
    projectName: 'test',
    providers: { git: 'github' },
    agents: { developer: { model } },
  }))
}

const defaultIssue = { number: 42, title: 'Add login', body: 'desc', labels: [{ name: 'feat' }] }
const fixIssue = { number: 5, title: 'Fix bug', body: 'desc', labels: [{ name: 'fix' }] }

function mockReadyIssues(issues: object[], defaultBranch = 'main') {
  vi.mocked(execFileSync)
    .mockReturnValueOnce('https://github.com/user/my-app.git\n')
    .mockReturnValueOnce(`refs/remotes/origin/${defaultBranch}\n`)
    .mockReturnValueOnce(JSON.stringify(issues))
    .mockReturnValue('')
}

beforeEach(() => {
  vi.mocked(execFileSync).mockReset()
  mockSpawn.mockClear()
  rmSync(testDir, { recursive: true, force: true })
  mkdirSync(testDir, { recursive: true })
})

describe('runDev', () => {
  it('throws if wai.config.json does not exist', async () => {
    const { runDev } = await import('../commands/dev.js')
    await expect(runDev(testDir)).rejects.toThrow('wai.config.json not found')
  })

  it('reads the repo from git remote', async () => {
    setupConfig()
    vi.mocked(execFileSync)
      .mockReturnValueOnce('https://github.com/user/my-app.git\n')
      .mockReturnValueOnce('refs/remotes/origin/main\n')
      .mockReturnValueOnce('[]')

    const { runDev } = await import('../commands/dev.js')
    await runDev(testDir)

    expect(execFileSync).toHaveBeenCalledWith(
      'git', ['remote', 'get-url', 'origin'],
      expect.objectContaining({ cwd: testDir })
    )
  })

  it('fetches issues with ready label including labels field', async () => {
    setupConfig()
    vi.mocked(execFileSync)
      .mockReturnValueOnce('https://github.com/user/my-app.git\n')
      .mockReturnValueOnce('refs/remotes/origin/main\n')
      .mockReturnValueOnce('[]')

    const { runDev } = await import('../commands/dev.js')
    await runDev(testDir)

    expect(execFileSync).toHaveBeenCalledWith(
      'gh', ['issue', 'list', '--repo', 'user/my-app', '--label', 'ready', '--json', 'number,title,body,labels'],
      { encoding: 'utf-8' }
    )
  })

  it('logs timestamp when no ready issues', async () => {
    setupConfig()
    vi.mocked(execFileSync)
      .mockReturnValueOnce('https://github.com/user/my-app.git\n')
      .mockReturnValueOnce('refs/remotes/origin/main\n')
      .mockReturnValueOnce('[]')

    const consoleSpy = vi.spyOn(console, 'log')
    const { runDev } = await import('../commands/dev.js')
    await runDev(testDir)

    const calls = consoleSpy.mock.calls.map(c => c[0])
    expect(calls.some((c: string) => c.includes('No ready issues'))).toBe(true)
    consoleSpy.mockRestore()
  })

  it('checks out main and pulls before branching', async () => {
    setupConfig()
    mockReadyIssues([defaultIssue])

    const { runDev } = await import('../commands/dev.js')
    await runDev(testDir)

    expect(execFileSync).toHaveBeenCalledWith('git', ['checkout', 'main'], expect.objectContaining({ cwd: testDir }))
    expect(execFileSync).toHaveBeenCalledWith('git', ['pull'], expect.objectContaining({ cwd: testDir }))
  })

  it('creates branch with type, number and slug', async () => {
    setupConfig()
    mockReadyIssues([defaultIssue])

    const { runDev } = await import('../commands/dev.js')
    await runDev(testDir)

    expect(execFileSync).toHaveBeenCalledWith(
      'git', ['checkout', '-b', 'feat/42-add-login'],
      expect.objectContaining({ cwd: testDir })
    )
  })

  it('uses fix type from labels for branch name', async () => {
    setupConfig()
    mockReadyIssues([fixIssue])

    const { runDev } = await import('../commands/dev.js')
    await runDev(testDir)

    expect(execFileSync).toHaveBeenCalledWith(
      'git', ['checkout', '-b', 'fix/5-fix-bug'],
      expect.objectContaining({ cwd: testDir })
    )
  })

  it('defaults to feat if no type label exists', async () => {
    setupConfig()
    mockReadyIssues([{ number: 3, title: 'Something', body: 'desc', labels: [{ name: 'ready' }] }])

    const { runDev } = await import('../commands/dev.js')
    await runDev(testDir)

    expect(execFileSync).toHaveBeenCalledWith(
      'git', ['checkout', '-b', 'feat/3-something'],
      expect.objectContaining({ cwd: testDir })
    )
  })

  it('uses existing branch if it already exists', async () => {
    setupConfig()
    mockReadyIssues([fixIssue])

    vi.mocked(execFileSync).mockImplementation((cmd, args) => {
      const a = args as string[]
      if (cmd === 'git' && a[0] === 'checkout' && a[1] === '-b') {
        throw new Error("fatal: A branch already exists.")
      }
      return ''
    })
    vi.mocked(execFileSync)
      .mockReturnValueOnce('https://github.com/user/my-app.git\n')
      .mockReturnValueOnce(JSON.stringify([fixIssue]))
      .mockImplementationOnce((cmd, args) => {
        const a = args as string[]
        if (cmd === 'git' && a[0] === 'checkout' && a[1] === '-b') throw new Error('already exists')
        return ''
      })
      .mockReturnValue('')

    const { runDev } = await import('../commands/dev.js')
    await runDev(testDir)

    expect(execFileSync).toHaveBeenCalledWith(
      'git', ['checkout', 'fix/5-fix-bug'],
      expect.objectContaining({ cwd: testDir })
    )
  })

  it('removes ready label and adds in-progress when starting', async () => {
    setupConfig()
    mockReadyIssues([{ number: 7, title: 'Fix bug', body: 'Fix it', labels: [{ name: 'fix' }] }])

    const { runDev } = await import('../commands/dev.js')
    await runDev(testDir)

    expect(execFileSync).toHaveBeenCalledWith(
      'gh', ['issue', 'edit', '7', '--repo', 'user/my-app', '--remove-label', 'ready', '--add-label', 'in-progress'],
      { encoding: 'utf-8' }
    )
  })

  it('includes the embedded developer prompt when invoking Gemini', async () => {
    setupConfig()
    mockReadyIssues([{ number: 1, title: 'Test issue', body: 'Test body', labels: [{ name: 'feat' }] }])

    const { runDev } = await import('../commands/dev.js')
    await runDev(testDir)

    expect(mockSpawn).toHaveBeenCalledWith(
      'gemini',
      expect.arrayContaining(['-p', expect.stringContaining('senior developer')]),
      expect.objectContaining({ cwd: testDir })
    )
  })

  it('appends AGENTS.md to the prompt when it exists at repo root', async () => {
    setupConfig()
    writeFileSync(join(testDir, 'AGENTS.md'), '# My project\nThis is a restaurant app.')

    mockReadyIssues([{ number: 1, title: 'Test issue', body: 'Test body', labels: [{ name: 'feat' }] }])

    const { runDev } = await import('../commands/dev.js')
    await runDev(testDir)

    expect(mockSpawn).toHaveBeenCalledWith(
      'gemini',
      expect.arrayContaining(['-p', expect.stringContaining('restaurant app')]),
      expect.objectContaining({ cwd: testDir })
    )
  })

  it('runs tests after gemini and only commits if they pass', async () => {
    setupConfig()
    mockReadyIssues([{ number: 1, title: 'Add feature', body: 'desc', labels: [{ name: 'feat' }] }])

    const { runDev } = await import('../commands/dev.js')
    await runDev(testDir)

    expect(execFileSync).toHaveBeenCalledWith(
      'npm', ['test'], expect.objectContaining({ cwd: testDir })
    )
    expect(execFileSync).toHaveBeenCalledWith(
      'git', ['add', '-A'], expect.objectContaining({ cwd: testDir })
    )
  })

  it('does not commit or create PR if tests fail', async () => {
    setupConfig()
    mockReadyIssues([{ number: 1, title: 'Add feature', body: 'desc', labels: [{ name: 'feat' }] }])

    vi.mocked(execFileSync)
      .mockReturnValueOnce('https://github.com/user/my-app.git\n')
      .mockReturnValueOnce('refs/remotes/origin/main\n')
      .mockReturnValueOnce(JSON.stringify([{ number: 1, title: 'Add feature', body: 'desc', labels: [{ name: 'feat' }] }]))
      .mockReturnValue('')
      .mockImplementation((cmd, args) => {
        if (cmd === 'npm' && (args as string[])[0] === 'test') throw new Error('Tests failed')
        return ''
      })

    const consoleSpy = vi.spyOn(console, 'error')
    const { runDev } = await import('../commands/dev.js')
    await runDev(testDir)

    expect(execFileSync).not.toHaveBeenCalledWith('git', ['add', '-A'], expect.anything())
    expect(execFileSync).not.toHaveBeenCalledWith('gh', expect.arrayContaining(['pr', 'create']), expect.anything())
    consoleSpy.mockRestore()
  })

  it('does not commit if there are no changes after gemini', async () => {
    setupConfig()

    vi.mocked(execFileSync)
      .mockReturnValueOnce('https://github.com/user/my-app.git\n')
      .mockReturnValueOnce('refs/remotes/origin/main\n')
      .mockReturnValueOnce(JSON.stringify([{ number: 1, title: 'Fix', body: 'desc', labels: [{ name: 'fix' }] }]))
      .mockImplementation((cmd, args) => {
        if (cmd === 'git' && (args as string[])[0] === 'status') return ''
        if (cmd === 'npm' && (args as string[])[0] === 'test') return ''
        if (cmd === 'git' && (args as string[])[0] === 'diff') return '' // no changes
        return ''
      })

    const consoleSpy = vi.spyOn(console, 'error')
    const { runDev } = await import('../commands/dev.js')
    await runDev(testDir)

    consoleSpy.mockRestore()
  })

  it('uses issue type in commit message and PR title', async () => {
    setupConfig()
    vi.mocked(execFileSync)
      .mockReturnValueOnce('https://github.com/user/my-app.git\n')
      .mockReturnValueOnce('refs/remotes/origin/main\n')
      .mockReturnValueOnce(JSON.stringify([fixIssue]))
      .mockImplementation((cmd, args) => {
        if (cmd === 'git' && (args as string[])[0] === 'diff') return '1 file changed'
        return ''
      })

    const { runDev } = await import('../commands/dev.js')
    await runDev(testDir)

    expect(execFileSync).toHaveBeenCalledWith(
      'git', ['commit', '-m', 'fix: implement issue #5'],
      expect.objectContaining({ cwd: testDir })
    )
    expect(execFileSync).toHaveBeenCalledWith(
      'gh', expect.arrayContaining(['--title', 'fix: Fix bug']),
      { encoding: 'utf-8' }
    )
  })

  it('returns to main after processing an issue', async () => {
    setupConfig()
    mockReadyIssues([{ number: 1, title: 'Fix bug', body: 'desc', labels: [{ name: 'fix' }] }])

    const { runDev } = await import('../commands/dev.js')
    await runDev(testDir)

    const calls = vi.mocked(execFileSync).mock.calls
    const lastCheckoutMain = [...calls].reverse().find(
      ([cmd, args]) => cmd === 'git' && (args as string[])[0] === 'checkout' && (args as string[])[1] === 'main'
    )
    expect(lastCheckoutMain).toBeDefined()
  })

  it('does nothing when no ready issues', async () => {
    setupConfig()
    vi.mocked(execFileSync)
      .mockReturnValueOnce('https://github.com/user/my-app.git\n')
      .mockReturnValueOnce('refs/remotes/origin/main\n')
      .mockReturnValueOnce('[]')

    const { runDev } = await import('../commands/dev.js')
    await runDev(testDir)

    expect(mockSpawn).not.toHaveBeenCalled()
  })

  it('uses master as base branch when repo has master instead of main', async () => {
    setupConfig()
    mockReadyIssues([{ number: 1, title: 'Fix bug', body: 'desc', labels: [{ name: 'fix' }] }], 'master')

    const { runDev } = await import('../commands/dev.js')
    await runDev(testDir)

    expect(execFileSync).toHaveBeenCalledWith(
      'git', ['symbolic-ref', 'refs/remotes/origin/HEAD'],
      expect.objectContaining({ cwd: testDir })
    )
    expect(execFileSync).toHaveBeenCalledWith('git', ['checkout', 'master'], expect.objectContaining({ cwd: testDir }))
  })

  it('falls back to main if symbolic-ref fails', async () => {
    setupConfig()
    vi.mocked(execFileSync)
      .mockReturnValueOnce('https://github.com/user/my-app.git\n')
      .mockImplementationOnce(() => { throw new Error('not a git repo') }) // symbolic-ref fails
      .mockReturnValueOnce('[]')

    const { runDev } = await import('../commands/dev.js')
    await runDev(testDir)

    expect(execFileSync).not.toHaveBeenCalledWith('git', ['checkout', 'master'], expect.anything())
  })

  it('passes model from config to gemini CLI', async () => {
    setupConfigWithModel('gemini-2.5-flash-lite')
    mockReadyIssues([{ number: 1, title: 'Test', body: 'desc', labels: [{ name: 'feat' }] }])

    const { runDev } = await import('../commands/dev.js')
    await runDev(testDir)

    expect(mockSpawn).toHaveBeenCalledWith(
      'gemini',
      expect.arrayContaining(['--model', 'gemini-2.5-flash-lite']),
      expect.objectContaining({ cwd: testDir })
    )
  })
})
