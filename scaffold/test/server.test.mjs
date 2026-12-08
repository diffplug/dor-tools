import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join, posix, win32 } from 'node:path';
import { after, test } from 'node:test';
import { keyedToolContent, parseToolAnnounce } from '@dor-tools/api/osc';
import { reply, resolveInside, startToolServer } from '@dor-tools/scaffold/server';
import { HttpError, toolAnnouncement } from '@dor-tools/scaffold/shared';

/** A run's key. */
const K = 'Kx7_-Kx7_-Kx7_-Kx7_-Kx';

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
  try {
    const output = toolAnnouncement({ ...tool, path: tool.prefix }, K, { title: 'Hello' });
    assert.ok(output.startsWith('\x1b]2;Hello\x07'), JSON.stringify(output));
    const { port, path } = parseToolAnnounce(keyedToolContent(/\x1b\]367;(serve;[^\x1b]*)\x1b\\/.exec(output)[1], K));
    assert.equal(port, tool.port);
    assert.deepEqual(await get(port, path), { status: 200, body: '<h1>Hello</h1>' });
    assert.equal((await get(port, `${path}other`)).status, 404);
    assert.equal((await get(port, '/')).status, 403);
    assert.equal((await get(port, path, { Origin: 'https://elsewhere.test' })).status, 403);
  } finally { await tool.close(); }
});

test('an announcement drops controls from its title, and has none without one', () => {
  const tool = { port: 1, path: '/x/' };
  // C0 (BEL, ESC), DEL, and C1 (NEL, CSI, ST) could end or open a sequence.
  assert.ok(toolAnnouncement(tool, K, { title: 'a\x07\x1b]2;x\x7f\u0085\u009b\u009cb' }).startsWith('\x1b]2;a]2;xb\x07\x1b]367;serve;'));
  assert.ok(toolAnnouncement(tool, K).startsWith('\x1b]367;serve;'));
});

test('a path resolves under its root, and on Windows never through a drive or stream colon', () => {
  assert.equal(resolveInside('/docs', ['img', 'a:b.png'], posix), '/docs/img/a:b.png');
  assert.equal(resolveInside('C:\\docs', ['img', 'a.png'], win32), 'C:\\docs\\img\\a.png');
  assert.equal(resolveInside('C:\\docs', ['D:a.png'], win32), null);
  assert.equal(resolveInside('C:\\docs', ['img', 'a.png:hidden'], win32), null);
});

const server = new URL('../dist/server.js', import.meta.url).href;
/** A Tool that announces a port, then writes to its standard output what a
 *  program it starts finds in `DOR_TOOL_KEY`. */
const dir = mkdtempSync(join(tmpdir(), 'tell-host-'));
writeFileSync(join(dir, 'tool.mjs'), `import { execFileSync } from 'node:child_process';
import { announceTool } from ${JSON.stringify(server)};
announceTool({ port: 4242, path: '/p/', close: async () => {} }, 'Hello');
const child = execFileSync(process.execPath, ['-p', 'process.env.DOR_TOOL_KEY ?? "no key"'], { encoding: 'utf8' });
process.stdout.write('stdout ran; child has ' + child);
process.exit(0);`);
after(() => rmSync(dir, { recursive: true, force: true }));

test('a Tool tells its host on its terminal, never its standard output, and keeps the key from its children', { skip: process.platform === 'win32' || !hasScript() }, () => {
  const out = join(dir, 'out.txt');
  // `script` gives the command a terminal of its own and copies what reaches it.
  const command = `${JSON.stringify(process.execPath)} tool.mjs > out.txt`;
  const args = process.platform === 'darwin' ? ['-q', '/dev/null', 'sh', '-c', command] : ['-q', '-c', command, '/dev/null'];
  const terminal = execFileSync('script', args, { cwd: dir, env: { ...process.env, DOR_TOOL_KEY: K }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  assert.ok(terminal.includes(`\x1b]2;Hello\x07\x1b]367;serve;{"port":4242,"path":"/p/","v":1};${K}\x1b\\`), JSON.stringify(terminal));
  assert.equal(readFileSync(out, 'utf8'), 'stdout ran; child has no key\n');
});

test('a Tool outside a host, or with no terminal, writes nothing and runs on', () => {
  for (const env of [{ DOR_TOOL_KEY: K }, { DOR_TOOL_KEY: '' }, {}]) {
    // Detached: a session of its own, with no controlling terminal.
    const run = spawnSync(process.execPath, ['tool.mjs'], { cwd: dir, env: { PATH: process.env.PATH, ...env }, detached: true, encoding: 'utf8' });
    assert.deepEqual([run.status, run.stdout, run.stderr], [0, 'stdout ran; child has no key\n', ''], JSON.stringify(env));
  }
});

test('on Windows a Tool opens the console device read/write, and closes it when no terminal stream takes it', () => {
  // Node opens a bare `CONOUT$` as a file in the cwd, and its console writer
  // fails on a write-only handle; the real console check runs on Windows.
  writeFileSync(join(dir, 'windows.mjs'), `import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tellHost } from ${JSON.stringify(server)};
Object.defineProperty(process, 'platform', { value: 'win32' });
const calls = [];
const { openSync, closeSync } = fs;
// A regular file, which the terminal stream refuses as it refuses a console it cannot read.
fs.openSync = (...args) => { const fd = openSync('windows.mjs', 'r'); calls.push(['open', ...args, fd]); return fd; };
fs.closeSync = fd => { calls.push(['close', fd]); closeSync(fd); };
syncBuiltinESMExports();
tellHost(() => 'x');
process.stdout.write(JSON.stringify(calls));`);
  const [open, close] = JSON.parse(execFileSync(process.execPath, ['windows.mjs'], { cwd: dir, env: { PATH: process.env.PATH, DOR_TOOL_KEY: K }, encoding: 'utf8' }));
  assert.deepEqual(open.slice(0, 3), ['open', '\\\\.\\CONOUT$', 'r+']);
  assert.deepEqual(close, ['close', open[3]]);
});

function hasScript() {
  const stdio = ['ignore', 'pipe', 'pipe'];
  return spawnSync('script', ['-q', '/dev/null', 'true'], { stdio }).status === 0 || spawnSync('script', ['-q', '-c', 'true', '/dev/null'], { stdio }).status === 0;
}
