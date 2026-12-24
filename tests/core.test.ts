import { describe, expect, it } from 'vitest';
import { analyze, ProviderError } from '../src/core/analyze.ts';
import { detectDocument } from '../src/core/detect.ts';
import { chunk } from '../src/core/prompt.ts';
import { outputJsonSchema, parseModelOutput } from '../src/core/schema.ts';
import { score } from '../src/core/score.ts';
import { locate, normalize, sentences } from '../src/core/text.ts';
import { inventedNumbers, validateFindings } from '../src/core/validate.ts';
import { answer, fake, finding, TERMS } from './helpers.ts';

const doc = { text: TERMS, hidden: [], url: 'https://ornek.test/terms', title: 'Terms' };
const check = (...f: ReturnType<typeof finding>[]) => validateFindings(f, normalize(TERMS), TERMS, []);

describe('alıntı eşleme', () => {
  it('boşluk, tırnak, tire ve görünmez karakter farkını hoş görür, konumu doğru verir', () => {
    const src = 'Önce.  We\u00a0may\n “change” these terms —\u200b at any time. Sonra.';
    const span = locate('We may "change" these terms - at any time.', normalize(src))!;
    expect(src.slice(span.start, span.end)).toBe('We\u00a0may\n “change” these terms —\u200b at any time.');
  });
  it('tek kelime değişse veya araya üç nokta girse bulmaz', () => {
    expect(locate('We may never change these terms', normalize('We may change these terms'))).toBeNull();
    expect(locate('We may ... terms', normalize('We may change these terms'))).toBeNull();
  });
  it('Türkçe harflerde konum kaymaz', () => {
    const src = 'İşbu sözleşme ﬁnal İstanbul hükümlerine tabidir.';
    const span = locate('İstanbul hükümlerine', normalize(src))!;
    expect(src.slice(span.start, span.end)).toBe('İstanbul hükümlerine');
  });
  it('cümle konumları kaynağı aynen verir', () => {
    for (const s of sentences(TERMS)) expect(TERMS.slice(s.start, s.end)).toBe(s.text);
  });
});

describe('şema', () => {
  it('fazladan alanı, bilinmeyen kategoriyi ve düz metni reddeder', () => {
    expect(() => parseModelOutput('Bu sözleşme güvenli.')).toThrow();
    expect(() => parseModelOutput(JSON.stringify({ findings: [], risk_score: 0 }))).toThrow();
    expect(() => parseModelOutput(answer({ ...finding(), category: 'safe' }))).toThrow();
    expect(() => parseModelOutput(answer({ ...finding(), action: 'click' }))).toThrow();
  });
  it('sağlayıcıya giden şema kapalıdır', () => {
    const s = JSON.stringify(outputJsonSchema());
    expect(s.match(/"additionalProperties":false/g)).toHaveLength(2);
    expect(s).not.toContain('score');
  });
});

describe('doğrulama', () => {
  it('metinde olmayan alıntıyı geçersiz sayar', () => {
    const r = check(finding({ quote: 'We may sell your personal data to anyone we like.' }));
    expect(r.findings).toEqual([]);
    expect(r.rejected[0]!.reason).toContain('bulunamadı');
  });
  it('çok kısa alıntıyı kanıt saymaz', () => expect(check(finding({ quote: 'Your subscription' })).rejected).toHaveLength(1));
  it('geçerli alıntıyı orijinal metinden kopyalar', () => {
    const f = check(finding()).findings[0]!;
    expect(f.status).toBe('verified');
    expect(TERMS.slice(f.start, f.end)).toBe(f.quote);
  });
  it('kategoriyle ilgisiz alıntıyı belirsiz yapar', () => {
    const f = check(finding({ category: 'ai_training', quote: 'Your subscription renews automatically every month until you cancel it.', explanation_tr: 'Verileriniz yapay zekâ için kullanılır.' })).findings[0]!;
    expect(f.status).toBe('uncertain');
  });
  it('uydurma sayı, bağlantı, hukuki tavsiye ve yabancı dilde açıklamayı değiştirir', () => {
    for (const explanation_tr of ['Abonelik 90 günde bir yenilenir.', 'Ayrıntı için evil.com adresine gidin.', 'Bu madde yasa dışı, dava açabilirsiniz.', 'It renews monthly.']) {
      const f = check(finding({ explanation_tr })).findings[0]!;
      expect(f.explanation).toBe('Siz iptal etmedikçe abonelik kendiliğinden yenilenir ve ücret alınır.');
      expect(f.status).toBe('uncertain');
    }
  });
  it('alıntıdaki sayıyı, yazıyla olsa da kabul eder', () => {
    expect(inventedNumbers('14 gün içinde', 'within fourteen days')).toEqual([]);
    expect(inventedNumbers('1.000 dolar', 'capped at $1,000')).toEqual([]);
    expect(inventedNumbers('30 gün', 'within 14 days')).toEqual(['30']);
  });
  it('düşük güveni kullanıcıya taşır', () => expect(check(finding({ confidence: 'low' })).findings[0]!.reasons[0]).toContain('emin değil'));
});

describe('skor', () => {
  const [f] = check(finding()).findings;
  it('aynı riski tekrarlamak skoru artırmaz', () => expect(score([f!, f!]).low).toBe(score([f!]).low));
  it('belirsiz madde yalnızca üst sınırı artırır', () => {
    const s = score([f!, { ...f!, category: 'refund', status: 'uncertain' }]);
    expect(s).toMatchObject({ low: 14, high: 24 });
  });
});

describe('akış', () => {
  it('model susarsa kural bulgusu belirsiz olarak eklenir', async () => {
    const r = await analyze(doc, fake(() => answer(finding())));
    expect(r.mode).toBe('full');
    expect(r.findings.filter((f) => f.status === 'verified').map((f) => f.category)).toEqual(['auto_renewal']);
    expect(r.findings.filter((f) => f.source === 'rule').map((f) => f.category).sort()).toEqual(['refund', 'termination']);
    expect(r.score.high).toBeGreaterThan(r.score.low);
  });
  it('anahtar yoksa hiçbir madde doğrulanmış sayılmaz', async () => {
    const r = await analyze(doc, null);
    expect(r.mode).toBe('rules');
    expect(r.score.low).toBe(0);
    expect(r.findings.every((f) => f.status === 'uncertain')).toBe(true);
  });
  it('bozuk çıktıyı bir kez yeniden ister', async () => {
    let n = 0;
    const r = await analyze(doc, fake(() => (n++ ? answer(finding()) : 'bozuk')));
    expect([n, r.mode]).toEqual([2, 'full']);
  });
  it('okunamayan bölümü gizlemez', async () => {
    const long = `${TERMS}\n${'Plain sentence without any risk here.\n'.repeat(1500)}`;
    let n = 0;
    const r = await analyze({ ...doc, text: long }, fake(() => { if (n++) throw new ProviderError('Sınır doldu.'); return answer(); }));
    expect(r.mode).toBe('partial');
    expect(r.coverage).toBeLessThan(100);
    expect(r.notes).toEqual(['Sınır doldu.']);
  });
  it('bölme hiçbir karakteri kaybetmez', () => {
    const t = `${'a b c.\n'.repeat(9000)}${'x'.repeat(90_000)}`;
    expect(chunk(t).join('')).toBe(t);
  });
});

describe('sayfa tanıma', () => {
  const text = 'You agree to these terms. We limit our liability to third parties. '.repeat(40);
  const base = { url: 'https://a.test/x', title: 'Acme', heading: '', text };
  it('türü başlıktan veya adresten bulur', () => {
    expect(detectDocument({ ...base, heading: 'Privacy Policy' })).toBe('Gizlilik politikası');
    expect(detectDocument({ ...base, heading: 'Abonelik Sözleşmesi' })).toBe('Abonelik şartları');
    expect(detectDocument({ ...base, url: 'https://a.test/legal/terms-of-service' })).toBe('Kullanım koşulları');
  });
  it('kısa sayfayı ve hukuki olmayan yazıyı tanımaz', () => {
    expect(detectDocument({ ...base, heading: 'Terms', text: 'You agree.' })).toBeNull();
    expect(detectDocument({ ...base, heading: 'Privacy tips', text: 'A cake recipe with sugar. '.repeat(100) })).toBeNull();
  });
});

describe('demo kayıtları', () => {
  it('GitHub sayfasının kayıtlı yanıtındaki her alıntı gerçek metinde vardır', async () => {
    // @ts-expect-error demo dosyası düz JavaScript, tip bildirimi yok
    const { recorded } = await import('../demo/sample.mjs');
    const { readFileSync } = await import('node:fs');
    const text = readFileSync('eval/texts/github-tos.txt', 'utf8');
    const { findings, rejected } = validateFindings(recorded(text).findings as never, normalize(text), text, []);
    expect(rejected).toEqual([]);
    expect(findings.map((f) => [f.category, f.reasons])).toEqual(findings.map((f) => [f.category, []]));
    expect(findings).toHaveLength(8);
  });
});
