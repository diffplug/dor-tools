import assert from 'node:assert/strict';
import { mkdtemp, mkdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, test } from 'node:test';
import { fakeHost } from '../../scaffold/test/fake-host.mjs';

// `dist/main.js`, which the package's `dormouse.yml` runs as a user Tool.
const main = fileURLToPath(new URL('../dist/main.js', import.meta.url));
let base;
beforeEach(async () => { base = await realpath(await mkdtemp(join(tmpdir(), 'dor-builtin-main-'))); });
afterEach(async () => { await rm(base, { recursive: true, force: true }); });

/** Runs `main` with `args` under a host of its own; resolves with its output once it announces. */
async function announce(args) {
  const host = await fakeHost();
  const child = spawn(process.execPath, [main, ...args], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, ...host.env } });
  const exited = once(child, 'exit');
  exited.finally(() => host.close());
  let output = '';
  child.stdout.on('data', chunk => { output += chunk; });
  const serve = await Promise.race([
    host.message(message => message.verb === 'serve'),
    exited.then(([code]) => { throw new Error(`exited early: ${code}`); }),
  ]).catch(error => { child.kill(); throw error; });
  // The title follows the host's answer to `serve`.
  while (!output && child.exitCode === null) await delay(20);
  return { child, exited, serve, output: () => output };
}

for (const [kind, name, make] of [
  ['file', 'notes.md', path => writeFile(path, '# Notes\n')],
  ['code', 'page.html', path => writeFile(path, '<p>hi</p>\n')],
  ['folder', 'docs', path => mkdir(path)],
]) {
  test(`${kind} titles and announces its viewer, serves it, and exits on SIGINT`, { timeout: 20_000 }, async () => {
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
    } finally { child.kill(); }
  });
}

test('wrong arguments print a usage line and exit non-zero', () => {
  for (const args of [[], ['file'], ['viewer', base], ['folder', base, 'extra']]) {
    const result = spawnSync(process.execPath, [main, ...args], { encoding: 'utf8', timeout: 5_000 });
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /^usage: node dist\/main\.js <file\|code\|folder> <target>\n$/);
  }
});
