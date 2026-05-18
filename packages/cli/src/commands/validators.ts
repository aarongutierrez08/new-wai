const GITHUB_REPO_NAME = /^[a-zA-Z0-9_.-]+$/

export function validateProjectName(value: string): true | string {
  if (!value) return 'Project name cannot be empty'
  if (value.length > 100) return 'Project name cannot exceed 100 characters'
  if (value.startsWith('.')) return 'Project name cannot start with a dot'
  if (value.endsWith('.')) return 'Project name cannot end with a dot'
  if (value.includes(' ')) return 'Project name cannot contain spaces (use hyphens instead)'
  if (!GITHUB_REPO_NAME.test(value)) return 'Project name can only contain letters, numbers, hyphens, underscores, and dots'
  return true
}

export function validateDescription(value: string): true | string {
  if (!value) return 'Description cannot be empty'
  return true
}
