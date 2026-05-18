import { describe, it, expect } from 'vitest'
import { runLoop } from '../commands/loop.js'

describe('runLoop', () => {
  it('exports a function', () => {
    expect(typeof runLoop).toBe('function')
  })
})
