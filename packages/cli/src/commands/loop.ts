import { confirm } from '@inquirer/prompts'
import { execFileSync } from 'child_process'
import {
  readConfig,
  getRepoFullName,
  getDefaultBranch,
  fetchReadyIssues,
  processIssue,
  processRework,
  fetchReviewerFeedback,
  findStaleNeedsWorkPr,
  findStalePendingReviewPr,
  fetchIssueByNumber,
  type Issue,
} from './developer-shared.js'
import { autoMerge } from './auto-merge.js'
import { runPlanner } from './planner.js'
import { runLocalRefiner } from './refiner-local.js'
import { writeRun, type RunLogEntry, type RunPhase, type PhaseName } from '@new-wai/core/runs/index.js'
import { timedPhase } from './loop-recording.js'
import { runLocalReviewer } from './reviewer-local.js'

export interface LoopOptions {
  max?: number
  autoApprove?: boolean
  plannerProvider?: 'gemini' | 'claude'
  plannerModel?: string
  refinerProvider?: 'gemini' | 'claude'
  refinerModel?: string
  maxRework?: number
}

function createIssue(repo: string, title: string, body: string): number {
  const output = execFileSync('gh', ['issue', 'create', '--repo', repo, '--title', title, '--body', body], { encoding: 'utf-8' })
  const match = output.match(/\/issues\/(\d+)/)
  if (!match) throw new Error(`Could not parse issue number from gh output:\n${output}`)
  return parseInt(match[1])
}

function divider(title: string): void {
  console.log('\n' + '═'.repeat(60))
  console.log(`  ${title}`)
  console.log('═'.repeat(60) + '\n')
}

interface ReworkCycleArgs {
  repo: string
  prNumber: number
  issue: Issue
  targetDir: string
  defaultBranch: string
  devProvider: 'gemini' | 'claude'
  devModel: string | undefined
  refinerProvider: 'gemini' | 'claude'
  refinerModel: string | undefined
  maxRework: number
  phases: RunPhase[]
}

async function runReworkCycle(args: ReworkCycleArgs): Promise<'approved' | 'review-skipped' | 'paused'> {
  const { repo, prNumber, issue, targetDir, defaultBranch, devProvider, devModel, refinerProvider, refinerModel, maxRework, phases } = args
  let reviewStatus: 'approved' | 'needs-work' | 'unknown' | 'review-skipped' = 'needs-work'
  let reworkAttempt = 0

  while (reviewStatus === 'needs-work' && reworkAttempt < maxRework) {
    reworkAttempt++
    console.log(`\nReviewer requested changes on PR #${prNumber}. Rework attempt ${reworkAttempt}/${maxRework}...`)

    const feedback = fetchReviewerFeedback(repo, prNumber)
    if (!feedback) {
      console.log(`Could not read reviewer feedback for PR #${prNumber}. Loop paused.`)
      return 'paused'
    }

    const reworkResult = await timedPhase('rework', phases,
      () => processRework(repo, prNumber, issue, targetDir, defaultBranch, devProvider, devModel, feedback),
      (r) => r.status,
    )

    if (reworkResult.status !== 'pr-updated') {
      console.log(`Rework returned status "${reworkResult.status}". Loop paused.`)
      return 'paused'
    }

    try { execFileSync('gh', ['pr', 'edit', String(prNumber), '--repo', repo, '--remove-label', 'needs-work'], { encoding: 'utf-8' }) } catch { /* non-fatal */ }
    try { execFileSync('gh', ['issue', 'edit', String(issue.number), '--repo', repo, '--remove-label', 'needs-work', '--add-label', 'in-review'], { encoding: 'utf-8' }) } catch { /* non-fatal */ }

    console.log(`\nReviewer re-evaluating PR #${prNumber}...`)
    try {
      const reReview = await timedPhase('reviewer', phases,
        () => runLocalReviewer(repo, prNumber, issue.number, targetDir, { provider: refinerProvider, model: refinerModel }),
        (r) => r.status,
      )
      reviewStatus = reReview.status
    } catch (err) {
      console.warn(`Reviewer failed during rework re-evaluation (${(err as Error).message}). Loop paused.`)
      return 'paused'
    }
  }

  if (reviewStatus === 'needs-work') {
    console.log(`PR #${prNumber} still needs work after ${maxRework} rework attempt(s). Loop paused.`)
    return 'paused'
  }
  if (reviewStatus === 'unknown') {
    console.log(`Reviewer returned unknown verdict after rework on PR #${prNumber}. Loop paused.`)
    return 'paused'
  }
  if (reviewStatus === 'review-skipped') {
    console.log(`Continuing without reviewer verdict on PR #${prNumber}.`)
    return 'review-skipped'
  }
  console.log(`Reviewer approved PR #${prNumber}.`)
  return 'approved'
}

async function runMergeAndSync(repo: string, prNumber: number, targetDir: string, defaultBranch: string, phases: RunPhase[]): Promise<'merged' | 'paused'> {
  console.log(`\nWaiting for PR #${prNumber} to be mergeable...`)
  const merge = await timedPhase('merge', phases,
    () => autoMerge(repo, prNumber),
    (m) => m.status,
  )
  if (merge.status !== 'merged') {
    console.log(`Auto-merge stopped with status "${merge.status}": ${merge.reason ?? ''}`)
    console.log('Loop paused.')
    return 'paused'
  }
  console.log(`PR #${prNumber} merged.`)
  execFileSync('git', ['checkout', defaultBranch], { cwd: targetDir, encoding: 'utf-8' })
  execFileSync('git', ['pull'], { cwd: targetDir, encoding: 'utf-8' })
  return 'merged'
}

export async function runLoop(targetDir: string = process.cwd(), options: LoopOptions = {}): Promise<void> {
  const maxIterations = options.max ?? 3
  const autoApprove = options.autoApprove ?? false
  const maxRework = options.maxRework ?? 2
  const config = readConfig(targetDir)
  const repo = getRepoFullName(targetDir)
  const defaultBranch = getDefaultBranch(targetDir)
  const devProvider: 'gemini' | 'claude' = config.developerLocalProvider ?? 'gemini'
  const devModel = devProvider === 'gemini' ? config.agents?.developer?.model : undefined
  const plannerProvider = options.plannerProvider ?? 'gemini'
  const plannerModel = options.plannerModel ?? (plannerProvider === 'gemini' ? config.agents?.refiner?.model : undefined)
  const refinerProvider = options.refinerProvider ?? 'claude'
  const refinerModel = options.refinerModel ?? (refinerProvider === 'gemini' ? config.agents?.refiner?.model : undefined)

  console.log(`Starting autonomous loop for ${repo}`)
  console.log(`  Developer: ${devProvider}${devModel ? ` (${devModel})` : ''}`)
  console.log(`  Refiner: ${refinerProvider}${refinerModel ? ` (${refinerModel})` : ''} (local)`)
  console.log(`  Planner: ${plannerProvider}${plannerModel ? ` (${plannerModel})` : ''}`)
  console.log(`  Max iterations: ${maxIterations}`)
  console.log(`  Auto-approve: ${autoApprove}`)
  console.log(`  Press Ctrl+C to stop.\n`)

  for (let i = 1; i <= maxIterations; i++) {
    divider(`Iteration ${i}/${maxIterations}`)

    const iterationStartedAt = new Date().toISOString()
    const phases: RunPhase[] = []
    let issueRecord: RunLogEntry['issue'] | undefined
    const artifacts: { prNumber?: number; branch?: string } = {}
    let runError: { phase: PhaseName; message: string } | undefined

    try {
      // 0a. Resume any open PR stuck in needs-work (left over from a previous run)
      const stalePr = findStaleNeedsWorkPr(repo)
      if (stalePr) {
        console.log(`Found stale needs-work PR #${stalePr.prNumber} (issue #${stalePr.issueNumber}). Resuming rework cycle.`)
        const staleIssue = fetchIssueByNumber(repo, stalePr.issueNumber)
        if (!staleIssue) {
          console.log(`Could not fetch issue #${stalePr.issueNumber}. Loop paused.`)
          return
        }
        issueRecord = { number: staleIssue.number, title: staleIssue.title, selectedBy: 'resumed-rework' }
        artifacts.prNumber = stalePr.prNumber

        const reworkOutcome = await runReworkCycle({
          repo,
          prNumber: stalePr.prNumber,
          issue: staleIssue,
          targetDir,
          defaultBranch,
          devProvider, devModel, refinerProvider, refinerModel,
          maxRework, phases,
        })
        if (reworkOutcome === 'paused') return

        const mergeOutcome = await runMergeAndSync(repo, stalePr.prNumber, targetDir, defaultBranch, phases)
        if (mergeOutcome === 'paused') return
        continue
      }

      // 0b. Resume any open PR pending an initial review (in-review without verdict)
      const pendingPr = findStalePendingReviewPr(repo)
      if (pendingPr) {
        console.log(`Found pending-review PR #${pendingPr.prNumber} (issue #${pendingPr.issueNumber}). Running Reviewer.`)
        const pendingIssue = fetchIssueByNumber(repo, pendingPr.issueNumber)
        if (!pendingIssue) {
          console.log(`Could not fetch issue #${pendingPr.issueNumber}. Loop paused.`)
          return
        }
        issueRecord = { number: pendingIssue.number, title: pendingIssue.title, selectedBy: 'resumed-review' }
        artifacts.prNumber = pendingPr.prNumber

        let reviewStatus: 'approved' | 'needs-work' | 'unknown' | 'review-skipped'
        try {
          const review = await timedPhase('reviewer', phases,
            () => runLocalReviewer(repo, pendingPr.prNumber, pendingIssue.number, targetDir, { provider: refinerProvider, model: refinerModel }),
            (r) => r.status,
          )
          reviewStatus = review.status
        } catch (err) {
          console.warn(`Reviewer failed (${(err as Error).message}). Marking review-skipped and proceeding.`)
          try { execFileSync('gh', ['pr', 'edit', String(pendingPr.prNumber), '--repo', repo, '--add-label', 'review-skipped'], { encoding: 'utf-8' }) } catch { /* non-fatal */ }
          try { execFileSync('gh', ['pr', 'comment', String(pendingPr.prNumber), '--repo', repo, '--body', `Reviewer unavailable: ${(err as Error).message}. Proceeding to auto-merge.`], { encoding: 'utf-8' }) } catch { /* non-fatal */ }
          reviewStatus = 'review-skipped'
        }

        if (reviewStatus === 'unknown') {
          console.log(`Reviewer returned no verdict on PR #${pendingPr.prNumber}. Loop paused.`)
          return
        }

        if (reviewStatus === 'needs-work') {
          const reworkOutcome = await runReworkCycle({
            repo, prNumber: pendingPr.prNumber, issue: pendingIssue, targetDir, defaultBranch,
            devProvider, devModel, refinerProvider, refinerModel, maxRework, phases,
          })
          if (reworkOutcome === 'paused') return
        } else if (reviewStatus === 'review-skipped') {
          console.log(`Continuing without reviewer verdict on PR #${pendingPr.prNumber}.`)
        } else {
          console.log(`Reviewer approved PR #${pendingPr.prNumber}.`)
        }

        const mergeOutcome = await runMergeAndSync(repo, pendingPr.prNumber, targetDir, defaultBranch, phases)
        if (mergeOutcome === 'paused') return
        continue
      }

      // 1. Find or create an issue to work on
      let readyIssues = fetchReadyIssues(repo)
      let selectedBy: 'planner' | 'existing-ready' = 'existing-ready'

      if (readyIssues.length === 0) {
        console.log('No ready issues. Asking Planner for next feature...')
        const proposal = await timedPhase('planner', phases,
          () => runPlanner(targetDir, repo, config.projectName, config.description, plannerProvider, plannerModel),
          (p) => p.action === 'enough_features' ? 'enough-features' : p.action === 'stage_complete' ? 'stage-complete' : 'proposed',
        )

        if (proposal.action === 'enough_features') {
          console.log(`Planner says no more features are needed: ${proposal.reason}`)
          console.log('Loop terminated.')
          return
        }

        if (proposal.action === 'stage_complete') {
          console.log(`\nPlanner reports stage complete: ${proposal.stage}`)
          console.log(`Reason: ${proposal.reason}`)
          console.log('\nEdit STAGES.md to mark the next stage as `active`, then run `nw loop` again.')
          console.log('Loop paused.')
          return
        }

        console.log(`\nProposed issue:`)
        console.log(`  Title: ${proposal.title}`)
        console.log(`  Body: ${proposal.body.slice(0, 400)}${proposal.body.length > 400 ? '...' : ''}\n`)

        let approved = autoApprove
        if (!autoApprove) {
          approved = await confirm({ message: 'Create this issue?', default: true })
        }
        if (!approved) {
          console.log('Skipped. Loop terminated.')
          return
        }

        const newIssueNumber = createIssue(repo, proposal.title, proposal.body)
        console.log(`Issue #${newIssueNumber} created. Running local Refiner...`)
        const refineResult = await timedPhase('refiner', phases,
          () => runLocalRefiner(repo, newIssueNumber, targetDir, { provider: refinerProvider, model: refinerModel }),
          (r) => r.status,
        )
        if (refineResult.status === 'needs-clarification') {
          console.log(`Refiner asked for clarification on issue #${newIssueNumber}. Loop paused — resolve manually and re-run.`)
          return
        }
        if (refineResult.status === 'duplicate') {
          console.log(`Refiner marked issue #${newIssueNumber} as duplicate. Loop paused.`)
          return
        }
        if (refineResult.status !== 'ready') {
          console.log(`Refiner finished with unknown state on issue #${newIssueNumber} (no ready/needs-clarification label). Loop paused.`)
          return
        }
        readyIssues = fetchReadyIssues(repo)
        selectedBy = 'planner'
      }

      if (readyIssues.length === 0) {
        console.log('No ready issues after refinement. Exiting.')
        return
      }
      const issue = readyIssues[0]
      issueRecord = { number: issue.number, title: issue.title, selectedBy }

      // 2. Process the issue with the Developer
      console.log(`\nDeveloper picking up issue #${issue.number}: ${issue.title}`)
      const result = await timedPhase('developer', phases,
        () => processIssue(repo, issue, targetDir, defaultBranch, devProvider, devModel),
        (r) => r.status,
      )

      if (result.prNumber != null) artifacts.prNumber = result.prNumber

      if (result.status === 'no-changes') {
        console.log(`Issue #${issue.number} closed as already-done. Moving on.`)
        continue
      }

      if (result.status !== 'pr-created') {
        console.log(`Developer stopped with status "${result.status}". Loop paused.`)
        return
      }

      // 3. Reviewer
      const prNumber = result.prNumber
      if (prNumber == null) {
        console.log('PR was created but PR number unknown. Loop paused.')
        return
      }
      console.log(`\nReviewer evaluating PR #${prNumber}...`)
      let reviewStatus: 'approved' | 'needs-work' | 'unknown' | 'review-skipped'
      try {
        const review = await timedPhase('reviewer', phases,
          () => runLocalReviewer(repo, prNumber, issue.number, targetDir, { provider: refinerProvider, model: refinerModel }),
          (r) => r.status,
        )
        reviewStatus = review.status
      } catch (err) {
        console.warn(`Reviewer failed (${(err as Error).message}). Marking review-skipped and proceeding.`)
        try { execFileSync('gh', ['pr', 'edit', String(prNumber), '--repo', repo, '--add-label', 'review-skipped'], { encoding: 'utf-8' }) } catch { /* non-fatal */ }
        try { execFileSync('gh', ['pr', 'comment', String(prNumber), '--repo', repo, '--body', `Reviewer unavailable: ${(err as Error).message}. Proceeding to auto-merge.`], { encoding: 'utf-8' }) } catch { /* non-fatal */ }
        reviewStatus = 'review-skipped'
      }

      if (reviewStatus === 'unknown') {
        console.log(`Reviewer finished without applying a verdict label on PR #${prNumber}. Loop paused.`)
        return
      }

      if (reviewStatus === 'needs-work') {
        const reworkOutcome = await runReworkCycle({
          repo, prNumber, issue, targetDir, defaultBranch,
          devProvider, devModel, refinerProvider, refinerModel,
          maxRework, phases,
        })
        if (reworkOutcome === 'paused') return
      } else if (reviewStatus === 'review-skipped') {
        console.log(`Continuing without reviewer verdict on PR #${prNumber}.`)
      } else {
        console.log(`Reviewer approved PR #${prNumber}.`)
      }

      // 4. Auto-merge + sync
      const mergeOutcome = await runMergeAndSync(repo, prNumber, targetDir, defaultBranch, phases)
      if (mergeOutcome === 'paused') return
    } catch (err) {
      const lastPhase = phases[phases.length - 1]
      runError = { phase: lastPhase?.name ?? 'developer', message: (err as Error).message }
      throw err
    } finally {
      if (issueRecord) {
        try {
          writeRun(targetDir, {
            runId: `${iterationStartedAt}-issue-${issueRecord.number}`,
            startedAt: iterationStartedAt,
            endedAt: new Date().toISOString(),
            trigger: 'local-loop',
            issue: issueRecord,
            phases,
            ...(artifacts.prNumber != null || artifacts.branch != null ? { artifacts } : {}),
            ...(runError ? { error: runError } : {}),
          })
        } catch (logErr) {
          console.warn(`Failed to write run log: ${(logErr as Error).message}`)
        }
      }
    }
  }

  console.log(`\nMax iterations (${maxIterations}) reached. Loop finished.`)
}
