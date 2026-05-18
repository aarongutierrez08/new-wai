import { describe, it, expect } from 'vitest'
import { validateProjectName, validateDescription } from '../commands/validators.js'

describe('validateProjectName', () => {
  it('rejects empty string', () => {
    expect(validateProjectName('')).not.toBe(true)
  })

  it('rejects names with spaces', () => {
    expect(validateProjectName('my project')).not.toBe(true)
  })

  it('rejects names with special characters', () => {
    expect(validateProjectName('my@project!')).not.toBe(true)
  })

  it('rejects names longer than 100 characters', () => {
    expect(validateProjectName('a'.repeat(101))).not.toBe(true)
  })

  it('rejects names starting with a dot', () => {
    expect(validateProjectName('.my-project')).not.toBe(true)
  })

  it('rejects names ending with a dot', () => {
    expect(validateProjectName('my-project.')).not.toBe(true)
  })

  it('accepts valid name with letters and hyphens', () => {
    expect(validateProjectName('my-project')).toBe(true)
  })

  it('accepts valid name with letters, numbers and underscores', () => {
    expect(validateProjectName('my_project_123')).toBe(true)
  })

  it('accepts valid name with dots in the middle', () => {
    expect(validateProjectName('my.project')).toBe(true)
  })

  it('returns an error message string when invalid', () => {
    const result = validateProjectName('')
    expect(typeof result).toBe('string')
    expect(result.length).toBeGreaterThan(0)
  })
})

describe('validateDescription', () => {
  it('rejects empty description', () => {
    expect(validateDescription('')).not.toBe(true)
  })

  it('accepts any non-empty string', () => {
    expect(validateDescription('A simple project')).toBe(true)
  })

  it('returns an error message string when invalid', () => {
    const result = validateDescription('')
    expect(typeof result).toBe('string')
  })
})
