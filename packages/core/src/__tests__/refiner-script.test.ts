import { describe, it, expect } from 'vitest'
import { generateRefinerScript } from '../agents/issue-refiner/script.js'

describe('generateRefinerScript', () => {
  it('returns a string with JavaScript content', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(typeof script).toBe('string')
    expect(script.length).toBeGreaterThan(0)
  })

  it('reads issue info from environment variables', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('ISSUE_NUMBER')
    expect(script).toContain('ISSUE_TITLE')
    expect(script).toContain('ISSUE_BODY')
  })

  it('reads LABELS from environment variables', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('LABELS')
  })

  it('uses the Gemini SDK', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('@google/genai')
    expect(script).toContain('GoogleGenAI')
    expect(script).toContain('GEMINI_API_KEY')
  })

  it('uses the specified model', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('gemini-2.5-flash')

    const scriptLite = generateRefinerScript('gemini-2.5-flash-lite')
    expect(scriptLite).toContain('gemini-2.5-flash-lite')
  })

  it('embeds the refiner prompt and reads AGENTS.md as context', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('REFINER_PROMPT')
    expect(script).toContain('AGENTS.md')
    expect(script).toContain('readFileSync')
  })

  it('generates valid ESM JavaScript', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toMatch(/^import .+ from/)
    expect(script).toContain('async function main()')
  })

  it('skips already refined issues', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('Issue Refinement')
    expect(script).toContain('already refined')
  })

  it('skips if needs-clarification label is present', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('needs-clarification')
    expect(script).toContain('LABELS')
  })

  it('reads AGENTS.md for project context', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('AGENTS.md')
  })

  it('uses chats.create for multi-turn conversation', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('chats.create')
  })

  it('sends messages in the agentic loop', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('sendMessage')
  })

  it('enforces a maximum number of iterations', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('MAX_ITERATIONS')
    expect(script).toContain('10')
  })

  it('exits with error when max iterations exceeded', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('Max iterations')
  })

  it('exits with error when agent responds with text instead of a tool call', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('functionCalls')
  })

  it('defines a search_issues tool declaration', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('search_issues')
  })

  it('defines a read_file tool declaration', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('read_file')
  })

  it('defines a list_files tool declaration', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('list_files')
  })

  it('defines an ask_clarification tool declaration', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('ask_clarification')
  })

  it('defines a split_issue tool declaration', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('split_issue')
  })

  it('defines a finalize_refinement tool declaration', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('finalize_refinement')
  })

  it('adds issue type label in finalize_refinement', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('feat')
    expect(script).toContain('fix')
    expect(script).toContain('chore')
    expect(script).toContain('refactor')
  })

  it('adds size label S, M or L in finalize_refinement', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('size/S')
    expect(script).toContain('size/M')
    expect(script).toContain('size/L')
  })

  it('adds the ready label via finalize_refinement', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('/labels')
    expect(script).toContain('ready')
  })

  it('preserves the original description in the updated body', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('ISSUE_BODY')
    expect(script).toContain('Issue Refinement')
  })

  it('adds needs-clarification label when asking for clarification', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('needs-clarification')
    expect(script).toContain('/labels')
  })

  it('posts a comment when asking for clarification', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('/comments')
  })

  it('closes original issue in split_issue tool', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('closed')
  })

  it('protects read_file against path traversal', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('..')
    expect(script).toContain('path traversal')
  })

  it('handles duplicate issues in finalize_refinement', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('duplicate_of')
    expect(script).toContain('duplicate')
  })

  it('references related issues in finalize_refinement', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('related_issues')
  })

  it('edits the issue body via PATCH', () => {
    const script = generateRefinerScript('gemini-2.5-flash')
    expect(script).toContain('api.github.com')
    expect(script).toContain('PATCH')
  })
})
