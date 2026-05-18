import { describe, it, expect } from 'vitest'
import { generateDeveloperWorkflow } from '../agents/developer/workflow.js'

describe('generateDeveloperWorkflow', () => {
  it('returns a valid YAML string', () => {
    const yaml = generateDeveloperWorkflow()
    expect(typeof yaml).toBe('string')
    expect(yaml.length).toBeGreaterThan(0)
  })

  it('triggers only when the ready label is added', () => {
    const yaml = generateDeveloperWorkflow()
    expect(yaml).toContain('labeled')
    expect(yaml).toContain("github.event.label.name == 'ready'")
  })

  it('has contents: write permission to push branches', () => {
    const yaml = generateDeveloperWorkflow()
    expect(yaml).toContain('contents: write')
  })

  it('has issues: write permission to update labels', () => {
    const yaml = generateDeveloperWorkflow()
    expect(yaml).toContain('issues: write')
  })

  it('has pull-requests: write permission to create PRs', () => {
    const yaml = generateDeveloperWorkflow()
    expect(yaml).toContain('pull-requests: write')
  })

  it('checks out with full git history for branch operations', () => {
    const yaml = generateDeveloperWorkflow()
    expect(yaml).toContain('fetch-depth: 0')
  })

  it('uses the GITHUB_TOKEN for authenticated checkout', () => {
    const yaml = generateDeveloperWorkflow()
    expect(yaml).toContain('token:')
    expect(yaml).toContain('secrets.GITHUB_TOKEN')
  })

  it('installs Gemini SDK', () => {
    const yaml = generateDeveloperWorkflow()
    expect(yaml).toContain('@google/genai')
  })

  it('configures git user identity', () => {
    const yaml = generateDeveloperWorkflow()
    expect(yaml).toContain('git config')
    expect(yaml).toContain('github-actions[bot]')
  })

  it('runs the developer script', () => {
    const yaml = generateDeveloperWorkflow()
    expect(yaml).toContain('developer.mjs')
  })

  it('passes GEMINI_API_KEY to the script', () => {
    const yaml = generateDeveloperWorkflow()
    expect(yaml).toContain('GEMINI_API_KEY')
    expect(yaml).toContain('secrets.GEMINI_API_KEY')
  })

  it('passes issue data as environment variables', () => {
    const yaml = generateDeveloperWorkflow()
    expect(yaml).toContain('ISSUE_NUMBER')
    expect(yaml).toContain('ISSUE_TITLE')
    expect(yaml).toContain('ISSUE_BODY')
    expect(yaml).toContain('github.event.issue.number')
    expect(yaml).toContain('github.event.issue.title')
    expect(yaml).toContain('github.event.issue.body')
  })

  it('passes GITHUB_TOKEN and REPO to the script', () => {
    const yaml = generateDeveloperWorkflow()
    expect(yaml).toContain('GITHUB_TOKEN')
    expect(yaml).toContain('REPO')
    expect(yaml).toContain('github.repository')
  })

  it('sets a timeout for the job', () => {
    const yaml = generateDeveloperWorkflow()
    expect(yaml).toContain('timeout-minutes')
  })

  it('caches npm dependencies', () => {
    const yaml = generateDeveloperWorkflow()
    expect(yaml).toContain('actions/cache')
  })

  it('installs project dependencies before running the agent', () => {
    const yaml = generateDeveloperWorkflow()
    expect(yaml).toContain('npm install')
  })
})
