import { describe, it, expect } from 'vitest'
import { generateReadme } from '../generators/readme.js'

describe('generateReadme', () => {
  it('includes the project name as title', () => {
    const readme = generateReadme('my-app', 'A cool project')
    expect(readme).toContain('# my-app')
  })

  it('includes the description', () => {
    const readme = generateReadme('my-app', 'A cool project')
    expect(readme).toContain('A cool project')
  })

  it('explains the AI agents', () => {
    const readme = generateReadme('my-app', 'A cool project')
    expect(readme.toLowerCase()).toContain('refiner')
    expect(readme.toLowerCase()).toContain('developer')
  })

  it('explains how issues trigger agents', () => {
    const readme = generateReadme('my-app', 'A cool project')
    expect(readme).toContain('issue')
    expect(readme).toContain('ready')
  })
})
