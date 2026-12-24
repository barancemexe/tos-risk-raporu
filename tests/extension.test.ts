import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProviderError } from '../src/core/analyze.ts';
import { locate, normalize } from '../src/core/text.ts';
import { isSafeExpander } from '../src/extension/expand.ts';
import { extract, findRoot, toRange } from '../src/extension/extract.ts';
import { createProvider } from '../src/providers/index.ts';
import { page } from './helpers.ts';

describe('metin yakalama', () => {
  it('blokları ayırır, satır içi öğeleri birleştirir, menü ve betiği atlar', () => {
    const e = extract(findRoot(page('<nav>Menü</nav><h1>Terms</h1><p>We <b>may</b> change\n  this.</p><script>x()</script><ul><li>One</li><li>Two</li></ul>')));
    expect(normalize(e.text).text).toBe('Terms We may change this. One Two');
    expect(e.text).not.toContain('x()');
  });
  it('alıntıyı birden çok düğüme yayılan DOM aralığına çevirir', () => {
    const e = extract(findRoot(page('<p>First. We <b>may</b> change this. Last.</p>')));
    const span = locate('We may change this.', normalize(e.text))!;
    expect(toRange(span, e.segments)!.toString()).toBe('We may change this.');
  });
});

describe('page-agent tıklama kuralı', () => {
  it('yalnızca kapalı bölüm düğmelerine izin verir', () => {
    const d = page(`<main><button id="ok" aria-expanded="false">Devamı</button><details><summary id="ok2">Ek</summary>x</details>
      <button id="n1">Kabul et</button><a id="n2" href="/sil" role="button" aria-expanded="false">Sil</a>
      <form><button id="n3" aria-expanded="false">Gönder</button></form><button id="n4" aria-expanded="true">Kapat</button>
      <button id="n5" aria-expanded="false" aria-haspopup="menu">Menü</button></main><button id="n6" aria-expanded="false">Dışarıda</button>`);
    const root = d.querySelector('main')!;
    const allowed = [...d.querySelectorAll('[id]')].filter((el) => isSafeExpander(el, root)).map((el) => el.id);
    expect(allowed).toEqual(['ok', 'ok2']);
  });
});

describe('sağlayıcılar', () => {
  afterEach(() => vi.unstubAllGlobals());
  const request = { system: 's', user: 'u', schema: { type: 'object' } };
  const sse = (...events: unknown[]) => new Response(events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });

  it('Gemini: şemayı gönderir, anahtarı adrese koymaz, parçaları birleştirir', async () => {
    const f = vi.fn(async (_url: string, _init: RequestInit) => sse(
      { candidates: [{ content: { parts: [{ text: 'düşünce', thought: true }, { text: '{"findings"' }] } }] },
      { candidates: [{ content: { parts: [{ text: ':[]}' }] }, finishReason: 'STOP' }] }));
    vi.stubGlobal('fetch', f);
    expect(await createProvider({ provider: 'gemini', apiKey: 'GIZLI' }).complete(request)).toBe('{"findings":[]}');
    const [url, init] = f.mock.calls[0]!;
    expect(url).not.toContain('GIZLI');
    expect(JSON.parse(init.body as string).generationConfig.responseJsonSchema).toEqual(request.schema);
  });
  it('Gemini: yarım yanıtı ve sınır hatasını ayırır', async () => {
    vi.stubGlobal('fetch', async () => sse({ candidates: [{ content: { parts: [{ text: '{' }] }, finishReason: 'MAX_TOKENS' }] }));
    await expect(createProvider({ provider: 'gemini', apiKey: 'x' }).complete(request)).rejects.toThrow('yarım');
    vi.stubGlobal('fetch', async () => new Response('', { status: 429 }));
    await expect(createProvider({ provider: 'gemini', apiKey: 'x' }).complete(request)).rejects.toBeInstanceOf(ProviderError);
  });
  it('Claude: akıştan son metni alır, şemayı output_config ile gönderir', async () => {
    let body: any;
    const event = (type: string, data: object) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
    vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
      body = JSON.parse(init.body as string);
      return new Response([
        event('message_start', { message: { id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } }),
        event('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }),
        event('content_block_delta', { index: 0, delta: { type: 'text_delta', text: '{"findings":[]}' } }),
        event('content_block_stop', { index: 0 }),
        event('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 5 } }),
        event('message_stop', {}),
      ].join(''), { headers: { 'content-type': 'text/event-stream' } });
    });
    expect(await createProvider({ provider: 'anthropic', apiKey: 'x' }).complete(request)).toBe('{"findings":[]}');
    expect(body).toMatchObject({ model: 'claude-opus-5-6', output_config: { format: { type: 'json_schema' } }, fallbacks: 'default' });
    expect(body.temperature).toBeUndefined();
  });
});
