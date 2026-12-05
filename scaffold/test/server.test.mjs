import assert from 'node:assert/strict';
import { request } from 'node:http';
import { posix, win32 } from 'node:path';
import { test } from 'node:test';
import { announceTool, reply, resolveInside, startToolServer, toolHost } from '@dor-tools/scaffold/server';
import { HttpError, toolTitle } from '@dor-tools/scaffold/shared';
import { fakeHost } from './fake-host.mjs';

function get(port, path, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, headers }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString() }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('a minimal Tool announces its page, which only its capability URL reaches, from no foreign origin', async () => {
  // The README's example Tool.
  const tool = await startToolServer({
    csp: "default-src 'none'",
    unavailable: 'Page unavailable',
    route: async (req, res, prefix) => {
      if (req.url !== prefix) throw new HttpError(404);
      reply(res, 200, '<h1>Hello</h1>', 'text/html; charset=utf-8');
    },
  });
  const host = await fakeHost();
  try {
    const output = await announceTool({ ...tool, path: tool.prefix }, 'Hello', { host: toolHost(host.env) });
    assert.equal(output, '\x1b]2;Hello\x07');
    const { port, path } = await host.message(message => message.verb === 'serve');
    assert.equal(port, tool.port);
    assert.deepEqual(await get(port, path), { status: 200, body: '<h1>Hello</h1>' });
    assert.equal((await get(port, `${path}other`)).status, 404);
    assert.equal((await get(port, '/')).status, 403);
    assert.equal((await get(port, path, { Origin: 'https://elsewhere.test' })).status, 403);
  } finally { await tool.close(); await host.close(); }
});

test('a title drops its controls', () => {
  // C0 (BEL, ESC), DEL, and C1 (NEL, CSI, ST) could end or open a sequence.
  assert.equal(toolTitle('a\x07\x1b]2;x\x7f\u0085\u009b\u009cb'), '\x1b]2;a]2;xb\x07');
});

test('a path resolves under its root, and on Windows never through a drive or stream colon', () => {
  assert.equal(resolveInside('/docs', ['img', 'a:b.png'], posix), '/docs/img/a:b.png');
  assert.equal(resolveInside('C:\\docs', ['img', 'a.png'], win32), 'C:\\docs\\img\\a.png');
  assert.equal(resolveInside('C:\\docs', ['D:a.png'], win32), null);
  assert.equal(resolveInside('C:\\docs', ['img', 'a.png:hidden'], win32), null);
});
