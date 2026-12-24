import Anthropic from '@anthropic-ai/sdk';
import { ProviderError, type Provider } from '../core/analyze.ts';
import { ModelOutputError } from '../core/schema.ts';

export function anthropicProvider({ apiKey, model, baseURL }: { apiKey: string; model: string; baseURL?: string }): Provider {
  // Anahtar kullanıcınındır ve yalnızca uzantının servis çalışanında durur; sayfa ona erişemez.
  const client = new Anthropic({ apiKey, baseURL, dangerouslyAllowBrowser: true });
  return {
    name: model,
    async complete({ system, user, schema }) {
      let message;
      try {
        message = await client.beta.messages.stream({
          model,
          max_tokens: 32_000,
          system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
          messages: [{ role: 'user', content: user }],
          output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
          // Güvenlik sınıflandırıcısı reddederse istek aynı çağrıda yedek modele geçer.
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
        }).finalMessage();
      } catch (e) {
        if (e instanceof Anthropic.AuthenticationError) throw new ProviderError('Claude API anahtarı geçersiz.');
        if (e instanceof Anthropic.PermissionDeniedError) throw new ProviderError('Bu anahtarın seçilen Claude modeline izni yok.');
        if (e instanceof Anthropic.NotFoundError) throw new ProviderError(`Claude modeli bulunamadı: ${model}`);
        if (e instanceof Anthropic.RateLimitError) throw new ProviderError('Claude kullanım sınırı doldu, biraz sonra yeniden deneyin.');
        if (e instanceof Anthropic.APIConnectionError) throw new ProviderError('Claude servisine ulaşılamadı.');
        if (e instanceof Anthropic.APIError) throw new ProviderError(`Claude servisi hata döndürdü (${e.status ?? 'bilinmiyor'}).`);
        throw new ModelOutputError('Claude yanıtı okunamadı.');
      }
      if (message.stop_reason === 'refusal') throw new ProviderError('Claude bu bölümü incelemeyi reddetti.');
      if (message.stop_reason !== 'end_turn') throw new ModelOutputError(`Claude yanıtı yarım kaldı (${message.stop_reason}).`);
      const last = message.content.filter((b) => b.type === 'text').at(-1);
      if (!last) throw new ModelOutputError('Claude boş yanıt döndürdü.');
      return last.text;
    },
  };
}
