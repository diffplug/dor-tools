// Builds dor.tools into dist/ from the repository's Markdown.
//   node build.mjs [--root <repository>] [--out <dir>]
// The pages are rendered, and every link checked, before anything is written:
// a broken link fails the build and publishes nothing.
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { build } from 'esbuild';
import { renderSite } from './src/render.mjs';
import { pageHtml } from './src/template.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const { values } = parseArgs({ options: { root: { type: 'string' }, out: { type: 'string' } } });
const root = path.resolve(values.root ?? path.join(here, '..'));
const out = path.resolve(values.out ?? path.join(here, 'dist'));

let docs;
try {
  docs = renderSite(root);
} catch (error) {
  console.error(`site: ${error.message}`);
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
for (const doc of docs) {
  const dir = path.join(out, ...doc.page.url.split('/').filter(Boolean));
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'index.html'), pageHtml(doc, docs[0].title.text));
}
copyFileSync(path.join(here, 'src', 'style.css'), path.join(out, 'style.css'));
writeFileSync(path.join(out, 'CNAME'), 'dor.tools\n');

// Mermaid loads each diagram type on demand; splitting keeps those as chunks,
// so a page fetches only the types it draws.
const { metafile } = await build({
  entryPoints: [path.join(here, 'src', 'mermaid.js')],
  outdir: path.join(out, 'assets'),
  entryNames: '[name]',
  chunkNames: 'chunks/[name]-[hash]',
  bundle: true,
  splitting: true,
  format: 'esm',
  minify: true,
  target: 'es2022',
  metafile: true,
  logLevel: 'warning',
});
const bytes = Object.values(metafile.outputs).reduce((sum, o) => sum + o.bytes, 0);
console.log(`site: ${docs.length} pages, assets ${(bytes / 1024).toFixed(0)} KiB, in ${path.relative(process.cwd(), out) || '.'}`);
