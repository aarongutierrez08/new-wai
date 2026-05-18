import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { writeRun, type RunLogEntry } from '@new-wai/core/runs/index.js'
import { runLogs } from '../commands/logs.js'

function makeEntry(overrides: Partial<RunLogEntry> = {}): RunLogEntry {
  return {
    runId: '2026-04-24T14:32:11Z-issue-67',
    startedAt: '2026-04-24T14:32:11Z',
    endedAt: '2026-04-24T14:34:30Z',
    trigger: 'local-loop',
    issue: { number: 67, title: 'Add something', selectedBy: 'planner' },
    phases: [
      { name: 'planner', startedAt: 's', endedAt: 'e', durationMs: 1000, outcome: 'proposed' },
      { name: 'refiner', startedAt: 's', endedAt: 'e', durationMs: 2000, outcome: 'refined' },
      { name: 'developer', startedAt: 's', endedAt: 'e', durationMs: 3000, outcome: 'pr-created' },
    ],
    ...overrides,
  }
}

describe('nw logs', () => {
  let repoDir: string
  let logSpy: ReturnType<typeof vi.spyOn>
  let errSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    repoDir = mkdtempSync(join(tmpdir(), 'nw-logs-test-'))
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    logSpy.mockRestore()
    errSpy.mockRestore()
  })

  it('reports no runs when the log is empty', () => {
    runLogs(repoDir)
    const output = logSpy.mock.calls.map((c) => c[0]).join('\n')
    expect(output).toContain('No runs recorded yet.')
  })

  it('prints a table header and one row per recorded run', () => {
    writeRun(repoDir, makeEntry({ runId: 'r-a', issue: { number: 10, title: 'first', selectedBy: 'planner' } }))
    writeRun(repoDir, makeEntry({ runId: 'r-b', issue: { number: 11, title: 'second', selectedBy: 'planner' } }))

    runLogs(repoDir)

    const output = logSpy.mock.calls.map((c) => c[0]).join('\n')
    expect(output).toContain('RUN')
    expect(output).toContain('ISSUE')
    expect(output).toContain('#10')
    expect(output).toContain('#11')
  })

  it('shows the newest run first', () => {
    writeRun(repoDir, makeEntry({ runId: 'older', issue: { number: 1, title: 'old', selectedBy: 'planner' } }))
    writeRun(repoDir, makeEntry({ runId: 'newer', issue: { number: 2, title: 'new', selectedBy: 'planner' } }))

    runLogs(repoDir)

    const output = logSpy.mock.calls.map((c) => c[0]).join('\n')
    const newerIdx = output.indexOf('newer')
    const olderIdx = output.indexOf('older')
    expect(newerIdx).toBeGreaterThan(-1)
    expect(olderIdx).toBeGreaterThan(-1)
    expect(newerIdx).toBeLessThan(olderIdx)
  })

  it('prints full JSON detail when --run is given', () => {
    writeRun(repoDir, makeEntry({ runId: 'r-a' }))

    runLogs(repoDir, { run: 'r-a' })

    const output = logSpy.mock.calls.map((c) => c[0]).join('\n')
    expect(output).toContain('"runId": "r-a"')
    expect(output).toContain('"phases"')
  })

  it('reports not found when --run id does not exist', () => {
    runLogs(repoDir, { run: 'missing' })

    const errOutput = errSpy.mock.calls.map((c) => c[0]).join('\n')
    expect(errOutput).toContain('No run found with id: missing')
  })
})
