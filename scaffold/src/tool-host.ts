import { execFile } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import { createConnection } from 'node:net';
import {
  CHANNEL_CLIENT_PROOF, CHANNEL_SERVER_PROOF, TOOL_HOST_ENV, TOOL_MESSAGE_METHOD,
  dehydrateMessage, openMessage, serveMessage, stateMessage,
  type ServeOptions, type ToolMessageBody, type ToolOpenRequest,
} from '@dor-tools/api/protocol';
import { sameSecret } from './loopback-guard.js';

/** This process's run: fresh per process, the same for every message it sends. */
const RUN = randomBytes(16).toString('hex');

/**
 * A run's messages to its host (`PROTOCOL.md` -> The channel), one call each.
 * Each resolves true once the host took the message for this run, and false
 * when there is no host, it refused, or it could not be reached: a Tool goes
 * on either way. A builder's refusal of a value the host would drop throws.
 */
export interface ToolHost {
  serve(options: ServeOptions): Promise<boolean>;
  state(dirty: boolean): Promise<boolean>;
  open(request: ToolOpenRequest): Promise<boolean>;
  dehydrate(state?: unknown): Promise<boolean>;
}

/**
 * The host named in `env`: over its socket, else through its relay. Messages
 * go one at a time, so the host takes them in the order they were sent, as a
 * terminal stream would have; a socket found unreachable is not tried again.
 */
export function toolHost(env: Readonly<Record<string, string | undefined>> = process.env, timeoutMs = 10_000): ToolHost {
  const route = { socket: true };
  let last: Promise<unknown> = Promise.resolve();
  const send = (body: ToolMessageBody) => {
    const sent = last.then(() => deliver(env, route, { ...body, run: RUN }, timeoutMs));
    last = sent;
    return sent;
  };
  return {
    serve: options => send(serveMessage(options)),
    state: dirty => send(stateMessage({ dirty })),
    open: request => send(openMessage(request)),
    dehydrate: state => send(dehydrateMessage(state)),
  };
}

async function deliver(env: Readonly<Record<string, string | undefined>>, route: { socket: boolean }, params: object, timeoutMs: number): Promise<boolean> {
  const socket = env[TOOL_HOST_ENV.socket], token = env[TOOL_HOST_ENV.token], session = env[TOOL_HOST_ENV.session];
  if (route.socket && socket && token && session) {
    const frame = { requestId: `dor-tool-${randomBytes(8).toString('hex')}`, surfaceId: session, method: TOOL_MESSAGE_METHOD, params };
    const answer = await request(socket, token, frame, timeoutMs);
    if (answer !== 'unreachable') return answer;
    route.socket = false;
  }
  // A Linux process under WSL holds a Windows pipe name it cannot open.
  const relay = env[TOOL_HOST_ENV.relay];
  if (!relay) return false;
  return new Promise(resolve => {
    execFile(relay, [JSON.stringify(params)], { timeout: timeoutMs, windowsHide: true }, error => resolve(!error));
  });
}

const prove = (token: string, domain: string, nonce: string) => createHmac('sha256', token).update(`${domain} ${nonce}`).digest('hex');

/**
 * One request over one connection: the host speaks first, each side proves
 * the token over the other's nonce, and nothing is sent before the host has
 * proved its half. `unreachable` until the request is written, so the relay
 * may be tried without the host having seen it.
 */
function request(path: string, token: string, frame: object, timeoutMs: number): Promise<boolean | 'unreachable'> {
  return new Promise(resolve => {
    const socket = createConnection({ path });
    const nonce = randomBytes(16).toString('hex');
    let phase: 'challenge' | 'welcome' | 'answer' = 'challenge';
    let buffer = '';
    const done = (answer: boolean | 'unreachable') => { clearTimeout(timer); socket.destroy(); resolve(answer); };
    const fail = () => done(phase === 'answer' ? false : 'unreachable');
    const timer = setTimeout(fail, timeoutMs);
    socket.setEncoding('utf8');
    socket.on('error', fail);
    socket.on('close', fail);
    socket.on('data', chunk => {
      buffer += chunk;
      for (let end = buffer.indexOf('\n'); end !== -1; end = buffer.indexOf('\n')) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 1);
        let message: Record<string, unknown>;
        try { message = JSON.parse(line); } catch { fail(); return; }
        if (phase === 'answer') { done(message?.ok === true); return; }
        if (phase === 'challenge') {
          if (message?.kind !== 'challenge' || typeof message.nonce !== 'string' || !message.nonce) { fail(); return; }
          socket.write(`${JSON.stringify({ kind: 'hello', nonce, proof: prove(token, CHANNEL_CLIENT_PROOF, message.nonce) })}\n`);
          phase = 'welcome';
        } else {
          if (message?.kind !== 'welcome' || !sameSecret(message.proof, prove(token, CHANNEL_SERVER_PROOF, nonce))) { fail(); return; }
          socket.write(`${JSON.stringify(frame)}\n`);
          phase = 'answer';
        }
      }
    });
  });
}
