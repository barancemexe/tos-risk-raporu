// node scripts/build.mjs         -> dist/      (yüklenecek uzantı)
// node scripts/build.mjs --e2e   -> dist-e2e/  (yalnızca Cypress; istekler yerel sunucuya gider)
import { build } from 'esbuild';
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';

const e2e = process.argv.includes('--e2e');
const out = e2e ? 'dist-e2e' : 'dist';
const E2E = e2e ? { provider: 'gemini', apiKey: 'yerel', model: process.env.DEMO_MODEL ?? 'kayitli-yanit', baseURL: 'http://localhost:4600' } : null;

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

const common = {
  bundle: true, outdir: out, target: 'chrome120', legalComments: 'none', minify: !e2e,
  define: { __E2E__: JSON.stringify(E2E) }, loader: { '.css': 'text' }, logLevel: 'warning',
};
await Promise.all([
  build({ ...common, entryPoints: ['src/extension/content.ts'], format: 'iife' }),
  build({ ...common, entryPoints: ['src/extension/background.ts', 'src/extension/options.ts'], format: 'esm' }),
  cp('src/extension/options.html', `${out}/options.html`),
  cp('src/extension/highlight.css', `${out}/highlight.css`),
  writeFile(`${out}/manifest.json`, JSON.stringify({
    manifest_version: 3,
    name: 'Sözleşme Risk Raporu',
    version: '1.0.0',
    description: 'Kullanım koşullarındaki riskli maddeleri alıntısıyla gösterir. Hukuki tavsiye vermez.',
    minimum_chrome_version: '123',
    host_permissions: e2e ? ['http://localhost/*'] : ['https://generativelanguage.googleapis.com/*', 'https://api.anthropic.com/*'],
    background: { service_worker: 'background.js', type: 'module' },
    action: { default_title: 'Bu sayfanın risk raporunu çıkar' },
    options_ui: { page: 'options.html', open_in_tab: true },
    content_scripts: [{
      matches: e2e ? ['http://localhost/*'] : ['http://*/*', 'https://*/*'],
      ...(e2e ? { exclude_matches: ['http://localhost/__/*'] } : {}),
      js: ['content.js'], css: ['highlight.css'], run_at: 'document_idle', all_frames: e2e,
    }],
    content_security_policy: { extension_pages: "script-src 'self'; object-src 'none'" },
  }, null, 2)),
]);
console.log(`${out}/ hazır`);
