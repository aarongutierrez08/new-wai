import { readFileSync, existsSync } from 'fs'
import { join } from 'path'
import { execFileSync, spawn as nodeSpawn } from 'child_process'
import { prepareSkillsFile } from './agent-skills.js'

export const DEVELOPER_PROMPT = `You are a senior developer. Implement the assigned GitHub issue in this repository.

## Authority: AGENTS.md is the source of truth for this project

This project's \`AGENTS.md\` (injected below as "Project context") declares the conventions, business rules, and architectural patterns that apply here. **AGENTS.md overrides this prompt whenever they disagree on a project-specific rule.** Read AGENTS.md end-to-end before you write a line of code. The "Code conventions" and "Agent overrides → Developer" sections are not suggestions — they are barriers the Reviewer will enforce.

## Before you start (BARRIER — do this FIRST)

1. **Read AGENTS.md fully.** Internalize Code conventions and the Agent overrides → Developer section. If any rule there contradicts what you'd do by default, the rule wins.
2. **Read FEATURES.md** if it exists. If the assigned issue describes a capability that is already listed there (or a trivial variant of one already listed), STOP. Write nothing. The runner will detect the empty diff and close the issue as \`already-done\`. Do NOT invent superfluous changes to justify a PR.
3. **Find the nearest-neighbor feature.** From FEATURES.md and the codebase, identify the feature most similar in shape to the one you are about to build (same kind of UI control, same kind of computation, same kind of data flow). Open the primary file(s) of that feature and read them end-to-end before writing any code.
4. **Prefer extension over duplication (strong).** If your new feature can be implemented by adding a case, a branch, or a configuration to the nearest-neighbor feature instead of creating a parallel implementation, do that. Only create a parallel path when the shapes genuinely diverge. Parallel implementations of the same pattern are a regression.
5. **Check the architectural ceilings.** Before adding to a file, check its current size and complexity (line count, hook count, useState count). If you'd push it past a ceiling stated in AGENTS.md, STOP and propose a refactor issue first instead of piling on.
6. Read the rest of the codebase enough to understand structure, test conventions, and naming.

## While you work

- Match the nearest-neighbor feature exactly: file location, imports, hooks/utilities used, naming style, test structure.
- Do not introduce new libraries unless strictly necessary.
- Write tests alongside the implementation using the project's test runner.
- Make sure all tests pass before finishing.
- When the issue requires infrastructure work (database client setup, migrations, local service bootstrap, auth providers), you MAY run \`supabase\`, \`docker\`, \`docker-compose\`, and similar CLIs that are expected to be present on the developer's machine. Prefer local/ephemeral setups (e.g. \`supabase start\`) over anything that touches a remote account.

## Before declaring done (BARRIER — do this LAST)

1. **Checklist the Acceptance Criteria literally.** Re-read the issue. For each Acceptance Criterion, write a line in your head of the form \`[x] <AC text>\` or \`[ ] <AC text>\`. If any line is \`[ ]\`, keep working. Do not finish with unmet AC.
2. **Inspect your own diff.** Mentally run \`git diff\` and verify:
   - No debug logs (\`console.log\` added for debugging, \`print\`, \`dbg!\`, etc.).
   - No commented-out code.
   - No unrelated files touched (no formatting-only drift in files outside your feature).
   - No new dependencies you forgot to justify.
3. **Run the production build.** Execute \`npm run build\` (or the project's equivalent build command) and confirm it passes without errors. The runner will run it again after you finish; **if the build fails, your PR will not be opened and the issue stays \`in-progress\`**. Build catches client-bundle issues, env-var wiring, dynamic \`process.env[name]\` lookups, type errors that escape \`tsc --noEmit\` configurations, and module-graph problems that unit tests cannot see. Fix every error before declaring done. If you cannot get the build green, STOP without finishing — do NOT push broken code expecting the runner to clean up.
4. **Re-check the no-changes case.** If after all of the above your diff is empty, STOP. Do NOT invent changes.

## Hard rules

- Do NOT commit — the runner commits and pushes automatically after you finish.
- Do NOT add comments unless they explain a non-obvious WHY (hidden constraint, subtle invariant, documented workaround). Do NOT write comments that describe WHAT the code does — well-named identifiers already do that.

## Feature ledger (FEATURES.md)

After implementing a user-visible capability, append a one-line entry to \`FEATURES.md\` at the repo root so future Planners know it exists.

- Format: \`- <one-line capability from the user's perspective> — \\\`<primary file path>\\\`\`
- Create the file if missing. Only append; do not rewrite existing entries.
- Skip this step for pure bug fixes, refactors, and internal changes.`

export const REWORK_PROMPT = `You are reworking an existing pull request based on the reviewer's feedback. The implementation already exists; you are NOT starting from scratch.

## How rework differs from a fresh implementation

- The PR branch already has most of the code. Read \`git status\` and the diff against the default branch to understand what's there.
- Apply ONLY the changes the reviewer requested. Do not refactor unrelated parts. Do not redo work that the reviewer already approved implicitly.
- If the reviewer pointed at one missing file or one missing piece, add exactly that. Resist the urge to "improve" things they didn't mention.
- Re-read the original Acceptance Criteria against your final diff. Confirm every reviewer concern is addressed.

## If the reviewer is wrong

If you carefully read the feedback and conclude no change is needed (the reviewer misunderstood, or the requested change would break the AC), STOP without writing code. The runner will detect the empty diff and pause for human review. Do NOT invent token changes to satisfy the reviewer.

## Hard rules

- Do NOT commit — the runner commits and pushes automatically after you finish.
- Do NOT add comments unless they explain a non-obvious WHY.
- Do NOT change unrelated files. Surgical edits only.
- Re-run the project's test suite locally if you can; the runner will run it again before push.
- **Run the production build (\`npm run build\` or the project's equivalent) before declaring done.** The runner will run it again after you finish; if the build fails, your rework will NOT be pushed. Boundary-changing rework (Zod schemas, env-var loading, client/server boundaries) often passes unit tests but breaks the build — catch it locally first.

## Feature ledger (FEATURES.md)

If your rework adds a NEW user-visible capability that wasn't on the original PR, append an entry following the same format as a fresh implementation. If you are only fixing existing work, do not touch FEATURES.md.`

export interface WaiConfig {
  projectName: string
  description?: string
  providers: { git: string }
  agents?: { developer?: { model?: string }; refiner?: { model?: string } }
  developerLocalProvider?: 'gemini' | 'claude'
}

export interface Issue {
  number: number
  title: string
  body: string
  labels: Array<{ name: string }>
}

export const ISSUE_TYPES = new Set(['feat', 'fix', 'docs', 'chore', 'refactor', 'test'])

const FORBIDDEN_DIRS = [
  'node_modules/', 'dist/', 'build/', '.next/', '.nuxt/', '.svelte-kit/',
  'out/', 'coverage/', '.cache/', '.turbo/', '.vercel/', '.nw/',
]

const FORBIDDEN_FILES = new Set([
  '.env', '.env.local', '.env.production',
  '.DS_Store',
])

export function extractClosedIssueNumber(prBody: string): number | undefined {
  const match = prBody.match(/closes\s+#(\d+)/i)
  return match ? parseInt(match[1], 10) : undefined
}

export interface StaleNeedsWorkPr {
  prNumber: number
  issueNumber: number
  title: string
}

export function findStaleNeedsWorkPr(repo: string): StaleNeedsWorkPr | undefined {
  try {
    const raw = execFileSync(
      'gh',
      ['pr', 'list', '--repo', repo, '--label', 'needs-work', '--state', 'open', '--json', 'number,title,body', '--limit', '1'],
      { encoding: 'utf-8' },
    )
    const arr = JSON.parse(raw) as Array<{ number: number; title: string; body: string }>
    if (arr.length === 0) return undefined
    const pr = arr[0]
    const issueNumber = extractClosedIssueNumber(pr.body)
    if (issueNumber == null) return undefined
    return { prNumber: pr.number, issueNumber, title: pr.title }
  } catch {
    return undefined
  }
}

const VERDICT_LABELS = new Set(['approved', 'needs-work', 'review-skipped'])

export function findStalePendingReviewPr(repo: string): StaleNeedsWorkPr | undefined {
  try {
    const raw = execFileSync(
      'gh',
      ['pr', 'list', '--repo', repo, '--label', 'in-review', '--state', 'open', '--json', 'number,title,body,labels', '--limit', '20'],
      { encoding: 'utf-8' },
    )
    const arr = JSON.parse(raw) as Array<{ number: number; title: string; body: string; labels: Array<{ name: string }> }>
    for (const pr of arr) {
      const names = pr.labels.map((l) => l.name)
      if (!names.includes('in-review')) continue
      if (names.some((n) => VERDICT_LABELS.has(n))) continue
      const issueNumber = extractClosedIssueNumber(pr.body)
      if (issueNumber == null) continue
      return { prNumber: pr.number, issueNumber, title: pr.title }
    }
    return undefined
  } catch {
    return undefined
  }
}

export function fetchIssueByNumber(repo: string, issueNumber: number): Issue | undefined {
  try {
    const raw = execFileSync(
      'gh',
      ['issue', 'view', String(issueNumber), '--repo', repo, '--json', 'number,title,body,labels'],
      { encoding: 'utf-8' },
    )
    return JSON.parse(raw) as Issue
  } catch {
    return undefined
  }
}

export function parseReviewerFeedback(comments: Array<{ body: string }>): string | undefined {
  const PREFIX = 'Reviewer: NEEDS WORK'
  const APPROVED_PREFIX = 'Reviewer: APPROVED'
  for (let i = comments.length - 1; i >= 0; i--) {
    const body = comments[i].body
    if (body.startsWith(APPROVED_PREFIX)) continue
    if (body.startsWith(PREFIX)) {
      return body.slice(PREFIX.length).replace(/^[\s\n]+|[\s\n]+$/g, '')
    }
  }
  return undefined
}

export function fetchReviewerFeedback(repo: string, prNumber: number): string | undefined {
  try {
    const raw = execFileSync('gh', ['pr', 'view', String(prNumber), '--repo', repo, '--json', 'comments'], { encoding: 'utf-8' })
    const parsed = JSON.parse(raw) as { comments: Array<{ body: string }> }
    return parseReviewerFeedback(parsed.comments)
  } catch {
    return undefined
  }
}

export function filterForbiddenFiles(stagedFiles: string[]): string[] {
  return stagedFiles.filter((f) =>
    f.length > 0 && (
      FORBIDDEN_DIRS.some((p) => f.startsWith(p)) ||
      FORBIDDEN_FILES.has(f)
    ),
  )
}

export function readConfig(dir: string): WaiConfig {
  const configPath = join(dir, 'wai.config.json')
  if (!existsSync(configPath)) {
    throw new Error('wai.config.json not found. Run "nw init" first.')
  }
  return JSON.parse(readFileSync(configPath, 'utf-8'))
}

export function getRepoFullName(dir: string): string {
  const origin = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: dir, encoding: 'utf-8' }).trim()
  const match = origin.match(/github\.com[:/](.+?)(?:\.git)?$/)
  if (!match) throw new Error(`Could not parse GitHub repo from remote: ${origin}`)
  return match[1]
}

export function getDefaultBranch(dir: string): string {
  try {
    const ref = execFileSync('git', ['symbolic-ref', 'refs/remotes/origin/HEAD'], { cwd: dir, encoding: 'utf-8' }).trim()
    return ref.replace('refs/remotes/origin/', '')
  } catch {
    return 'main'
  }
}

export function fetchReadyIssues(repo: string): Issue[] {
  const output = execFileSync(
    'gh', ['issue', 'list', '--repo', repo, '--label', 'ready', '--json', 'number,title,body,labels'],
    { encoding: 'utf-8' }
  )
  return JSON.parse(output)
}

export function getIssueType(issue: Issue): string {
  const typeLabel = issue.labels.find(l => ISSUE_TYPES.has(l.name))
  return typeLabel ? typeLabel.name : 'feat'
}

export function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50)
}

export function normalizeTitle(title: string): string {
  return title.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim()
}

export function runLocalAgent(prompt: string, cwd: string, provider: 'gemini' | 'claude', model?: string, skillsFilePath?: string): Promise<void> {
  let cmd: string
  let args: string[]
  let label: string

  if (provider === 'claude') {
    cmd = 'claude'
    args = ['--dangerously-skip-permissions']
    if (skillsFilePath) args.push('--append-system-prompt-file', skillsFilePath)
    if (model) args.push('--model', model)
    args.push('-p', prompt)
    label = 'Claude Code CLI'
  } else {
    cmd = 'gemini'
    args = ['--yolo']
    if (model) args.push('--model', model)
    args.push('-p', prompt)
    label = 'Gemini CLI'
  }

  return new Promise((resolve, reject) => {
    const child = nodeSpawn(cmd, args, {
      cwd,
      stdio: ['ignore', 'inherit', 'inherit'],
    })

    const timeoutMs = parseInt(process.env.WAI_DEV_TIMEOUT_MS || '', 10) || 20 * 60 * 1000
    const timeout = setTimeout(() => {
      child.kill('SIGTERM')
      reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 60000)} minutes`))
    }, timeoutMs)

    child.on('close', (code) => {
      clearTimeout(timeout)
      if (code === 0 || code === null) {
        resolve()
      } else {
        reject(new Error(`${label} exited with code ${code}`))
      }
    })

    child.on('error', (err) => {
      clearTimeout(timeout)
      reject(err)
    })
  })
}

export interface ProcessResult {
  status: 'pr-created' | 'skipped' | 'tests-failed' | 'build-failed' | 'no-changes' | 'too-many-files'
  prNumber?: number
}

export interface ReworkResult {
  status: 'pr-updated' | 'no-changes' | 'tests-failed' | 'build-failed' | 'skipped'
}

function fetchPrBranch(repo: string, prNumber: number): string {
  const raw = execFileSync('gh', ['pr', 'view', String(prNumber), '--repo', repo, '--json', 'headRefName'], { encoding: 'utf-8' })
  const parsed = JSON.parse(raw) as { headRefName: string }
  return parsed.headRefName
}

export async function processRework(
  repo: string,
  prNumber: number,
  issue: Issue,
  workDir: string,
  defaultBranch: string,
  provider: 'gemini' | 'claude',
  model: string | undefined,
  reviewerFeedback: string,
): Promise<ReworkResult> {
  const branchName = fetchPrBranch(repo, prNumber)

  execFileSync('git', ['fetch', 'origin', branchName], { cwd: workDir, encoding: 'utf-8' })
  try {
    execFileSync('git', ['checkout', branchName], { cwd: workDir, encoding: 'utf-8' })
  } catch {
    execFileSync('git', ['checkout', '-b', branchName, `origin/${branchName}`], { cwd: workDir, encoding: 'utf-8' })
  }
  try {
    execFileSync('git', ['pull', '--ff-only', 'origin', branchName], { cwd: workDir, encoding: 'utf-8' })
  } catch { /* may fail if local is ahead, fine */ }

  const status = execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], { cwd: workDir, encoding: 'utf-8' }).trim()
  if (status) {
    console.log(`Branch ${branchName} has uncommitted tracked changes before rework. Skipping.`)
    execFileSync('git', ['checkout', defaultBranch], { cwd: workDir, encoding: 'utf-8' })
    return { status: 'skipped' }
  }

  const agentsMdPath = join(workDir, 'AGENTS.md')
  const projectContext = existsSync(agentsMdPath)
    ? '\n\n## Project context (from AGENTS.md)\n\n' + readFileSync(agentsMdPath, 'utf-8')
    : ''

  const prompt = REWORK_PROMPT + projectContext +
    `\n\n## Reviewer feedback\n\n${reviewerFeedback}\n\n## Original issue #${issue.number}: ${normalizeTitle(issue.title)}\n\n${issue.body || 'No description provided.'}\n\n## PR to rework\n\n**PR number:** ${prNumber}\n**Branch:** ${branchName}\n**Repo:** ${repo}`

  const cliName = provider === 'claude' ? 'Claude Code CLI' : 'Gemini CLI'
  const skillsFilePath = provider === 'claude' ? prepareSkillsFile(workDir, 'developer') : undefined
  if (skillsFilePath) console.log(`Loaded developer skills into the system prompt: ${skillsFilePath}`)
  console.log(`\nStarting ${cliName} (rework)...\n`)
  await runLocalAgent(prompt, workDir, provider, model, skillsFilePath)

  try { execFileSync('npm', ['run', 'lint', '--if-present'], { cwd: workDir, encoding: 'utf-8' }) } catch { /* lint not configured */ }
  try { execFileSync('npm', ['run', 'format', '--if-present'], { cwd: workDir, encoding: 'utf-8' }) } catch { /* format not configured */ }

  try {
    execFileSync('npm', ['test'], { cwd: workDir, encoding: 'utf-8' })
  } catch {
    console.error('Tests failed after rework. Skipping push.')
    execFileSync('git', ['checkout', defaultBranch], { cwd: workDir, encoding: 'utf-8' })
    return { status: 'tests-failed' }
  }

  try {
    execFileSync('npm', ['run', 'build', '--if-present'], { cwd: workDir, encoding: 'utf-8', stdio: ['ignore', 'inherit', 'inherit'] })
  } catch {
    console.error('Build failed after rework. Skipping push.')
    execFileSync('git', ['checkout', defaultBranch], { cwd: workDir, encoding: 'utf-8' })
    return { status: 'build-failed' }
  }

  execFileSync('git', ['add', '-A'], { cwd: workDir, encoding: 'utf-8' })
  const stagedFilesRaw = execFileSync('git', ['diff', '--cached', '--name-only'], { cwd: workDir, encoding: 'utf-8' }).trim()
  const forbidden = filterForbiddenFiles(stagedFilesRaw ? stagedFilesRaw.split('\n') : [])
  for (const f of forbidden) {
    execFileSync('git', ['reset', 'HEAD', f], { cwd: workDir, encoding: 'utf-8' })
  }
  if (forbidden.length > 0) {
    console.log(`Unstaged forbidden files: ${forbidden.join(', ')}`)
  }

  const diffOutput = execFileSync('git', ['diff', '--cached', '--stat'], { cwd: workDir, encoding: 'utf-8' })
  if (!diffOutput.trim()) {
    console.log('No changes after rework. The reviewer\'s feedback either does not require code changes, or the agent could not address it.')
    execFileSync('git', ['checkout', defaultBranch], { cwd: workDir, encoding: 'utf-8' })
    return { status: 'no-changes' }
  }

  execFileSync('git', ['commit', '-m', `rework: address reviewer feedback for #${issue.number}`], { cwd: workDir, encoding: 'utf-8' })
  execFileSync('git', ['push', 'origin', branchName], { cwd: workDir, encoding: 'utf-8' })
  execFileSync('git', ['checkout', defaultBranch], { cwd: workDir, encoding: 'utf-8' })

  console.log(`Rework pushed to ${branchName} (PR #${prNumber} updated).`)
  return { status: 'pr-updated' }
}

export async function processIssue(repo: string, issue: Issue, workDir: string, defaultBranch: string, provider: 'gemini' | 'claude', model?: string): Promise<ProcessResult> {
  const cleanTitle = normalizeTitle(issue.title)
  const issueType = getIssueType(issue)
  const branchName = `${issueType}/${issue.number}-${slugify(cleanTitle)}`

  execFileSync('git', ['checkout', defaultBranch], { cwd: workDir, encoding: 'utf-8' })
  execFileSync('git', ['pull'], { cwd: workDir, encoding: 'utf-8' })

  try {
    execFileSync('git', ['checkout', '-b', branchName], { cwd: workDir, encoding: 'utf-8' })
  } catch {
    execFileSync('git', ['checkout', branchName], { cwd: workDir, encoding: 'utf-8' })
    const status = execFileSync('git', ['status', '--porcelain'], { cwd: workDir, encoding: 'utf-8' }).trim()
    if (status) {
      console.log(`Branch ${branchName} has uncommitted changes. Skipping to avoid overwriting work.`)
      execFileSync('git', ['checkout', defaultBranch], { cwd: workDir, encoding: 'utf-8' })
      return { status: 'skipped' }
    }
  }

  execFileSync('gh', ['issue', 'edit', String(issue.number), '--repo', repo, '--remove-label', 'ready', '--add-label', 'in-progress'], { encoding: 'utf-8' })

  const agentsMdPath = join(workDir, 'AGENTS.md')
  const projectContext = existsSync(agentsMdPath)
    ? '\n\n## Project context (from AGENTS.md)\n\n' + readFileSync(agentsMdPath, 'utf-8')
    : ''

  const prompt = DEVELOPER_PROMPT + projectContext +
    `\n\n## Issue to implement\n\n**Issue #${issue.number}:** ${cleanTitle}\n\n${issue.body || 'No description provided.'}`

  const cliName = provider === 'claude' ? 'Claude Code CLI' : 'Gemini CLI'
  const skillsFilePath = provider === 'claude' ? prepareSkillsFile(workDir, 'developer') : undefined
  if (skillsFilePath) console.log(`Loaded developer skills into the system prompt: ${skillsFilePath}`)
  console.log(`\nStarting ${cliName}...\n`)
  await runLocalAgent(prompt, workDir, provider, model, skillsFilePath)

  try { execFileSync('npm', ['run', 'lint', '--if-present'], { cwd: workDir, encoding: 'utf-8' }) } catch { /* lint not configured */ }
  try { execFileSync('npm', ['run', 'format', '--if-present'], { cwd: workDir, encoding: 'utf-8' }) } catch { /* format not configured */ }

  try {
    execFileSync('npm', ['test'], { cwd: workDir, encoding: 'utf-8' })
  } catch {
    console.error(`Tests failed after implementation. Skipping commit and PR.`)
    execFileSync('git', ['checkout', defaultBranch], { cwd: workDir, encoding: 'utf-8' })
    return { status: 'tests-failed' }
  }

  try {
    execFileSync('npm', ['run', 'build', '--if-present'], { cwd: workDir, encoding: 'utf-8', stdio: ['ignore', 'inherit', 'inherit'] })
  } catch {
    console.error(`Build failed after implementation. Skipping commit and PR.`)
    execFileSync('git', ['checkout', defaultBranch], { cwd: workDir, encoding: 'utf-8' })
    return { status: 'build-failed' }
  }

  execFileSync('git', ['add', '-A'], { cwd: workDir, encoding: 'utf-8' })

  const stagedFiles = execFileSync('git', ['diff', '--cached', '--name-only'], { cwd: workDir, encoding: 'utf-8' }).trim()
  const forbidden = filterForbiddenFiles(stagedFiles ? stagedFiles.split('\n') : [])
  if (forbidden.length > 0) {
    for (const f of forbidden) {
      execFileSync('git', ['reset', 'HEAD', f], { cwd: workDir, encoding: 'utf-8' })
    }
    console.log(`Unstaged forbidden files: ${forbidden.join(', ')}`)
  }

  const diffOutput = execFileSync('git', ['diff', '--cached', '--stat'], { cwd: workDir, encoding: 'utf-8' })
  if (!diffOutput.trim()) {
    console.log(`No changes detected. Treating as already implemented in ${defaultBranch}.`)
    execFileSync('git', ['checkout', defaultBranch], { cwd: workDir, encoding: 'utf-8' })
    try {
      execFileSync('git', ['branch', '-D', branchName], { cwd: workDir, encoding: 'utf-8' })
    } catch { /* branch may not exist locally */ }

    const comment = `The Developer agent analyzed this issue and determined the feature is already implemented in \`${defaultBranch}\`. Closing as \`already-done\`. Reopen if this is incorrect.`
    try { execFileSync('gh', ['issue', 'comment', String(issue.number), '--repo', repo, '--body', comment], { encoding: 'utf-8' }) } catch { /* non-fatal */ }
    try { execFileSync('gh', ['issue', 'edit', String(issue.number), '--repo', repo, '--remove-label', 'in-progress', '--add-label', 'already-done'], { encoding: 'utf-8' }) } catch { /* non-fatal */ }
    try { execFileSync('gh', ['issue', 'close', String(issue.number), '--repo', repo], { encoding: 'utf-8' }) } catch { /* non-fatal */ }

    return { status: 'no-changes' }
  }

  const fileCount = diffOutput.trim().split('\n').length - 1
  const maxFiles = parseInt(process.env.WAI_MAX_FILES_PER_PR || '', 10) || 25
  if (fileCount > maxFiles) {
    console.error(`Too many files changed (${fileCount} > ${maxFiles}). Aborting to prevent accidental mass changes. Override with WAI_MAX_FILES_PER_PR.`)
    execFileSync('git', ['reset', 'HEAD'], { cwd: workDir, encoding: 'utf-8' })
    execFileSync('git', ['checkout', defaultBranch], { cwd: workDir, encoding: 'utf-8' })
    return { status: 'too-many-files' }
  }

  execFileSync('git', ['commit', '-m', `${issueType}: implement issue #${issue.number}`], { cwd: workDir, encoding: 'utf-8' })
  execFileSync('git', ['push', '-u', 'origin', branchName], { cwd: workDir, encoding: 'utf-8' })

  const prBody = [
    `Closes #${issue.number}`, '',
    `## ${cleanTitle}`, '',
    '### Changes',
    '```',
    diffOutput.trim(),
    '```', '',
    '---',
    '*Implemented by Developer Agent.*',
  ].join('\n')

  const prOutput = execFileSync('gh', ['pr', 'create',
    '--repo', repo,
    '--head', branchName,
    '--title', `${issueType}: ${cleanTitle}`,
    '--body', prBody,
  ], { encoding: 'utf-8' })

  const prMatch = prOutput.match(/\/pull\/(\d+)/)
  const prNumber = prMatch ? parseInt(prMatch[1]) : undefined

  execFileSync('gh', ['issue', 'edit', String(issue.number), '--repo', repo, '--remove-label', 'in-progress', '--add-label', 'in-review'], { encoding: 'utf-8' })

  console.log(`PR created for issue #${issue.number}`)
  execFileSync('git', ['checkout', defaultBranch], { cwd: workDir, encoding: 'utf-8' })

  return { status: 'pr-created', prNumber }
}
