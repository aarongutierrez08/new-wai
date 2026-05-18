import { execFileSync } from 'child_process'

export interface AutoMergeResult {
  status: 'merged' | 'conflicts' | 'checks-failed' | 'timeout' | 'abandoned'
  reason?: string
}

export interface AutoMergeOptions {
  pollIntervalMs?: number
  timeoutMs?: number
}

function fetchPrStatus(repo: string, prNumber: number) {
  const output = execFileSync(
    'gh', ['pr', 'view', String(prNumber), '--repo', repo, '--json', 'mergeable,mergeStateStatus,statusCheckRollup,state'],
    { encoding: 'utf-8' }
  )
  return JSON.parse(output) as {
    mergeable: 'MERGEABLE' | 'CONFLICTING' | 'UNKNOWN'
    mergeStateStatus: string
    state: 'OPEN' | 'CLOSED' | 'MERGED'
    statusCheckRollup: Array<{ conclusion?: string | null; status?: string }>
  }
}

function checksDone(checks: Array<{ conclusion?: string | null; status?: string }>): boolean {
  if (checks.length === 0) return true
  return checks.every((c) => c.status === 'COMPLETED' || c.conclusion != null)
}

function checksPassed(checks: Array<{ conclusion?: string | null; status?: string }>): boolean {
  return checks.every((c) => c.conclusion === 'SUCCESS' || c.conclusion === 'SKIPPED' || c.conclusion == null)
}

export async function autoMerge(
  repo: string,
  prNumber: number,
  options: AutoMergeOptions = {}
): Promise<AutoMergeResult> {
  const pollIntervalMs = options.pollIntervalMs ?? 15_000
  const timeoutMs = options.timeoutMs ?? 5 * 60 * 1000
  const start = Date.now()

  while (Date.now() - start < timeoutMs) {
    const pr = fetchPrStatus(repo, prNumber)

    if (pr.state === 'MERGED') {
      return { status: 'merged' }
    }
    if (pr.state === 'CLOSED') {
      return { status: 'abandoned', reason: 'PR was closed without merging' }
    }
    if (pr.mergeable === 'CONFLICTING') {
      return { status: 'conflicts', reason: 'PR has merge conflicts' }
    }

    const checks = pr.statusCheckRollup ?? []
    if (checksDone(checks)) {
      if (!checksPassed(checks)) {
        const failed = checks.filter((c) => c.conclusion && c.conclusion !== 'SUCCESS' && c.conclusion !== 'SKIPPED')
        return { status: 'checks-failed', reason: `Failed checks: ${failed.map((c) => c.conclusion).join(', ')}` }
      }

      if (pr.mergeable === 'MERGEABLE') {
        execFileSync('gh', ['pr', 'merge', String(prNumber), '--repo', repo, '--squash', '--delete-branch'], {
          encoding: 'utf-8',
        })
        return { status: 'merged' }
      }
    }

    await new Promise((r) => setTimeout(r, pollIntervalMs))
  }

  return { status: 'timeout', reason: `Exceeded ${timeoutMs / 1000}s waiting for PR to be mergeable` }
}
