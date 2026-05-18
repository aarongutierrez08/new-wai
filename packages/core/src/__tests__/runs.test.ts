import { describe, it, expect, beforeEach } from 'vitest'
import { mkdtempSync, existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { writeRun, readRuns, readRun } from '../runs/index.js'
import type { RunLogEntry } from '../runs/index.js'

function makeEntry(overrides: Partial<RunLogEntry> = {}): RunLogEntry {
  return {
    runId: '2026-04-24T14:32:11Z-issue-67',
    startedAt: '2026-04-24T14:32:11Z',
    endedAt: '2026-04-24T14:34:30Z',
    trigger: 'local-loop',
    issue: { number: 67, title: 'Add something', selectedBy: 'planner' },
    phases: [
      {
        name: 'planner',
        startedAt: '2026-04-24T14:32:11Z',
        endedAt: '2026-04-24T14:32:30Z',
        durationMs: 19000,
        outcome: 'proposed',
      },
    ],
    ...overrides,
  }
}

describe('runs log', () => {
  let repoDir: string

  beforeEach(() => {
    repoDir = mkdtempSync(join(tmpdir(), 'nw-runs-test-'))
  })

  it('creates .nw directory when writing the first run', () => {
    writeRun(repoDir, makeEntry())
    expect(existsSync(join(repoDir, '.nw'))).toBe(true)
    expect(existsSync(join(repoDir, '.nw', 'runs.jsonl'))).toBe(true)
  })

  it('appends runs as JSONL, one line per run', () => {
    writeRun(repoDir, makeEntry({ runId: 'a' }))
    writeRun(repoDir, makeEntry({ runId: 'b' }))

    const content = readFileSync(join(repoDir, '.nw', 'runs.jsonl'), 'utf-8')
    const lines = content.split('\n').filter((l) => l.length > 0)

    expect(lines).toHaveLength(2)
    expect(JSON.parse(lines[0]).runId).toBe('a')
    expect(JSON.parse(lines[1]).runId).toBe('b')
  })

  it('readRuns returns entries in the order they were written', () => {
    writeRun(repoDir, makeEntry({ runId: 'a' }))
    writeRun(repoDir, makeEntry({ runId: 'b' }))

    const runs = readRuns(repoDir)

    expect(runs.map((r) => r.runId)).toEqual(['a', 'b'])
  })

  it('readRun finds an entry by id', () => {
    writeRun(repoDir, makeEntry({ runId: 'a' }))
    writeRun(repoDir, makeEntry({ runId: 'b' }))

    expect(readRun(repoDir, 'b')?.runId).toBe('b')
    expect(readRun(repoDir, 'zzz')).toBeUndefined()
  })

  it('readRuns returns an empty array when no log file exists', () => {
    expect(readRuns(repoDir)).toEqual([])
  })

  it('preserves nested fields round-trip (phases, artifacts, error)', () => {
    const entry = makeEntry({
      runId: 'full',
      artifacts: { prNumber: 99, branch: 'feat/thing' },
      error: { phase: 'developer', message: 'boom' },
      phases: [
        { name: 'planner', startedAt: 's', endedAt: 'e', durationMs: 1, outcome: 'proposed' },
        { name: 'refiner', startedAt: 's', endedAt: 'e', durationMs: 2, outcome: 'refined' },
        { name: 'developer', startedAt: 's', endedAt: 'e', durationMs: 3, outcome: 'error', note: 'boom' },
      ],
    })

    writeRun(repoDir, entry)
    const roundTripped = readRun(repoDir, 'full')

    expect(roundTripped).toEqual(entry)
  })
})
