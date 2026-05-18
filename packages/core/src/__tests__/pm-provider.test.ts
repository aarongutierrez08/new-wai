import { describe, it, expect } from 'vitest'
import { createPMProvider } from '../providers/project-management/factory.js'

describe('IPMProvider', () => {
  it('createPMProvider returns a provider for "github-projects"', () => {
    const provider = createPMProvider('github-projects')
    expect(typeof provider.createProject).toBe('function')
  })

  it('throws for unknown PM provider', () => {
    expect(() => createPMProvider('unknown')).toThrow('Unknown PM provider: unknown')
  })
})
