// The page shell around a rendered Markdown body: header, table of contents,
// footer. It holds site chrome only; every sentence of content comes from the
// Markdown.
import { escapeHtml, REPO } from './render.mjs';
import { CARET_DOWN, HISTORY, PACKAGE, PLUGS_CONNECTED, STOREFRONT } from './icons.mjs';
import { WRENCH_PATH } from './wrench.mjs';

// Same-origin only; Mermaid writes inline <style> into its SVG.
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'";

// GitHub's mark (Octicons mark-github), inline: the CSP loads no remote images.
const GITHUB_MARK = '<svg aria-hidden="true" focusable="false" viewBox="0 0 16 16" width="18" height="18"><path fill="currentColor" d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"/></svg>';

const icon = (d) => `<svg class="icon" aria-hidden="true" focusable="false" viewBox="0 0 256 256"><path fill="currentColor" d="${d}"/></svg>`;

// The header's links. The three packages share one menu; each package's
// changelog counts as part of its package.
const NAV = [
  { label: 'Showcase', icon: STOREFRONT, url: '/showcase/', className: 'showcase' },
  { label: 'Protocol', icon: PLUGS_CONNECTED, url: '/protocol/' },
  {
    label: 'Packages',
    icon: PACKAGE,
    items: [
      { label: '@dor-tools/api', url: '/api/', covers: ['/api/changelog/'] },
      { label: '@dor-tools/scaffold', url: '/scaffold/' },
      { label: '@dor-tools/suite', url: '/suite/' },
    ],
  },
  { label: 'Changelog', icon: HISTORY, url: '/changelog/' },
];

const isAt = (item, url) => item.url === url || (item.covers ?? []).includes(url);
const current = (on) => (on ? ' aria-current="page"' : '');

function navHtml(url) {
  return NAV.map((item) => {
    const label = `${icon(item.icon)}<span>${item.label}</span>`;
    const cls = item.className ? ` class="${item.className}"` : '';
    if (!item.items) return `<li><a${cls} href="${item.url}"${current(isAt(item, url))}>${label}</a></li>`;
    const links = item.items
      .map((sub) => `<li><a href="${sub.url}"${current(isAt(sub, url))}>${sub.label}</a></li>`)
      .join('');
    const here = item.items.some((sub) => isAt(sub, url)) ? ' data-current' : '';
    const caret = icon(CARET_DOWN).replace('class="icon"', 'class="icon caret"');
    return `<li><details class="menu"${here}><summary>${icon(item.icon)}<span>${item.label}${caret}</span></summary><ul>${links}</ul></details></li>`;
  }).join('');
}

const MARK = `<svg class="mark" aria-hidden="true" focusable="false" viewBox="0 0 256 256"><path fill="currentColor" d="${WRENCH_PATH}"/></svg>`;

// The home page's comic, copied from Dormouse's website (demo-tool/dor-tools.webp).
const HERO = '<figure class="hero"><img src="/dor-tools.webp" width="960" height="1200" alt="A comic: a dormouse stands at a table. On it are a tablet showing a muddled sequence diagram between USER, APP and DB, a mouse pointer made of bread, and a mousetrap labelled :q!. Behind, a laptop showing a terminal sits on a hill."></figure>\n';

export function pageHtml(doc, siteName) {
  const { page, title, body, toc, diagrams, description } = doc;
  const hero = page.url === '/';
  const fullTitle = page.url === '/' ? title.text : `${title.text} · ${siteName}`;
  const github = `${REPO}/blob/main/${page.source}`;
  const nav = navHtml(page.url);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="color-scheme" content="light dark">
<title>${escapeHtml(fullTitle)}</title>
<meta name="description" content="${escapeHtml(description)}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/style.css">
<script type="module" src="/assets/site.js"></script>
${diagrams ? '<script type="module" src="/assets/mermaid.js"></script>\n' : ''}</head>
<body>
<a class="skip" href="#content">Skip to content</a>
<header class="site">
<div class="bar">
<a class="brand" href="/"${page.url === '/' ? ' aria-current="page"' : ''}>${MARK}${escapeHtml(siteName)}</a>
<div class="bar-end">
<nav aria-label="Site"><ul>${nav}</ul></nav>
<a class="github" href="${github}">${GITHUB_MARK}View on GitHub</a>
</div>
</div>
</header>
<main id="content" class="layout${toc.length ? ' has-toc' : ''}${hero ? ' has-hero' : ''}">
<h1 id="${title.id}" class="title">${title.html}</h1>
${hero ? HERO : ''}${tocHtml(toc)}<article class="prose">
${body}</article>
</main>
<footer class="site">
<div class="bar">
<a href="${REPO}/blob/main/LICENSE">MIT License</a>
<a href="${REPO}">diffplug/dor-tools on GitHub</a>
<a href="${github}">Page source</a>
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
  let items = '';
  let depth = top;
  headings.forEach((h, i) => {
    if (h.level > depth) items += '<ol>'.repeat(h.level - depth);
    else if (i) items += `</li>${'</ol></li>'.repeat(depth - h.level)}`;
    depth = h.level;
    items += `<li><a href="#${h.id}">${unlink(h.html)}</a>`;
  });
  return `<nav class="toc" aria-label="On this page">\n<p class="toc-title" aria-hidden="true">On this page</p>\n<ol>${items}</li>${'</ol></li>'.repeat(depth - top)}</ol>\n</nav>\n`;
}
