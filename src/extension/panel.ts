import type { Report } from '../core/analyze.ts';
import { CATEGORIES } from '../core/categories.ts';
import type { Finding } from '../core/validate.ts';
import css from './panel.css';

export const DISCLAIMER = 'Bu rapor hukuki tavsiye değildir. Yapay zekâ hata yapabilir, karar vermeden önce maddenin aslını okuyun.';
const SEVERITY = { high: 'Ağır', medium: 'Orta', low: 'Hafif' };

type Child = Node | string | null | false | undefined;
/** Tüm metin textContent ile yazılır; sayfadan veya modelden gelen HTML hiçbir yerde yorumlanmaz. */
function h(tag: string, props: Record<string, string | (() => void)> = {}, ...children: Child[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (typeof v === 'function') el.addEventListener(k, v);
    else el.setAttribute(k, v);
  }
  el.append(...children.filter((c): c is Node | string => !!c));
  return el;
}

export interface PanelActions { analyze(): void; show(f: Finding): boolean; options(): void }

export class Panel {
  readonly host = document.createElement('div');
  private root: ShadowRoot;
  private view = h('div');

  constructor(private actions: PanelActions) {
    this.host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;top:0;right:0;';
    this.host.dataset.tosRapor = '';
    // Kapalı gölge kök: sayfanın kendi betikleri raporu okuyamaz ve değiştiremez.
    this.root = this.host.attachShadow({ mode: __E2E__ ? 'open' : 'closed' });
    this.root.append(h('style', {}, css), this.view);
    document.documentElement.append(this.host);
  }

  private draw(...nodes: Child[]) {
    const next = h('div', { lang: 'tr' }, ...nodes);
    this.view.replaceWith(next);
    this.view = next;
  }

  private frame(title: string, ...body: Child[]) {
    this.draw(h('aside', { class: 'panel', role: 'complementary', 'aria-label': 'Sözleşme risk raporu' },
      h('header', {}, h('h1', {}, title), h('button', { class: 'close', 'aria-label': 'Raporu kapat', click: () => this.draw() }, '×')),
      h('p', { class: 'disclaimer', 'data-cy': 'disclaimer' }, DISCLAIMER),
      h('div', { class: 'body' }, ...body)));
  }

  offer(kind: string, hasKey: boolean) {
    this.draw(h('div', { class: 'offer', 'data-cy': 'offer' },
      h('p', {}, h('strong', {}, kind), ' açtınız.'),
      h('button', { class: 'primary', click: this.actions.analyze }, hasKey ? 'Risk raporu çıkar' : 'Ön tarama yap'),
      h('button', { class: 'close', 'aria-label': 'Öneriyi kapat', click: () => this.draw() }, '×')));
  }

  loading(step: string) {
    this.frame('Sözleşme okunuyor', h('p', { class: 'loading', role: 'status' }, step));
  }

  failed(message: string) {
    this.frame('Rapor çıkarılamadı', h('p', {}, message), h('button', { class: 'primary', click: this.actions.analyze }, 'Yeniden dene'));
  }

  report(r: Report, kind: string) {
    const sure = r.findings.filter((f) => f.status === 'verified');
    const unsure = r.findings.filter((f) => f.status === 'uncertain');
    this.frame(kind,
      this.score(r),
      r.injections.length > 0 && h('section', { class: 'alert', 'data-cy': 'injection' },
        h('h2', {}, 'Bu sayfa yapay zekâyı yönlendirmeye çalışıyor'),
        h('p', {}, `Modele seslenen ${r.injections.length} metin bulundu. Bunlar modele gönderilmedi.`),
        ...r.injections.slice(0, 5).map((i) => h('blockquote', {}, h('span', { class: 'tag' }, i.hidden ? 'Gizli metin' : 'Görünür metin'), ` ${i.quote}`))),
      ...r.notes.map((n) => h('p', { class: 'note' }, n)),
      r.mode === 'partial' && h('p', { class: 'note', 'data-cy': 'partial' }, `Metnin yalnızca %${r.coverage} kadarı incelenebildi. Skor eksik olabilir.`),
      r.mode !== 'rules' && h('section', { 'data-cy': 'verified' },
        h('h2', {}, `Alıntıyla doğrulanan maddeler (${sure.length})`),
        sure.length === 0 && h('p', { class: 'note' }, 'Doğrulanan riskli madde yok. Bu, metnin risksiz olduğunu göstermez.'),
        ...sure.map((f) => this.finding(f))),
      unsure.length > 0 && h('section', { 'data-cy': 'uncertain' },
        h('h2', {}, `Emin olunamayan maddeler (${unsure.length})`),
        h('p', { class: 'note' }, 'Alıntılar gerçek, yorum kesin değil. Bu maddeleri kendiniz okuyun.'),
        ...unsure.map((f) => this.finding(f))),
      r.rejected.length > 0 && h('details', { 'data-cy': 'rejected' },
        h('summary', {}, `Geçersiz sayılan iddialar (${r.rejected.length})`),
        ...r.rejected.map((x) => h('div', { class: 'rejected' }, h('strong', {}, CATEGORIES[x.category].label), h('p', {}, x.reason), h('blockquote', {}, x.quote)))),
      h('p', { class: 'meta', 'data-cy': 'meta' }, `İnceleyen: ${r.engine}. Modelin okuduğu bölüm: %${r.coverage}.`
        + (r.hiddenChars ? ` Görünmeyen ${r.hiddenChars.toLocaleString('tr')} karakter dışarıda bırakıldı.` : '')));
  }

  private score(r: Report): HTMLElement {
    if (r.mode === 'rules') {
      return h('section', { class: 'score', 'data-cy': 'score' }, h('p', { class: 'number' }, 'Skor yok'),
        h('p', {}, 'Model çalışmadı. Aşağıda yalnızca anahtar sözcüklerle işaretlenen cümleler var.'),
        h('button', { class: 'primary', click: this.actions.options }, 'API anahtarı ekle'));
    }
    const { low, high, label } = r.score;
    const bar = h('div', { class: 'bar', 'aria-hidden': 'true' }, h('i', { class: 'low' }), h('i', { class: 'high' }));
    (bar.children[0] as HTMLElement).style.width = `${low}%`;
    (bar.children[1] as HTMLElement).style.width = `${high - low}%`;
    return h('section', { class: 'score', 'data-cy': 'score' },
      h('p', { class: 'number' }, low === high ? `${low}` : `${low}–${high}`, h('small', {}, ' / 100')),
      h('p', { class: 'band' }, `Risk: ${label}`), bar,
      high > low && h('p', { class: 'note' }, `${low} puan doğrulanan maddelerden geliyor. Emin olunamayanlar da gerçekse skor ${high} olur.`));
  }

  private finding(f: Finding): HTMLElement {
    const button = h('button', { class: 'link', click: () => { if (!this.actions.show(f)) button.textContent = 'Sayfada artık bulunamıyor'; } }, 'Metinde göster');
    return h('article', { class: f.status, 'data-cy': 'finding', 'data-category': f.category },
      h('h3', {}, CATEGORIES[f.category].label, h('span', { class: `tag ${f.severity}` }, f.source === 'rule' ? 'Kural taraması' : SEVERITY[f.severity])),
      h('p', {}, f.explanation),
      h('blockquote', { 'data-cy': 'quote' }, f.quote),
      f.reasons.length > 0 && h('ul', { class: 'reasons' }, ...f.reasons.map((x) => h('li', {}, x))),
      button);
  }
}
