import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { toolHost } from '@dor-tools/scaffold/server';
import { fakeHost } from './fake-host.mjs';

test('sends each message after the handshake, naming its session and one run per process', async () => {
  const host = await fakeHost();
  try {
    const tool = toolHost(host.env);
    assert.equal(await tool.serve({ port: 6006, path: '/t/', save: '/t/save', dehydrate: true }), true);
    assert.equal(await tool.state(true), true);
    assert.equal(await tool.open({ path: '/repo/a.md', place: 'preview', trusted: true }), true);
    assert.equal(await tool.dehydrate({ top: 3 }), true);
    assert.equal(await toolHost(host.env).dehydrate(), true);
    assert.deepEqual(host.requests.map(({ surfaceId, method }) => [surfaceId, method]), Array(5).fill(['session-1', 'tool.message']));
    for (const { requestId } of host.requests) assert.match(requestId, /^dor-[A-Za-z0-9_-]{1,128}$/);
    const [run, ...others] = host.messages().map(message => message.run);
    assert.match(run, /^[0-9a-f]{32}$/);
    assert.deepEqual(others, Array(4).fill(run));
    assert.deepEqual(host.messages().map(({ run: _, ...message }) => message), [
      { v: 1, verb: 'serve', port: 6006, path: '/t/', save: '/t/save', dehydrate: true },
      { v: 1, verb: 'state', dirty: true },
      { v: 1, verb: 'open', path: '/repo/a.md', place: 'preview', trusted: true },
      { v: 1, verb: 'dehydrate', state: { top: 3 } },
      { v: 1, verb: 'dehydrate' },
    ]);
  } finally { await host.close(); }
});

test('sends one message at a time, so the host takes them in the order they were sent', async () => {
  let release;
  const held = new Promise(resolve => { release = resolve; });
  const host = await fakeHost({ answer: request => request.params.dirty ? held.then(() => ({ ok: true })) : { ok: true } });
  try {
    const tool = toolHost(host.env);
    const sent = [tool.state(true), tool.state(false)];
    await host.message(message => message.dirty === true);
    await new Promise(resolve => setTimeout(resolve, 200));
    assert.equal(host.requests.length, 1, 'the second message waits for the first to be answered');
    release();
    assert.deepEqual(await Promise.all(sent), [true, true]);
    assert.deepEqual(host.messages().map(message => message.dirty), [true, false]);
  } finally {
    await host.close();
  }
});

test('resolves false when the host refuses, without trying the relay', async () => {
  const host = await fakeHost({ answer: () => ({ ok: false, error: 'not this run' }) });
  const dir = await mkdtemp(join(tmpdir(), 'dor-relay-'));
  try {
    const relayed = join(dir, 'relayed');
    assert.equal(await toolHost({ ...host.env, DOR_TOOL_RELAY: await relay(dir, relayed) }).state(true), false);
    assert.equal(host.requests.length, 1);
    await assert.rejects(readFile(relayed));
  } finally { await host.close(); await rm(dir, { recursive: true, force: true }); }
});

test('sends nothing to a socket whose holder cannot prove the token', async () => {
  const host = await fakeHost({ token: 'not the token' });
  try {
    assert.equal(await toolHost(host.env).open({ path: '/secret' }), false);
    assert.equal(host.requests.length, 0);
  } finally { await host.close(); }
});

test('runs the relay with the message when the socket cannot be opened', { skip: process.platform === 'win32' }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dor-relay-'));
  try {
    const relayed = join(dir, 'relayed');
    const env = { DOR_TOOL_SOCKET: join(dir, 'missing.sock'), DOR_TOOL_TOKEN: 't', DOR_TOOL_SESSION: 's', DOR_TOOL_RELAY: await relay(dir, relayed) };
    assert.equal(await toolHost(env).state(false), true);
    const { run, ...message } = JSON.parse(await readFile(relayed, 'utf8'));
    assert.match(run, /^[0-9a-f]{32}$/);
    assert.deepEqual(message, { v: 1, verb: 'state', dirty: false });
    assert.equal(await toolHost({ DOR_TOOL_RELAY: join(dir, 'no-such-relay') }).state(false), false);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('outside a host, sends nothing and goes on', async () => {
  assert.equal(await toolHost({}).serve({ port: 1 }), false);
  assert.throws(() => toolHost({}).serve({ port: 0 }), RangeError);
});

/** A relay that writes its one argument to `out`. */
async function relay(dir, out) {
  const path = join(dir, 'relay');
  await writeFile(path, `#!/bin/sh\nprintf '%s' "$1" > '${out}'\n`, { mode: 0o755 });
  return path;
}
