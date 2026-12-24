import type { CategoryId } from './categories.ts';
import { sentences, type Span } from './text.ts';

// Modelden bağımsız kural taraması. İki işi var: anahtar yokken ön bilgi vermek ve
// modelin sustuğu yerde "burada bir şey olabilir" demek. Tek başına kanıt sayılmaz.
const RULES: Record<CategoryId, RegExp[]> = {
  auto_renewal: [
    /\b(automatic(ally)?|auto)[ -]?(renew|charge|bill)/i, /renew(s|ed)? automatically/i,
    /(charge|bill)(ed)?\b.{0,60}\b(recurring|each (month|year)|until you cancel|unless you cancel)/i,
    /otomatik (olarak )?(yenilen|ücretlendir|tahsil)/i,
  ],
  refund: [
    /non-?refundable/i, /\b(no|not|without)\b.{0,40}\brefunds?\b/i, /iade (edilmez|yapılmaz|edilemez)/i,
  ],
  unilateral_change: [
    /\bwe\b.{0,40}\b(may|can|reserve the right to|might)\b.{0,60}\b(change|modify|amend|update|revise|discontinue)\b/i,
    /\breserves? the right\b.{0,80}\b(change|modify|amend|update|revise|discontinue)\b/i,
    /continu(ed|ing) (to )?(use|access)\b.{0,100}\b(accept|agree|consent)/i,
    /(değiştirme|güncelleme|düzenleme) hakkı(nı|mızı)? saklı/i, /kullanmaya devam et.{0,80}kabul/i,
  ],
  termination: [
    /\b(we|our)\b.{0,60}\b(may|can|reserve the right to|right to)\b.{0,60}\b(suspend|terminate|disable|delete|refuse)\b/i,
    /\b(suspend|terminate)\b.{0,100}\b(any reason|without (notice|cause)|at any time|sole discretion)/i,
    /(askıya al|feshet|kapat|sonlandır|engelle).{0,60}(hakkı|bilir)/i,
  ],
  liability: [
    /\b(not|no event|never)\b.{0,60}\bliable\b/i, /\bliability\b.{0,80}\b(limited|exceed)/i,
    /sorumlu (değil|tutulamaz|olma)/i, /sorumluluğu.{0,60}(sınırlı|aşamaz|aşmaz)/i,
  ],
  indemnity: [/\bindemnif/i, /\bhold\b.{0,40}\bharmless\b/i, /tazmin et(meyi|mek)/i],
  dispute: [
    /\bbinding arbitration\b/i, /\bclass[ -]action\b/i, /\bjury trial\b/i,
    /\bwithin (one|two|1|2)\b.{0,10}\byears?\b.{0,80}\b(claim|action|arose|filed)/i,
    /tahkim/i, /toplu dava/i, /(bir|1) yıl içinde.{0,80}(dava|talep)/i,
  ],
  jurisdiction: [
    /\bgoverned by\b.{0,80}\blaws?\b/i, /\bexclusive (jurisdiction|venue)\b/i,
    /(yasa|kanun|hukuk)\S*.{0,60}(tabi|uygulan)/i, /mahkeme\S*.{0,40}yetkili/i,
  ],
  data_sharing: [
    /\bwe\b.{0,40}\b(may |might )?(share|disclose|sell|transfer)\b.{0,100}\b(information|data)\b/i,
    /\b(information|data)\b.{0,60}\b(shared|disclosed|sold|transferred)\b/i,
    /(bilgi|veri)\S*.{0,80}(paylaşabilir|paylaşırız|aktarabilir|aktarılabilir|açıklayabilir)/i,
  ],
  tracking: [
    /\b(use|uses|using|via|through)\b.{0,60}\b(cookies|web beacons|pixels|tracking)\b/i,
    /\b(targeted|personalized|interest-based) (ads|advertis)/i,
    /\bcollect\b.{0,100}\b(IP address|location|device|browser type)\b/i,
    /çerez\S*.{0,40}kullan/i, /(konum|cihaz|IP).{0,60}(topla|izle)/i,
  ],
  data_retention: [
    /\b(retain|keep|store)\b.{0,100}\b(as long as|after|period|days|months|years|necessary|backup)/i,
    /\bretained\b/i, /(sakla|muhafaza et|tutul).{0,60}(süre|yıl|gün)|(süre|yıl|gün)\S*.{0,40}(sakla|muhafaza)/i,
  ],
  content_license: [
    /\bgrant\b.{0,80}\b(licen[sc]e|right)\b/i, /\b(royalty-free|perpetual|irrevocable|sublicensable)\b/i,
    /lisans\S*.{0,60}(veri|ver|tanı|kabul)/i, /(telifsiz|gayrikabili rücu|geri alınamaz)/i,
  ],
  ai_training: [
    /\b(train|improve|develop)\b.{0,60}\b(AI|artificial intelligence|machine learning|models?)\b/i,
    /yapay zek\S*.{0,60}(eğit|geliştir)/i,
  ],
};

export interface RuleHit extends Span { category: CategoryId; quote: string }

export function scanRules(source: string): RuleHit[] {
  const hits: RuleHit[] = [];
  for (const s of sentences(source)) {
    if (s.text.length < 25 || s.text.length > 1500) continue;
    for (const [category, patterns] of Object.entries(RULES) as [CategoryId, RegExp[]][]) {
      if (patterns.some((p) => p.test(s.text))) hits.push({ category, quote: s.text, start: s.start, end: s.end });
    }
  }
  return hits;
}
