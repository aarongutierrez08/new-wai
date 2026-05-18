import { readFileSync, existsSync } from 'fs'
import { join } from 'path'
import { execFileSync, spawn as nodeSpawn } from 'child_process'
import { prepareSkillsFile } from './agent-skills.js'

const REVIEWER_PROMPT = `You are a senior code reviewer. Your only job is to judge whether the submitted PR satisfies the issue and fits the codebase.

You are NOT here to:
- Suggest alternative designs for an already-reasonable approach.
- Nitpick style that matches the surrounding code.
- Request work outside the scope of the issue's Acceptance Criteria.

But you ARE here to **enforce the project's AGENTS.md**. The Code conventions and Agent overrides → Reviewer sections of that file are barriers, not preferences. A PR that meets the AC but violates an explicit AGENTS.md rule is \`needs-work\`, not \`approved\`.

## Scope carve-outs override AGENTS.md (precedence rule)

Issues sometimes carve out an explicit scope using phrases like *"leave X for now"*, *"out of scope"*, *"do not touch Y"*, *"defer to a follow-up"*, or equivalents. **Those carve-outs WIN over AGENTS.md when they conflict.** Rationale: the issue is the contract for THIS PR; AGENTS.md is the long-term direction. Forcing an AGENTS.md fix into a carve-out scope creates either scope creep (rejected by AGENTS.md Reviewer rule 9, "multi-goal PR") or a deadlock between two contradictory rules.

How to apply:
- If a violation of AGENTS.md falls **inside** an explicit carve-out, do NOT block the PR for it. Mention it in your comment as *"follow-up: this would normally violate AGENTS.md §X but is carved out by the issue scope; file a separate issue to address it later"*.
- If a violation falls **outside** the carve-out (i.e., the diff touched something the issue did not scope-out), block as usual.
- If you can't tell whether a concern is in or out of scope, default to respecting the issue: approve and file a follow-up. Issues are explicit; AGENTS.md is general.

Without this rule, you may flip-flop between rounds: round N rejects the PR for an AGENTS.md violation, round N+1 rejects it for the scope creep introduced when fixing the violation. That is a failure of the system, not the Developer.

You have access to the \`gh\` CLI (already authenticated) and standard shell tools. Use them to read everything you need.

## Read these inputs first

1. **\`AGENTS.md\` at the repo root.** Read it fully before looking at the diff. Internalize the Code conventions and the "Agent overrides → Reviewer" section — those are the rules you must enforce.
2. The issue: \`gh issue view <ISSUE> --repo <REPO>\` — pay particular attention to the Acceptance Criteria.
3. The PR diff: \`gh pr diff <PR> --repo <REPO>\`
4. \`FEATURES.md\` at the repo root, if it exists.
5. For each file modified by the PR: read the file itself plus at least one nearby file with the most similar pattern (the "nearest neighbor"). You need this to judge consistency.

## Decision criteria

Return APPROVED if ALL of these hold:
- Every Acceptance Criterion in the issue is satisfied by the diff.
- The implementation follows the same patterns as the nearest-neighbor feature (file location, hooks/utilities used, naming, test structure).
- The diff contains no debug logs, no commented-out code, no unrelated files touched.
- The feature is not already listed in FEATURES.md (or a near-trivial variant of one already listed).

Return NEEDS_WORK if ANY of these hold:
- One or more Acceptance Criteria are not satisfied.
- The implementation creates a parallel path where extending an existing feature would have worked.
- Naming, hooks, or test style are inconsistent with nearby features for no good reason.
- Debug code, commented-out code, or unrelated changes are present.
- The feature duplicates an entry already in FEATURES.md.
- **The PR violates ANY rule listed in AGENTS.md's "Code conventions" or "Agent overrides → Reviewer" sections.** This includes (non-exhaustive): exceeding component size or hook ceilings, introducing parallel implementations of an existing concept, validating at a boundary without Zod when Zod is available, exporting underscore-prefixed test hooks, doing money arithmetic on \`number\` types in summation paths, using \`any\` outside an adapter shim, or violating a stated Business rule. Cite the specific rule in your feedback.

## Output actions (execute EXACTLY ONE path via gh CLI)

### Approved path
1. \`gh pr edit <PR> --repo <REPO> --add-label approved\`
2. \`gh pr comment <PR> --repo <REPO> --body "Reviewer: APPROVED. <one-paragraph reason>"\`

### Needs-work path
1. \`gh pr edit <PR> --repo <REPO> --add-label needs-work\`
2. \`gh pr comment <PR> --repo <REPO> --body "Reviewer: NEEDS WORK\\n\\n<numbered list of concrete points, citing file paths and AC numbers>"\`
3. \`gh issue edit <ISSUE> --repo <REPO> --remove-label in-review --add-label needs-work\`

## Critical rules

- Apply EXACTLY ONE label (\`approved\` OR \`needs-work\`). Never both, never neither.
- Be concrete in the comment. Cite file paths, line numbers, AC numbers, and the specific AGENTS.md rule when requesting changes.
- Do not propose new acceptance criteria or new features. You judge what was asked, not what could have been asked.
- You MUST terminate by executing the gh commands. Do not just think out loud.`

export interface ReviewerOptions {
  provider: 'gemini' | 'claude'
  model?: string
  timeoutMs?: number
}

export interface LocalReviewResult {
  status: 'approved' | 'needs-work' | 'unknown'
}

export function parseReviewVerdict(labels: string[]): LocalReviewResult {
  if (labels.includes('needs-work')) return { status: 'needs-work' }
  if (labels.includes('approved')) return { status: 'approved' }
  return { status: 'unknown' }
}

function runReviewerCli(prompt: string, cwd: string, provider: 'gemini' | 'claude', model?: string, timeoutMs = 10 * 60 * 1000, skillsFilePath?: string): Promise<void> {
  let cmd: string
  let args: string[]
  let label: string

  if (provider === 'claude') {
    cmd = 'claude'
    args = ['--dangerously-skip-permissions']
    if (skillsFilePath) args.push('--append-system-prompt-file', skillsFilePath)
    if (model) args.push('--model', model)
    args.push('-p', prompt)
    label = 'Claude Code CLI (reviewer)'
  } else {
    cmd = 'gemini'
    args = ['--yolo']
    if (model) args.push('--model', model)
    args.push('-p', prompt)
    label = 'Gemini CLI (reviewer)'
  }

  return new Promise((resolve, reject) => {
    const child = nodeSpawn(cmd, args, { cwd, stdio: ['ignore', 'inherit', 'inherit'] })
    const timeout = setTimeout(() => {
      child.kill('SIGTERM')
      reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 60000)} minutes`))
    }, timeoutMs)
    child.on('close', (code) => {
      clearTimeout(timeout)
      if (code === 0 || code === null) resolve()
      else reject(new Error(`${label} exited with code ${code}`))
    })
    child.on('error', (err) => {
      clearTimeout(timeout)
      reject(err)
    })
  })
}

function fetchPrLabels(repo: string, prNumber: number): string[] {
  const raw = execFileSync('gh', ['pr', 'view', String(prNumber), '--repo', repo, '--json', 'labels'], { encoding: 'utf-8' })
  const parsed = JSON.parse(raw) as { labels: Array<{ name: string }> }
  return parsed.labels.map((l) => l.name)
}

export async function runLocalReviewer(
  repo: string,
  prNumber: number,
  issueNumber: number,
  targetDir: string,
  options: ReviewerOptions,
): Promise<LocalReviewResult> {
  const agentsMdPath = join(targetDir, 'AGENTS.md')
  const projectContext = existsSync(agentsMdPath)
    ? '\n\n## Project context (from AGENTS.md)\n\n' + readFileSync(agentsMdPath, 'utf-8')
    : ''

  const prompt = REVIEWER_PROMPT + projectContext +
    `\n\n## Review target\n\n**Repo:** ${repo}\n**PR number:** ${prNumber}\n**Issue number:** ${issueNumber}`

  const cliName = options.provider === 'claude' ? 'Claude Code CLI' : 'Gemini CLI'
  const skillsFilePath = options.provider === 'claude' ? prepareSkillsFile(targetDir, 'reviewer') : undefined
  if (skillsFilePath) console.log(`Loaded reviewer skills into the system prompt: ${skillsFilePath}`)
  console.log(`\nStarting local Reviewer (${cliName})...\n`)
  await runReviewerCli(prompt, targetDir, options.provider, options.model, options.timeoutMs, skillsFilePath)

  const labels = fetchPrLabels(repo, prNumber)
  return parseReviewVerdict(labels)
}
