import {
  readConfig,
  getRepoFullName,
  getDefaultBranch,
  fetchReadyIssues,
  processIssue,
} from './developer-shared.js'

const POLL_INTERVAL_MS = 2 * 60 * 1000

export async function runDev(targetDir: string = process.cwd()): Promise<void> {
  const config = readConfig(targetDir)
  const repo = getRepoFullName(targetDir)
  const defaultBranch = getDefaultBranch(targetDir)
  const provider: 'gemini' | 'claude' = config.developerLocalProvider ?? 'gemini'
  const model = provider === 'gemini' ? config.agents?.developer?.model : undefined

  const cliName = provider === 'claude' ? 'Claude Code CLI' : 'Gemini CLI'
  console.log(`Watching for ready issues in ${repo} using ${cliName}... (base branch: ${defaultBranch})`)
  console.log('Press Ctrl+C to stop.\n')

  const poll = async () => {
    try {
      const issues = fetchReadyIssues(repo)
      if (issues.length > 0) {
        const issue = issues[0]
        console.log(`Found ready issue #${issue.number}: ${issue.title}`)
        await processIssue(repo, issue, targetDir, defaultBranch, provider, model)
      } else {
        console.log(`No ready issues — ${new Date().toLocaleTimeString()}`)
      }
    } catch (err) {
      console.error(`Polling error: ${(err as Error).message}`)
    }
  }

  await poll()
  setInterval(poll, POLL_INTERVAL_MS)
}
