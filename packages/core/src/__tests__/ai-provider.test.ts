import { describe, it, expect } from 'vitest'
import { createAIProvider } from '../providers/ai/factory.js'

describe('IAIProvider', () => {
  it('createAIProvider returns a provider for "gemini"', () => {
    const provider = createAIProvider('gemini')
    expect(typeof provider.generateContent).toBe('function')
  })

  it('throws for unknown AI provider', () => {
    expect(() => createAIProvider('unknown')).toThrow('Unknown AI provider: unknown')
  })
})
