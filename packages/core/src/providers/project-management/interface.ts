export interface IPMProvider {
  createProject(name: string, repo: string): Promise<string>
}
