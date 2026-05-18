import { readFileSync, existsSync } from 'fs'
import { join } from 'path'
import { execFileSync, spawn as nodeSpawn } from 'child_process'

const REFINER_PROMPT = `You are an expert software analyst refining a GitHub issue for an AI developer agent.

You have access to the \`gh\` CLI (already authenticated) and standard shell tools. Use them to complete your task.

## Task

Read the issue given below, analyze it against the project context, and update it in GitHub.

## Output sections

Update the issue body so it contains the original description plus a new section \`## Issue Refinement\` with:

### Improved title
Use the format \`<type>: <short imperative description>\`, where type is one of: \`feat\`, \`fix\`, \`docs\`, \`chore\`, \`refactor\`, \`test\`.

### Problem statement
One or two sentences from the user's perspective: "As a [role], I need [goal] so that [benefit]".

### Acceptance criteria
Testable Given-When-Then conditions, 2–3 items, each verifying observable behavior (no code talk).
- **AC-001**: Given [context], When [action], Then [observable outcome]

### Examples & edge cases
Concrete scenarios in plain language.

### Constraints & context
Business rules, non-functional requirements, restrictions.

**Always include this universal Constraint, verbatim, in every refined issue (even bug fixes and refactors):**
- The change must pass the project's production build command (e.g. \`npm run build\`) without errors. Unit tests are not sufficient evidence — the build catches client-bundle issues, env-var wiring, and module-graph errors that unit tests do not see. The runner enforces this gate; PRs that fail the build are not opened.

### Follow-ups (only if this issue introduces a NEW user-visible capability)
If this issue adds a new attribute, a new entity, or a new domain concept, list the derived affordances that naturally follow. Each will become its own future issue — they are NOT part of this issue's scope. The Planner will read these in later iterations and pick them as the next work.
- Typical affordances when adding a new attribute: filter by it, sort by it, show it on the list, include it on the create form, include it on the edit form, search by it.
- Format: one short bullet per affordance, in plain functional language.
- OMIT this section entirely if the current issue is itself an affordance (filter/sort/search/form field), a bug fix, or a pure refactor.

## Output actions

Based on your analysis, execute EXACTLY ONE of these via the gh CLI:

### Ready path (most common)
If the issue is clear and scoped:
1. Update the issue body to append the \`## Issue Refinement\` section described above. Use:
   \`gh issue edit <NUMBER> --repo <REPO> --body-file <file>\`
   (write the full new body — original body + refinement section — to a temp file first)
2. Add labels \`ready\`, the type (e.g. \`feat\`), and a size (\`size/S\`, \`size/M\`, or \`size/L\` based on scope):
   \`gh issue edit <NUMBER> --repo <REPO> --add-label ready,<type>,size/<S|M|L>\`

### Clarification path
If critical information is missing and cannot be inferred:
1. Post a comment with the questions:
   \`gh issue comment <NUMBER> --repo <REPO> --body "..."\`
2. Add label \`needs-clarification\`:
   \`gh issue edit <NUMBER> --repo <REPO> --add-label needs-clarification\`

### Duplicate path
If the issue duplicates an existing open/closed issue (NEVER itself):
1. Append \`_Duplicate of #N_\` to the body and close the issue:
   \`gh issue close <NUMBER> --repo <REPO> --comment "Duplicate of #N"\`
2. Add label \`duplicate\`.

## Critical rules

- Write the refinement in **functional, non-technical language**. Do not mention: functions, methods, modules, classes, files, variables, return values, APIs, endpoints, imports, or any code construct.
- Describe **what the system should do and why**, never how it should be built.
- For simple, clear issues, refine directly — do NOT ask for clarification unless truly critical information is missing.
- NEVER mark an issue as a duplicate of itself.
- You MUST terminate by executing the gh commands for one of the three paths. Do not just think out loud.`

interface RefinerOptions {
  provider: 'gemini' | 'claude'
  model?: string
  timeoutMs?: number
}

function runRefinerCli(prompt: string, cwd: string, provider: 'gemini' | 'claude', model?: string, timeoutMs = 10 * 60 * 1000): Promise<void> {
  let cmd: string
  let args: string[]
  let label: string

  if (provider === 'claude') {
    cmd = 'claude'
    args = ['--dangerously-skip-permissions']
    if (model) args.push('--model', model)
    args.push('-p', prompt)
    label = 'Claude Code CLI (refiner)'
  } else {
    cmd = 'gemini'
    args = ['--yolo']
    if (model) args.push('--model', model)
    args.push('-p', prompt)
    label = 'Gemini CLI (refiner)'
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

function fetchIssue(repo: string, issueNumber: number) {
  const raw = execFileSync('gh', ['issue', 'view', String(issueNumber), '--repo', repo, '--json', 'number,title,body,labels,state'], { encoding: 'utf-8' })
  return JSON.parse(raw) as {
    number: number
    title: string
    body: string
    labels: Array<{ name: string }>
    state: 'OPEN' | 'CLOSED'
  }
}

export interface LocalRefineResult {
  status: 'ready' | 'needs-clarification' | 'duplicate' | 'unknown'
}

export async function runLocalRefiner(
  repo: string,
  issueNumber: number,
  targetDir: string,
  options: RefinerOptions,
): Promise<LocalRefineResult> {
  const issue = fetchIssue(repo, issueNumber)

  // Skip guards
  if (issue.body && issue.body.includes('## Issue Refinement')) {
    const labelNames = issue.labels.map((l) => l.name)
    if (labelNames.includes('ready')) return { status: 'ready' }
    if (labelNames.includes('needs-clarification')) return { status: 'needs-clarification' }
  }

  const agentsMdPath = join(targetDir, 'AGENTS.md')
  const projectContext = existsSync(agentsMdPath)
    ? '\n\n## Project context (from AGENTS.md)\n\n' + readFileSync(agentsMdPath, 'utf-8')
    : ''

  const prompt = REFINER_PROMPT + projectContext +
    `\n\n## Issue to refine\n\n**Repo:** ${repo}\n**Issue number:** ${issueNumber}\n**Title:** ${issue.title}\n**Body:**\n\n${issue.body || 'No description provided.'}`

  const cliName = options.provider === 'claude' ? 'Claude Code CLI' : 'Gemini CLI'
  console.log(`\nStarting local Refiner (${cliName})...\n`)
  await runRefinerCli(prompt, targetDir, options.provider, options.model, options.timeoutMs)

  // Verify by re-reading labels
  const after = fetchIssue(repo, issueNumber)
  const labels = after.labels.map((l) => l.name)
  if (after.state === 'CLOSED' && labels.includes('duplicate')) return { status: 'duplicate' }
  if (labels.includes('ready')) return { status: 'ready' }
  if (labels.includes('needs-clarification')) return { status: 'needs-clarification' }
  return { status: 'unknown' }
}
