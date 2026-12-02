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
  assert.equal(readFileSync(path.join(dist, 'CNAME'), 'utf8').trim(), 'dor.tools');
  assert.ok(existsSync(path.join(dist, 'style.css')));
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
  assert.match(read('/protocol/'), /<a href="#restoring-state">/);
});

test('the protocol page carries all four Mermaid diagrams, as their source', () => {
  const markdown = readFileSync(path.join(repo, 'PROTOCOL.md'), 'utf8');
  const sources = [...markdown.matchAll(/^```mermaid\n([\s\S]*?)^```$/gm)].map((m) => m[1]);
  assert.equal(sources.length, 4);
  const html = read('/protocol/');
  const blocks = [...html.matchAll(/<figure class="diagram"><pre><code class="language-mermaid">([\s\S]*?)<\/code><\/pre><\/figure>/g)];
  assert.deepEqual(blocks.map((m) => decode(m[1])), sources);
  assert.match(html, /<script type="module" src="\/assets\/mermaid\.js"><\/script>/);
  assert.ok(existsSync(path.join(dist, 'assets', 'mermaid.js')));
  assert.doesNotMatch(read('/'), /mermaid\.js/, 'a page without diagrams loads no script');
});

// A copy of the sources to plant a defect in; the build script itself runs
// from this checkout, against the copy.
const scratch = mkdtempSync(path.join(tmpdir(), 'dor-tools-site-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
let copies = 0;
function copyRepo() {
  const root = path.join(scratch, `repo-${copies++}`);
  cpSync(repo, root, { recursive: true, filter: (src) => !/[\\/](node_modules|dist|\.git)$/.test(src) });
  return root;
}
function buildCopy(root) {
  const out = path.join(root, 'out');
  const result = spawnSync(process.execPath, [path.join(site, 'build.mjs'), '--root', root, '--out', out], { encoding: 'utf8' });
  return { ...result, published: existsSync(out) };
}

for (const [name, file, planted, reported] of [
  ['a link to a missing file', 'PROTOCOL.md', '[gone](no-such-file.md)', /PROTOCOL\.md: \(no-such-file\.md\) names no file/],
  ['a fragment naming no heading on its page', 'PROTOCOL.md', '[gone](#no-such-heading)', /PROTOCOL\.md: \(#no-such-heading\) names no heading in PROTOCOL\.md/],
  ['a fragment naming no heading on another page', 'api/README.md', '[gone](../PROTOCOL.md#no-such-heading)', /api\/README\.md: \(\.\.\/PROTOCOL\.md#no-such-heading\) names no heading in PROTOCOL\.md/],
]) {
  test(`${name} fails the build and publishes nothing`, () => {
    const root = copyRepo();
    appendFileSync(path.join(root, file), `\n${planted}\n`);
    const { status, stderr, published } = buildCopy(root);
    assert.notEqual(status, 0);
    assert.match(stderr, reported);
    assert.equal(published, false);
  });
}

test('raw HTML in the Markdown is escaped, not injected', () => {
  const root = copyRepo();
  writeFileSync(path.join(root, 'CHANGELOG.md'), '# Changelog\n\n<script>alert(1)</script>\n\n<b>bold</b> [x](javascript:alert(1))\n');
  const body = renderSite(root).find((doc) => doc.page.source === 'CHANGELOG.md').body;
  assert.match(body, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(body, /&lt;b&gt;bold&lt;\/b&gt;/);
  assert.doesNotMatch(body, /<script|<b>|javascript:/);
});
