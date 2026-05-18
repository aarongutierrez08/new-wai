import { describe, it, expect, beforeEach } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import {
  readSkillsContent,
  defaultSkillsForRole,
  materializeSkillsFile,
  prepareSkillsFile,
  DEFAULT_DEVELOPER_SKILLS,
  DEFAULT_REVIEWER_SKILLS,
} from '../commands/agent-skills.js'

function seedSkill(workDir: string, name: string, content: string): void {
  const dir = join(workDir, '.claude', 'skills', name)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'SKILL.md'), content, 'utf-8')
}

describe('defaultSkillsForRole', () => {
  it('returns the developer default list', () => {
    const skills = defaultSkillsForRole('developer')
    expect(skills).toContain('vercel-composition-patterns')
    expect(skills).toContain('vercel-react-best-practices')
    expect(skills).toContain('next-best-practices')
    expect(skills).toContain('vitest')
  })

  it('returns the reviewer list as a superset of developer', () => {
    const dev = new Set(defaultSkillsForRole('developer'))
    const rev = defaultSkillsForRole('reviewer')
    for (const s of dev) expect(rev).toContain(s)
    expect(rev).toContain('accessibility')
  })

  it('the exported constants match what the role resolver returns', () => {
    expect(defaultSkillsForRole('developer')).toEqual([...DEFAULT_DEVELOPER_SKILLS])
    expect(defaultSkillsForRole('reviewer')).toEqual([...DEFAULT_REVIEWER_SKILLS])
  })
})

describe('readSkillsContent', () => {
  let workDir: string

  beforeEach(() => {
    workDir = mkdtempSync(join(tmpdir(), 'nw-skill-test-'))
  })

  it('returns undefined when no skill files exist for the requested names', () => {
    expect(readSkillsContent(workDir, ['nonexistent'])).toBeUndefined()
  })

  it('returns undefined when given an empty list', () => {
    expect(readSkillsContent(workDir, [])).toBeUndefined()
  })

  it('returns the content of a single existing skill, prefixed with a header', () => {
    seedSkill(workDir, 'foo', 'foo body')

    const result = readSkillsContent(workDir, ['foo'])

    expect(result).toBeDefined()
    expect(result).toContain('# Skill: foo')
    expect(result).toContain('foo body')
  })

  it('concatenates multiple skills in the order requested with a separator', () => {
    seedSkill(workDir, 'first', 'FIRST CONTENT')
    seedSkill(workDir, 'second', 'SECOND CONTENT')

    const result = readSkillsContent(workDir, ['first', 'second'])

    expect(result).toBeDefined()
    const firstIdx = result!.indexOf('FIRST CONTENT')
    const secondIdx = result!.indexOf('SECOND CONTENT')
    expect(firstIdx).toBeGreaterThan(-1)
    expect(secondIdx).toBeGreaterThan(firstIdx)
    expect(result).toContain('---')
  })

  it('skips missing skills silently and returns the rest', () => {
    seedSkill(workDir, 'present', 'PRESENT CONTENT')

    const result = readSkillsContent(workDir, ['missing-one', 'present', 'missing-two'])

    expect(result).toContain('# Skill: present')
    expect(result).toContain('PRESENT CONTENT')
    expect(result).not.toContain('missing-one')
    expect(result).not.toContain('missing-two')
  })
})

describe('materializeSkillsFile', () => {
  it('writes the content to a temp file and returns its path', () => {
    const path = materializeSkillsFile('hello world')
    expect(existsSync(path)).toBe(true)
    expect(readFileSync(path, 'utf-8')).toBe('hello world')
  })
})

describe('prepareSkillsFile', () => {
  let workDir: string

  beforeEach(() => {
    workDir = mkdtempSync(join(tmpdir(), 'nw-prep-skill-'))
  })

  it('returns undefined when none of the role-default skills exist in the project', () => {
    expect(prepareSkillsFile(workDir, 'developer')).toBeUndefined()
  })

  it('returns a path to a file containing the skill content when at least one default exists', () => {
    seedSkill(workDir, 'vercel-composition-patterns', 'COMPOSITION RULES')

    const path = prepareSkillsFile(workDir, 'developer')

    expect(path).toBeDefined()
    const content = readFileSync(path!, 'utf-8')
    expect(content).toContain('# Skill: vercel-composition-patterns')
    expect(content).toContain('COMPOSITION RULES')
  })
})
