import { describe, it, expect, vi, beforeEach } from 'vitest'
import { existsSync, readFileSync, rmSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'

const testDir = join(tmpdir(), 'new-wai-init-command-test')
const repoDir = join(testDir, 'my-app')

vi.mock('@inquirer/prompts', () => ({
  input: vi.fn(),
  select: vi.fn(),
  confirm: vi.fn(),
  password: vi.fn(),
}))

vi.mock('child_process', () => ({
  execFileSync: vi.fn().mockReturnValue('https://github.com/user/my-app\n'),
}))

function setupPromptMocks() {
  return import('@inquirer/prompts').then((prompts) => {
    // input: projectName, description
    vi.mocked(prompts.input)
      .mockResolvedValueOnce('my-app')
      .mockResolvedValueOnce('My awesome app')

    // select: language, framework, testRunner, gitProvider, pmProvider, localProvider, model
    vi.mocked(prompts.select)
      .mockResolvedValueOnce('typescript')
      .mockResolvedValueOnce('express')
      .mockResolvedValueOnce('vitest')
      .mockResolvedValueOnce('github')
      .mockResolvedValueOnce('github-projects')
      .mockResolvedValueOnce('gemini')
      .mockResolvedValueOnce('gemini-2.5-flash')

    // confirm: refiner, developer, tdd, installSkills
    vi.mocked(prompts.confirm)
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(true)

    // password: apiKey
    vi.mocked(prompts.password).mockResolvedValue('fake-api-key')

    return prompts
  })
}

beforeEach(async () => {
  rmSync(testDir, { recursive: true, force: true })
  vi.resetAllMocks()
  vi.mocked((await import('child_process')).execFileSync).mockReturnValue('https://github.com/user/my-app\n')
  await setupPromptMocks()
})

describe('runInit', () => {
  it('creates wai.config.json inside the cloned repo', async () => {
    const { runInit } = await import('../commands/init.js')
    await runInit(testDir)
    expect(existsSync(join(repoDir, 'wai.config.json'))).toBe(true)
  })

  it('does not create wai.config.json in the parent directory', async () => {
    const { runInit } = await import('../commands/init.js')
    await runInit(testDir)
    expect(existsSync(join(testDir, 'wai.config.json'))).toBe(false)
  })

  it('config contains project info and stack', async () => {
    const { runInit } = await import('../commands/init.js')
    await runInit(testDir)

    const config = JSON.parse(readFileSync(join(repoDir, 'wai.config.json'), 'utf-8'))
    expect(config.projectName).toBe('my-app')
    expect(config.description).toBe('My awesome app')
    expect(config.stack.language).toBe('typescript')
    expect(config.stack.framework).toBe('express')
    expect(config.stack.testRunner).toBe('vitest')
  })

  it('config contains providers', async () => {
    const { runInit } = await import('../commands/init.js')
    await runInit(testDir)

    const config = JSON.parse(readFileSync(join(repoDir, 'wai.config.json'), 'utf-8'))
    expect(config.providers.git).toBe('github')
    expect(config.providers.pm).toBe('github-projects')
  })

  it('config contains agents', async () => {
    const { runInit } = await import('../commands/init.js')
    await runInit(testDir)

    const config = JSON.parse(readFileSync(join(repoDir, 'wai.config.json'), 'utf-8'))
    expect(config.agents.refiner.enabled).toBe(true)
    expect(config.agents.refiner.model).toBe('gemini-2.5-flash')
    expect(config.agents.developer.enabled).toBe(true)
    expect(config.agents.developer.model).toBe('gemini-2.5-flash')
  })

  it('passes validate functions to input prompts', async () => {
    const prompts = await import('@inquirer/prompts')
    const { runInit } = await import('../commands/init.js')
    await runInit(testDir)

    const projectNameCall = vi.mocked(prompts.input).mock.calls[0][0]
    const descriptionCall = vi.mocked(prompts.input).mock.calls[1][0]
    expect(typeof projectNameCall.validate).toBe('function')
    expect(typeof descriptionCall.validate).toBe('function')
  })

  it('creates repository via git provider factory', async () => {
    const { execFileSync } = await import('child_process')
    const { runInit } = await import('../commands/init.js')
    await runInit(testDir)

    expect(execFileSync).toHaveBeenCalledWith(
      'gh',
      ['repo', 'create', 'my-app', '--public', '--description', 'My awesome app'],
      { encoding: 'utf-8' }
    )
  })

  it('prints the repository URL after creation', async () => {
    const consoleSpy = vi.spyOn(console, 'log')
    const { runInit } = await import('../commands/init.js')
    await runInit(testDir)

    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining('https://github.com/user/my-app')
    )
    consoleSpy.mockRestore()
  })

  it('sets up the refiner agent secret using safe array args', async () => {
    const { execFileSync } = await import('child_process')
    const { runInit } = await import('../commands/init.js')
    await runInit(testDir)

    expect(execFileSync).toHaveBeenCalledWith(
      'gh',
      expect.arrayContaining(['secret', 'set', 'GEMINI_API_KEY']),
      expect.anything()
    )
  })

  it('does not ask for API key when no cloud agents are enabled', async () => {
    const prompts = await import('@inquirer/prompts')
    vi.mocked(prompts.input)
      .mockReset()
      .mockResolvedValueOnce('my-app')
      .mockResolvedValueOnce('My awesome app')
    vi.mocked(prompts.select)
      .mockReset()
      .mockResolvedValueOnce('typescript')
      .mockResolvedValueOnce('express')
      .mockResolvedValueOnce('vitest')
      .mockResolvedValueOnce('github')
      .mockResolvedValueOnce('github-projects')
      .mockResolvedValueOnce('gemini') // localProvider (developer is enabled)
    vi.mocked(prompts.confirm)
      .mockReset()
      .mockResolvedValueOnce(false) // refiner
      .mockResolvedValueOnce(true)  // developer
      .mockResolvedValueOnce(true)  // tdd
      .mockResolvedValueOnce(true)  // installSkills

    const { runInit } = await import('../commands/init.js')
    await runInit(testDir)

    expect(prompts.password).not.toHaveBeenCalled()
    expect(prompts.select).toHaveBeenCalledTimes(6) // no model question, but localProvider still asked
  })
})
