// The page shell around a rendered Markdown body: header, table of contents,
// footer. It holds site chrome only; every sentence of content comes from the
// Markdown.
import { escapeHtml, PAGES, REPO } from './render.mjs';

// Same-origin only; Mermaid writes inline <style> into its SVG.
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'";

export function pageHtml(doc, siteName) {
  const { page, title, body, toc, diagrams, description } = doc;
  const fullTitle = page.url === '/' ? title.text : `${title.text} · ${siteName}`;
  const nav = PAGES.filter((p) => p.nav)
    .map((p) => `<li><a href="${p.url}"${p.url === page.url ? ' aria-current="page"' : ''}>${p.nav}</a></li>`)
    .join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="color-scheme" content="light dark">
<title>${escapeHtml(fullTitle)}</title>
<meta name="description" content="${escapeHtml(description)}">
<link rel="icon" href="data:,">
<link rel="stylesheet" href="/style.css">
${diagrams ? '<script type="module" src="/assets/mermaid.js"></script>\n' : ''}</head>
<body>
<a class="skip" href="#content">Skip to content</a>
<header class="site">
<div class="bar">
<a class="brand" href="/"${page.url === '/' ? ' aria-current="page"' : ''}>${escapeHtml(siteName)}</a>
<nav aria-label="Site"><ul>${nav}</ul></nav>
</div>
</header>
<main id="content" class="layout${toc.length ? ' has-toc' : ''}">
<h1 id="${title.id}" class="title">${title.html}</h1>
${tocHtml(toc)}<article class="prose">
${body}</article>
</main>
<footer class="site">
<div class="bar">
<a href="${REPO}/blob/main/LICENSE">MIT License</a>
<a href="${REPO}">diffplug/dor-tools on GitHub</a>
<a href="${REPO}/blob/main/${page.source}">Page source</a>
</div>
</footer>
</body>
</html>
`;
}

// Headings may hold links; a table of contents entry is itself one, so drop them.
const unlink = (html) => html.replace(/<\/?a\b[^>]*>/g, '');

function tocHtml(headings) {
  if (!headings.length) return '';
  const top = Math.min(...headings.map((h) => h.level));
  let html = '<nav class="toc" aria-label="On this page">\n<p class="toc-title" aria-hidden="true">On this page</p>\n<ol>';
  let depth = top;
  headings.forEach((h, i) => {
    for (; depth < h.level; depth++) html += '<ol>';
    for (; depth > h.level; depth--) html += '</li></ol>';
    if (i > 0 && depth === h.level && !html.endsWith('<ol>')) html += '</li>';
    html += `<li><a href="#${h.id}">${unlink(h.html)}</a>`;
  });
  for (; depth > top; depth--) html += '</li></ol>';
  return `${html}</li></ol>\n</nav>\n`;
}
