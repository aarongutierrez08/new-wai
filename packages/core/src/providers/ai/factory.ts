import type { IAIProvider } from './interface.js'
import { GeminiAIProvider } from './gemini/gemini-ai-provider.js'

export function createAIProvider(provider: string): IAIProvider {
  switch (provider) {
    case 'gemini':
      return new GeminiAIProvider()
    default:
      throw new Error(`Unknown AI provider: ${provider}`)
  }
}
