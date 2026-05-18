import type { PhaseName, RunPhase } from '@new-wai/core/runs/index.js'

export async function timedPhase<T>(
  name: PhaseName,
  phases: RunPhase[],
  fn: () => Promise<T> | T,
  outcomeOf: (result: T) => string,
): Promise<T> {
  const startedAt = new Date().toISOString()
  const t0 = Date.now()
  try {
    const result = await fn()
    const endedAt = new Date().toISOString()
    phases.push({ name, startedAt, endedAt, durationMs: Date.now() - t0, outcome: outcomeOf(result) })
    return result
  } catch (err) {
    const endedAt = new Date().toISOString()
    phases.push({ name, startedAt, endedAt, durationMs: Date.now() - t0, outcome: 'error' })
    throw err
  }
}
