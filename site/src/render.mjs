// Renders the repository's Markdown into page bodies. The Markdown is the only
// source of the text: this module adds structure (title, heading ids, table of
// contents) and rewrites links, and never adds prose of its own.
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { micromark } from 'micromark';
import { gfmTable, gfmTableHtml } from 'micromark-extension-gfm-table';

export const REPO = 'https://github.com/diffplug/dor-tools';

/** Each published page: its source, relative to the repository root, and its URL. */
export const PAGES = [
  { source: 'README.md', url: '/' },
  { source: 'PROTOCOL.md', url: '/protocol/', nav: 'Protocol' },
  { source: 'api/README.md', url: '/api/', nav: 'api' },
  { source: 'scaffold/README.md', url: '/scaffold/', nav: 'scaffold' },
  { source: 'suite/README.md', url: '/suite/', nav: 'suite' },
  { source: 'CHANGELOG.md', url: '/changelog/', nav: 'Changelog' },
];

// A page this long gets a table of contents.
const TOC_MIN_WORDS = 1000;

// micromark escapes exactly these four characters in text and attributes.
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const UNESCAPES = Object.fromEntries(Object.entries(ESCAPES).map(([c, e]) => [e, c]));
export const escapeHtml = (text) => text.replace(/[&<>"]/g, (c) => ESCAPES[c]);
const decode = (html) => html.replace(/&(amp|lt|gt|quot);/g, (e) => UNESCAPES[e]);
export const textOf = (html) => decode(html.replace(/<[^>]*>/g, ''));

/**
 * GitHub's heading slug: lowercase, keep letters, digits, `_`, `-` and spaces,
 * spaces to `-`, and a repeat numbered `-1`, `-2`. The Markdown's own links are
 * written for GitHub, so they must land on the same ids here.
 */
export function slug(text, seen) {
  const base = text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '').replace(/ /g, '-');
  let id = base;
  for (let n = 1; seen.has(id); n++) id = `${base}-${n}`;
  seen.add(id);
  return id;
}

/**
 * Renders every page, then resolves every link. Throws, naming each one, if a
 * relative link names no file or a fragment names no heading, so a broken link
 * is never published.
 */
export function renderSite(root) {
  const docs = PAGES.map((page) => renderDoc(root, page));
  const bySource = new Map(docs.map((doc) => [doc.page.source, doc]));
  const errors = [];
  for (const doc of docs) doc.body = resolveLinks(root, doc, bySource, errors);
  if (errors.length) throw new Error(`broken links:\n  ${errors.join('\n  ')}`);
  return docs;
}

function renderDoc(root, page) {
  const markdown = readFileSync(path.join(root, page.source), 'utf8');
  // micromark escapes raw HTML and drops dangerous URL schemes by default, so
  // every tag in its output is one it wrote: the rewrites below rely on that.
  let body = micromark(markdown, { extensions: [gfmTable()], htmlExtensions: [gfmTableHtml()] });
  const ids = new Set();
  const headings = [];
  let title;
  body = body.replace(/<h([1-6])>([\s\S]*?)<\/h\1>\n?/g, (_, level, inner) => {
    const id = slug(textOf(inner), ids);
    if (level === '1' && !title) {
      title = { id, html: inner, text: textOf(inner) };
      return '';
    }
    headings.push({ level: Number(level), id, html: inner });
    return `<h${level} id="${id}">${inner}<a class="anchor" href="#${id}" aria-label="Link to this section"></a></h${level}>\n`;
  });
  if (!title) throw new Error(`${page.source}: no top-level # title`);

  let diagrams = 0;
  body = body
    .replace(/<table>/g, '<div class="scroll"><table>')
    .replace(/<\/table>/g, '</table></div>')
    .replace(/<pre><code class="language-mermaid">[\s\S]*?<\/code><\/pre>/g, (pre) => {
      diagrams++;
      return `<figure class="diagram">${pre}</figure>`;
    });

  const words = textOf(body).split(/\s+/).filter(Boolean).length;
  const toc = words >= TOC_MIN_WORDS ? headings.filter((h) => h.level <= 3) : [];
  const lead = body.replace(/<blockquote>[\s\S]*?<\/blockquote>/g, '').match(/<p>([\s\S]*?)<\/p>/);
  const description = lead ? textOf(lead[1]).replace(/\s+/g, ' ') : title.text;
  ids.add(title.id);
  return { page, title, body, ids, toc, diagrams, description };
}

function resolveLinks(root, doc, bySource, errors) {
  const fail = (href, why) => errors.push(`${doc.page.source}: (${href}) ${why}`);
  return doc.body
    .replace(/<img src="([^"]*)"/g, (match, raw) => {
      if (!isAbsoluteUrl(decode(raw))) fail(decode(raw), 'is a local image, which the site does not publish');
      return match;
    })
    .replace(/<a href="([^"]*)"/g, (match, raw) => {
      const href = decode(raw);
      if (isAbsoluteUrl(href)) return match;
      const hash = href.indexOf('#');
      const target = hash < 0 ? href : href.slice(0, hash);
      const fragment = hash < 0 ? '' : href.slice(hash);
      let url;
      let targetDoc = doc;
      if (target) {
        const file = path.posix.normalize(
          target.startsWith('/') ? decodeURIComponent(target).slice(1) : path.posix.join(path.posix.dirname(doc.page.source), decodeURIComponent(target)),
        ).replace(/\/$/, '');
        if (file === '..' || file.startsWith('../') || !existsSync(path.join(root, file))) {
          fail(href, 'names no file in the repository');
          return match;
        }
        const isDir = statSync(path.join(root, file)).isDirectory();
        targetDoc = bySource.get(isDir ? path.posix.join(file, 'README.md') : file);
        url = targetDoc ? targetDoc.page.url : file === '.' ? REPO : `${REPO}/${isDir ? 'tree' : 'blob'}/main/${encodeURI(file)}`;
      }
      if (targetDoc && fragment.length > 1 && !targetDoc.ids.has(decodeURIComponent(fragment.slice(1)))) {
        fail(href, `names no heading in ${targetDoc.page.source}`);
      }
      return url === undefined ? match : `<a href="${escapeHtml(url + fragment)}"`;
    });
}

const isAbsoluteUrl = (href) => /^[a-z][a-z0-9+.-]*:|^\/\//i.test(href);
