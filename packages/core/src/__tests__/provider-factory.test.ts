import { describe, it, expect } from 'vitest'
import { createGitProvider } from '../providers/git/factory.js'
import { GitHubGitProvider } from '../providers/git/github/github-git-provider.js'

describe('createGitProvider', () => {
  it('returns GitHubGitProvider for "github"', () => {
    const provider = createGitProvider('github')
    expect(provider).toBeInstanceOf(GitHubGitProvider)
  })

  it('throws for unknown provider', () => {
    expect(() => createGitProvider('gitlab')).toThrow('Unknown git provider: gitlab')
  })
})
