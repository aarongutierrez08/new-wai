import type { IPMProvider } from './interface.js'
import { GitHubProjectsPMProvider } from './github-projects/github-pm-provider.js'

export function createPMProvider(provider: string): IPMProvider {
  switch (provider) {
    case 'github-projects':
      return new GitHubProjectsPMProvider()
    default:
      throw new Error(`Unknown PM provider: ${provider}`)
  }
}
