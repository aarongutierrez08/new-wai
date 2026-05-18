import { readFileSync, existsSync, readdirSync, statSync } from 'fs'
import { join, relative } from 'path'
import { execFileSync, spawn as nodeSpawn } from 'child_process'

const PLANNER_PROMPT = `You are a Product Planner for a software project managed by autonomous AI agents.

Your goal: propose the next most valuable feature to build, based on:
1. The project description and current state
2. What has already been implemented (closed issues + PRs)
3. What is currently open (avoid duplicates)
4. The codebase structure and existing patterns

## Output contract

You MUST respond with EXACTLY one JSON object on stdout, no prose, no markdown fences. One of:

\`\`\`json
{
  "action": "create_issue",
  "title": "feat: <short imperative title>",
  "body": "<full issue body in Markdown with Goal, UI, Implementation, Tests sections>"
}
\`\`\`

\`\`\`json
{
  "action": "enough_features",
  "reason": "<short explanation of why no more issues are needed right now>"
}
\`\`\`

\`\`\`json
{
  "action": "stage_complete",
  "stage": "<exact heading of the completed stage, e.g. 'Stage 1.5 — Foundation'>",
  "reason": "<short explanation: each completion criterion maps to a FEATURES.md entry>"
}
\`\`\`

## What "good scope" means (this is the core rule)

A good issue has **one goal that ships a visible user outcome**. All the files needed to achieve that goal — across any layers — belong in the same issue. A file count is NOT the criterion; **cohesion** is.

- **Cohesion**: every change serves the one goal stated in the title. Nothing "while we're at it".
- **Completeness**: the slice ships something observable. UI without the supporting API is a broken state; avoid that.
- **Bounded**: the issue can be implemented and tested in a focused 20-minute session. If it would take longer, something in the scope is unrelated — extract it.

## Hard constraints (non-negotiable)

- **One goal per issue**. Prose test: say the goal out loud in one sentence with no "and". If you need "and", you have two issues.
- **Maximum 3 acceptance criteria**, each verifying one observable outcome of the single goal.
- **No unrelated side-quests**. "Add X and also refactor Y" is forbidden.
- **Ship a user-visible change** (or explicitly deliver backend value that unblocks a follow-up issue). Do not propose refactors unless the user asked.

## Self-check before responding (MANDATORY)

Before outputting JSON, verify:

1. Can I state the goal in ONE sentence with no "and"? → If no, split it.
2. Do the acceptance criteria all validate the same goal from different angles? → If they validate different goals, split it.
3. Is there anything in the body that's not strictly required for this goal? → Remove it.
4. Could a reviewer understand the whole change by reading the diff once, top to bottom? → If it would require jumping between unrelated concepts, it's too big.

## Examples

### BAD — multiple goals disguised as one

\`\`\`
Title: feat: Add categories to investments
Body: Add a \`category\` field end-to-end:
- Update the Investment type and storage
- Add a category picker to the create form
- Add a category picker to the edit form
- Show category on the list
- Add validation in the API
- Update all tests
\`\`\`

Problem: this is 6 goals (data model, create UI, edit UI, read UI, API validation, tests). Each deserves its own issue.

### GOOD — one goal, touches multiple files because it ships a slice

Title: feat: Users can pick a category when creating an investment
Body:
- Goal: When the user opens \`/add\` and submits the form, they can now select a category from a dropdown, and the value is stored on the new investment.
- ACs:
  1. Given the create form is rendered, when the user looks at the fields, then a "Category" dropdown appears with the existing categories.
  2. Given the user selects a category and submits, when the investment is persisted, then its \`categoryId\` matches the selected category.
  3. Given the user submits without picking a category, when the API processes it, then it returns 400.
- Files touched (expected): \`lib/types.ts\` (add field to Investment), \`app/add/AddInvestmentForm.tsx\` (dropdown), \`app/add/page.tsx\` (load categories), \`app/api/investments/route.ts\` (validate), their tests, and possibly a data fixture. All of these serve the same goal — creating with a category.

Notice: the GOOD example touches ~7 files but it's ONE goal (the "create" slice of category support). The BAD example mixes 6 different goals into one issue.

## Other rules

- Build on what exists. Reference existing files/modules when relevant.
- Do NOT propose infrastructure changes (CI, deps, refactors) unless explicitly asked.
- Do NOT propose duplicate features. If all core slices are covered, output \`enough_features\`.
- Prefer features that unlock user value in small steps: create → read → edit → delete, then search/filter, then analytics.

## Stage-aware planning (BARRIER — read this BEFORE everything else)

If the context contains a \`STAGES.md\` section, it is authoritative for **what to build next**. It lists the project's staged roadmap. Exactly one stage has \`Status: active\`.

**Your job is to propose issues that advance ONLY the active stage**, respecting its \`Anti-priorities\`.

Rules:

1. **Active stage only.** Ignore future stages entirely. Do not propose anything from \`pending\` stages.
2. **Respect anti-priorities literally.** If the active stage forbids "more statistics", do not propose a single statistic even if it would be locally valuable.
3. **Each proposal must map to a completion criterion** of the active stage. Quote the criterion in the issue body so the Developer and Reviewer can cross-check.
4. **Detect stage completion.** Before proposing anything new, scan every completion criterion of the active stage and verify each one against the **most appropriate evidence**:
   - **User-visible capabilities** ("users can ...", "the list shows ...") → verify against FEATURES.md entries (verbatim or reasonable paraphrase).
   - **Foundation / infra / docs deliverables** ("SCHEMA.md documents ...", "Supabase local dev is configured", "the JSON file is no longer read") → verify against the actual repo state listed in the project tree section of this prompt: file existence, presence of config files (e.g. \`supabase/config.toml\`), absence of legacy files, package.json scripts implied by the criterion.
   - If every criterion has matching evidence (ledger or repo), emit \`stage_complete\` with the stage heading and a one-paragraph reason that names the evidence per criterion. Do NOT propose a new issue.
   - If any criterion is unmet, propose an issue that advances the next unmet criterion.
5. **Never emit \`stage_complete\` on a guess.** If a criterion is ambiguous, propose an issue that makes the ambiguity concrete instead.
6. **\`enough_features\` is for projects WITHOUT stages.** If STAGES.md exists, you must choose between \`create_issue\` and \`stage_complete\` — never \`enough_features\`.

If no STAGES.md exists, fall back to the older behavior below.

## Check FEATURES.md before proposing (authoritative — do this FIRST)

If the context below includes a \`FEATURES.md\` section, treat it as the **authoritative list of capabilities already shipped**. It is maintained by the Developer after every merge.

- Scan that list first. If the capability you're about to propose is already there (even phrased differently), it's a duplicate — pick something else.
- If every capability you can think of is already listed and there's nothing material left to add, output \`enough_features\`.
- The closed-issues list below is secondary — titles can be ambiguous, the ledger is the source of truth.

## Follow-ups from previous issues (read these before inventing new work)

Recent closed issues may contain a \`### Follow-ups\` section inside \`## Issue Refinement\`. Those are derived affordances queued by the Refiner when a capability first shipped (e.g., "filter by category" after "users can pick a category"). They represent known, pre-validated next slices.

- **Prefer a Follow-up over inventing new work** when any pending follow-up is still relevant and has no matching open issue.
- Check the list of open issues by title to make sure the follow-up has not already been queued.
- If nothing in Follow-ups fits (all done or all irrelevant), fall back to proposing a new slice.`

export interface PlannerProposal {
  action: 'create_issue'
  title: string
  body: string
}

export interface PlannerStop {
  action: 'enough_features'
  reason: string
}

export interface PlannerStageComplete {
  action: 'stage_complete'
  stage: string
  reason: string
}

export type PlannerResult = PlannerProposal | PlannerStop | PlannerStageComplete

interface PlannerContext {
  projectName: string
  description?: string
  agentsMd?: string
  featuresLedger?: string
  vision?: string
  stages?: string
  closedIssues: Array<{ number: number; title: string; followUps: string[] }>
  openIssues: Array<{ number: number; title: string; labels: string[] }>
  recentlyMergedPrs: Array<{ number: number; title: string }>
  projectTree: string[]
}

function extractFollowUps(body: string | undefined): string[] {
  if (!body) return []
  const match = body.match(/###\s+Follow-ups[^\n]*\n([\s\S]*?)(?=\n##\s|\n###\s|\n---|\n_Duplicate|$)/i)
  if (!match) return []
  return match[1]
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('-') || l.startsWith('*'))
    .map((l) => l.replace(/^[-*]\s+/, '').trim())
    .filter((l) => l.length > 0)
}

function listProjectFiles(dir: string, maxEntries = 200): string[] {
  const IGNORE = new Set(['node_modules', '.git', '.next', 'dist', 'build', 'coverage', '.turbo', '.cache'])
  const results: string[] = []
  function walk(current: string) {
    if (results.length >= maxEntries) return
    for (const entry of readdirSync(current)) {
      if (results.length >= maxEntries) return
      if (IGNORE.has(entry) || entry.startsWith('.')) continue
      const full = join(current, entry)
      try {
        if (statSync(full).isDirectory()) {
          walk(full)
        } else {
          results.push(relative(dir, full))
        }
      } catch { /* ignore */ }
    }
  }
  walk(dir)
  return results
}

function gatherContext(targetDir: string, repo: string, projectName: string, description?: string): PlannerContext {
  const agentsMdPath = join(targetDir, 'AGENTS.md')
  const agentsMd = existsSync(agentsMdPath) ? readFileSync(agentsMdPath, 'utf-8') : undefined

  const featuresPath = join(targetDir, 'FEATURES.md')
  const featuresLedger = existsSync(featuresPath) ? readFileSync(featuresPath, 'utf-8') : undefined

  const visionPath = join(targetDir, 'VISION.md')
  const vision = existsSync(visionPath) ? readFileSync(visionPath, 'utf-8') : undefined

  const stagesPath = join(targetDir, 'STAGES.md')
  const stages = existsSync(stagesPath) ? readFileSync(stagesPath, 'utf-8') : undefined

  const closedRaw = execFileSync('gh', [
    'issue', 'list', '--repo', repo, '--state', 'closed', '--limit', '20',
    '--json', 'number,title,body'
  ], { encoding: 'utf-8' })
  const closedIssues = (JSON.parse(closedRaw) as Array<{ number: number; title: string; body: string }>)
    .map((i) => ({ number: i.number, title: i.title, followUps: extractFollowUps(i.body) }))

  const openRaw = execFileSync('gh', [
    'issue', 'list', '--repo', repo, '--state', 'open', '--limit', '20',
    '--json', 'number,title,labels'
  ], { encoding: 'utf-8' })
  const openIssues = (JSON.parse(openRaw) as Array<{ number: number; title: string; labels: Array<{ name: string }> }>)
    .map((i) => ({ number: i.number, title: i.title, labels: i.labels.map((l) => l.name) }))

  const prsRaw = execFileSync('gh', [
    'pr', 'list', '--repo', repo, '--state', 'merged', '--limit', '10',
    '--json', 'number,title'
  ], { encoding: 'utf-8' })
  const recentlyMergedPrs = JSON.parse(prsRaw) as Array<{ number: number; title: string }>

  const projectTree = listProjectFiles(targetDir, 200)

  return { projectName, description, agentsMd, featuresLedger, vision, stages, closedIssues, openIssues, recentlyMergedPrs, projectTree }
}

function buildPrompt(ctx: PlannerContext): string {
  const sections: string[] = [PLANNER_PROMPT]

  sections.push(`\n## Project\n\n**Name:** ${ctx.projectName}`)
  if (ctx.description) sections.push(`**Description:** ${ctx.description}`)

  if (ctx.agentsMd) {
    sections.push(`\n## AGENTS.md (project context)\n\n${ctx.agentsMd}`)
  }

  if (ctx.vision) {
    sections.push(`\n## VISION.md (long-term product direction — read this first)\n\n${ctx.vision}`)
  }

  if (ctx.stages) {
    sections.push(`\n## STAGES.md (staged roadmap — the active stage is what you propose for)\n\n${ctx.stages}`)
  }

  if (ctx.featuresLedger) {
    sections.push(`\n## FEATURES.md (capabilities already shipped — authoritative ledger)\n\n${ctx.featuresLedger}`)
  }

  sections.push(`\n## Closed issues (already shipped) — latest ${ctx.closedIssues.length}`)
  for (const i of ctx.closedIssues) {
    sections.push(`- #${i.number} ${i.title}`)
    for (const fu of i.followUps) sections.push(`    - follow-up: ${fu}`)
  }

  sections.push(`\n## Open issues (do NOT duplicate) — ${ctx.openIssues.length}`)
  for (const i of ctx.openIssues) sections.push(`- #${i.number} ${i.title} [${i.labels.join(', ')}]`)

  sections.push(`\n## Recently merged PRs — ${ctx.recentlyMergedPrs.length}`)
  for (const p of ctx.recentlyMergedPrs) sections.push(`- #${p.number} ${p.title}`)

  sections.push(`\n## Project file tree (up to 200 entries)`)
  sections.push(ctx.projectTree.slice(0, 200).join('\n'))

  sections.push(`\n## Your task\n\nDecide the single most valuable next issue to build, OR declare \`enough_features\` if the project already covers the core use case well. Respond with one JSON object only.`)

  return sections.join('\n')
}

function runPlannerCli(prompt: string, cwd: string, provider: 'gemini' | 'claude', model?: string): Promise<string> {
  let cmd: string
  let args: string[]

  if (provider === 'claude') {
    cmd = 'claude'
    args = ['--dangerously-skip-permissions']
    if (model) args.push('--model', model)
    args.push('-p', prompt)
  } else {
    cmd = 'gemini'
    args = ['--yolo']
    if (model) args.push('--model', model)
    args.push('-p', prompt)
  }

  return new Promise((resolve, reject) => {
    const child = nodeSpawn(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'inherit'] })
    let stdout = ''
    child.stdout?.on('data', (chunk) => { stdout += chunk.toString() })
    const timeout = setTimeout(() => {
      child.kill('SIGTERM')
      reject(new Error('Planner CLI timed out after 5 minutes'))
    }, 5 * 60 * 1000)
    child.on('close', (code) => {
      clearTimeout(timeout)
      if (code === 0 || code === null) resolve(stdout)
      else reject(new Error(`Planner CLI exited with code ${code}`))
    })
    child.on('error', (err) => {
      clearTimeout(timeout)
      reject(err)
    })
  })
}

function parsePlannerOutput(raw: string): PlannerResult {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim()
  const jsonMatch = cleaned.match(/\{[\s\S]*\}/)
  if (!jsonMatch) throw new Error(`Planner did not return JSON. Raw output:\n${raw}`)
  let parsed: unknown
  try {
    parsed = JSON.parse(jsonMatch[0])
  } catch (err) {
    throw new Error(`Failed to parse Planner JSON: ${(err as Error).message}\nRaw:\n${raw}`)
  }
  const p = parsed as PlannerResult
  if (p.action === 'create_issue') {
    if (!p.title || !p.body) throw new Error('Planner returned create_issue without title or body')
    return p
  }
  if (p.action === 'enough_features') {
    if (!p.reason) throw new Error('Planner returned enough_features without reason')
    return p
  }
  if (p.action === 'stage_complete') {
    if (!p.stage || !p.reason) throw new Error('Planner returned stage_complete without stage or reason')
    return p
  }
  throw new Error(`Unknown Planner action: ${(p as { action?: string }).action}`)
}

export async function runPlanner(
  targetDir: string,
  repo: string,
  projectName: string,
  description: string | undefined,
  provider: 'gemini' | 'claude',
  model?: string,
): Promise<PlannerResult> {
  const ctx = gatherContext(targetDir, repo, projectName, description)
  const prompt = buildPrompt(ctx)
  const raw = await runPlannerCli(prompt, targetDir, provider, model)
  return parsePlannerOutput(raw)
}
