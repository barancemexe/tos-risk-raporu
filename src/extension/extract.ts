import type { Span } from '../core/text.ts';

export interface Segment { start: number; end: number; node: Text }
export interface Extraction { text: string; hidden: string[]; segments: Segment[] }

const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'IFRAME', 'SVG', 'CANVAS', 'TEXTAREA', 'SELECT', 'BUTTON', 'NAV', 'FOOTER', 'HEAD']);
const INLINE = new Set(['A', 'ABBR', 'B', 'BDI', 'BDO', 'CITE', 'CODE', 'EM', 'FONT', 'I', 'MARK', 'Q', 'S', 'SMALL', 'SPAN', 'STRONG', 'SUB', 'SUP', 'TIME', 'U', 'WBR']);

const rgba = (value: string) => {
  const n = value.match(/[\d.]+/g)?.map(Number) ?? [];
  return n.length >= 3 ? { r: n[0]!, g: n[1]!, b: n[2]!, a: n[3] ?? 1 } : null;
};

function background(el: Element | null): { r: number; g: number; b: number } | null {
  for (let e = el; e; e = e.parentElement) {
    const style = getComputedStyle(e);
    // Resimli zeminde renk karşılaştırması anlamsız; görünür kabul edilir.
    if (style.backgroundImage && style.backgroundImage !== 'none') return null;
    const c = rgba(style.backgroundColor);
    if (c && c.a > 0.5) return c;
  }
  return { r: 255, g: 255, b: 255 };
}

/** Kullanıcının göremediği öğe. Gizli metin modele gitmez, ayrıca taranır. */
export function isHidden(el: Element): boolean {
  const s = getComputedStyle(el);
  if (s.display === 'none' || s.visibility === 'hidden' || s.visibility === 'collapse') return true;
  if (s.opacity !== '' && Number(s.opacity) < 0.05) return true;
  if (s.fontSize && parseFloat(s.fontSize) < 3) return true;
  if (parseFloat(s.textIndent) < -500) return true;
  if ((s.position === 'absolute' || s.position === 'fixed') && [s.left, s.top].some((v) => parseFloat(v) < -500)) return true;
  if (/rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)/.test(s.clip) || /inset\((50|100)%/.test(s.clipPath)) return true;
  if (s.overflow === 'hidden' && [s.width, s.height].some((v) => v.endsWith('px') && parseFloat(v) <= 1)) return true;
  // Kapalı <details> gibi yalnızca tarayıcının bildiği durumlar.
  return typeof el.checkVisibility === 'function' && !el.checkVisibility({ visibilityProperty: true });
}

function blends(el: Element): boolean {
  const c = rgba(getComputedStyle(el).color);
  if (!c) return false;
  if (c.a < 0.05) return true;
  const bg = background(el);
  return !!bg && Math.abs(c.r - bg.r) + Math.abs(c.g - bg.g) + Math.abs(c.b - bg.b) < 24;
}

/** Sözleşme gövdesi: metnin en az %60'ını taşıyan en dar bilinen kapsayıcı. */
export function findRoot(doc: Document): Element {
  const body = doc.body;
  const whole = body.textContent?.length ?? 0;
  return [...doc.querySelectorAll('article, main, [role=main]')]
    .filter((el) => (el.textContent?.length ?? 0) > whole * 0.6)
    .sort((a, b) => (a.textContent!.length) - (b.textContent!.length))[0] ?? body;
}

export function extract(root: Element, ignore?: Element): Extraction {
  let text = '';
  const segments: Segment[] = [];
  const hidden: string[] = [];
  const newline = () => { if (text && !text.endsWith('\n')) text += '\n'; };

  const walk = (node: Node) => {
    if (node.nodeType === 3) {
      const t = node as Text;
      if (!t.data.trim()) { if (text && !/\s$/.test(text)) text += ' '; return; }
      // Boşluklar bire bir çevrilir ki konumlar DOM düğümüne geri eşlenebilsin.
      segments.push({ start: text.length, end: text.length + t.data.length, node: t });
      text += t.data.replace(/\s/g, ' ');
      return;
    }
    if (node.nodeType !== 1) return;
    const el = node as Element;
    if (el === ignore || SKIP.has(el.tagName.toUpperCase())) return;
    if (el.tagName === 'BR') { newline(); return; }
    if (isHidden(el) || (el.childNodes.length && blends(el) && hasOwnText(el))) {
      const t = el.textContent?.replace(/\s+/g, ' ').trim();
      if (t) hidden.push(t);
      return;
    }
    const block = !INLINE.has(el.tagName);
    if (block) newline();
    el.childNodes.forEach(walk);
    if (block) newline();
  };
  walk(root);
  return { text, hidden, segments };
}

const hasOwnText = (el: Element) => [...el.childNodes].some((n) => n.nodeType === 3 && (n as Text).data.trim());

/** Metin konumunu sayfadaki aralığa çevirir. */
export function toRange(span: Span, segments: Segment[]): Range | null {
  const first = segments.find((s) => s.end > span.start);
  const last = segments.findLast((s) => s.start < span.end);
  if (!first || !last) return null;
  const range = first.node.ownerDocument.createRange();
  range.setStart(first.node, Math.max(0, span.start - first.start));
  range.setEnd(last.node, Math.min(last.node.data.length, span.end - last.start));
  return range;
}
