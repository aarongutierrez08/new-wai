import { input, select, confirm, password } from '@inquirer/prompts'
import { writeConfig, type InitAnswers, type StackConfig } from './init-config.js'
import { validateProjectName, validateDescription } from './validators.js'
import { createGitProvider } from '@new-wai/core/providers/git/factory.js'
import { setupRepository } from '@new-wai/core/agents/issue-refiner/repo-setup.js'

export interface InitOptions {
  name?: string
  description?: string
  language?: string
  framework?: string
  testRunner?: string
  gitProvider?: string
  pmProvider?: string
  enableRefiner?: boolean
  enableDeveloper?: boolean
  model?: string
  apiKey?: string
  tdd?: boolean
  installSkills?: boolean
  localProvider?: 'gemini' | 'claude'
}

export async function runInit(targetDir: string = process.cwd(), options: InitOptions = {}): Promise<void> {
  const projectName = options.name ?? await input({ message: 'What is the project name?', validate: validateProjectName })
  const description = options.description ?? await input({ message: 'Describe the project in one sentence:', validate: validateDescription })

  const language = options.language ?? await select({
    message: 'Programming language:',
    choices: [{ value: 'typescript', name: 'TypeScript' }],
  })

  const framework = options.framework ?? await select({
    message: 'Framework:',
    choices: [
      { value: 'express', name: 'Express (backend)' },
      { value: 'react', name: 'React with Vite (frontend)' },
      { value: 'nextjs', name: 'Next.js (full-stack)' },
      { value: 'none', name: 'None (library/package)' },
    ],
  })

  const testRunner = options.testRunner ?? await select({
    message: 'Test runner:',
    choices: [{ value: 'vitest', name: 'Vitest' }],
  })

  const gitProvider = options.gitProvider ?? await select({
    message: 'Git provider:',
    choices: [{ value: 'github', name: 'GitHub' }],
  })

  const pmProvider = options.pmProvider ?? await select({
    message: 'Project management tool:',
    choices: [{ value: 'github-projects', name: 'GitHub Projects' }],
  })

  const enableRefiner = options.enableRefiner ?? await confirm({
    message: 'Enable Refiner agent? (analyzes new issues automatically)',
    default: true,
  })

  const enableDeveloper = options.enableDeveloper ?? await confirm({
    message: 'Enable Developer agent? (implements issues with AI)',
    default: true,
  })

  const localProvider = options.localProvider ?? (enableDeveloper ? await select({
    message: 'Local developer CLI (for `nw dev`):',
    choices: [
      { value: 'gemini', name: 'Gemini CLI (free)' },
      { value: 'claude', name: 'Claude Code CLI (requires Claude subscription)' },
    ],
  }) : 'gemini') as 'gemini' | 'claude'

  const tdd = options.tdd ?? await confirm({
    message: 'Develop with TDD (write tests first, then implement)?',
    default: true,
  })

  const installSkills = options.installSkills ?? await confirm({
    message: 'Install AI skills for your stack (via autoskills)?',
    default: true,
  })

  const needsCloudAgent = enableRefiner
  let model = 'gemini-2.5-flash'
  let apiKey = ''

  if (needsCloudAgent) {
    model = options.model ?? await select({
      message: 'AI model for agents:',
      choices: [
        { value: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash (free)' },
        { value: 'gemini-2.5-flash-lite', name: 'Gemini 2.5 Flash-Lite (free, faster)' },
      ],
    })

    apiKey = options.apiKey ?? await password({
      message: 'Enter your Gemini API key:',
    })
  }

  const stack: StackConfig = {
    language: language as StackConfig['language'],
    framework: framework as StackConfig['framework'],
    testRunner: testRunner as StackConfig['testRunner'],
  }

  const answers: InitAnswers = {
    projectName,
    description,
    gitProvider,
    pmProvider,
    stack,
    agents: {
      refiner: { enabled: enableRefiner, model },
      developer: { enabled: enableDeveloper, model },
    },
    apiKey,
    tdd,
    installSkills,
    developerLocalProvider: localProvider,
  }

  const gitProviderInstance = createGitProvider(gitProvider)
  const repoUrl = await gitProviderInstance.createRepository(projectName, description, targetDir)
  console.log(`Repository created: ${repoUrl}`)

  const repoDir = `${targetDir}/${projectName}`
  writeConfig(answers, repoDir)

  if (enableRefiner) {
    const repoFullName = repoUrl.replace('https://github.com/', '')
    await setupRepository({
      repo: repoFullName,
      apiKey,
      model,
      projectName,
      description,
      repoDir,
      stack,
      tdd,
      installSkills,
    })
    console.log('Issue Refiner agent configured successfully')
  }
}
