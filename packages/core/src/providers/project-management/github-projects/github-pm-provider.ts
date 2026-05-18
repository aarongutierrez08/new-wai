import type { IPMProvider } from '../interface.js'
import { execFileSync } from 'child_process'

export class GitHubProjectsPMProvider implements IPMProvider {
  async createProject(name: string, repo: string): Promise<string> {
    const output = execFileSync(
      'gh', ['project', 'create', '--owner', repo.split('/')[0], '--title', name],
      { encoding: 'utf-8' }
    )
    return output.trim()
  }
}
