export type DocumentKind = 'Kullanım koşulları' | 'Gizlilik politikası' | 'Abonelik şartları';

const KINDS: [DocumentKind, RegExp][] = [
  ['Gizlilik politikası', /privacy|gizlilik|kvkk|kişisel veri|aydınlatma metni|data policy/i],
  ['Abonelik şartları', /subscription|billing|refund|cancellation|abonelik|üyelik (sözleşme|koşul|şart)|iade|mesafeli satış/i],
  ['Kullanım koşulları', /terms|\btos\b|conditions|user agreement|eula|legal|kullanım (koşul|şart)|kullanıcı sözleşme|hizmet (koşul|şart)|sözleşme/i],
];
const LEGAL = /\b(agree|terms|liab\w+|third part\w+|personal (data|information)|terminat\w+|governing|consent|privacy|sözleşme\w*|kişisel veri\w*|sorumlu\w*|üçüncü\w*|hüküm\w*|kabul|koşul\w*|gizlilik)/gi;

/** Adres, başlık ve hukuki sözcük yoğunluğu birlikte bakılır; tek başına adres yetmez. */
export function detectDocument(page: { url: string; title: string; heading: string; text: string }): DocumentKind | null {
  if (page.text.length < 1200) return null;
  const density = (page.text.match(LEGAL)?.length ?? 0) / (page.text.length / 1000);
  if (density < 1.5) return null;
  let path = '';
  try { path = decodeURIComponent(new URL(page.url).pathname); } catch { /* adres çözülemezse başlık yeter */ }
  for (const field of [page.heading, page.title, path]) {
    for (const [kind, re] of KINDS) if (re.test(field.replace(/[-_/]/g, ' '))) return kind;
  }
  return null;
}
