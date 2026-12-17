// Checks the built site in dist/ (the `test` script builds it first), and
// that a broken link fails a build of a temporary copy of the sources.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PAGES, renderSite } from '../src/render.mjs';

const site = fileURLToPath(new URL('..', import.meta.url));
const repo = path.join(site, '..');
const dist = path.join(site, 'dist');

const fileFor = (url) => path.join(dist, ...url.split('/').filter(Boolean), url.endsWith('/') ? 'index.html' : '');
const read = (url) => readFileSync(fileFor(url), 'utf8');
const decode = (html) => html.replace(/&(amp|lt|gt|quot);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"' })[e]);

test('builds every page, titled by its Markdown title', () => {
  for (const { source, url } of PAGES) {
    const title = readFileSync(path.join(repo, source), 'utf8').match(/^# (.+)$/m)[1];
    const html = read(url);
    assert.match(html, new RegExp(`<title>${title}( · Dor Tools)?</title>`), url);
    assert.equal(html.match(/<h1\b/g).length, 1, `${url} has one h1`);
  }
  assert.match(readFileSync(path.join(dist, '404.html'), 'utf8'), /<title>Page not found · Dor Tools<\/title>/);
});

test('every page has a GitHub button for its own source', () => {
  for (const { source, url } of [...PAGES, { source: 'site/build.mjs', url: '/404.html' }]) {
    const html = url === '/404.html' ? readFileSync(path.join(dist, '404.html'), 'utf8') : read(url);
    const header = html.match(/<header class="site">[\s\S]*?<\/header>/)[0];
    assert.match(header, new RegExp(`<a class="github" href="https://github\\.com/diffplug/dor-tools/blob/main/${source.replace(/\./g, '\\.')}"><svg [^>]*>[\\s\\S]*?</svg>View on GitHub</a>`), url);
  }
});

test('every page wears the wrench as its mark and favicon; only the home page shows the comic', () => {
  assert.match(readFileSync(path.join(dist, 'favicon.svg'), 'utf8'), /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 256 256">/);
  for (const { url } of PAGES) {
    const html = read(url);
    assert.match(html, /<link rel="icon" href="\/favicon\.svg" type="image\/svg\+xml">/, url);
    assert.match(html, /<a class="brand" href="\/"[^>]*><svg class="mark" aria-hidden="true"[^>]*><path [^>]*\/><\/svg>Dor Tools<\/a>/, url);
    const heroes = html.match(/<figure class="hero"><img src="\/dor-tools\.webp" width="960" height="1200" alt="A comic: [^"]+"><\/figure>/g) ?? [];
    assert.equal(heroes.length, url === '/' ? 1 : 0, url);
  }
});

test('every section heading carries a link to itself, and every page the script that copies it', () => {
  let headings = 0;
  for (const { url } of PAGES) {
    const html = read(url);
    assert.match(html, /<script type="module" src="\/assets\/site\.js"><\/script>/, url);
    for (const [, level, id, inner] of html.matchAll(/<h([2-6]) id="([^"]*)">([\s\S]*?)<\/h\1>/g)) {
      assert.ok(inner.endsWith(`<a class="anchor" href="#${id}" aria-label="Copy link to this section"></a>`), `${url} h${level}#${id}`);
      headings++;
    }
  }
  assert.ok(headings > 20, `checked ${headings} headings`);
});

test('every internal link and fragment lands on something in dist', () => {
  let checked = 0;
  for (const { url: from } of PAGES) {
    const html = read(from);
    for (const [, raw] of html.matchAll(/(?:href|src)="([^"]*)"/g)) {
      const href = decode(raw);
      if (/^[a-z][a-z0-9+.-]*:/i.test(href)) continue;
      assert.ok(href.startsWith('/') || href.startsWith('#'), `${from}: ${href} is neither root-relative nor a fragment`);
      const [target, fragment] = href.split('#');
      const file = target ? fileFor(target) : fileFor(from);
      assert.ok(existsSync(file) && statSync(file).isFile(), `${from}: ${href} names no file in dist`);
      if (fragment) {
        const ids = [...readFileSync(file, 'utf8').matchAll(/\sid="([^"]*)"/g)].map((m) => m[1]);
        assert.ok(ids.includes(decodeURIComponent(fragment)), `${from}: ${href} names no id`);
      }
      checked++;
    }
  }
  assert.ok(checked > 50, `checked ${checked} links`);
});

test('links between the Markdown files become site links, others GitHub links', () => {
  const home = read('/');
  assert.match(home, /<a href="\/protocol\/">/);
  assert.match(home, /<a href="\/suite\/">/);
  assert.match(home, /<a href="https:\/\/github\.com\/diffplug\/dor-tools\/blob\/main\/LICENSE">MIT<\/a>/);
  assert.match(read('/api/'), /<a href="\/protocol\/"><code>PROTOCOL\.md<\/code><\/a>/);
  assert.match(read('/protocol/'), /<a href="#restoring-state"><code>rehydrate<\/code><\/a>/);
});

test('every showcase entry gives its facts, newest first', () => {
  const markdown = readFileSync(path.join(repo, 'SHOWCASE.md'), 'utf8').replace(/\r\n/g, '\n');
  const entries = markdown.match(/^## Tools\n([\s\S]*?)^## /m)[1].split(/^### /m).slice(1);
  assert.ok(entries.length > 0);
  let newer = '9999-12-31';
  for (const entry of entries) {
    const [heading, , tagline, , ...rest] = entry.split('\n');
    assert.match(heading, /^\[[^\]]+\]\(https:\/\/\S+\)$/, `"${heading}" is the Tool's name, linked`);
    assert.match(tagline, /^\*[^*\s][^*]*\*$/, `${heading}: an italic tagline follows the name`);
    // Then, if it has any, a paragraph of up to four screenshots in a folder of its own.
    const shots = [];
    while (rest[0]?.startsWith('![')) shots.push(rest.shift());
    if (shots.length) rest.shift();
    assert.ok(shots.length <= 4, `${heading}: at most four screenshots`);
    const folders = new Set(shots.map((line) => {
      const shot = line.match(/^!\[[^\]]+\]\((showcase\/[a-z0-9-]+)\/[^/\s)]+\)$/);
      assert.ok(shot, `${heading}: "${line}" is a screenshot with alt text, in a folder under showcase/`);
      return shot[1];
    }));
    assert.ok(folders.size <= 1, `${heading}: its screenshots share one folder`);
    const [facts] = rest;
    const form = /^Added (\d{4}-\d{2}-\d{2}) · By \[[^\]]+\]\(https:\/\/\S+\) · (?:\[Source\]\(https:\/\/\S+\) · \S.*|Closed source)$/;
    assert.match(facts, form, `${heading}: the line under the name follows the form in "Add your Tool"`);
    const [, added] = facts.match(form);
    assert.ok(added <= newer, `${heading}: added ${added}, so it goes below the entries added after it`);
    newer = added;
  }
});

test('each showcase entry shows its tagline on its name\'s line', () => {
  const groups = [...read('/showcase/').matchAll(/<hgroup><h3 id="[^"]+"><a href="https:\/\/[^"]+">([^<]+)<\/a><a class="anchor"[^>]*><\/a><\/h3><p class="subtitle"><em>[^<]+<\/em><\/p><\/hgroup>/g)];
  assert.deepEqual(groups.map((m) => m[1]), ['dor-ttt', 'Selfie', 'priδm', 'dor-blyg']);
});

test('a paragraph of screenshots becomes a row of them, each served with its size', () => {
  const html = read('/showcase/');
  const rows = [...html.matchAll(/<div class="shots"><div class="shots-track" role="region" aria-label="Screenshots of ([^"]+)" tabindex="0">([\s\S]*?)<\/div><div class="shots-foot">(<p>Added [^<]*[\s\S]*?<\/p>)(<div class="shots-nav" hidden>[\s\S]*?<\/div>)?<\/div><\/div>/g)];
  assert.deepEqual(rows.map((m) => m[1]), ['dor-ttt', 'Selfie', 'priδm', 'dor-blyg']);
  for (const [, name, track, , nav] of rows) {
    const shots = [...track.matchAll(/<a class="shot( tall)?" href="([^"]+)"><img src="([^"]+)" alt="([^"]+)" width="(\d+)" height="(\d+)" loading="lazy" decoding="async"><\/a>/g)];
    assert.equal(shots.length, (track.match(/<img /g) ?? []).length, `${name}: every image is a linked shot`);
    assert.ok(nav, `${name}: has buttons`);
    for (const [, tall, href, src, , width, height] of shots) {
      assert.equal(href, src, 'each shot opens its own file');
      const file = path.join(dist, decodeURI(src));
      assert.ok(existsSync(file), `${src} is published`);
      assert.deepEqual(readFileSync(file), readFileSync(path.join(repo, decodeURI(src))), `${src} is the repository's file`);
      assert.equal(Boolean(tall), Number(height) > Number(width), `${src}: only a portrait shot is tall`);
    }
  }
  assert.doesNotMatch(read('/'), /class="shots/);
});

test('the protocol page carries every Mermaid diagram, as its source', () => {
  const markdown = readFileSync(path.join(repo, 'PROTOCOL.md'), 'utf8');
  const sources = [...markdown.matchAll(/^```mermaid\n([\s\S]*?)^```$/gm)].map((m) => m[1]);
  assert.ok(sources.length > 0);
  const html = read('/protocol/');
  const blocks = [...html.matchAll(/<figure class="diagram"><pre><code class="language-mermaid">([\s\S]*?)<\/code><\/pre><\/figure>/g)];
  assert.deepEqual(blocks.map((m) => decode(m[1])), sources);
  assert.match(html, /<script type="module" src="\/assets\/mermaid\.js"><\/script>/);
  assert.doesNotMatch(read('/'), /mermaid\.js/, 'a page without diagrams loads no script');
});

// A copy of the sources to plant a defect in; the build script itself runs
// from this checkout, against the copy.
const scratch = mkdtempSync(path.join(tmpdir(), 'dor-tools-site-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
function copyRepo() {
  const root = mkdtempSync(path.join(scratch, 'repo-'));
  cpSync(repo, root, { recursive: true, filter: (src) => !/[\\/](node_modules|dist|\.git)$/.test(src) });
  return root;
}

for (const [name, file, planted, reported] of [
  ['a link to a missing file', 'PROTOCOL.md', '[gone](no-such-file.md)', /PROTOCOL\.md: \(no-such-file\.md\) names no file/],
  ['a fragment naming no heading on its page', 'PROTOCOL.md', '[gone](#no-such-heading)', /PROTOCOL\.md: \(#no-such-heading\) names no heading in PROTOCOL\.md/],
  ['a fragment naming no heading on another page', 'api/README.md', '[gone](../PROTOCOL.md#no-such-heading)', /api\/README\.md: \(\.\.\/PROTOCOL\.md#no-such-heading\) names no heading in PROTOCOL\.md/],
]) {
  test(`${name} fails the build and publishes nothing`, () => {
    const root = copyRepo();
    appendFileSync(path.join(root, file), `\n${planted}\n`);
    const out = path.join(root, 'out');
    const { status, stderr } = spawnSync(process.execPath, [path.join(site, 'build.mjs'), '--root', root, '--out', out], { encoding: 'utf8' });
    assert.notEqual(status, 0);
    assert.match(stderr, reported);
    assert.equal(existsSync(out), false, 'publishes nothing');
  });
}

for (const [name, planted, reported] of [
  ['an image from another site', '![Logo](https://example.com/logo.png)', /SHOWCASE\.md: \(https:\/\/example\.com\/logo\.png\) is an image from another site/],
  ['an image naming no file', '![Gone](showcase/gone.webp)', /SHOWCASE\.md: \(showcase\/gone\.webp\) names no file in the repository/],
  ['an image outside the repository', '![Out](../outside.png)', /SHOWCASE\.md: \(\.\.\/outside\.png\) names no file in the repository/],
  ['a file that is not an image', '![Text](LICENSE)', /SHOWCASE\.md: \(LICENSE\) is not a PNG, JPEG, WebP or GIF image/],
  ['an image with no alt text', '![](showcase/selfie/1-review.webp)', /SHOWCASE\.md: \(showcase\/selfie\/1-review\.webp\) has no alt text/],
  ['an image over the size limit', '![Big](showcase/big.png)', /SHOWCASE\.md: \(showcase\/big\.png\) is \d+ KB, over the 300 KB an image may be/],
]) {
  test(`${name} fails the build and publishes nothing`, () => {
    const root = copyRepo();
    const big = Buffer.alloc(301 * 1024);
    readFileSync(path.join(repo, 'showcase/selfie/1-review.webp')).copy(big);
    writeFileSync(path.join(root, 'showcase/big.png'), big);
    appendFileSync(path.join(root, 'SHOWCASE.md'), `\n${planted}\n`);
    const out = path.join(root, 'out');
    const { status, stderr } = spawnSync(process.execPath, [path.join(site, 'build.mjs'), '--root', root, '--out', out], { encoding: 'utf8' });
    assert.notEqual(status, 0);
    assert.match(stderr, reported);
    assert.equal(existsSync(out), false, 'publishes nothing');
  });
}

test('an image inside a sentence stays where it is, served with its size', () => {
  const root = copyRepo();
  writeFileSync(path.join(root, 'CHANGELOG.md'), '# Changelog\n\nSee ![the review](showcase/selfie/1-review.webp) here.\n');
  const body = renderSite(root).find((doc) => doc.page.source === 'CHANGELOG.md').body;
  assert.match(body, /<p>See <img src="\/showcase\/selfie\/1-review\.webp" alt="the review" width="1600" height="900" loading="lazy" decoding="async"> here\.<\/p>/);
  assert.doesNotMatch(body, /shots/);
});

test('raw HTML in the Markdown is escaped, not injected', () => {
  const root = copyRepo();
  writeFileSync(path.join(root, 'CHANGELOG.md'), '# Changelog\n\n<script>alert(1)</script>\n\n<b>bold</b> [x](javascript:alert(1))\n');
  const body = renderSite(root).find((doc) => doc.page.source === 'CHANGELOG.md').body;
  assert.match(body, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(body, /&lt;b&gt;bold&lt;\/b&gt;/);
  assert.doesNotMatch(body, /<script|<b>|javascript:/);
});
