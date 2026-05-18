import { existsSync, readFileSync, mkdtempSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

export const DEFAULT_DEVELOPER_SKILLS = [
  'vercel-composition-patterns',
  'vercel-react-best-practices',
  'next-best-practices',
  'vitest',
  'typescript-advanced-types',
] as const

export const DEFAULT_REVIEWER_SKILLS = [
  ...DEFAULT_DEVELOPER_SKILLS,
  'accessibility',
] as const

export type AgentRole = 'developer' | 'reviewer'

export function defaultSkillsForRole(role: AgentRole): string[] {
  if (role === 'developer') return [...DEFAULT_DEVELOPER_SKILLS]
  return [...DEFAULT_REVIEWER_SKILLS]
}

export function readSkillsContent(workDir: string, names: readonly string[]): string | undefined {
  const sections: string[] = []
  for (const name of names) {
    const skillPath = join(workDir, '.claude', 'skills', name, 'SKILL.md')
    if (!existsSync(skillPath)) continue
    const content = readFileSync(skillPath, 'utf-8')
    sections.push(`# Skill: ${name}\n\n${content}`)
  }
  if (sections.length === 0) return undefined
  return sections.join('\n\n---\n\n')
}

export function materializeSkillsFile(content: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'nw-skills-'))
  const filePath = join(dir, 'skills.md')
  writeFileSync(filePath, content, 'utf-8')
  return filePath
}

export function prepareSkillsFile(workDir: string, role: AgentRole): string | undefined {
  const names = defaultSkillsForRole(role)
  const content = readSkillsContent(workDir, names)
  if (!content) return undefined
  return materializeSkillsFile(content)
}
