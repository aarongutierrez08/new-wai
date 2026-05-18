import { execFileSync } from 'child_process'
import { existsSync } from 'fs'
import { join } from 'path'
import type { IGitProvider } from '../interface.js'

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export class GitHubGitProvider implements IGitProvider {
  async createRepository(name: string, description: string, cloneDir: string): Promise<string> {
    const dest = join(cloneDir, name)
    if (existsSync(dest)) {
      throw new Error(`Directory "${dest}" already exists. Remove it or choose a different project name.`)
    }

    const repoUrl = execFileSync(
      'gh',
      ['repo', 'create', name, '--public', '--description', description],
      { encoding: 'utf-8' }
    ).trim()

    const repoFullName = repoUrl.replace('https://github.com/', '')
    const maxRetries = 5

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        execFileSync('gh', ['repo', 'clone', repoFullName, dest], { encoding: 'utf-8' })
        return repoUrl
      } catch {
        if (attempt === maxRetries) throw new Error(`Failed to clone ${repoFullName} after ${maxRetries} attempts`)
        await sleep(2000)
      }
    }

    throw new Error(`Failed to clone ${repoFullName} after ${maxRetries} attempts`)
  }
}
