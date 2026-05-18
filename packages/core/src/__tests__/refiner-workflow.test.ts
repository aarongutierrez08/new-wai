import { describe, it, expect } from 'vitest'
import { generateRefinerWorkflow } from '../agents/issue-refiner/workflow.js'

describe('generateRefinerWorkflow', () => {
  it('returns a string with YAML content', () => {
    const yaml = generateRefinerWorkflow()
    expect(typeof yaml).toBe('string')
    expect(yaml.length).toBeGreaterThan(0)
  })

  it('triggers on issues opened', () => {
    const yaml = generateRefinerWorkflow()
    expect(yaml).toContain('issues:')
    expect(yaml).toContain('opened')
  })

  it('uses the GEMINI_API_KEY secret', () => {
    const yaml = generateRefinerWorkflow()
    expect(yaml).toContain('GEMINI_API_KEY')
    expect(yaml).toContain('secrets.GEMINI_API_KEY')
  })

  it('runs the refiner script', () => {
    const yaml = generateRefinerWorkflow()
    expect(yaml).toContain('refiner.mjs')
  })

  it('uses Node.js', () => {
    const yaml = generateRefinerWorkflow()
    expect(yaml).toContain('actions/setup-node')
  })

  it('caches npm dependencies', () => {
    const yaml = generateRefinerWorkflow()
    expect(yaml).toContain('cache')
    expect(yaml).toContain('actions/cache')
  })

  it('triggers on issues reopened as well', () => {
    const yaml = generateRefinerWorkflow()
    expect(yaml).toContain('reopened')
  })

  it('has contents: read permission to read repository files', () => {
    const yaml = generateRefinerWorkflow()
    expect(yaml).toContain('contents: read')
  })

  it('has issues: write permission', () => {
    const yaml = generateRefinerWorkflow()
    expect(yaml).toContain('issues: write')
  })

  it('passes LABELS environment variable to the script', () => {
    const yaml = generateRefinerWorkflow()
    expect(yaml).toContain('LABELS:')
    expect(yaml).toContain('github.event.issue.labels')
  })
})
