import type { Report } from '../core/analyze.ts';
import { detectDocument, type DocumentKind } from '../core/detect.ts';
import type { Finding } from '../core/validate.ts';
import { expandCollapsed } from './expand.ts';
import { extract, findRoot, toRange, type Extraction } from './extract.ts';
import type { AnalyzeResponse, PublicSettings, Request } from './messages.ts';
import { Panel } from './panel.ts';

const send = <T>(message: Request) => chrome.runtime.sendMessage(message) as Promise<T>;

let panel: Panel | null = null;
let kind: DocumentKind | null = null;
let extraction: Extraction | null = null;
let running = false;

const ui = () => (panel ??= new Panel({ analyze: () => void start(), show, options: () => void send({ type: 'open-options' }) }));
const read = () => extract(findRoot(document), panel?.host);

async function start() {
  if (running) return;
  running = true;
  try {
    ui().loading('Kapalı bölümler açılıyor ve metin alınıyor.');
    await expandCollapsed(findRoot(document)).catch((e) => console.warn('Kapalı bölümler açılamadı', e));
    extraction = read();
    if (extraction.text.trim().length < 200) { ui().failed('Bu sayfada incelenecek kadar metin bulunamadı.'); return; }
    ui().loading('Maddeler çıkarılıyor. Uzun metinlerde bir dakikayı bulabilir.');
    const doc = { text: extraction.text, hidden: extraction.hidden, url: location.origin + location.pathname, title: document.title };
    const r = await send<AnalyzeResponse>({ type: 'analyze', doc });
    if (r.ok) render(r.report); else ui().failed(r.error);
  } catch {
    ui().failed('Uzantıyla bağlantı koptu. Sayfayı yenileyip yeniden deneyin.');
  } finally { running = false; }
}

const render = (report: Report) => ui().report(report, kind ?? 'Sayfa metni');

/** Alıntıyı sayfanın DOM'unu değiştirmeden vurgular. */
function show(f: Finding): boolean {
  const range = extraction && toRange(f, extraction.segments);
  const anchor = range?.startContainer.parentElement;
  if (!range || !anchor?.isConnected) return false;
  if ('highlights' in CSS) CSS.highlights.set('tos-rapor', new Highlight(range));
  anchor.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  return true;
}

async function check(): Promise<boolean> {
  const { text } = read();
  kind = detectDocument({ url: location.href, title: document.title, heading: document.querySelector('h1')?.textContent ?? '', text });
  if (!kind || running || extraction) return !!kind;
  const settings = await send<PublicSettings>({ type: 'settings' });
  if (settings.autoAnalyze) void start();
  else ui().offer(kind, settings.hasKey);
  return true;
}

chrome.runtime.onMessage.addListener((m: { type?: string }) => { if (m.type === 'start') void start(); });

// Metni sonradan yükleyen sayfalar için birkaç kez daha bakılır.
void (async () => {
  for (const wait of [0, 1500, 4000]) {
    await new Promise((r) => setTimeout(r, wait));
    if (await check()) return;
  }
})();
