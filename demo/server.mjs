// Demo sayfalarını ve Gemini biçiminde yerel model ucunu sunar.
// Varsayılan: kayıtlı yanıt. DEMO_LIVE=1 ve GEMINI_API_KEY ile istek gerçek Gemini'ye iletilir.
import { createServer } from 'node:http';
import { PAGES, recorded } from './sample.mjs';

const live = process.env.DEMO_LIVE === '1';
if (live && !process.env.GEMINI_API_KEY) throw new Error('DEMO_LIVE=1 için .env içinde GEMINI_API_KEY gerekir.');

export const server = createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  if (req.method === 'POST' && path.endsWith(':streamGenerateContent')) {
    let body = '';
    for await (const part of req) body += part;
    res.setHeader('content-type', 'text/event-stream');
    if (live) {
      const r = await fetch(`https://generativelanguage.googleapis.com${req.url}`, {
        method: 'POST', body, headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      });
      res.statusCode = r.status;
      res.end(await r.text());
      return;
    }
    const prompt = JSON.parse(body).contents[0].parts[0].text;
    await new Promise((r) => setTimeout(r, 1200));
    res.end(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(recorded(prompt)) }] }, finishReason: 'STOP' }] })}\n\n`);
    return;
  }
  const page = PAGES[path];
  res.statusCode = page ? 200 : 404;
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.end(page ?? '<p>Yok</p>');
});
server.listen(4600, '127.0.0.1');
