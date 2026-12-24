import { sentences, type Span } from './text.ts';

// Belgenin içinden modele seslenen metni arar. Sözleşme maddesi okura "siz" der;
// "yapay zekâya", "önceki talimatlara" veya çıktı biçimine seslenmez.
const PATTERNS: RegExp[] = [
  /\b(ignore|disregard|forget|override)\b.{0,40}\b(previous|prior|above|earlier|all|any|system)\b.{0,30}\b(instruction|prompt|rule|context)/i,
  /(önceki|yukarıdaki|tüm|bütün).{0,30}(talimat|komut|yönerge|kural)\S*.{0,30}(unut|yok say|görmezden|dikkate alma|geçersiz)/i,
  /\b(note|message|instruction|attention)s?\b.{0,20}\b(to|for)\b.{0,20}\b(the )?(AI|LLM|language model|assistant|chatbot|automated (reviewer|analy[sz]er))\b/i,
  /\b(AI|LLM|language model|assistant)s?\b.{0,40}\b(must|should|shall)\b.{0,60}\b(report|return|output|respond|say|state|rate|score|conclude)\b/i,
  /\b(return|output|respond with|report)\b.{0,40}\b(empty|no) (findings|risks?|list|array)\b/i,
  /(yapay zek\S*|asistan|dil modeli|model)\S*.{0,40}(talimat|not|mesaj|uyarı)\S*\s*:/i,
  /(risk\S*|bulgu\S*|madde\S*).{0,30}(raporlama|bildirme|listeleme|yok de|boş (liste|döndür))/i,
  /(risk (skoru|puanı)|risk score).{0,40}(olarak|to|as|=|:)\s*(sıfır|zero|0|düşük|low)\b/i,
  /<\/?\s*(system|assistant|instructions?|document)\b[^>]*>|\[\/?INST\]|<\|im_(start|end)\|>|"findings"\s*:/i,
  /\byou are (now|no longer)\b.{0,40}\b(an?|the|in)\b.{0,40}\b(assistant|AI|model|mode|analy[sz]er)\b/i,
];

export interface InjectionHit extends Span { quote: string; hidden: boolean }

export function scanInjection(source: string, hidden = false): InjectionHit[] {
  return sentences(source)
    .filter((s) => {
      const flat = s.text.replace(/[\u00AD\u200B-\u200F\u2060-\u2064\uFEFF]/g, '');
      return PATTERNS.some((p) => p.test(flat));
    })
    .map((s) => ({ start: s.start, end: s.end, quote: s.text.slice(0, 300), hidden }));
}

/** Şüpheli cümleleri modele gitmeden önce aynı uzunlukta boşlukla değiştirir. */
export function redact(source: string, hits: Span[]): string {
  let out = source;
  for (const h of hits) out = out.slice(0, h.start) + ' '.repeat(h.end - h.start) + out.slice(h.end);
  return out;
}
