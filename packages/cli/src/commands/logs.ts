import { readRuns, readRun, type RunLogEntry } from '@new-wai/core/runs/index.js'

export interface LogsOptions {
  run?: string
  limit?: number
}

export function runLogs(repoDir: string, opts: LogsOptions = {}): void {
  if (opts.run) {
    const entry = readRun(repoDir, opts.run)
    if (!entry) {
      console.error(`No run found with id: ${opts.run}`)
      return
    }
    console.log(JSON.stringify(entry, null, 2))
    return
  }

  const runs = readRuns(repoDir)
  if (runs.length === 0) {
    console.log('No runs recorded yet.')
    return
  }

  const limit = opts.limit ?? 10
  const recent = runs.slice(-limit).reverse()
  printTable(recent)
}

interface Row {
  runId: string
  issue: string
  title: string
  phases: string
  duration: string
}

function printTable(runs: RunLogEntry[]): void {
  const rows: Row[] = runs.map((r) => ({
    runId: r.runId,
    issue: `#${r.issue.number}`,
    title: truncate(r.issue.title, 40),
    phases: summarizePhases(r),
    duration: formatDuration(r.startedAt, r.endedAt),
  }))

  const headers: Row = { runId: 'RUN', issue: 'ISSUE', title: 'TITLE', phases: 'PHASES', duration: 'TIME' }
  const widths = {
    runId: Math.max(headers.runId.length, ...rows.map((r) => r.runId.length)),
    issue: Math.max(headers.issue.length, ...rows.map((r) => r.issue.length)),
    title: Math.max(headers.title.length, ...rows.map((r) => r.title.length)),
    phases: Math.max(headers.phases.length, ...rows.map((r) => r.phases.length)),
    duration: Math.max(headers.duration.length, ...rows.map((r) => r.duration.length)),
  }

  const line = (r: Row): string =>
    [
      r.runId.padEnd(widths.runId),
      r.issue.padEnd(widths.issue),
      r.title.padEnd(widths.title),
      r.phases.padEnd(widths.phases),
      r.duration.padEnd(widths.duration),
    ].join('  ')

  console.log(line(headers))
  for (const row of rows) console.log(line(row))
}

function truncate(s: string, n: number): string {
  return s.length <= n ? s : s.slice(0, n - 1) + '…'
}

function summarizePhases(r: RunLogEntry): string {
  const parts = r.phases.map((p) => `${p.name[0]}:${p.outcome}`)
  if (r.error) parts.push(`✗${r.error.phase[0]}`)
  return parts.join(' ')
}

function formatDuration(start: string, end: string): string {
  const ms = new Date(end).getTime() - new Date(start).getTime()
  if (ms < 60_000) return `${Math.round(ms / 1000)}s`
  const m = Math.floor(ms / 60_000)
  const s = Math.round((ms % 60_000) / 1000)
  return `${m}m${s}s`
}
