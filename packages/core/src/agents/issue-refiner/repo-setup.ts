import { execFileSync } from 'child_process'
import { generateRefinerWorkflow } from './workflow.js'
import { generateRefinerScript } from './script.js'
import { generateDeveloperWorkflow } from '../developer/workflow.js'
import { generateDeveloperScript } from '../developer/script.js'
import { generateReadme } from '../../generators/readme.js'
import { generateGitignore } from '../../generators/gitignore.js'
import { generatePackageJson, generateTsConfig } from '../../generators/scaffold.js'
import type { StackConfig } from '../../generators/scaffold.js'
import { generateAgentsMd } from '../../generators/agents-md.js'
import { setupAgentFiles } from '../setup.js'

export interface SetupOptions {
  repo: string
  apiKey: string
  model: string
  projectName: string
  description: string
  repoDir: string
  stack: StackConfig
  tdd?: boolean
  installSkills?: boolean
}

export async function setupRepository(
  repoOrOptions: string | SetupOptions,
  geminiApiKey?: string,
  model?: string,
  projectName?: string,
  description?: string,
  repoDir?: string,
  stack?: StackConfig,
): Promise<void> {
  // Support both old signature and new options object
  let opts: SetupOptions
  if (typeof repoOrOptions === 'string') {
    opts = {
      repo: repoOrOptions,
      apiKey: geminiApiKey!,
      model: model!,
      projectName: projectName!,
      description: description!,
      repoDir: repoDir!,
      stack: stack ?? { language: 'typescript', framework: 'none', testRunner: 'vitest' },
    }
  } else {
    opts = repoOrOptions
  }

  const files = [
    { path: '.github/workflows/refiner.yml', content: generateRefinerWorkflow() },
    { path: '.github/scripts/refiner.mjs', content: generateRefinerScript(opts.model) },
    { path: '.github/workflows/developer.yml', content: generateDeveloperWorkflow() },
    { path: '.github/scripts/developer.mjs', content: generateDeveloperScript(opts.model) },
    { path: 'README.md', content: generateReadme(opts.projectName, opts.description) },
    { path: '.gitignore', content: generateGitignore() },
    { path: 'package.json', content: generatePackageJson(opts.projectName, opts.description, opts.stack) },
    { path: 'tsconfig.json', content: generateTsConfig(opts.stack) },
    { path: 'AGENTS.md', content: generateAgentsMd(opts.projectName, opts.description, opts.stack, { tdd: opts.tdd ?? false }) },
  ]

  await setupAgentFiles(opts.repoDir, files, 'Initial project setup', ['wai.config.json'])

  const labels = [
    // Workflow states
    { name: 'ready', color: '0E8A16' },
    { name: 'in-progress', color: 'FBCA04' },
    { name: 'in-review', color: '1D76DB' },
    // Refiner states
    { name: 'needs-clarification', color: 'D93F0B' },
    { name: 'duplicate', color: 'CFD3D7' },
    // Developer terminal states
    { name: 'already-done', color: 'CCCCCC' },
    // Reviewer states
    { name: 'approved', color: '0E8A16' },
    { name: 'needs-work', color: 'D93F0B' },
    { name: 'review-skipped', color: 'CFD3D7' },
    // Issue types
    { name: 'feat', color: '0075CA' },
    { name: 'fix', color: 'D73A4A' },
    { name: 'docs', color: '0052CC' },
    { name: 'chore', color: 'E4E669' },
    { name: 'refactor', color: 'BFD4F2' },
    { name: 'test', color: 'C5DEF5' },
    // Size
    { name: 'size/S', color: 'C2E0C6' },
    { name: 'size/M', color: 'FEF2C0' },
    { name: 'size/L', color: 'F9D0C4' },
  ]
  for (const label of labels) {
    execFileSync('gh', ['label', 'create', label.name, '--repo', opts.repo, '--color', label.color, '--force'], { encoding: 'utf-8' })
  }

  try {
    execFileSync('gh', ['secret', 'set', 'GEMINI_API_KEY', '--body', opts.apiKey, '--repo', opts.repo], { encoding: 'utf-8' })
  } catch (err) {
    throw new Error(`Failed to set GEMINI_API_KEY secret: ${(err as Error).message}`)
  }

  if (opts.installSkills) {
    try {
      console.log('Installing AI skills via autoskills...')
      execFileSync('npx', ['autoskills', '-y', '-a', 'gemini-cli', 'claude-code'], {
        cwd: opts.repoDir,
        encoding: 'utf-8',
        stdio: 'inherit',
      })
      // Commit any generated files (skills + CLAUDE.md summary)
      try {
        execFileSync('git', ['add', '-A'], { cwd: opts.repoDir, encoding: 'utf-8' })
        const diff = execFileSync('git', ['diff', '--cached', '--name-only'], { cwd: opts.repoDir, encoding: 'utf-8' }).trim()
        if (diff) {
          execFileSync('git', ['commit', '-m', 'chore: install AI skills'], { cwd: opts.repoDir, encoding: 'utf-8' })
          execFileSync('git', ['push'], { cwd: opts.repoDir, encoding: 'utf-8' })
        }
      } catch (commitErr) {
        console.warn(`Skills installed but commit/push failed: ${(commitErr as Error).message}`)
      }
    } catch (err) {
      console.warn(`autoskills failed (continuing without skills): ${(err as Error).message}`)
    }
  }
}
