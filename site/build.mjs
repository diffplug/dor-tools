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
import { FAVICON_SVG } from './src/wrench.mjs';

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
// Cloudflare Pages answers an unknown path with a top-level 404.html and status
// 404. Without one it treats the site as a single-page app and serves the home
// page, with status 200, for every path.
const notFound = {
  page: { url: '/404.html', source: 'site/build.mjs' },
  title: { id: 'not-found', text: 'Page not found', html: 'Page not found' },
  body: '<p>Nothing is published at this address. <a href="/">Go to the home page.</a></p>\n',
  toc: [],
  diagrams: false,
  description: 'Page not found',
};
writeFileSync(path.join(out, '404.html'), pageHtml(notFound, docs[0].title.text));
// Each image a page shows, served from its own path in the repository.
for (const file of new Set(docs.flatMap((doc) => [...doc.assets]))) {
  mkdirSync(path.join(out, path.dirname(file)), { recursive: true });
  copyFileSync(path.join(root, file), path.join(out, file));
}
copyFileSync(path.join(here, 'src', 'style.css'), path.join(out, 'style.css'));
copyFileSync(path.join(here, 'src', 'dor-tools.webp'), path.join(out, 'dor-tools.webp'));
writeFileSync(path.join(out, 'favicon.svg'), FAVICON_SVG);

// Mermaid loads each diagram type on demand; splitting keeps those as chunks,
// so a page fetches only the types it draws. site.js runs on every page.
await build({
  entryPoints: [path.join(here, 'src', 'mermaid.js'), path.join(here, 'src', 'site.js')],
  outdir: path.join(out, 'assets'),
  bundle: true,
  splitting: true,
  format: 'esm',
  minify: true,
  target: 'es2022',
});
console.log(`site: ${docs.length} pages in ${out}`);
