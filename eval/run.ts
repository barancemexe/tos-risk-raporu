// node eval/run.ts                         kural taraması, anahtar gerekmez
// node eval/run.ts gemini|anthropic [model] gerçek model, .env içindeki anahtarla
// Sonuç eval/results/ altına yazılır.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { analyze, type Report } from '../src/core/analyze.ts';
import { CATEGORIES, CATEGORY_IDS, type CategoryId } from '../src/core/categories.ts';
import { overlaps, type Span } from '../src/core/text.ts';
import type { Finding } from '../src/core/validate.ts';
import { createProvider } from '../src/providers/index.ts';
import type { ProviderId } from '../src/providers/models.ts';

interface Label { category: CategoryId; line: number; optional?: boolean; starts: string }
interface Gold { title: string; license: string; source: string; labels: Label[] }
interface Item { doc: string; category: CategoryId; line: number; text: string }
interface Tally { caught: Item[]; missed: Item[]; falseAlarms: Item[] }

const [providerId, model] = process.argv.slice(2) as [ProviderId | undefined, string | undefined];
const KEYS = { gemini: process.env.GEMINI_API_KEY, anthropic: process.env.ANTHROPIC_API_KEY };
if (providerId && !KEYS[providerId]) {
  console.error(`.env içinde ${providerId === 'gemini' ? 'GEMINI_API_KEY' : 'ANTHROPIC_API_KEY'} yok.`);
  process.exit(1);
}
const provider = providerId ? createProvider({ provider: providerId, apiKey: KEYS[providerId]!, model }) : null;

function paragraphs(text: string): Span[] {
  let at = 0;
  return text.split('\n').map((l) => { const s = { start: at, end: at + l.length }; at += l.length + 1; return s; });
}

/** Eşleşme kuralı: aynı kategori ve aynı paragraf. */
function grade(doc: string, gold: Gold, text: string, findings: Finding[]): Tally {
  const spans = paragraphs(text);
  const lines = text.split('\n');
  const item = (category: CategoryId, line: number, t: string): Item => ({ doc, category, line, text: t.slice(0, 220) });
  const caught: Item[] = [];
  const missed: Item[] = [];
  for (const l of gold.labels) {
    const span = spans[l.line - 1];
    if (!span || !lines[l.line - 1]!.startsWith(l.starts)) throw new Error(`${doc}: ${l.line}. satır etiketi metinle uyuşmuyor`);
    if (l.optional) continue;
    const hit = findings.some((f) => f.category === l.category && overlaps(f, span));
    (hit ? caught : missed).push(item(l.category, l.line, lines[l.line - 1]!));
  }
  const falseAlarms = findings
    .filter((f) => !gold.labels.some((l) => l.category === f.category && overlaps(f, spans[l.line - 1]!)))
    .map((f) => item(f.category, spans.findIndex((s) => overlaps(f, s)) + 1, f.quote));
  return { caught, missed, falseAlarms };
}

const merge = (ts: Tally[]): Tally => ({ caught: ts.flatMap((t) => t.caught), missed: ts.flatMap((t) => t.missed), falseAlarms: ts.flatMap((t) => t.falseAlarms) });
const pct = (a: number, b: number) => (b ? `%${Math.round((a / b) * 100)}` : 'yok');
const row = (name: string, t: Tally) =>
  `| ${name} | ${t.caught.length} | ${t.missed.length} | ${t.falseAlarms.length} | ${pct(t.caught.length, t.caught.length + t.missed.length)} | ${pct(t.caught.length, t.caught.length + t.falseAlarms.length)} |`;
const HEAD = '| | Yakalanan | Kaçırılan | Yanlış alarm | Duyarlılık | Kesinlik |\n|---|---|---|---|---|---|';
const list = (items: Item[]) => items.map((i) => `- **${i.doc}, satır ${i.line}, ${CATEGORIES[i.category].label}:** ${i.text.replace(/[|<>]/g, ' ')}`).join('\n') || 'Yok.';

const ids = (await readdir('eval/gold')).map((f) => f.replace('.json', '')).sort();
const results = await Promise.all(ids.map(async (id) => {
  const [text, gold] = await Promise.all([readFile(`eval/texts/${id}.txt`, 'utf8'), readFile(`eval/gold/${id}.json`, 'utf8').then((s) => JSON.parse(s) as Gold)]);
  const report = await analyze({ text, hidden: [], url: gold.source, title: gold.title }, provider);
  return { id, gold, text, report };
}));

function section(title: string, pick: (r: Report) => Finding[], detail: boolean): string {
  const tallies = results.map((r) => ({ id: r.id, t: grade(r.id, r.gold, r.text, pick(r.report)) }));
  const all = merge(tallies.map((x) => x.t));
  const byCategory = CATEGORY_IDS.map((c) => {
    const only = (xs: Item[]) => xs.filter((x) => x.category === c);
    return row(CATEGORIES[c].label, { caught: only(all.caught), missed: only(all.missed), falseAlarms: only(all.falseAlarms) });
  });
  return [`## ${title}`, HEAD, ...tallies.map((x) => row(x.id, x.t)), row('**Toplam**', all), '', '### Kategoriye göre', HEAD, ...byCategory,
    ...(detail ? ['', '### Kaçırılanlar', list(all.missed), '', '### Yanlış alarmlar', list(all.falseAlarms)] : [])].join('\n');
}

const name = provider?.name ?? 'kural-taramasi';
const meta = results.map(({ id, gold, report: r }) => `| [${id}](${gold.source}) | ${gold.license} | %${r.coverage} | ${r.score.low}–${r.score.high} | ${r.rejected.length} | ${r.injections.length} |`);
const out = [
  `# Eval sonucu: ${name}`, `Tarih: ${new Date().toISOString().slice(0, 10)}`, '',
  '| Belge | Lisans | Modelin okuduğu | Skor | Geçersiz sayılan iddia | Enjeksiyon uyarısı |', '|---|---|---|---|---|---|', ...meta, '',
  ...(provider
    ? [section('Doğrulanmış maddeler (model, alıntı denetiminden geçen)', (r) => r.findings.filter((f) => f.status === 'verified'), true), '',
       section('Raporun tamamı (belirsizler ve kural taraması dahil)', (r) => r.findings, false)]
    : [section('Yalnızca kural taraması', (r) => r.findings, true)]),
  '', ...results.flatMap((r) => r.report.notes.map((n) => `Not (${r.id}): ${n}`)), '',
].join('\n');
await mkdir('eval/results', { recursive: true });
await writeFile(`eval/results/${name}.md`, out);
await writeFile(`eval/results/${name}.json`, JSON.stringify(results.map((r) => ({ id: r.id, report: r.report })), null, 1));
console.log(out.split('### Kaçırılanlar')[0]);
