import { describe, it, expect } from 'vitest'
import { generateDeveloperScript } from '../agents/developer/script.js'

describe('generateDeveloperScript', () => {
  it('returns a valid JavaScript string', () => {
    const script = generateDeveloperScript()
    expect(typeof script).toBe('string')
    expect(script.length).toBeGreaterThan(0)
  })

  it('generates valid ESM JavaScript', () => {
    const script = generateDeveloperScript()
    expect(script).toMatch(/^import .+ from/)
    expect(script).toContain('async function main()')
  })

  it('reads issue data from environment variables', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('ISSUE_NUMBER')
    expect(script).toContain('ISSUE_TITLE')
    expect(script).toContain('ISSUE_BODY')
    expect(script).toContain('GITHUB_TOKEN')
    expect(script).toContain('REPO')
  })

  // ── Gemini SDK (not CLI) ──────────────────────────────────────────────────

  it('uses the Gemini SDK instead of CLI', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('@google/genai')
    expect(script).toContain('GoogleGenAI')
    expect(script).toContain('GEMINI_API_KEY')
    expect(script).not.toContain('--yolo')
    expect(script).not.toContain('spawn')
  })

  it('uses chats.create for multi-turn conversation', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('chats.create')
  })

  it('sends messages in the agentic loop', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('sendMessage')
  })

  // ── Agentic loop ─────────────────────────────────────────────────────────

  it('enforces a maximum number of iterations', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('MAX_ITERATIONS')
  })

  it('exits with error when max iterations exceeded', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('Max iterations')
  })

  it('exits with error when agent responds with text instead of a tool call', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('functionCalls')
  })

  // ── Tool declarations ─────────────────────────────────────────────────────

  it('defines a list_files tool declaration', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('list_files')
  })

  it('defines a read_file tool declaration', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('read_file')
  })

  it('defines a search_code tool declaration', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('search_code')
  })

  it('defines a write_file tool declaration', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('write_file')
  })

  it('defines an edit_file tool declaration', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('edit_file')
  })

  it('defines a run_command tool declaration', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('run_command')
  })

  it('defines a submit_pr terminal tool declaration', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('submit_pr')
  })

  it('defines an ask_help terminal tool declaration', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('ask_help')
  })

  // ── Tool implementations ──────────────────────────────────────────────────

  it('uses local filesystem for read_file (not GitHub API)', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('readFileSync')
  })

  it('uses local filesystem for list_files', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('readdirSync')
  })

  it('uses local filesystem for write_file', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('writeFileSync')
  })

  it('creates parent directories when writing files', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('mkdirSync')
  })

  it('uses grep or execFileSync for search_code', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('grep')
  })

  it('uses execFileSync for run_command', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('execFileSync')
  })

  it('protects read_file against path traversal', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('..')
    expect(script).toContain('path traversal')
  })

  it('protects write_file against path traversal', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('path traversal')
  })

  it('restricts run_command to an allowlist of commands', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('ALLOWED_COMMANDS')
  })

  // ── Workflow: labels, branch, prompt ──────────────────────────────────────

  it('updates labels ready → in-progress at the start', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('remove-label')
    expect(script).toContain('ready')
    expect(script).toContain('in-progress')
  })

  it('creates a branch named {type}/{number}-{slug}', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('slugify')
    expect(script).toContain('getIssueType')
    expect(script).toContain('checkout')
    expect(script).toContain('-b')
  })

  it('normalizes whitespace in the issue title', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('normalizeTitle')
  })

  it('embeds the developer prompt as a constant', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('DEVELOPER_PROMPT')
  })

  it('reads AGENTS.md from repo root as project context', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('AGENTS.md')
  })

  // ── submit_pr tool ────────────────────────────────────────────────────────

  it('stages all changes with git add -A in submit_pr', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('add')
    expect(script).toContain('-A')
  })

  it('checks for changes before committing', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('diff')
    expect(script).toContain('--cached')
  })

  it('commits with message including the issue number', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('commit')
    expect(script).toContain('ISSUE_NUMBER')
  })

  it('pushes the branch to origin', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('push')
    expect(script).toContain('origin')
  })

  it('creates a PR using gh pr create', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('"pr"')
    expect(script).toContain('"create"')
    expect(script).toContain('--title')
  })

  it('closes the issue from the PR body', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('Closes #')
  })

  it('updates labels in-progress → in-review after PR creation', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('in-review')
  })

  // ── ask_help tool ─────────────────────────────────────────────────────────

  it('posts a comment on the issue when asking for help', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('/comments')
  })

  it('exits with code 1 when asking for help', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('process.exit(1)')
  })

  // ── Terminal tools set ────────────────────────────────────────────────────

  it('defines submit_pr and ask_help as terminal tools', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('TERMINAL_TOOLS')
    expect(script).toContain('submit_pr')
    expect(script).toContain('ask_help')
  })

  // ── Agent workflow instructions ───────────────────────────────────────────

  it('includes agent workflow instructions in the system prompt', () => {
    const script = generateDeveloperScript()
    expect(script).toContain('submit_pr')
    expect(script).toContain('ask_help')
    expect(script).toContain('MUST')
  })
})
