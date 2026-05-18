import type { IAIProvider } from '../interface.js'

export class GeminiAIProvider implements IAIProvider {
  async generateContent(model: string, prompt: string, apiKey: string): Promise<string> {
    const { GoogleGenAI } = await import('@google/genai')
    const ai = new GoogleGenAI({ apiKey })
    const response = await ai.models.generateContent({ model, contents: prompt })
    return response.text ?? ''
  }
}
