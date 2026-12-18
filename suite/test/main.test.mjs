import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, test } from 'node:test';
import { parseToolAnnounce, parseToolFiles } from '@dor-tools/api/osc';
import { HOST_ENV, TERMINAL_TO_STDOUT, unkeyed } from './run-key.mjs';
import { BUILTIN_HANDLERS } from '../dist/file-viewer-format.js';

// `dist/main.js`, which the package's `dormouse.yml` runs as a user Tool.
const main = fileURLToPath(new URL('../dist/main.js', import.meta.url));
let base;
beforeEach(async () => { base = await realpath(await mkdtemp(join(tmpdir(), 'dor-builtin-main-'))); });
afterEach(async () => { await rm(base, { recursive: true, force: true }); });

/** Runs `main` with `args`; resolves with its output once it announces. */
async function announce(args) {
  const child = spawn(process.execPath, [...TERMINAL_TO_STDOUT, main, ...args], { stdio: ['ignore', 'pipe', 'inherit'], env: HOST_ENV });
  const exited = once(child, 'exit');
  let output = '';
  const serve = await new Promise((resolve, reject) => {
    child.once('exit', code => reject(new Error(`exited early: ${code}`)));
    setTimeout(() => reject(new Error(`no announcement: ${JSON.stringify(output)}`)), 5_000).unref();
    child.stdout.on('data', chunk => {
      output += chunk;
      const match = /\x1b\]367;(serve;[^\x1b]*)\x1b\\/.exec(unkeyed(output));
      if (match) resolve(parseToolAnnounce(match[1]));
    });
  }).catch(error => { child.kill(); throw error; });
  return { child, exited, serve, output: () => output };
}

for (const [kind, name, make] of [
  ['markdown', 'notes.md', path => writeFile(path, '# Notes\n')],
  ['code', 'page.html', path => writeFile(path, '<p>hi</p>\n')],
  ['folder', 'docs', path => mkdir(path)],
]) {
  test(`${kind} titles and announces its viewer, serves it, lists what it has open, and exits on SIGINT`, { timeout: 20_000 }, async () => {
    const target = join(base, name);
    await make(target);
    const { child, exited, serve, output } = await announce([kind, target]);
    try {
      assert.ok(output().startsWith(`\x1b]2;${name}\x07`));
      assert.equal((await fetch(`http://127.0.0.1:${serve.port}${serve.path}`)).status, 200);
      // One Windows process cannot send another SIGINT; `kill` ends it outright.
      if (process.platform === 'win32') return;
      child.kill('SIGINT');
      assert.deepEqual(await Promise.race([exited, delay(5_000, 'still running', { ref: false })]), [0, null]);
      const files = /\x1b\]367;(files;[^\x1b]*)\x1b\\/.exec(unkeyed(output()))?.[1];
      assert.deepEqual(parseToolFiles(files ?? ''), { files: [{ path: kind === 'folder' ? target + sep : target }] });
    } finally { child.kill(); }
  });
}

test('a path the host would refuse goes unlisted, and its viewer still serves', { timeout: 20_000, skip: process.platform === 'win32' ? 'no control character in a Windows name' : false }, async () => {
  const target = join(base, 'a\nb.txt');
  await writeFile(target, 'text\n');
  const { child, exited, serve, output } = await announce(['code', target]);
  try {
    assert.equal((await fetch(`http://127.0.0.1:${serve.port}${serve.path}`)).status, 200);
    child.kill('SIGINT');
    assert.deepEqual(await exited, [0, null]);
    assert.doesNotMatch(output(), /\]367;files;/);
  } finally { child.kill(); }
});

test('dormouse.yml declares every built-in under its kind, running that kind', async () => {
  const yml = await readFile(new URL('../dormouse.yml', import.meta.url), 'utf8');
  const declared = [...yml.matchAll(/^  (\S+):\n    run: \[node, \$HERE\/dist\/main\.js, (\S+), \$TARGET\]$/gm)].map(([, name, kind]) => [name, kind]);
  assert.deepEqual(declared, BUILTIN_HANDLERS.map(handler => [handler.kind, handler.kind]));
});

test('wrong arguments print a usage line and exit non-zero', () => {
  for (const args of [[], ['file'], ['viewer', base], ['folder', base, 'extra']]) {
    const result = spawnSync(process.execPath, [main, ...args], { encoding: 'utf8', timeout: 5_000 });
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /^usage: node dist\/main\.js <markdown\|image\|html\|media\|code\|folder> <target>\n$/);
  }
});
