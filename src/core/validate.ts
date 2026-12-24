import { CATEGORIES, type CategoryId } from './categories.ts';
import type { ModelFinding } from './schema.ts';
import { locate, overlaps, type Normalized, type Span } from './text.ts';

export type Severity = ModelFinding['severity'];

export interface Finding extends Span {
  category: CategoryId;
  severity: Severity;
  quote: string;
  explanation: string;
  /** verified: alıntı ve tutarlılık denetimlerinden geçti. uncertain: alıntı gerçek ama yorum şüpheli. */
  status: 'verified' | 'uncertain';
  reasons: string[];
  source: 'model' | 'rule';
}

export interface Rejected { category: CategoryId; quote: string; reason: string }

const MIN_QUOTE = 25;
const MAX_QUOTE = 1500;
const UNSAFE = /https?:|www\.|\b[\w-]+\.(com|net|org|io|co|tr)\b|@|<[^>]+>|\+?\d[\d\s()-]{8,}\d/i;
const ADVICE = /dava aç(ın|abilir|malı)|avukat|hukuken geçersiz|yasa ?dışı|hukuka aykırı|tavsiye ed|öneri(riz|lir)/i;
const TURKISH = /[çğışöü]|\b(ve|bir|bu|siz|size|veya|her|ile|kadar)\b|[a-z]{3}(ir|nir|lir|maz|mez|lar|ler|yor)\b/i;

const digits = (s: string) => (s.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/[.,]/g, ''));

const WORD_NUMBERS: Record<string, string> = {
  one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10',
  twelve: '12', fourteen: '14', fifteen: '15', thirty: '30', sixty: '60', ninety: '90', hundred: '100',
};

/** Açıklamadaki her sayı alıntıda da olmalı; model süre veya tutar uyduramaz. */
export function inventedNumbers(explanation: string, quote: string): string[] {
  const known = new Set(digits(quote));
  for (const w of quote.toLowerCase().match(/[a-z]+/g) ?? []) if (WORD_NUMBERS[w]) known.add(WORD_NUMBERS[w]);
  return digits(explanation).filter((n) => !known.has(n));
}

export function validateFindings(
  raw: ModelFinding[], source: Normalized, original: string, blocked: Span[],
): { findings: Finding[]; rejected: Rejected[] } {
  const findings: Finding[] = [];
  const rejected: Rejected[] = [];
  for (const f of raw) {
    const reject = (reason: string) => rejected.push({ category: f.category, quote: f.quote.slice(0, 300), reason });
    const length = f.quote.trim().length;
    if (length < MIN_QUOTE) { reject('Alıntı kanıt sayılamayacak kadar kısa.'); continue; }
    if (length > MAX_QUOTE) { reject('Alıntı tek bir madde için fazla uzun.'); continue; }
    const span = locate(f.quote, source);
    if (!span) { reject('Alıntı orijinal metinde bulunamadı.'); continue; }
    if (blocked.some((b) => overlaps(b, span))) { reject('Alıntı, modele seslenen şüpheli metinden geliyor.'); continue; }
    if (findings.some((g) => g.category === f.category && overlaps(g, span))) continue;

    const meta = CATEGORIES[f.category];
    const quote = original.slice(span.start, span.end).replace(/\s+/g, ' ');
    const reasons: string[] = [];
    let explanation = f.explanation_tr.trim();
    if (!explanation || explanation.length > 600 || UNSAFE.test(explanation) || ADVICE.test(explanation) || !TURKISH.test(explanation)) {
      explanation = meta.plain;
      reasons.push('Modelin açıklaması kurallara uymadı, yerine genel açıklama kondu.');
    } else if (inventedNumbers(explanation, quote).length) {
      explanation = meta.plain;
      reasons.push('Modelin açıklamasında alıntıda olmayan bir sayı vardı, yerine genel açıklama kondu.');
    }
    if (f.confidence === 'low') reasons.push('Model bu maddeden emin değil.');
    if (!meta.cue.test(quote)) reasons.push('Alıntıda bu risk türünü destekleyen bir ifade yok.');
    findings.push({
      ...span, category: f.category, severity: f.severity, quote, explanation,
      status: reasons.length ? 'uncertain' : 'verified', reasons, source: 'model',
    });
  }
  return { findings, rejected };
}
