import { CATEGORIES, type CategoryId } from './categories.ts';
import type { Finding, Severity } from './validate.ts';

export type Band = 'Düşük' | 'Orta' | 'Yüksek' | 'Çok yüksek';
export interface Score { low: number; high: number; label: string }

const FACTOR: Record<Severity, number> = { low: 0.4, medium: 0.7, high: 1 };
export const band = (n: number): Band => (n < 25 ? 'Düşük' : n < 50 ? 'Orta' : n < 75 ? 'Yüksek' : 'Çok yüksek');

/** Her kategori yalnızca en ağır maddesiyle bir kez sayılır; aynı riski tekrarlamak skoru şişirmez. */
function total(findings: Finding[]): number {
  const best = new Map<CategoryId, number>();
  for (const f of findings) best.set(f.category, Math.max(best.get(f.category) ?? 0, CATEGORIES[f.category].weight * FACTOR[f.severity]));
  return Math.min(100, Math.round([...best.values()].reduce((a, b) => a + b, 0)));
}

/** low: yalnızca doğrulanmış maddeler. high: belirsizler de gerçek çıkarsa. */
export function score(findings: Finding[]): Score {
  const low = total(findings.filter((f) => f.status === 'verified'));
  const high = total(findings);
  const [a, b] = [band(low), band(high)];
  return { low, high, label: a === b ? a : `${a} ile ${b.toLocaleLowerCase('tr')} arası` };
}
