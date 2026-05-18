import { mkdirSync, writeFileSync } from 'fs'
import { join, dirname } from 'path'
import { commitAndPush } from '../providers/git/operations.js'

export interface AgentFile {
  path: string
  content: string
}

export async function setupAgentFiles(
  repoDir: string,
  files: AgentFile[],
  commitMessage: string,
  extraPaths: string[] = [],
): Promise<void> {
  for (const file of files) {
    const fullPath = join(repoDir, file.path)
    mkdirSync(dirname(fullPath), { recursive: true })
    writeFileSync(fullPath, file.content)
  }

  const filePaths = files.map((f) => f.path)
  const allPaths = [...filePaths, ...extraPaths]

  try {
    commitAndPush(repoDir, allPaths, commitMessage)
  } catch (err) {
    throw new Error(`Failed to push agent files: ${(err as Error).message}`)
  }
}
