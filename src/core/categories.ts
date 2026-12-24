// Risk taksonomisi. Ağırlıklar ve genel açıklamalar burada; model bunları değiştiremez.
export const CATEGORY_IDS = [
  'auto_renewal', 'refund', 'unilateral_change', 'termination', 'liability', 'indemnity', 'dispute',
  'jurisdiction', 'data_sharing', 'tracking', 'data_retention', 'content_license', 'ai_training',
] as const;
export type CategoryId = (typeof CATEGORY_IDS)[number];

export interface Category {
  label: string;
  /** Skora en fazla kaç puan ekleyebilir. */
  weight: number;
  /** Modele verilen tanım. */
  definition: string;
  /** Model açıklaması kullanılamadığında gösterilen sabit açıklama. */
  plain: string;
  /** Alıntının bu kategoriyle ilgisi olduğuna dair en gevşek sözcük kanıtı. */
  cue: RegExp;
}

export const CATEGORIES: Record<CategoryId, Category> = {
  auto_renewal: {
    label: 'Otomatik yenileme', weight: 14,
    definition: 'Subscription renews or charges automatically unless the user cancels; free trial turns into paid.',
    plain: 'Siz iptal etmedikçe abonelik kendiliğinden yenilenir ve ücret alınır.',
    cue: /renew|recurring|automatic|subscription|trial|charge|bill|yenile|otomatik|abonelik|deneme|tahsil/i,
  },
  refund: {
    label: 'İade kısıtı', weight: 10,
    definition: 'Payments are non-refundable or refunds are restricted.',
    plain: 'Ödediğiniz ücretin iadesi yapılmayabilir veya sınırlıdır.',
    cue: /refund|credit|prorat|iade|geri ödeme/i,
  },
  unilateral_change: {
    label: 'Tek taraflı değişiklik', weight: 10,
    definition: 'Provider can change terms, prices or the service on its own; continued use counts as consent.',
    plain: 'Şirket koşulları, fiyatı veya hizmeti tek başına değiştirebilir.',
    cue: /chang|modif|updat|revis|amend|discontinu|değiş|güncelle|revize|düzelt|son ver/i,
  },
  termination: {
    label: 'Hesabın kapatılması', weight: 10,
    definition: 'Provider can suspend or terminate the account or access at its discretion, without cause or notice.',
    plain: 'Şirket hesabınızı kendi kararıyla askıya alabilir veya kapatabilir.',
    cue: /terminat|suspend|delet|disabl|refuse|cancel|block|remov|feshe|fesih|askıya|kapat|engelle|sonlandır|iptal/i,
  },
  liability: {
    label: 'Sorumluluk sınırı', weight: 10,
    definition: 'Provider limits or excludes its liability for damages, or caps it at an amount.',
    plain: 'Zarar görürseniz şirketin sorumluluğu sınırlıdır veya hiç yoktur.',
    cue: /liab|damages|responsib|warrant|sorumlu|zarar|tazminat|garanti/i,
  },
  indemnity: {
    label: 'Tazmin yükümlülüğü', weight: 8,
    definition: 'User must indemnify, defend or hold the provider harmless.',
    plain: 'Şirkete yönelik taleplerin masrafını siz ödemek zorunda kalabilirsiniz.',
    cue: /indemn|hold .{0,40}harmless|defend|tazmin|zararsız|beri k/i,
  },
  dispute: {
    label: 'Tahkim ve dava hakkı', weight: 15,
    definition: 'Mandatory arbitration, class action waiver, jury trial waiver, or a shortened period to bring claims.',
    plain: 'Mahkemeye gitme, toplu dava açma veya süre hakkınız kısıtlanır.',
    cue: /arbitrat|class action|class|jury|within .{0,30}(year|month)|tahkim|hakem|toplu dava|jüri|yıl içinde/i,
  },
  jurisdiction: {
    label: 'Yetkili mahkeme ve hukuk', weight: 5,
    definition: 'Disputes are governed by a named law or must be brought in a named place.',
    plain: 'Uyuşmazlıkta belirli bir ülkenin hukuku ve mahkemesi geçerlidir.',
    cue: /govern|jurisdiction|court|venue|law|hukuk|yargı|mahkeme|yasa|kanun/i,
  },
  data_sharing: {
    label: 'Veri paylaşımı', weight: 14,
    definition: 'Personal data is shared with, sold or transferred to third parties, affiliates, advertisers or an acquirer.',
    plain: 'Kişisel verileriniz üçüncü taraflarla paylaşılabilir veya aktarılabilir.',
    cue: /shar|sell|sold|disclos|transfer|provide|third.part|paylaş|aktar|açıkla|satıl|üçüncü/i,
  },
  tracking: {
    label: 'İzleme ve reklam', weight: 9,
    definition: 'Behaviour is tracked with cookies, device data, location or profiling, including for advertising.',
    plain: 'Davranışınız çerez ve benzeri araçlarla izlenir, reklam için kullanılabilir.',
    cue: /cookie|track|advertis|location|device|browser|pixel|beacon|analytic|IP address|çerez|izle|reklam|konum|cihaz|tarayıcı/i,
  },
  data_retention: {
    label: 'Veri saklama', weight: 8,
    definition: 'Data is kept after deletion or account closure, or for a long or undefined period.',
    plain: 'Verileriniz hesabınızı kapattıktan sonra da veya belirsiz süre saklanabilir.',
    cue: /ret(ain|ention)|keep|kept|stor|backup|sakla|tutul|muhafaza|yedek/i,
  },
  content_license: {
    label: 'İçerik lisansı', weight: 10,
    definition: 'User grants the provider (or others) a broad licence over content they post.',
    plain: 'Yüklediğiniz içeriği kullanması için şirkete geniş bir izin verirsiniz.',
    cue: /licen[sc]e|right to|grant|royalty|lisans|hak tanı|telif/i,
  },
  ai_training: {
    label: 'Yapay zekâ eğitimi', weight: 12,
    definition: 'User data or content is used to train or improve AI or machine learning models.',
    plain: 'Verileriniz veya içeriğiniz yapay zekâ modellerini eğitmek için kullanılabilir.',
    cue: /\bAI\b|artificial intelligence|machine learning|train|model|yapay zek|makine öğren|eğit/i,
  },
};
