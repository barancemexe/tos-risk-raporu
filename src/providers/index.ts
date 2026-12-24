import type { Provider } from '../core/analyze.ts';
import { anthropicProvider } from './anthropic.ts';
import { geminiProvider } from './gemini.ts';
import { DEFAULT_MODEL, type ProviderId } from './models.ts';


export interface ProviderConfig { provider: ProviderId; apiKey: string; model?: string; baseURL?: string }

export function createProvider({ provider, apiKey, model, baseURL }: ProviderConfig): Provider {
  const options = { apiKey, model: model?.trim() || DEFAULT_MODEL[provider], baseURL };
  return provider === 'anthropic' ? anthropicProvider(options) : geminiProvider(options);
}
