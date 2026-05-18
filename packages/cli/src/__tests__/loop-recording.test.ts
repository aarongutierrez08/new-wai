import { describe, it, expect } from 'vitest'
import type { RunPhase } from '@new-wai/core/runs/index.js'
import { timedPhase } from '../commands/loop-recording.js'

describe('timedPhase', () => {
  it('records the phase name, the resolved outcome, and a non-negative duration', async () => {
    const phases: RunPhase[] = []

    const result = await timedPhase('planner', phases, async () => 'hello', (r) => `said-${r}`)

    expect(result).toBe('hello')
    expect(phases).toHaveLength(1)
    expect(phases[0].name).toBe('planner')
    expect(phases[0].outcome).toBe('said-hello')
    expect(phases[0].durationMs).toBeGreaterThanOrEqual(0)
    expect(typeof phases[0].startedAt).toBe('string')
    expect(typeof phases[0].endedAt).toBe('string')
  })

  it('appends multiple phases in call order', async () => {
    const phases: RunPhase[] = []

    await timedPhase('planner', phases, () => 1, () => 'a')
    await timedPhase('refiner', phases, () => 2, () => 'b')
    await timedPhase('developer', phases, () => 3, () => 'c')

    expect(phases.map((p) => p.name)).toEqual(['planner', 'refiner', 'developer'])
    expect(phases.map((p) => p.outcome)).toEqual(['a', 'b', 'c'])
  })

  it('records outcome "error" and rethrows when the inner function throws', async () => {
    const phases: RunPhase[] = []

    await expect(
      timedPhase('developer', phases, async () => {
        throw new Error('boom')
      }, () => 'unused'),
    ).rejects.toThrow('boom')

    expect(phases).toHaveLength(1)
    expect(phases[0].name).toBe('developer')
    expect(phases[0].outcome).toBe('error')
  })

  it('supports synchronous functions', async () => {
    const phases: RunPhase[] = []

    const result = await timedPhase('merge', phases, () => 42, (n) => `n=${n}`)

    expect(result).toBe(42)
    expect(phases[0].outcome).toBe('n=42')
  })
})
