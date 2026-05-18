import { mkdirSync, existsSync, appendFileSync, readFileSync } from 'fs'
import { join, dirname } from 'path'

export type PhaseName = 'planner' | 'refiner' | 'developer' | 'reviewer' | 'rework' | 'merge'

export type Trigger = 'local-loop' | 'remote-action' | 'manual'

export interface RunPhase {
  name: PhaseName
  startedAt: string
  endedAt: string
  durationMs: number
  outcome: string
  note?: string
}

export interface RunLogEntry {
  runId: string
  startedAt: string
  endedAt: string
  trigger: Trigger
  issue: {
    number: number
    title: string
    selectedBy: 'planner' | 'existing-ready' | 'resumed-rework' | 'resumed-review'
  }
  phases: RunPhase[]
  artifacts?: { prNumber?: number; branch?: string }
  error?: { phase: PhaseName; message: string }
}

function logPath(repoDir: string): string {
  return join(repoDir, '.nw', 'runs.jsonl')
}

export function writeRun(repoDir: string, entry: RunLogEntry): void {
  const path = logPath(repoDir)
  mkdirSync(dirname(path), { recursive: true })
  appendFileSync(path, JSON.stringify(entry) + '\n', 'utf-8')
}

export function readRuns(repoDir: string): RunLogEntry[] {
  const path = logPath(repoDir)
  if (!existsSync(path)) return []
  return readFileSync(path, 'utf-8')
    .split('\n')
    .filter((l) => l.length > 0)
    .map((l) => JSON.parse(l) as RunLogEntry)
}

export function readRun(repoDir: string, runId: string): RunLogEntry | undefined {
  return readRuns(repoDir).find((r) => r.runId === runId)
}
