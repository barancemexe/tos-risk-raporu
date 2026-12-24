import { ProviderError, type Provider } from '../core/analyze.ts';
import { ModelOutputError } from '../core/schema.ts';

const STATUS: Record<number, string> = {
  400: 'Gemini isteği kabul etmedi. Anahtarı ve model adını kontrol edin.',
  401: 'Gemini API anahtarı geçersiz.',
  403: 'Bu anahtarın Gemini için izni yok.',
  404: 'Gemini modeli bulunamadı.',
  429: 'Gemini kullanım sınırı doldu, biraz sonra yeniden deneyin.',
};

interface Chunk { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[] }

export function geminiProvider({ apiKey, model, baseURL = 'https://generativelanguage.googleapis.com' }: { apiKey: string; model: string; baseURL?: string }): Provider {
  return {
    name: model,
    async complete({ system, user, schema }) {
      let body: string;
      try {
        // Akış kullanılır: servis çalışanı, 30 saniye yanıt başlamayan istekte kapatılır.
        const r = await fetch(`${baseURL}/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
          method: 'POST',
          signal: AbortSignal.timeout(180_000),
          headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: 'user', parts: [{ text: user }] }],
            generationConfig: { temperature: 0, maxOutputTokens: 32_000, responseMimeType: 'application/json', responseJsonSchema: schema },
          }),
        });
        if (!r.ok) throw new ProviderError(STATUS[r.status] ?? `Gemini servisi hata döndürdü (${r.status}).`);
        body = await r.text();
      } catch (e) {
        if (e instanceof ProviderError) throw e;
        throw new ProviderError('Gemini servisine ulaşılamadı veya yanıt zaman aşımına uğradı.');
      }
      let text = '';
      let finish: string | undefined;
      for (const line of body.split(/\r?\n/)) {
        if (!line.startsWith('data:')) continue;
        let part: Chunk;
        try { part = JSON.parse(line.slice(5)); } catch { throw new ModelOutputError('Gemini yanıtı okunamadı.'); }
        const candidate = part.candidates?.[0];
        text += candidate?.content?.parts?.filter((p) => !p.thought).map((p) => p.text ?? '').join('') ?? '';
        finish = candidate?.finishReason ?? finish;
      }
      if (finish !== 'STOP') throw new ModelOutputError(`Gemini yanıtı yarım kaldı (${finish ?? 'neden yok'}).`);
      return text;
    },
  };
}
