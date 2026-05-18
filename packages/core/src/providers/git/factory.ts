import type { IGitProvider } from './interface.js'
import { GitHubGitProvider } from './github/github-git-provider.js'

export function createGitProvider(provider: string): IGitProvider {
  switch (provider) {
    case 'github':
      return new GitHubGitProvider()
    default:
      throw new Error(`Unknown git provider: ${provider}`)
  }
}
