// Renders the repository's Markdown into page bodies. The Markdown is the only
// source of the text: this module adds structure (title, heading ids, table of
// contents) and rewrites links, and never adds prose of its own.
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { micromark } from 'micromark';
import { gfmTable, gfmTableHtml } from 'micromark-extension-gfm-table';
import { CARET_LEFT, CARET_RIGHT } from './icons.mjs';
import { imageSize } from './image-size.mjs';

export const REPO = 'https://github.com/diffplug/dor-tools';

/** Each published page: its source, relative to the repository root, and its URL. */
export const PAGES = [
  { source: 'README.md', url: '/' },
  { source: 'SHOWCASE.md', url: '/showcase/' },
  { source: 'PROTOCOL.md', url: '/protocol/' },
  { source: 'api/README.md', url: '/api/' },
  { source: 'api/CHANGELOG.md', url: '/api/changelog/' },
  { source: 'scaffold/README.md', url: '/scaffold/' },
  { source: 'suite/README.md', url: '/suite/' },
  { source: 'CHANGELOG.md', url: '/changelog/' },
];

// A page this long gets a table of contents.
const TOC_MIN_WORDS = 1000;

// The images a page may show: files in this repository, small enough to load
// quickly on a phone.
const IMAGE_TYPES = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
export const IMAGE_MAX_BYTES = 300 * 1024;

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
  for (const doc of docs) doc.body = resolveImages(root, doc, errors);
  for (const doc of docs) doc.body = pairSubtitles(doc.body);
  if (errors.length) throw new Error(`broken links and images:\n  ${errors.join('\n  ')}`);
  return docs;
}

/** The repository-relative file `href` names, from the page at `source`: GitHub
 *  resolves a link starting with `/` from the repository root. Null outside it. */
function repoFile(source, href) {
  const file = path.posix.join(href.startsWith('/') ? '.' : path.posix.dirname(source), decodeURIComponent(href));
  return file.split('/')[0] === '..' ? null : file;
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
    return `<h${level} id="${id}">${inner}<a class="anchor" href="#${id}" aria-label="Copy link to this section"></a></h${level}>\n`;
  });
  if (!title) throw new Error(`${page.source}: no top-level # title`);

  body = body
    .replaceAll('<table>', '<div class="scroll"><table>')
    .replaceAll('</table>', '</table></div>')
    .replace(/<pre><code class="language-mermaid">[\s\S]*?<\/code><\/pre>/g, '<figure class="diagram">$&</figure>');
  const diagrams = body.includes('<figure class="diagram">');

  const words = textOf(body).split(/\s+/).filter(Boolean).length;
  const toc = words >= TOC_MIN_WORDS ? headings.filter((h) => h.level <= 3) : [];
  const lead = body.replace(/<blockquote>[\s\S]*?<\/blockquote>/g, '').match(/<p>([\s\S]*?)<\/p>/);
  const description = lead ? textOf(lead[1]).replace(/\s+/g, ' ') : title.text;
  return { page, title, body, ids, toc, diagrams, description };
}

function resolveLinks(root, doc, bySource, errors) {
  const fail = (href, why) => errors.push(`${doc.page.source}: (${href}) ${why}`);
  return doc.body.replace(/<a href="([^"]*)"/g, (match, raw) => {
    const href = decode(raw);
    if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(href)) return match;
    const [, target, fragment] = /^([^#]*)(.*)/s.exec(href);
    let url = '';
    let targetDoc = doc;
    if (target) {
      const file = repoFile(doc.page.source, target);
      if (!file || !existsSync(path.join(root, file))) {
        fail(href, 'names no file in the repository');
        return match;
      }
      const isDir = statSync(path.join(root, file)).isDirectory();
      targetDoc = bySource.get(isDir ? path.posix.join(file, 'README.md') : file);
      url = targetDoc ? targetDoc.page.url : `${REPO}/${isDir ? 'tree' : 'blob'}/main/${encodeURI(file)}`;
    }
    if (targetDoc && fragment.length > 1 && !targetDoc.ids.has(decodeURIComponent(fragment.slice(1)))) {
      fail(href, `names no heading in ${targetDoc.page.source}`);
    }
    return `<a href="${escapeHtml(url + fragment)}"`;
  });
}

/**
 * Serves each image from the repository at its own path, with its size, and
 * makes a paragraph of nothing but images a strip of screenshots, labeled by
 * the heading above it. The paragraph after the strip, like a showcase entry's
 * facts, sits under it, beside the buttons. Fails an image the site cannot serve: one from another
 * site (the CSP loads none), a missing or oversized file, a format a browser
 * may not show, or one with no alt text.
 */
function resolveImages(root, doc, errors) {
  doc.assets = new Set();
  const fail = (src, why) => errors.push(`${doc.page.source}: (${src}) ${why}`);
  const body = doc.body.replace(/<img src="([^"]*)" alt="([^"]*)"(?: title="([^"]*)")? \/>/g, (match, rawSrc, alt, title) => {
    const src = decode(rawSrc);
    if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(src)) return fail(src, 'is an image from another site; put the file in the repository'), match;
    const file = repoFile(doc.page.source, src.split(/[?#]/)[0]);
    const full = file && path.join(root, file);
    if (!full || !existsSync(full) || !statSync(full).isFile()) return fail(src, 'names no file in the repository'), match;
    if (!IMAGE_TYPES.has(path.extname(file).toLowerCase())) return fail(src, 'is not a PNG, JPEG, WebP or GIF image'), match;
    const bytes = readFileSync(full);
    if (bytes.length > IMAGE_MAX_BYTES) return fail(src, `is ${Math.ceil(bytes.length / 1024)} KB, over the ${IMAGE_MAX_BYTES / 1024} KB an image may be`), match;
    const size = imageSize(bytes);
    if (!size) return fail(src, 'is not a PNG, JPEG, WebP or GIF image'), match;
    if (!alt.trim()) return fail(src, 'has no alt text saying what it shows'), match;
    doc.assets.add(file);
    const url = escapeHtml(`/${encodeURI(file)}`);
    return `<img src="${url}" alt="${alt}"${title ? ` title="${title}"` : ''} width="${size.width}" height="${size.height}" loading="lazy" decoding="async">`;
  });
  let heading = doc.title.text;
  return body.replace(/<h[2-6] id="[^"]*">([\s\S]*?)<\/h[2-6]>|<p>((?:\s*<img [^>]*>)+)\s*<\/p>(\s*<p>[\s\S]*?<\/p>)?/g, (match, inner, images, after) => {
    if (inner !== undefined) {
      heading = textOf(inner);
      return match;
    }
    const shots = [...images.matchAll(/<img src="([^"]*)"[^>]* width="(\d+)" height="(\d+)"[^>]*>/g)];
    // A portrait shot, a phone's, may stand taller than the rest on a narrow screen.
    const links = shots.map(([img, src, w, h]) => `<a class="shot${Number(h) > Number(w) ? ' tall' : ''}" href="${src}">${img}</a>`).join('');
    const arrow = (d) => `<svg class="icon" aria-hidden="true" focusable="false" viewBox="0 0 256 256"><path fill="currentColor" d="${d}"/></svg>`;
    const nav = shots.length > 1
      ? `<div class="shots-nav" hidden><button type="button" class="shots-prev" aria-label="Previous screenshot">${arrow(CARET_LEFT)}</button><button type="button" class="shots-next" aria-label="Next screenshot">${arrow(CARET_RIGHT)}</button></div>`
      : '';
    const foot = after || nav ? `<div class="shots-foot">${after?.trim() ?? ''}${nav}</div>` : '';
    return `<div class="shots"><div class="shots-track" role="region" aria-label="Screenshots of ${escapeHtml(heading)}" tabindex="0">${links}</div>${foot}</div>`;
  });
}

/** A heading followed by a paragraph of nothing but italics, like a showcase
 *  entry's name and tagline, becomes a heading group, shown on one line. The
 *  Markdown keeps them apart so the heading's link stays short. */
function pairSubtitles(body) {
  return body.replace(/(<h([2-6]) id="[^"]*">[\s\S]*?<\/h\2>)\s*<p>(<em>[^<]*<\/em>)<\/p>/g, '<hgroup>$1<p class="subtitle">$3</p></hgroup>');
}
