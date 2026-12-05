// A host's end of the Tool channel (PROTOCOL.md -> The channel), for tests:
// it challenges first, checks the Tool's proof, proves its own, and records
// each request it is sent.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CHANNEL_CLIENT_PROOF, CHANNEL_SERVER_PROOF, TOOL_HOST_ENV } from '@dor-tools/api/protocol';

const prove = (token, domain, nonce) => createHmac('sha256', token).update(`${domain} ${nonce}`).digest('hex');
const matches = (a, b) => typeof a === 'string' && timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());

/** `answer(request)` is the reply's body, or a promise of it; `token` the one
 *  the host proves, by default the one it hands out. */
export async function fakeHost({ answer = () => ({ ok: true }), token: proving } = {}) {
  const token = randomBytes(24).toString('hex');
  const dir = await mkdtemp(join(tmpdir(), 'dor-host-'));
  const path = process.platform === 'win32' ? `\\\\.\\pipe\\dor-test-${randomBytes(8).toString('hex')}` : join(dir, 'h.sock');
  const requests = [];
  const waiters = new Set();
  const server = createServer(socket => {
    const challenge = randomBytes(16).toString('hex');
    let state = 'hello';
    let buffer = '';
    socket.setEncoding('utf8');
    socket.on('error', () => {});
    socket.on('data', chunk => {
      buffer += chunk;
      for (let end = buffer.indexOf('\n'); end !== -1; end = buffer.indexOf('\n')) {
        const line = JSON.parse(buffer.slice(0, end));
        buffer = buffer.slice(end + 1);
        if (state === 'hello') {
          if (line.kind !== 'hello' || !matches(line.proof, prove(token, CHANNEL_CLIENT_PROOF, challenge))) { socket.destroy(); return; }
          socket.write(`${JSON.stringify({ kind: 'welcome', proof: prove(proving ?? token, CHANNEL_SERVER_PROOF, line.nonce) })}\n`);
          state = 'request';
        } else {
          requests.push(line);
          for (const waiter of waiters) waiter();
          void Promise.resolve(answer(line)).then(body => socket.end(`${JSON.stringify({ requestId: line.requestId, ...body })}\n`));
        }
      }
    });
    socket.write(`${JSON.stringify({ kind: 'challenge', nonce: challenge })}\n`);
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(path, resolve); });
  return {
    env: { [TOOL_HOST_ENV.socket]: path, [TOOL_HOST_ENV.token]: token, [TOOL_HOST_ENV.session]: 'session-1' },
    requests,
    /** The messages sent so far, as their `params`. */
    messages: () => requests.map(request => request.params),
    /** Resolves once a message satisfies `predicate`. */
    async message(predicate, timeoutMs = 5_000) {
      const found = () => requests.map(request => request.params).find(predicate);
      const hit = found();
      if (hit) return hit;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { waiters.delete(check); reject(new Error(`no such message in ${JSON.stringify(requests)}`)); }, timeoutMs);
        const check = () => { const hit = found(); if (hit) { clearTimeout(timer); waiters.delete(check); resolve(hit); } };
        waiters.add(check);
      });
    },
    async close() {
      await new Promise(resolve => server.close(resolve));
      await rm(dir, { recursive: true, force: true });
    },
  };
}
