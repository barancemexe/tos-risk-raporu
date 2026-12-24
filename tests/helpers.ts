import { JSDOM } from 'jsdom';
import type { Provider } from '../src/core/analyze.ts';
import type { ModelFinding } from '../src/core/schema.ts';

/** HTML'i jsdom'da açar ve uzantının kullandığı DOM küresellerini bağlar. */
export function page(body: string, head = ''): Document {
  const { window } = new JSDOM(`<!doctype html><html><head>${head}</head><body>${body}</body></html>`, { url: 'https://ornek.test/terms' });
  Object.assign(globalThis, { window, document: window.document, getComputedStyle: window.getComputedStyle.bind(window), Node: window.Node });
  return window.document;
}

export const fake = (complete: (user: string) => string | Promise<string>): Provider => ({ name: 'sahte', complete: async (r) => complete(r.user) });

export const finding = (over: Partial<ModelFinding> = {}): ModelFinding => ({
  category: 'auto_renewal', severity: 'high', confidence: 'high',
  quote: 'Your subscription renews automatically every month until you cancel it.',
  explanation_tr: 'Siz iptal edene kadar abonelik her ay yenilenir.', ...over,
});
export const answer = (...findings: unknown[]) => JSON.stringify({ findings });

export const TERMS = [
  'Terms of Service',
  'Your subscription renews automatically every month until you cancel it.',
  'We may suspend or terminate your account at any time and for any reason.',
  'All payments are non-refundable, even if you cancel within 14 days.',
  'You can export your files from the settings page whenever you like.',
].join('\n');
