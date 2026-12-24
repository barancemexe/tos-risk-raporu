import { analyze, type PageDocument } from '../core/analyze.ts';
import { createProvider } from '../providers/index.ts';
import type { AnalyzeResponse, PublicSettings, Request } from './messages.ts';
import { loadSettings } from './settings.ts';

const MAX_CHARS = 600_000;

function isDocument(d: unknown): d is PageDocument {
  const x = d as PageDocument;
  return !!x && typeof x.text === 'string' && x.text.length <= MAX_CHARS && typeof x.url === 'string'
    && typeof x.title === 'string' && Array.isArray(x.hidden) && x.hidden.every((h) => typeof h === 'string');
}

async function run(doc: unknown, tabId?: number): Promise<AnalyzeResponse> {
  if (!isDocument(doc)) return { ok: false, error: 'Sayfa metni okunamadı veya çok uzun.' };
  const settings = await loadSettings();
  const config = __E2E__ ?? (settings.apiKey ? settings : null);
  // Uzantı API'si çağrısı, uzun model yanıtı beklenirken servis çalışanını ayakta tutar.
  const alive = setInterval(() => void chrome.runtime.getPlatformInfo(), 20_000);
  try {
    const report = await analyze(doc, config && createProvider(config));
    if (tabId !== undefined) {
      const text = report.mode === 'rules' ? '?' : String(report.score.low);
      await chrome.action.setBadgeText({ tabId, text });
      await chrome.action.setBadgeBackgroundColor({ tabId, color: '#1f3a4d' });
    }
    return { ok: true, report };
  } catch (e) {
    console.error(e);
    return { ok: false, error: 'Rapor oluşturulurken beklenmeyen bir hata oldu.' };
  } finally { clearInterval(alive); }
}

chrome.runtime.onMessage.addListener((message: Request, sender, respond) => {
  if (sender.id !== chrome.runtime.id) return;
  if (message.type === 'analyze') { void run(message.doc, sender.tab?.id).then(respond); return true; }
  if (message.type === 'settings') {
    void loadSettings().then((s) => respond({ hasKey: !!(__E2E__ || s.apiKey), autoAnalyze: s.autoAnalyze } satisfies PublicSettings));
    return true;
  }
  if (message.type === 'open-options') void chrome.runtime.openOptionsPage();
});

// Araç çubuğu simgesi: sayfa sözleşme olarak tanınmasa da kullanıcı raporu elle başlatabilir.
chrome.action.onClicked.addListener((tab) => {
  if (tab.id !== undefined) void chrome.tabs.sendMessage(tab.id, { type: 'start' }).catch(() => {});
});
