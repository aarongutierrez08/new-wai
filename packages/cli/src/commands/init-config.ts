import { mkdirSync, writeFileSync } from 'fs'
import { join } from 'path'

export interface StackConfig {
  language: 'typescript'
  framework: 'express' | 'react' | 'nextjs' | 'none'
  testRunner: 'vitest'
}

export interface AgentConfig {
  enabled: boolean
  model: string
}

export interface InitAnswers {
  projectName: string
  description: string
  gitProvider: string
  pmProvider: string
  stack: StackConfig
  agents: {
    refiner: AgentConfig
    developer: AgentConfig
  }
  apiKey: string
  tdd?: boolean
  installSkills?: boolean
  developerLocalProvider?: 'gemini' | 'claude'
}

export interface WaiConfig {
  projectName: string
  description: string
  providers: {
    git: string
    pm: string
  }
  stack: StackConfig
  agents: {
    refiner: AgentConfig
    developer: AgentConfig
  }
  tdd: boolean
  installSkills: boolean
  developerLocalProvider: 'gemini' | 'claude'
}

export function writeConfig(answers: InitAnswers, targetDir: string): void {
  const config: WaiConfig = {
    projectName: answers.projectName,
    description: answers.description,
    providers: {
      git: answers.gitProvider,
      pm: answers.pmProvider,
    },
    stack: answers.stack,
    agents: {
      refiner: {
        enabled: answers.agents.refiner.enabled,
        model: answers.agents.refiner.model,
      },
      developer: {
        enabled: answers.agents.developer.enabled,
        model: answers.agents.developer.model,
      },
    },
    tdd: answers.tdd ?? false,
    installSkills: answers.installSkills ?? false,
    developerLocalProvider: answers.developerLocalProvider ?? 'gemini',
  }

  mkdirSync(targetDir, { recursive: true })
  writeFileSync(join(targetDir, 'wai.config.json'), JSON.stringify(config, null, 2))
}
