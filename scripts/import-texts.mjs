// Eval metinlerini uzantının kullandığı metin yakalayıcıyla .txt dosyasına çevirir.
// node scripts/import-texts.mjs <indirilen-dosyalar-klasörü>
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const from = process.argv[2];
await build({ entryPoints: ['src/extension/extract.ts'], bundle: true, format: 'esm', outfile: 'node_modules/.cache/extract.mjs', logLevel: 'error' });
const { extract, findRoot } = await import(pathToFileURL('node_modules/.cache/extract.mjs').href);

const md = (s) => s
  .replace(/^---\n[\s\S]*?\n---\n/, '')
  .replace(/\{%[^%]*%\}|<\/?[a-z][^>]*>/gi, '')
  .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/^#+\s*/gm, '').replace(/^\s*[*-]\s+/gm, '').replace(/(\*\*|__|`)/g, '').replace(/(^|\s)[_*]([^_*\n]+)[_*]/g, '$1$2');

function html(s, selector) {
  const { window } = new JSDOM(s, { url: 'https://ornek.test/' });
  Object.assign(globalThis, { window, document: window.document, getComputedStyle: window.getComputedStyle.bind(window) });
  window.document.querySelectorAll('.mw-editsection, .toc, .mw-pt-languages').forEach((e) => e.remove());
  return extract(window.document.querySelector(selector) ?? findRoot(window.document)).text;
}

const FILES = {
  'github-tos': ['github-tos.md'], 'basecamp-tos': ['basecamp-tos.md'], 'basecamp-privacy': ['basecamp-privacy.md'],
  'wordpress-tos': ['wpcom-tos.html', '.entry-content'], 'automattic-privacy': ['automattic-privacy.html', '.entry-content'],
  'wikimedia-tos-tr': ['wmf-tou-tr.html', '.mw-parser-output'],
};
for (const [id, [file, selector]] of Object.entries(FILES)) {
  const raw = await readFile(join(from, file), 'utf8');
  const text = (selector ? html(raw, selector) : md(raw)).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
  await writeFile(`eval/texts/${id}.txt`, `${text}\n`);
  console.log(id, text.length);
}
