// Metin eşleme: alıntı, kaynakta birebir bulunmak zorunda. Yalnızca biçim farkları (boşluk,
// tırnak, tire, görünmez karakter) hoş görülür; benzerlik eşiği yoktur.
const INVISIBLE = /[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]|[\u{E0000}-\u{E007F}]/u;

export interface Normalized { text: string; map: number[] }

export function normalize(source: string): Normalized {
  let text = '';
  const map: number[] = [];
  let i = 0;
  for (const ch of source) {
    const at = i;
    i += ch.length;
    if (INVISIBLE.test(ch)) continue;
    if (/\s/.test(ch)) {
      if (text && !text.endsWith(' ')) { text += ' '; map.push(at); }
      continue;
    }
    let out = ch.normalize('NFKC');
    if (/[‘’‚‛′`´]/.test(ch)) out = "'";
    else if (/[“”„‟″«»]/.test(ch)) out = '"';
    else if (/[‐‑‒–—―−]/.test(ch)) out = '-';
    for (let k = 0; k < out.length; k++) map.push(at);
    text += out;
  }
  if (text.endsWith(' ')) { text = text.slice(0, -1); map.pop(); }
  map.push(source.length);
  return { text, map };
}

export interface Span { start: number; end: number }

/** Alıntının kaynaktaki yerini bulur; yoksa null. */
export function locate(quote: string, source: Normalized): Span | null {
  const q = normalize(quote).text;
  if (!q) return null;
  const at = source.text.indexOf(q);
  if (at < 0) return null;
  const last = source.map[at + q.length - 1]!;
  return { start: source.map[at]!, end: last + 1 };
}

export const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;

/** Cümlelere böler, konumları korur. */
export function sentences(source: string): (Span & { text: string })[] {
  const out: (Span & { text: string })[] = [];
  const re = /[^\n]+/g;
  for (let line = re.exec(source); line; line = re.exec(source)) {
    let from = 0;
    const s = line[0];
    const cut = /[.!?;][)"”’']*\s+(?=[A-ZÇĞİÖŞÜ"“(])/g;
    const push = (a: number, b: number) => {
      const raw = s.slice(a, b);
      const text = raw.trim();
      if (!text) return;
      const start = line!.index + a + (raw.length - raw.trimStart().length);
      out.push({ start, end: start + text.length, text });
    };
    for (let m = cut.exec(s); m; m = cut.exec(s)) {
      if (/\b(Inc|Ltd|Corp|e\.g|i\.e|No|vb|vs|Sec|U\.S)\.\s*$/.test(s.slice(from, m.index + m[0].length))) continue;
      push(from, m.index + m[0].length);
      from = m.index + m[0].length;
    }
    push(from, s.length);
  }
  return out;
}
