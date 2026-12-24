import type { PageDocument, Report } from '../core/analyze.ts';

export type Request = { type: 'analyze'; doc: PageDocument } | { type: 'settings' } | { type: 'open-options' };
export type AnalyzeResponse = { ok: true; report: Report } | { ok: false; error: string };
/** İçerik betiğine yalnızca bunlar gider. API anahtarı hiçbir zaman sayfaya yakın bağlama geçmez. */
export interface PublicSettings { hasKey: boolean; autoAnalyze: boolean }
export interface StoredSettings { provider: 'gemini' | 'anthropic'; apiKey: string; model: string; autoAnalyze: boolean }
export const DEFAULTS: StoredSettings = { provider: 'gemini', apiKey: '', model: '', autoAnalyze: false };
