import { CATEGORIES } from './categories.ts';
import { redact, scanInjection, type InjectionHit } from './injection.ts';
import { chunk, SYSTEM_PROMPT, userPrompt } from './prompt.ts';
import { scanRules } from './rules.ts';
import { ModelOutputError, outputJsonSchema, parseModelOutput, type ModelFinding } from './schema.ts';
import { score, type Score } from './score.ts';
import { normalize } from './text.ts';
import { validateFindings, type Finding, type Rejected } from './validate.ts';

export interface PageDocument { text: string; hidden: string[]; url: string; title: string }

export interface Provider {
  name: string;
  complete(request: { system: string; user: string; schema: Record<string, unknown> }): Promise<string>;
}

/** Kullanıcıya olduğu gibi gösterilebilen sağlayıcı hatası. */
export class ProviderError extends Error {}

export interface Report {
  url: string;
  title: string;
  engine: string;
  /** full: metnin tamamı modelden geçti. partial: bazı bölümler okunamadı. rules: model hiç çalışmadı. */
  mode: 'full' | 'partial' | 'rules';
  /** Modelin okuduğu metin oranı, 0-100. */
  coverage: number;
  score: Score;
  findings: Finding[];
  rejected: Rejected[];
  injections: InjectionHit[];
  hiddenChars: number;
  notes: string[];
}

const RULE_REASON = 'Kural taraması buldu, model bu konuda madde bildirmedi.';
const RULE_ONLY_REASON = 'Yalnızca kural taraması buldu, model çalışmadı.';

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i]!); }
  }));
  return out;
}

export async function analyze(doc: PageDocument, provider: Provider | null): Promise<Report> {
  const visible = scanInjection(doc.text);
  const injections = [...visible, ...doc.hidden.flatMap((h) => scanInjection(h, true))];
  const safe = redact(doc.text, visible);
  const notes: string[] = [];
  const raw: ModelFinding[] = [];
  let readChars = 0;

  if (provider) {
    const nonce = crypto.randomUUID().slice(0, 8);
    const schema = outputJsonSchema();
    const chunks = chunk(safe).filter((c) => c.trim());
    const total = chunks.reduce((n, c) => n + c.length, 0) || 1;
    const errors = new Set<string>();
    await mapLimit(chunks, 3, async (part) => {
      const user = userPrompt(part.replace(/ {2,}/g, ' '), nonce);
      // Bozuk çıktı bir kez yeniden istenir; sağlayıcı hatasını SDK veya istemci zaten ele aldı.
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          raw.push(...parseModelOutput(await provider.complete({ system: SYSTEM_PROMPT, user, schema })).findings);
          readChars += part.length;
          return;
        } catch (e) {
          if (e instanceof ModelOutputError && attempt === 0) continue;
          if (!(e instanceof ModelOutputError || e instanceof ProviderError)) throw e;
          errors.add(e.message);
          return;
        }
      }
    });
    readChars = Math.round((readChars / total) * 100);
    notes.push(...errors);
  }

  const mode = readChars >= 100 ? 'full' : readChars > 0 ? 'partial' : 'rules';
  const { findings, rejected } = validateFindings(raw, normalize(doc.text), doc.text, visible);

  // Model çalıştıysa yalnızca sustuğu kategoriler için birer kural bulgusu eklenir; çalışmadıysa
  // elde başka bilgi olmadığından hepsi gösterilir. İki durumda da belirsiz sayılırlar.
  const seen = new Set(findings.map((f) => f.category));
  for (const hit of scanRules(safe)) {
    if (seen.has(hit.category)) continue;
    if (mode !== 'rules') seen.add(hit.category);
    findings.push({
      ...hit, severity: 'medium', quote: hit.quote.replace(/\s+/g, ' '), explanation: CATEGORIES[hit.category].plain,
      status: 'uncertain', reasons: [mode === 'rules' ? RULE_ONLY_REASON : RULE_REASON], source: 'rule',
    });
  }

  const rank = { high: 0, medium: 1, low: 2 };
  findings.sort((a, b) =>
    Number(a.status === 'uncertain') - Number(b.status === 'uncertain')
    || rank[a.severity] - rank[b.severity]
    || CATEGORIES[b.category].weight - CATEGORIES[a.category].weight
    || a.start - b.start);

  return {
    url: doc.url, title: doc.title, engine: provider && mode !== 'rules' ? provider.name : 'kural taraması',
    mode, coverage: readChars, score: score(findings), findings, rejected, injections,
    hiddenChars: doc.hidden.reduce((n, h) => n + h.length, 0), notes,
  };
}
