import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { writeConfig } from '../commands/init-config.js'
import { readFileSync, rmSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'

const testDir = join(tmpdir(), 'new-wai-test')

const validAnswers = {
  projectName: 'my-project',
  description: 'A test project',
  gitProvider: 'github',
  pmProvider: 'github-projects',
  stack: {
    language: 'typescript' as const,
    framework: 'express' as const,
    testRunner: 'vitest' as const,
  },
  agents: {
    refiner: { enabled: true, model: 'gemini-2.5-flash' },
    developer: { enabled: true, model: 'gemini-2.5-flash' },
  },
  apiKey: 'test-key-123',
}

beforeEach(() => {
  rmSync(testDir, { recursive: true, force: true })
})

afterEach(() => {
  rmSync(testDir, { recursive: true, force: true })
})

describe('writeConfig', () => {
  it('creates wai.config.json in the target directory', () => {
    writeConfig(validAnswers, testDir)
    const raw = readFileSync(join(testDir, 'wai.config.json'), 'utf-8')
    expect(JSON.parse(raw)).toBeDefined()
  })

  it('writes project info correctly', () => {
    writeConfig(validAnswers, testDir)
    const config = JSON.parse(readFileSync(join(testDir, 'wai.config.json'), 'utf-8'))
    expect(config.projectName).toBe('my-project')
    expect(config.description).toBe('A test project')
  })

  it('writes providers correctly', () => {
    writeConfig(validAnswers, testDir)
    const config = JSON.parse(readFileSync(join(testDir, 'wai.config.json'), 'utf-8'))
    expect(config.providers.git).toBe('github')
    expect(config.providers.pm).toBe('github-projects')
  })

  it('writes stack correctly', () => {
    writeConfig(validAnswers, testDir)
    const config = JSON.parse(readFileSync(join(testDir, 'wai.config.json'), 'utf-8'))
    expect(config.stack.language).toBe('typescript')
    expect(config.stack.framework).toBe('express')
    expect(config.stack.testRunner).toBe('vitest')
  })

  it('writes refiner agent config', () => {
    writeConfig(validAnswers, testDir)
    const config = JSON.parse(readFileSync(join(testDir, 'wai.config.json'), 'utf-8'))
    expect(config.agents.refiner.enabled).toBe(true)
    expect(config.agents.refiner.model).toBe('gemini-2.5-flash')
  })

  it('writes developer agent config', () => {
    writeConfig(validAnswers, testDir)
    const config = JSON.parse(readFileSync(join(testDir, 'wai.config.json'), 'utf-8'))
    expect(config.agents.developer.enabled).toBe(true)
    expect(config.agents.developer.model).toBe('gemini-2.5-flash')
  })

  it('writes disabled agents correctly', () => {
    const answers = {
      ...validAnswers,
      agents: {
        refiner: { enabled: false, model: 'gemini-2.5-flash' },
        developer: { enabled: true, model: 'gemini-2.5-flash' },
      },
    }
    writeConfig(answers, testDir)
    const config = JSON.parse(readFileSync(join(testDir, 'wai.config.json'), 'utf-8'))
    expect(config.agents.refiner.enabled).toBe(false)
    expect(config.agents.developer.enabled).toBe(true)
  })

  it('does not store API keys in the config file', () => {
    writeConfig(validAnswers, testDir)
    const raw = readFileSync(join(testDir, 'wai.config.json'), 'utf-8')
    expect(raw).not.toContain('test-key-123')
  })

  it('writes tdd flag when enabled', () => {
    writeConfig({ ...validAnswers, tdd: true }, testDir)
    const config = JSON.parse(readFileSync(join(testDir, 'wai.config.json'), 'utf-8'))
    expect(config.tdd).toBe(true)
  })

  it('writes tdd flag when disabled', () => {
    writeConfig({ ...validAnswers, tdd: false }, testDir)
    const config = JSON.parse(readFileSync(join(testDir, 'wai.config.json'), 'utf-8'))
    expect(config.tdd).toBe(false)
  })

  it('defaults tdd to false when omitted', () => {
    writeConfig(validAnswers, testDir)
    const config = JSON.parse(readFileSync(join(testDir, 'wai.config.json'), 'utf-8'))
    expect(config.tdd).toBe(false)
  })

  it('writes installSkills flag when enabled', () => {
    writeConfig({ ...validAnswers, installSkills: true }, testDir)
    const config = JSON.parse(readFileSync(join(testDir, 'wai.config.json'), 'utf-8'))
    expect(config.installSkills).toBe(true)
  })

  it('writes installSkills flag when disabled', () => {
    writeConfig({ ...validAnswers, installSkills: false }, testDir)
    const config = JSON.parse(readFileSync(join(testDir, 'wai.config.json'), 'utf-8'))
    expect(config.installSkills).toBe(false)
  })

  it('defaults installSkills to false when omitted', () => {
    writeConfig(validAnswers, testDir)
    const config = JSON.parse(readFileSync(join(testDir, 'wai.config.json'), 'utf-8'))
    expect(config.installSkills).toBe(false)
  })

  it('writes developerLocalProvider when claude is chosen', () => {
    writeConfig({ ...validAnswers, developerLocalProvider: 'claude' }, testDir)
    const config = JSON.parse(readFileSync(join(testDir, 'wai.config.json'), 'utf-8'))
    expect(config.developerLocalProvider).toBe('claude')
  })

  it('writes developerLocalProvider when gemini is chosen', () => {
    writeConfig({ ...validAnswers, developerLocalProvider: 'gemini' }, testDir)
    const config = JSON.parse(readFileSync(join(testDir, 'wai.config.json'), 'utf-8'))
    expect(config.developerLocalProvider).toBe('gemini')
  })

  it('defaults developerLocalProvider to gemini when omitted', () => {
    writeConfig(validAnswers, testDir)
    const config = JSON.parse(readFileSync(join(testDir, 'wai.config.json'), 'utf-8'))
    expect(config.developerLocalProvider).toBe('gemini')
  })
})
