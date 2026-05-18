import { describe, it, expect, vi, beforeEach } from 'vitest'
import { execFileSync, spawn } from 'child_process'
import { mkdirSync, writeFileSync, rmSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { EventEmitter } from 'events'
import { runPlanner } from '../commands/planner.js'

const testDir = join(tmpdir(), 'new-wai-planner-test')

interface FakeChild extends EventEmitter {
  stdout: EventEmitter
  kill(signal?: string): void
}

function createFakeChild(stdoutData: string, exitCode = 0): FakeChild {
  const child = new EventEmitter() as FakeChild
  child.stdout = new EventEmitter()
  child.kill = () => { /* no-op */ }
  setTimeout(() => {
    child.stdout.emit('data', stdoutData)
    child.emit('close', exitCode)
  }, 5)
  return child
}

let spawnStdout = ''

vi.mock('child_process', () => ({
  execFileSync: vi.fn(),
  spawn: vi.fn(() => createFakeChild(spawnStdout)),
}))

beforeEach(() => {
  vi.mocked(execFileSync).mockReset()
  vi.mocked(spawn).mockClear()
  rmSync(testDir, { recursive: true, force: true })
  mkdirSync(testDir, { recursive: true })
  spawnStdout = ''
})

function mockGhListCalls() {
  // gathered in order: closed issues, open issues, merged prs
  vi.mocked(execFileSync)
    .mockReturnValueOnce(JSON.stringify([{ number: 1, title: 'First issue' }]))
    .mockReturnValueOnce(JSON.stringify([{ number: 2, title: 'Open one', labels: [{ name: 'in-review' }] }]))
    .mockReturnValueOnce(JSON.stringify([{ number: 3, title: 'Merged one' }]))
}

describe('runPlanner', () => {
  it('parses a valid create_issue response', async () => {
    mockGhListCalls()
    spawnStdout = JSON.stringify({
      action: 'create_issue',
      title: 'feat: add filters',
      body: '## Goal\nFilter the list.',
    })

    const result = await runPlanner(testDir, 'u/r', 'demo', 'A demo project', 'gemini')
    expect(result.action).toBe('create_issue')
    if (result.action === 'create_issue') {
      expect(result.title).toBe('feat: add filters')
      expect(result.body).toContain('## Goal')
    }
  })

  it('parses a valid enough_features response', async () => {
    mockGhListCalls()
    spawnStdout = JSON.stringify({
      action: 'enough_features',
      reason: 'All core features are covered.',
    })

    const result = await runPlanner(testDir, 'u/r', 'demo', undefined, 'gemini')
    expect(result.action).toBe('enough_features')
    if (result.action === 'enough_features') {
      expect(result.reason).toContain('covered')
    }
  })

  it('strips markdown code fences around the JSON', async () => {
    mockGhListCalls()
    spawnStdout = '```json\n{"action":"create_issue","title":"feat: x","body":"y"}\n```'

    const result = await runPlanner(testDir, 'u/r', 'demo', undefined, 'gemini')
    expect(result.action).toBe('create_issue')
  })

  it('throws if create_issue is missing body', async () => {
    mockGhListCalls()
    spawnStdout = JSON.stringify({ action: 'create_issue', title: 'x' })

    await expect(runPlanner(testDir, 'u/r', 'demo', undefined, 'gemini'))
      .rejects.toThrow(/without title or body/)
  })

  it('throws if the action is unknown', async () => {
    mockGhListCalls()
    spawnStdout = JSON.stringify({ action: 'something_else' })

    await expect(runPlanner(testDir, 'u/r', 'demo', undefined, 'gemini'))
      .rejects.toThrow(/Unknown Planner action/)
  })

  it('throws if the CLI output is not JSON', async () => {
    mockGhListCalls()
    spawnStdout = 'I think you should build something cool'

    await expect(runPlanner(testDir, 'u/r', 'demo', undefined, 'gemini'))
      .rejects.toThrow(/did not return JSON/)
  })

  it('parses a valid stage_complete response', async () => {
    mockGhListCalls()
    spawnStdout = JSON.stringify({
      action: 'stage_complete',
      stage: 'Stage 1.5 — Foundation',
      reason: 'All completion criteria map to FEATURES.md entries.',
    })

    const result = await runPlanner(testDir, 'u/r', 'demo', undefined, 'gemini')
    expect(result.action).toBe('stage_complete')
    if (result.action === 'stage_complete') {
      expect(result.stage).toContain('Stage 1.5')
      expect(result.reason).toContain('completion criteria')
    }
  })

  it('throws if stage_complete is missing stage or reason', async () => {
    mockGhListCalls()
    spawnStdout = JSON.stringify({ action: 'stage_complete', stage: 'x' })

    await expect(runPlanner(testDir, 'u/r', 'demo', undefined, 'gemini'))
      .rejects.toThrow(/stage_complete without/)
  })

  it('includes VISION.md in the prompt when present', async () => {
    mockGhListCalls()
    writeFileSync(join(testDir, 'VISION.md'), 'Long-term vision: multi-user social portfolio tracker.')
    spawnStdout = JSON.stringify({ action: 'enough_features', reason: 'ok' })

    await runPlanner(testDir, 'u/r', 'demo', undefined, 'gemini')

    const calls = vi.mocked(spawn).mock.calls
    const args = calls[calls.length - 1][1] as string[]
    const prompt = args[args.length - 1]
    expect(prompt).toContain('VISION.md')
    expect(prompt).toContain('multi-user social portfolio tracker')
  })

  it('instructs the Planner to verify completion against repo state for foundation criteria', async () => {
    mockGhListCalls()
    spawnStdout = JSON.stringify({ action: 'enough_features', reason: 'ok' })

    await runPlanner(testDir, 'u/r', 'demo', undefined, 'gemini')

    const calls = vi.mocked(spawn).mock.calls
    const args = calls[calls.length - 1][1] as string[]
    const prompt = args[args.length - 1]
    expect(prompt).toContain('Foundation / infra / docs deliverables')
    expect(prompt).toContain('project tree')
  })

  it('includes STAGES.md in the prompt when present', async () => {
    mockGhListCalls()
    writeFileSync(
      join(testDir, 'STAGES.md'),
      '## Stage 2 — Persistence\nStatus: active\nGoal: move from JSON to Supabase.',
    )
    spawnStdout = JSON.stringify({ action: 'enough_features', reason: 'ok' })

    await runPlanner(testDir, 'u/r', 'demo', undefined, 'gemini')

    const calls = vi.mocked(spawn).mock.calls
    const args = calls[calls.length - 1][1] as string[]
    const prompt = args[args.length - 1]
    expect(prompt).toContain('STAGES.md')
    expect(prompt).toContain('Status: active')
  })
})
