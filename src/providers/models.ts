export type ProviderId = 'gemini' | 'anthropic';
export const DEFAULT_MODEL: Record<ProviderId, string> = { gemini: 'gemini-3.8-flash', anthropic: 'claude-opus-5-6' };
