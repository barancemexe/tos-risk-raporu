# Sözleşme Risk Raporu

Bir sitenin kullanım koşullarını, gizlilik politikasını veya abonelik şartlarını açtığınızda metni yakalayan ve riskli maddeleri **orijinal cümlesiyle** gösteren Chrome uzantısı.

Raporda dört şey bulunur: risk skoru, riskli maddeler, her madde için sade Türkçe açıklama ve o maddenin metindeki alıntısı. Alıntısı metinde bulunmayan iddia geçersiz sayılır. Uygulama hukuki tavsiye vermez; bu uyarı panelin üstünde her zaman durur.

Demo: [cypress/videos/demo.cy.js.mp4](cypress/videos/demo.cy.js.mp4) (yaklaşık 1 dakika)

## Kurulum

Node 22.18 veya üstü ve Chrome 123 veya üstü gerekir.

```
npm install
npm run build
```

1. Chrome'da `chrome://extensions` sayfasını açın, Geliştirici modunu etkinleştirin.
2. "Paketlenmemiş öğe yükle" ile `dist` klasörünü seçin.
3. Uzantının seçeneklerinden sağlayıcıyı (Gemini veya Claude) seçip kendi API anahtarınızı girin.
4. Bir sözleşme sayfası açın ve "Risk raporu çıkar" düğmesine basın. Sayfa tanınmazsa araç çubuğundaki simgeye basın.

Anahtar girilmezse yalnızca kural taraması çalışır. O durumda bütün maddeler "emin olunamayan" bölümünde görünür.

## Mimari ve veri akışı

```mermaid
flowchart TD
  P[Web sayfası] --> D[detect: sözleşme mi?]
  D -->|kullanıcı düğmeye basar| X[expand: page-agent kapalı bölümleri açar]
  X --> E[extract: görünür metin ve gizli metin ayrılır]
  E -->|mesaj| I[injection: modele seslenen cümleler çıkarılır]
  I --> M[LLM: JSON şemasına uygun yanıt]
  I --> R[rules: anahtar sözcük taraması]
  M --> S[schema: zod denetimi]
  S --> V[validate: alıntı metinde var mı?]
  V --> K[score: sabit formül]
  R --> K
  K -->|mesaj| U[Panel]
```

| Bölüm | Nerede çalışır | Görevi |
|---|---|---|
| `src/extension/content.ts`, `extract.ts`, `expand.ts`, `panel.ts` | Sayfadaki içerik betiği | Metni alır, raporu gösterir. API anahtarını görmez. |
| `src/extension/background.ts`, `src/providers/` | Servis çalışanı | Anahtarı okur, modeli çağırır. |
| `src/core/` | Tarayıcıdan bağımsız | Bütün karar mantığı. Uzantı, testler ve eval aynı kodu kullanır. |

Kararların kimde olduğu:

- **Model** yalnızca aday madde önerir: kategori, ağırlık, güven, alıntı, açıklama. Şemada skor alanı yoktur.
- **Kod** alıntıyı orijinal metinde arar, açıklamayı denetler ve skoru hesaplar.
- **Skor bir aralıktır.** Alt sınır yalnızca doğrulanmış maddelerden gelir, üst sınır belirsizler de gerçekse oluşur. Her kategori bir kez, en ağır maddesiyle sayılır.

Bir madde şu durumlarda "emin olunamayan" olur: model güveni düşük bildirdiyse, alıntıda o riski gösteren bir ifade yoksa, açıklamada alıntıda geçmeyen bir sayı varsa veya maddeyi yalnızca kural taraması bulduysa. Neden, maddenin altında yazar.

### page-agent nasıl kullanılıyor?

[Alibaba page-agent](https://github.com/alibaba/page-agent)'in `@page-agent/page-controller` paketi, sayfadaki kapalı bölümleri bulup açar. Böylece akordeon içinde kalan maddeler de okunur.

page-agent'in kendi LLM döngüsü bilerek kullanılmadı. O döngüde sayfa metni modele gider ve model neye tıklanacağını seçer; kötü niyetli bir sayfa bu yolla tıklama yaptırabilir. Burada neye tıklanacağına `isSafeExpander` kuralı karar verir: bağlantılara, formlara ve iletişim kutularına dokunulmaz. Demo LLM'i de kullanılmaz.

## Güvenlik

Sözleşme metni güvenilmeyen girdidir. Prompt injection için üç katman var ve her birinin testi `tests/injection.test.ts` içinde:

1. **Gizli metin** (görünmez öğeler) modele hiç gönderilmez, ama saldırı izi için taranır.
2. **Görünür metinde** modele seslenen cümleler gönderilmeden önce çıkarılır ve kullanıcıya gösterilir.
3. **Model yine de kandırılırsa** zarar sınırlıdır: uydurma alıntı reddedilir, skor değiştirilemez, bağlantı veya hukuki tavsiye içeren açıklama atılır. Model "risk yok" derse kural taramasının buldukları belirsiz madde olarak görünür.

Diğer önlemler: panel sayfa metnini HTML olarak işlemez. Anahtar uzantının IndexedDB'sinde durur, içerik betiği buna erişemez. Uzantı kendi başına yalnızca seçilen sağlayıcının adresine istek atar; sözleşme metni oraya gider.

**Kalan riskler:**

- 2. katman desen tabanlıdır, yeni yazılmış bir saldırı cümlesini kaçırabilir.
- Kandırılan model gerçek bir maddeyi raporlamayabilir. Kural taraması bunu ancak kısmen kapatır.
- Anahtar diskte şifrelenmeden durur.
- Testler ele geçirilmiş modeli taklit eder. Gerçek bir modelin saldırıya direnci henüz ölçülmedi.

## Eval

Altı gerçek belge, 13 kategori, 104 zorunlu etiket. Bir bulgu, etiketle aynı kategoride ve aynı paragraftaysa "yakalandı" sayılır. Tartışmalı paragraflar isteğe bağlı etiketlidir; bulunursa yanlış alarm, bulunmazsa kaçırma sayılmaz.

```
npm run eval                 # kural taraması, anahtar gerekmez
npm run eval -- gemini       # gerçek model, .env içindeki anahtarla
npm run eval -- anthropic
```

`.env.example` dosyasını `.env` adıyla kopyalayıp anahtarı oraya yazın. Sonuçlar `eval/results/` altına kaydedilir.

**Şu ana kadar yalnızca kural taraması ölçüldü.** Bu, modelin geçmesi gereken taban çizgisidir, uygulamanın asıl başarısı değildir:

| Belge | Yakalanan | Kaçırılan | Yanlış alarm |
|---|---|---|---|
| automattic-privacy | 12 | 6 | 13 |
| basecamp-privacy | 5 | 5 | 7 |
| basecamp-tos | 8 | 3 | 2 |
| github-tos | 17 | 4 | 2 |
| wikimedia-tos-tr (Türkçe) | 3 | 8 | 9 |
| wordpress-tos | 23 | 10 | 3 |
| **Toplam** | **68** | **36** | **36** |

Duyarlılık %65, kesinlik %65. Altı belgenin hiçbirinde yanlış enjeksiyon uyarısı çıkmadı. Kaçırılan ve yanlış bulunan her madde [ayrıntılı sonuçta](eval/results/kural-taramasi.md) yazılı.

Taramanın zayıf yanları: tahkim maddelerinin üçünü de kaçırdı, Türkçe belgede başarısı düşük ve "We never sell your data" gibi kullanıcıyı koruyan cümleleri risk sanabiliyor.

**Etiketlerin sınırı:** Etiketleri metinleri okuyarak Claude (yapay zekâ) hazırladı, bir hukukçu denetlemedi. Kurallar metinler görülmeden önce sabitlendi ve sonuca göre ayarlanmadı.

## Test ve demo

```
npm test             # birim ve enjeksiyon testleri
npm run typecheck
npm run demo         # uzantıyı Cypress ile gerçek Chrome'da çalıştırır, videoyu kaydeder
npm run demo:page    # demo sayfalarını http://localhost:4600 adresinde açar
```

Demo üç sahnedir: GitHub sözleşmesinde mutlu yol, muğlak bir sözleşmede belirsizlik ve gizli talimat içeren bir sayfa. Uzantı, servis çalışanı ve doğrulama gerçektir; **model yanıtları kayıttan gelir**, böylece video her seferinde aynı çıkar. İkinci sahnedeki iki model hatası (uydurma "10 yıl" ve metinde olmayan tahkim alıntısı) bilerek konmuştur. "Örnek Fit" kurgudur. `DEMO_LIVE=1` ve `GEMINI_API_KEY` ortam değişkenleriyle istekler gerçek Gemini'ye gider; o durumda kayda göre yazılmış denetimler tutmayabilir.

## Eval metinlerinin lisansları

Metinler düz metne çevrildi, başka değişiklik yapılmadı.

| Dosya | Kaynak | Lisans |
|---|---|---|
| github-tos | [GitHub](https://github.com/github/docs/blob/main/content/site-policy/github-terms/github-terms-of-service.md) | CC0 1.0 / CC BY 4.0 |
| basecamp-tos, basecamp-privacy | [37signals](https://github.com/basecamp/policies) | CC BY 4.0 |
| wordpress-tos | [Automattic](https://wordpress.com/tos/) | CC BY-SA 4.0 |
| automattic-privacy | [Automattic](https://automattic.com/privacy/) | CC BY-SA 4.0 |
| wikimedia-tos-tr | [Wikimedia Foundation](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use/tr) | CC BY-SA 4.0 |
