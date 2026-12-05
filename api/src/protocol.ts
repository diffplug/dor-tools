/**
 * The Dor Tool protocol (`PROTOCOL.md`): what a Tool tells its host over the
 * host's channel, and what the host hands back through the page's first URL
 * and the save request. A Tool sends each message as the `params` of one
 * `TOOL_MESSAGE_METHOD` request on the host's socket, after the handshake the
 * proof domains below name; the transport is `@dor-tools/scaffold/server`'s
 * `toolHost`. Never terminal output: printed bytes reach no host.
 *
 * Every field is untrusted text to a host: bounded, control-free, and never
 * naming another machine. Environment-neutral: Node, a browser, or a host.
 */

import { isRecord, sanitizeText } from './sanitize.js';

/** Where a host tells the processes it starts how to reach it. */
export const TOOL_HOST_ENV = {
  /** A Unix domain socket path, or a Windows named pipe. */
  socket: 'DOR_TOOL_SOCKET',
  /** The secret both ends prove over the other's nonce; never sent. */
  token: 'DOR_TOOL_TOKEN',
  /** The Session the process runs in. */
  session: 'DOR_TOOL_SESSION',
  /** A program that delivers one message, given as its one argument, for a
   *  Tool that cannot open the socket. */
  relay: 'DOR_TOOL_RELAY',
} as const;

/** The request method that carries a message. */
export const TOOL_MESSAGE_METHOD = 'tool.message';
/** HMAC-SHA256 domains of the handshake: the Tool proves the token over the
 *  host's nonce under the first, the host over the Tool's under the second. */
export const CHANNEL_CLIENT_PROOF = 'dor-control/client';
export const CHANNEL_SERVER_PROOF = 'dor-control/server';

/** Cap, in UTF-8 bytes, on a message's JSON, its `run` included. A message
 *  is a handful of fields; anything larger is a mistake. */
export const TOOL_PAYLOAD_LIMIT = 4096;
/** Cap, in UTF-8 bytes, on `serve`'s `path` and `save` and `open`'s `path` and `fragment`. */
const FIELD_LIMIT = 2048;
// Display text, bounded in characters for what the host shows; every wire limit counts bytes.
const NAME_LIMIT = 200;
const KEY_ELEMENT_LIMIT = 512;
const KEY_ELEMENTS_LIMIT = 8;
/** A run's name: what a Tool makes fresh once per run. */
const RUN_LIMIT = 64;
const RUN = new RegExp(`^[A-Za-z0-9_-]{1,${RUN_LIMIT}}$`);

const encoder = new TextEncoder();
/** Whether `value` fits `limit` UTF-8 bytes; one past `limit` UTF-16 units
 *  cannot, so it is never encoded. */
function withinBytes(value: string, limit: number): boolean {
  return value.length <= limit && encoder.encode(value).length <= limit;
}

/** Whether `value` can name a run. */
export function validToolRun(value: unknown): value is string {
  return typeof value === 'string' && RUN.test(value);
}

export type ToolAnnounce = {
  /** Which of the tool's ports to frame. Null when unstated. */
  port: number | null;
  /** Same-origin path/query for the discovered port; never an authority. */
  path?: string;
  /** Same-origin path/query on the same port where the host POSTs a save
   *  request (`toolSaveReply`); never an authority. */
  save?: string;
  /** Reserved announced-name title candidate; currently retained but inert. */
  name: string | null;
  /** Re-key request. Never dedupes — a runtime re-key only re-labels its own
   *  Surface, because a late collision between two Surfaces that both hold work
   *  cannot be resolved by killing either. */
  key: string[] | null;
  /** The run is safe to stop: its args alone restart it correctly, and on
   *  the graceful-stop signal it may send a `dehydrate` for fidelity
   *  (`docs/specs/dor-tool.md` -> Reaping). */
  dehydrate: boolean;
};

function sanitize(value: unknown, limit: number): string | null {
  return typeof value === 'string' ? sanitizeText(value, limit) : null;
}

function readPort(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) return null;
  return value >= 1 && value <= 65535 ? value : null;
}

function readKey(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > KEY_ELEMENTS_LIMIT) return null;
  const elements: string[] = [];
  for (const element of value) {
    const cleaned = sanitize(element, KEY_ELEMENT_LIMIT);
    if (cleaned === null) return null;
    elements.push(cleaned);
  }
  return elements;
}

/** A `serve` message's announcement; null when it says nothing actionable. */
function readAnnounce(record: Record<string, unknown>): ToolAnnounce | null {
  const announce: ToolAnnounce = {
    port: readPort(record.port),
    ...(validToolServePath(record.path) ? { path: record.path } : {}),
    ...(validToolServePath(record.save) ? { save: record.save } : {}),
    name: sanitize(record.name, NAME_LIMIT),
    key: readKey(record.key),
    dehydrate: record.dehydrate === true,
  };
  // A stated `dehydrate`, either value, is actionable alone: a terminal-only
  // Tool has no port, and `false` is how it withdraws.
  if (announce.port === null && announce.name === null && announce.key === null && typeof record.dehydrate !== 'boolean') return null;
  return announce;
}

/** Reject authority changes rather than trying to repair a Tool's value, and
 *  a query naming `REHYDRATE_PARAM`, the host's own on the first load. */
export function validToolServePath(value: unknown): value is string {
  return typeof value === 'string' && withinBytes(value, FIELD_LIMIT) && value.startsWith('/')
    && !value.startsWith('//') && !/[\\\u0000-\u0020\u007f-\u009f]/.test(value)
    && !new URLSearchParams(value.split('#', 1)[0].split('?').slice(1).join('?')).has(REHYDRATE_PARAM);
}

export interface ToolState { dirty: boolean }

/** Where an `open` shows its target: `preview`, the host's reusable preview
 *  pane; `self`, the sending Tool's own pane, the Tool interrupted and
 *  replaced; `new`, another pane (one already showing the target included). */
const TOOL_OPEN_PLACEMENTS = ['preview', 'self', 'new'] as const;
export type ToolOpenPlacement = typeof TOOL_OPEN_PLACEMENTS[number];

export interface ToolOpen {
  path: string;
  /** `new` when unstated. */
  place: ToolOpenPlacement;
  /** The user picked this exact file in the Tool's page, so the host opens it
   *  without asking first; a target that came from content (a link in a
   *  document) is not. The host cannot check it: it spares a user's own pick
   *  a question, and bounds nothing against the Tool itself. */
  trusted: boolean;
  /** Decoded heading, separate from the native filesystem path. */
  fragment?: string;
}

/** C0, DEL, and C1 controls. */
const CONTROLS = /[\u0000-\u001f\u007f-\u009f]/;

export function validToolFragment(value: unknown): value is string {
  return typeof value === 'string' && withinBytes(value, FIELD_LIMIT) && !CONTROLS.test(value);
}

/** Each optional `open` field is absent or valid. */
function validOpenFields(place: unknown, trusted: unknown, fragment: unknown): boolean {
  return (place === undefined || TOOL_OPEN_PLACEMENTS.includes(place as ToolOpenPlacement))
    && (trusted === undefined || typeof trusted === 'boolean')
    && (fragment === undefined || validToolFragment(fragment));
}

/** An absolute native path: POSIX, or a Windows drive path. Never a URL, a
 * relative path, or one carrying a control character. */
export function validToolOpenPath(value: unknown): value is string {
  return typeof value === 'string' && withinBytes(value, FIELD_LIMIT)
    && (value.startsWith('/') || /^[A-Za-z]:[\\/]/.test(value)) && !CONTROLS.test(value);
}

/** An `open`; an absent `place` is `new`, an absent `trusted` false; any other
 *  value refuses the whole. */
function readOpen(record: Record<string, unknown>): ToolOpen | null {
  if (!validToolOpenPath(record.path) || !validOpenFields(record.place, record.trusted, record.fragment)) return null;
  return { path: record.path, place: (record.place ?? 'new') as ToolOpenPlacement, trusted: record.trusted === true,
    ...(record.fragment === undefined ? {} : { fragment: record.fragment as string }) };
}

export interface ToolDehydrate {
  /** The `state` the Tool wrote, as JSON, and nothing else from its message;
   *  absent when it kept nothing (`{"v":1,"verb":"dehydrate"}`). */
  state?: string;
}

/** One message as a host reads it: the run that sent it and what it says. */
export type ToolMessage = { run: string } & (
  | { verb: 'serve'; announce: ToolAnnounce }
  | { verb: 'state'; state: ToolState }
  | { verb: 'open'; open: ToolOpen }
  | { verb: 'dehydrate'; dehydrate: ToolDehydrate }
);

/**
 * A host's reading of a `TOOL_MESSAGE_METHOD` request's `params`: null for
 * anything but a v1 message naming its run and a known verb, of at most
 * `TOOL_PAYLOAD_LIMIT` bytes — an unknown verb or version is ignored, never
 * an error. A `serve` keeps each valid field; any other verb is refused whole
 * on an invalid one. Never throws.
 */
export function parseToolMessage(params: unknown): ToolMessage | null {
  if (!isRecord(params) || params.v !== 1 || !validToolRun(params.run)) return null;
  let json: string;
  try { json = JSON.stringify(params); } catch { return null; }
  if (!withinBytes(json, TOOL_PAYLOAD_LIMIT)) return null;
  const run = params.run;
  switch (params.verb) {
    case 'serve': { const announce = readAnnounce(params); return announce && { run, verb: 'serve', announce }; }
    // Unknown is not clean: only a boolean reports.
    case 'state': return typeof params.dirty === 'boolean' ? { run, verb: 'state', state: { dirty: params.dirty } } : null;
    case 'open': { const open = readOpen(params); return open && { run, verb: 'open', open }; }
    // The state is the Tool's own business, handed back whole.
    case 'dehydrate':
      if (params.state === null) return null;
      return { run, verb: 'dehydrate', dehydrate: params.state === undefined ? {} : { state: JSON.stringify(params.state) } };
    default: return null;
  }
}

/** A message as a Tool builds it, before its transport adds the `run`. */
export type ToolMessageBody = { v: 1; verb: ToolMessage['verb'] } & Record<string, unknown>;

/** `body`, refused when the host would drop it for its size: measured with
 *  the longest `run` a transport adds. */
function message(body: ToolMessageBody): ToolMessageBody {
  if (!withinBytes(JSON.stringify({ ...body, run: 'r'.repeat(RUN_LIMIT) }), TOOL_PAYLOAD_LIMIT)) throw new RangeError('Tool message exceeds its serialized size limit');
  return body;
}

export interface ServeOptions {
  /** The port to frame; omitted by a terminal-only Tool declaring only how it stops. */
  port?: number;
  /** The same-origin path to open on `port`. */
  path?: string;
  /** The same-origin path on `port` the host POSTs a save request to. Put an
   *  unguessable token in it: any local page can reach a loopback port. */
  save?: string;
  /** Safe to stop: args alone restart this run, and it may send a
   *  `dehydrateMessage` on the graceful-stop signal (Ctrl+C / `SIGINT`). */
  dehydrate?: boolean;
  /** Re-key this run's own Surface; never dedupes (`ToolAnnounce.key`). */
  key?: string[];
}

/** The `serve` message a Tool sends once its server listens: the port to
 * frame and, optionally, the same-origin path to open on it, whether the host
 * may stop it while idle, and a runtime re-key. Throws on a value the host
 * would ignore. */
export function serveMessage({ port, path, save, dehydrate, key }: ServeOptions): ToolMessageBody {
  if (port !== undefined && readPort(port) === null) throw new RangeError(`not a TCP port: ${port}`);
  if (path !== undefined && (port === undefined || !validToolServePath(path))) throw new RangeError(`not a same-origin path: ${JSON.stringify(path)}`);
  if (save !== undefined && (port === undefined || !validToolServePath(save))) throw new RangeError(`not a same-origin save path: ${JSON.stringify(save)}`);
  if (dehydrate !== undefined && typeof dehydrate !== 'boolean') throw new TypeError('dehydrate must be a boolean');
  // The host drops a whole key on one bad element and cleans the rest, so only
  // a key it reads back unchanged is written.
  if (key !== undefined && readKey(key)?.every((element, i) => element === key[i]) !== true) throw new RangeError(`not a Tool key: ${JSON.stringify(key)}`);
  if (port === undefined && dehydrate === undefined && key === undefined) throw new RangeError('a serve message must state a port, a key, or dehydrate');
  // JSON drops the undefined fields.
  return message({ v: 1, verb: 'serve', port, path, save, dehydrate, key });
}

/** The `state` message a Tool sends whenever its unsaved state changes. */
export function stateMessage({ dirty }: ToolState): ToolMessageBody {
  if (typeof dirty !== 'boolean') throw new TypeError('dirty must be a boolean');
  return message({ v: 1, verb: 'state', dirty });
}

/** The `open` message a Tool sends to show `path` in the preview pane, in
 * place of itself, or in another pane (`place`), `trusted` only for a file the
 * user picked in its page. Throws on values the host would ignore. */
/** What a Tool asks to open: a path, the rest defaulted as `parseToolMessage` reads them. */
export type ToolOpenRequest = Pick<ToolOpen, 'path'> & Partial<ToolOpen>;

export function openMessage({ path, place, trusted, fragment }: ToolOpenRequest): ToolMessageBody {
  if (!validToolOpenPath(path)) throw new RangeError(`not an absolute path: ${JSON.stringify(path)}`);
  if (!validOpenFields(place, trusted, fragment)) throw new TypeError('invalid open place, trusted, or fragment');
  return message({ v: 1, verb: 'open', path, place, trusted, fragment });
}

/** The `dehydrate` message a Tool sends on the graceful-stop signal, just
 * before it exits: small JSON it reads back with `readRehydrateParam` when the
 * host restarts it, or, with no `state`, word that it kept nothing. Never a
 * document — the host drops one past its limit, so this throws instead. */
export function dehydrateMessage(state?: unknown): ToolMessageBody {
  if (state === null) throw new TypeError('dehydrate state must be a JSON value other than null');
  if (state === undefined) return message({ v: 1, verb: 'dehydrate' });
  if (rehydrateValue({ v: 1, state }) === null) throw new RangeError('dehydrate state exceeds its encoded size limit');
  return message({ v: 1, verb: 'dehydrate', state });
}

/** What a rehydrated Tool's page was handed in its first request's
 *  `REHYDRATE_PARAM` value: the state and the heading an `open` named, each
 *  when present; null for anything that is not base64url of a v1 object of
 *  that shape — missing, malformed, oversized, or another version means start
 *  from args alone, never fail. */
export function readRehydrateParam(value: string | null | undefined): { state?: unknown; fragment?: string } | null {
  const record = typeof value === 'string' ? decodeRehydrateValue(value) : undefined;
  if (!isRecord(record) || record.v !== 1 || record.state === null
    || (record.fragment !== undefined && !validToolFragment(record.fragment))) return null;
  return { ...record.state !== undefined && { state: record.state }, ...record.fragment !== undefined && { fragment: record.fragment } };
}

/** The query parameter a host adds to the first load of a Tool run's page
 *  when it holds a state for that run. */
export const REHYDRATE_PARAM = 'rehydrate';
/** The longest `REHYDRATE_PARAM` value a host appends, in characters: the
 *  base64url of 3,072 bytes of JSON. Past it the run starts from its
 *  arguments. It keeps the request line, beside a path at its own limit,
 *  inside the 8 KB a server commonly allows one. */
export const REHYDRATE_PARAM_LIMIT = 4096;
/** `record` as the parameter's value: base64url, unpadded, of its JSON's UTF-8
 *  bytes, four characters for every three bytes in any language; null past
 *  `REHYDRATE_PARAM_LIMIT`. */
function rehydrateValue(record: object): string | null {
  const value = base64url(JSON.stringify(record));
  return value.length > REHYDRATE_PARAM_LIMIT ? null : value;
}

function base64url(text: string): string {
  const bytes = encoder.encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const decoder = new TextDecoder();
/** The JSON a parameter value encodes, or undefined unless `base64url` writes
 *  exactly `value` for its text: padding, another alphabet, whitespace,
 *  trailing bits, and bytes that are not UTF-8 are all refused by that one
 *  comparison. */
function decodeRehydrateValue(value: string): unknown {
  if (value.length > REHYDRATE_PARAM_LIMIT) return undefined;
  try {
    const text = decoder.decode(Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
    return base64url(text) === value ? JSON.parse(text) : undefined;
  } catch { return undefined; }
}

/** What a host opens for the first load of a run it holds a state for: `url`
 *  with `REHYDRATE_PARAM` appended to its query, before any hash, carrying
 *  the object the host builds: `"v": 1`, the Tool's `state` (JSON, as
 *  `ToolDehydrate` keeps it) when one is held, and the `fragment` an `open`
 *  named. Past `REHYDRATE_PARAM_LIMIT` the state is dropped and the fragment
 *  kept; `url` unchanged when nothing is held or nothing fits. */
export function rehydrateUrl(url: string, { state, fragment }: { state?: string; fragment?: string }): string {
  let held: unknown = null;
  try { if (state !== undefined) held = JSON.parse(state); } catch { /* none */ }
  // JSON drops an undefined fragment.
  const value = (held === null ? null : rehydrateValue({ v: 1, state: held, fragment }))
    ?? (fragment === undefined ? null : rehydrateValue({ v: 1, fragment }));
  if (value === null) return url;
  const target = new URL(url);
  target.search = `${target.search ? `${target.search}&` : '?'}${REHYDRATE_PARAM}=${value}`;
  return target.href;
}

/** `url` without `REHYDRATE_PARAM`, the rest of its query kept as spelled: the
 *  address a host remembers, or a page shows, once the first load has read it. */
export function withoutRehydrateParam(url: string): string {
  let target: URL;
  try { target = new URL(url); } catch { return url; }
  const parts = target.search.slice(1).split('&');
  const kept = parts.filter(part => part.split('=', 1)[0] !== REHYDRATE_PARAM);
  if (kept.length === parts.length) return url;
  target.search = kept.join('&');
  return target.href;
}

/** The body the host POSTs, as `application/json`, to a Tool's announced
 *  `save` path on its serving port. */
export const TOOL_SAVE_REQUEST = { v: 1 } as const;

/** The longest reply body, in UTF-8 bytes, a host reads; a longer one is not
 *  a save reply. */
export const TOOL_SAVE_REPLY_LIMIT = 4096;
const SAVE_ERROR_LIMIT = 1000;

/** A Tool's answer to the save request, sent with a 2xx status. Saved only
 *  when `dirty` is false and there is no `error`. */
export interface ToolSaveReply { dirty: boolean; error?: string }

/** Parse a save reply body, sanitizing its error text for display; null for
 *  anything else, another version included — never throws. */
export function parseToolSaveReply(body: string): ToolSaveReply | null {
  if (!withinBytes(body, TOOL_SAVE_REPLY_LIMIT)) return null;
  let record: unknown;
  try { record = JSON.parse(body); } catch { return null; }
  if (!isRecord(record) || record.v !== 1 || typeof record.dirty !== 'boolean'
    || (record.error !== undefined && typeof record.error !== 'string')) return null;
  return { dirty: record.dirty, ...(typeof record.error === 'string' ? { error: sanitizeText(record.error, SAVE_ERROR_LIMIT) ?? 'Save failed.' } : {}) };
}

/** The reply body a Tool answers the save request with. Throws on a value the
 *  host would refuse. */
export function toolSaveReply({ dirty, error }: ToolSaveReply): string {
  if (typeof dirty !== 'boolean') throw new TypeError('dirty must be a boolean');
  if (error !== undefined && typeof error !== 'string') throw new TypeError('error must be a string');
  const body = JSON.stringify({ v: 1, dirty, ...(error === undefined ? {} : { error }) });
  if (!withinBytes(body, TOOL_SAVE_REPLY_LIMIT)) throw new RangeError('save reply exceeds its size limit');
  return body;
}
