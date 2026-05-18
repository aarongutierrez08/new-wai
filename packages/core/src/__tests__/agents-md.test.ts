import { describe, it, expect } from 'vitest'
import { generateAgentsMd } from '../generators/agents-md.js'
import type { StackConfig } from '../generators/scaffold.js'

const stack: StackConfig = { language: 'typescript', framework: 'react', testRunner: 'vitest' }

describe('generateAgentsMd', () => {
  it('returns a non-empty string', () => {
    const md = generateAgentsMd('my-app', 'A test project', stack)
    expect(typeof md).toBe('string')
    expect(md.length).toBeGreaterThan(0)
  })

  it('includes the project name as heading', () => {
    const md = generateAgentsMd('my-app', 'A test project', stack)
    expect(md).toContain('# my-app')
  })

  it('includes the project description', () => {
    const md = generateAgentsMd('my-app', 'A specific test project', stack)
    expect(md).toContain('A specific test project')
  })

  it('includes the tech stack', () => {
    const md = generateAgentsMd('my-app', 'desc', stack)
    expect(md).toContain('TypeScript')
    expect(md).toContain('React with Vite')
    expect(md).toContain('Vitest')
  })

  it('includes sections for users, domain concepts and business rules', () => {
    const md = generateAgentsMd('my-app', 'desc', stack)
    expect(md).toContain('## Users')
    expect(md).toContain('## Domain concepts')
    expect(md).toContain('## Business rules')
  })

  it('includes an agent overrides section', () => {
    const md = generateAgentsMd('my-app', 'desc', stack)
    expect(md).toContain('Agent overrides')
  })

  it('handles framework: none as library/package', () => {
    const libStack: StackConfig = { language: 'typescript', framework: 'none', testRunner: 'vitest' }
    const md = generateAgentsMd('my-lib', 'a library', libStack)
    expect(md).toContain('library/package')
  })

  describe('with tdd flag', () => {
    it('includes a Development workflow section with TDD rules when tdd=true', () => {
      const md = generateAgentsMd('my-app', 'desc', stack, { tdd: true })
      expect(md).toContain('Development workflow')
      expect(md).toContain('TDD')
      expect(md).toContain('failing test')
    })

    it('does not include TDD section when tdd=false', () => {
      const md = generateAgentsMd('my-app', 'desc', stack, { tdd: false })
      expect(md).not.toContain('TDD')
    })

    it('does not include TDD section when options is omitted', () => {
      const md = generateAgentsMd('my-app', 'desc', stack)
      expect(md).not.toContain('TDD')
    })
  })
})
