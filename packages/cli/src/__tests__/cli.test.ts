import { describe, it, expect, vi } from 'vitest'

vi.mock('../commands/init.js', () => ({
  runInit: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('../commands/dev.js', () => ({
  runDev: vi.fn().mockResolvedValue(undefined),
}))

describe('CLI', () => {
  it('registers the init and dev commands', async () => {
    const { createCLI } = await import('../cli.js')
    const program = createCLI()
    const commands = program.commands.map((c) => c.name())
    expect(commands).toContain('init')
    expect(commands).toContain('dev')
  })

  it('calls runInit when init command is executed', async () => {
    const { runInit } = await import('../commands/init.js')
    const { createCLI } = await import('../cli.js')
    const program = createCLI()
    await program.parseAsync(['node', 'new-wai', 'init'])
    expect(runInit).toHaveBeenCalled()
  })

  it('prints error message cleanly without stack trace', async () => {
    const { runInit } = await import('../commands/init.js')
    vi.mocked(runInit).mockRejectedValueOnce(new Error('Directory already exists'))

    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never)

    const { createCLI } = await import('../cli.js')
    const program = createCLI()
    await program.parseAsync(['node', 'new-wai', 'init'])

    expect(consoleSpy).toHaveBeenCalledWith('Error: Directory already exists')
    expect(exitSpy).toHaveBeenCalledWith(1)

    consoleSpy.mockRestore()
    exitSpy.mockRestore()
  })
})
