import { execFileSync } from 'child_process'

export function commitAndPush(repoDir: string, paths: string[], message: string): void {
  execFileSync('git', ['add', ...paths], { cwd: repoDir, encoding: 'utf-8' })
  execFileSync('git', ['commit', '-m', message], { cwd: repoDir, encoding: 'utf-8' })
  execFileSync('git', ['push'], { cwd: repoDir, encoding: 'utf-8' })
}
