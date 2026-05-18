export interface IGitProvider {
  createRepository(name: string, description: string, cloneDir: string): Promise<string>
}
