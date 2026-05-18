export interface IAIProvider {
  generateContent(model: string, prompt: string, apiKey: string): Promise<string>
}
