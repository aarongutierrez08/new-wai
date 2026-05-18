import { describe, it, expect } from 'vitest'
import { generateGitignore } from '../generators/gitignore.js'

describe('generateGitignore', () => {
  it('ignores node_modules', () => {
    expect(generateGitignore()).toContain('node_modules')
  })

  it('ignores dist', () => {
    expect(generateGitignore()).toContain('dist')
  })

  it('ignores .env files', () => {
    expect(generateGitignore()).toContain('.env')
  })

  it('ignores .nw/ so the agent run-log stays local-only', () => {
    expect(generateGitignore()).toContain('.nw/')
  })
})
