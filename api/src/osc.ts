/**
 * OSC 367 — the Dor Tool announcement (`docs/specs/dor-tool.md` -> OSC 367).
 * `DOR` on a phone keypad; registered in `docs/specs/terminal-escapes.md`.
 * A Tool writes these sequences to its terminal, each ending with its run's
 * key; its host acts on one only when that key is the live run's.
 *
 * **The announcement never mints a tool.** `port` selects among the ports the
 * scan already sees; an announced port that nothing bound frames nothing.
 *
 * Verb-multiplexed like OSC 633, so the contract can grow without burning
 * registry numbers. The payload is untrusted process output that reaches UI, so
 * it is sanitized and size-capped like OSC 9/99/777 (`docs/specs/alert.md`).
 */

import { isRecord, sanitizeText } from './sanitize.js';

/** Cap, in UTF-8 bytes, on the whole payload before parsing. A tool's
 *  announcement is a handful of fields; anything larger is a mistake or an
 *  attack, and JSON.parse on unbounded terminal output is not something to offer. */
export const TOOL_PAYLOAD_LIMIT = 4096;
/** Cap, in UTF-8 bytes, on `serve`'s `path` and `save` and `open`'s `path` and `fragment`. */
const FIELD_LIMIT = 2048;
// Display text, bounded in characters for what the host shows; every wire limit counts bytes.
const NAME_LIMIT = 200;
/** Cap, in UTF-8 bytes, on `open`'s `slot`. */
const SLOT_LIMIT = 256;

const encoder = new TextEncoder();
/** Whether `value` fits `limit` UTF-8 bytes; one past `limit` UTF-16 units
 *  cannot, so it is never encoded. */
function withinBytes(value: string, limit: number): boolean {
  return value.length <= limit && encoder.encode(value).length <= limit;
}

/** The environment variable a host gives a Tool's process its run's key in. */
export const TOOL_KEY_ENV = 'DOR_TOOL_KEY';

/** A run's key as a host makes it: 128 random bits, unpadded base64url. */
export function validToolKey(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{22}$/.test(value);
}

/** `content`, everything after `367;`, without the `;<key>` that ends it, when
 *  that key is the live run's `key`, compared in constant time; null for any
 *  other key, none, or no live run (`key` empty). */
export function keyedToolContent(content: string, key: string): string | null {
  const at = content.lastIndexOf(';');
  const given = at < 0 ? '' : content.slice(at + 1);
  let differs = key.length === 0 || given.length !== key.length ? 1 : 0;
  for (let i = 0; i < key.length; i++) differs |= key.charCodeAt(i) ^ given.charCodeAt(i);
  return differs === 0 ? content.slice(0, at) : null;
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
  /** The run is safe to stop: its args alone restart it correctly, and on
   *  the graceful-stop signal it may emit a `dehydrate` payload for fidelity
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

/**
 * Split `<verb>;<json>` for one OSC 367 verb and parse its object payload.
 * Returns null for another verb, an oversized or malformed payload, or a
 * non-object — never throws, because this runs on arbitrary process output.
 */
function parseToolPayload(content: string, verb: string): Record<string, unknown> | null {
  if (!content.startsWith(`${verb};`)) return null;
  const raw = content.slice(verb.length + 1);
  if (raw.length === 0 || !withinBytes(raw, TOOL_PAYLOAD_LIMIT)) return null;
  try {
    const payload: unknown = JSON.parse(raw);
    return isRecord(payload) ? payload : null;
  } catch {
    return null;
  }
}

/** Parse a `serve` announcement; `content` is everything after `367;`. */
export function parseToolAnnounce(content: string): ToolAnnounce | null {
  const record = parseToolPayload(content, 'serve');
  if (!record || record.v !== 1) return null;
  const announce: ToolAnnounce = {
    port: readPort(record.port),
    ...(validToolServePath(record.path) ? { path: record.path } : {}),
    ...(validToolServePath(record.save) ? { save: record.save } : {}),
    name: sanitize(record.name, NAME_LIMIT),
    dehydrate: record.dehydrate === true,
  };
  // An announcement that says nothing actionable is not an announcement. A
  // stated `dehydrate`, either value, is actionable alone: a terminal-only
  // Tool has no port, and `false` is how it withdraws.
  if (announce.port === null && typeof record.dehydrate !== 'boolean') return null;
  return announce;
}

/** Reject authority changes rather than trying to repair process output, and
 *  a query naming `REHYDRATE_PARAM`, the host's own on the first load. */
export function validToolServePath(value: unknown): value is string {
  return typeof value === 'string' && withinBytes(value, FIELD_LIMIT) && value.startsWith('/')
    && !value.startsWith('//') && !/[\\\u0000-\u0020\u007f-\u009f]/.test(value)
    && !new URLSearchParams(value.split('#', 1)[0].split('?').slice(1).join('?')).has(REHYDRATE_PARAM);
}

export interface ToolState { dirty: boolean }

/** Parse a `state` report; `content` is everything after `367;`. State is
 * independent of serving metadata. Reject unsupported versions and non-booleans
 * rather than treating absent or invalid data as clean. */
export function parseToolState(content: string): ToolState | null {
  const record = parseToolPayload(content, 'state');
  return record && record.v === 1 && typeof record.dirty === 'boolean' ? { dirty: record.dirty } : null;
}

/** Where an `open` shows its target: `preview`, the host's reusable preview
 *  pane; `self`, the sending Tool's own pane, the Tool interrupted and
 *  replaced; `new`, another pane (one already showing the target included).
 *  Protocol 1.x may add one, which a host that does not know it reads as `new`. */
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
  /** With `place: "preview"`, which of the host's preview panes: a name the
   *  Tool chooses, shared with any Tool naming the same one. A host with one
   *  preview pane ignores it, as it does on another `place`. */
  slot?: string;
}

/** C0, DEL, and C1 controls. */
const CONTROLS = /[\u0000-\u001f\u007f-\u009f]/;

export function validToolFragment(value: unknown): value is string {
  return typeof value === 'string' && withinBytes(value, FIELD_LIMIT) && !CONTROLS.test(value);
}

/** A preview slot's name: 1 to 256 bytes, with no control character. */
export function validToolSlot(value: unknown): value is string {
  return typeof value === 'string' && value !== '' && withinBytes(value, SLOT_LIMIT) && !CONTROLS.test(value);
}

function knownPlacement(value: unknown): value is ToolOpenPlacement {
  return TOOL_OPEN_PLACEMENTS.includes(value as ToolOpenPlacement);
}

/** Each is absent or valid. */
function validOpenFields(trusted: unknown, fragment: unknown, slot: unknown): boolean {
  return (trusted === undefined || typeof trusted === 'boolean')
    && (fragment === undefined || validToolFragment(fragment))
    && (slot === undefined || validToolSlot(slot));
}

/** An absolute native path: POSIX, or a Windows drive path. Never a URL, a
 * relative path, or one carrying a control character. */
export function validToolOpenPath(value: unknown): value is string {
  return typeof value === 'string' && withinBytes(value, FIELD_LIMIT)
    && (value.startsWith('/') || /^[A-Za-z]:[\\/]/.test(value)) && !CONTROLS.test(value);
}

/** One file or folder a Tool has open. */
export interface ToolFile {
  /** An absolute local path; a folder's ends with a separator. */
  path: string;
  /** Its part among the others, such as `before` and `after` in a comparison. */
  label?: string;
}

const FILE_LABEL_LIMIT = 200;

function validToolFile(value: unknown): value is ToolFile {
  return isRecord(value) && validToolOpenPath(value.path)
    && (value.label === undefined || (typeof value.label === 'string' && value.label.trim() !== ''
      && withinBytes(value.label, FILE_LABEL_LIMIT) && !CONTROLS.test(value.label)));
}

/** What a Tool has open. */
export interface ToolFiles { files: readonly ToolFile[] }

/** Parse a `files` list; `content` is everything after `367;`. Empty when the
 * Tool has nothing open. One bad entry refuses the whole, so a host never
 * shows half of a comparison. */
export function parseToolFiles(content: string): ToolFiles | null {
  const record = parseToolPayload(content, 'files');
  if (!record || record.v !== 1 || !Array.isArray(record.files) || !record.files.every(validToolFile)) return null;
  return { files: record.files.map(({ path, label }) => ({ path, ...label !== undefined && { label } })) };
}

/** Parse an `open` request; `content` is everything after `367;`. An absent
 * or unknown `place` is `new`, an absent `trusted` false; another `trusted`, or
 * a bad `fragment` or `slot`, refuses the whole. */
export function parseToolOpen(content: string): ToolOpen | null {
  const record = parseToolPayload(content, 'open');
  if (!record || record.v !== 1 || !validToolOpenPath(record.path)) return null;
  if (!validOpenFields(record.trusted, record.fragment, record.slot)) return null;
  return { path: record.path, place: knownPlacement(record.place) ? record.place : 'new', trusted: record.trusted === true,
    ...(record.fragment === undefined ? {} : { fragment: record.fragment as string }),
    ...(record.slot === undefined ? {} : { slot: record.slot as string }) };
}

export interface ServeOptions {
  /** The port to frame; omitted by a terminal-only Tool declaring only how it stops. */
  port?: number;
  /** The same-origin path to open on `port`. */
  path?: string;
  /** The same-origin path on `port` the host POSTs a save request to. Put an
   *  unguessable token in it: any local page can reach a loopback port. */
  save?: string;
  /** Safe to stop: args alone restart this run, and it may emit
   *  `dehydrateSequence` on the graceful-stop signal (Ctrl+C / `SIGINT`). */
  dehydrate?: boolean;
}

/** The `serve` announcement a Tool writes once its server listens: the port to
 * frame and, optionally, the same-origin path to open on it and whether the
 * host may stop it while idle. Throws on a value the host would ignore. */
export function serveSequence({ port, path, save, dehydrate }: ServeOptions, key: string): string {
  if (port !== undefined && readPort(port) === null) throw new RangeError(`not a TCP port: ${port}`);
  if (path !== undefined && (port === undefined || !validToolServePath(path))) throw new RangeError(`not a same-origin path: ${JSON.stringify(path)}`);
  if (save !== undefined && (port === undefined || !validToolServePath(save))) throw new RangeError(`not a same-origin save path: ${JSON.stringify(save)}`);
  if (dehydrate !== undefined && typeof dehydrate !== 'boolean') throw new TypeError('dehydrate must be a boolean');
  if (port === undefined && dehydrate === undefined) throw new RangeError('a serve announcement must state a port or dehydrate');
  return sequence('serve', {
    ...(port !== undefined ? { port } : {}), ...(path !== undefined ? { path } : {}),
    ...(save !== undefined ? { save } : {}),
    ...(dehydrate !== undefined ? { dehydrate } : {}), v: 1,
  }, key);
}

/** The `state` report a Tool writes whenever its unsaved state changes. */
export function stateSequence({ dirty }: ToolState, key: string): string {
  if (typeof dirty !== 'boolean') throw new TypeError('dirty must be a boolean');
  return sequence('state', { v: 1, dirty }, key);
}

/** The `open` request a Tool writes to show `path` in the preview pane, in
 * place of itself, or in another pane (`place`), `trusted` only for a file the
 * user picked in its page, `slot` naming which preview pane. The host answers
 * nothing. Throws on values it would ignore. */
export function openSequence({ path, place, trusted, fragment, slot }: Pick<ToolOpen, 'path'> & Partial<ToolOpen>, key: string): string {
  if (!validToolOpenPath(path)) throw new RangeError(`not an absolute path: ${JSON.stringify(path)}`);
  if ((place !== undefined && !knownPlacement(place)) || !validOpenFields(trusted, fragment, slot)) throw new TypeError('invalid open place, trusted, fragment, or slot');
  // JSON drops the undefined fields.
  return sequence('open', { v: 1, path, place, trusted, fragment, slot }, key);
}

/** The `files` list a Tool writes whenever what it has open changes, each one
 * replacing the last. Throws on a value the host would ignore. */
export function filesSequence({ files }: ToolFiles, key: string): string {
  const bad = files.find(file => !validToolFile(file));
  if (bad !== undefined) throw new RangeError(`not a labeled absolute path: ${JSON.stringify(bad)}`);
  return sequence('files', { v: 1, files: files.map(({ path, label }) => ({ label, path })) }, key);
}

/** The one chat a Tool's page shows: `owner` names the program that drives it,
 *  such as `t3`, and `id` is that owner's id for it. */
export interface ToolChat { owner: string; id: string }

const CHAT_OWNER = /^[a-z][a-z0-9]{0,31}$/;
const CHAT_ID = /^[\w.:-]{1,256}$/;

function validToolChat(value: unknown): value is ToolChat {
  return isRecord(value) && typeof value.owner === 'string' && CHAT_OWNER.test(value.owner)
    && typeof value.id === 'string' && CHAT_ID.test(value.id);
}

/** Parse a `chat` report; `content` is everything after `367;`. `chat` is null
 * when the Tool shows no one chat. Neither `owner` nor `id` alone is a chat, so
 * one without the other refuses the message. */
export function parseToolChat(content: string): { chat: ToolChat | null } | null {
  const record = parseToolPayload(content, 'chat');
  if (!record || record.v !== 1) return null;
  if (record.owner === undefined && record.id === undefined) return { chat: null };
  return validToolChat(record) ? { chat: { owner: record.owner, id: record.id } } : null;
}

/** The `chat` report a Tool writes whenever the chat it shows changes, null when
 * it shows none. Throws on a value the host would ignore. */
export function chatSequence(chat: ToolChat | null, key: string): string {
  if (chat !== null && !validToolChat(chat)) throw new RangeError(`not a chat: ${JSON.stringify(chat)}`);
  return sequence('chat', chat === null ? { v: 1 } : { v: 1, owner: chat.owner, id: chat.id }, key);
}

export interface ToolDehydrate {
  /** The `state` the Tool wrote, as JSON, and nothing else from its message;
   *  absent when it kept nothing (`{"v":1}`). */
  state?: string;
}

/** Parse a `dehydrate` payload; `content` is everything after `367;`. The host
 * checks only its version, bound, and a present `state` not `null`: the state
 * is the Tool's own business, handed back whole (`docs/specs/dor-tool.md` ->
 * Reaping). */
export function parseToolDehydrate(content: string): ToolDehydrate | null {
  const record = parseToolPayload(content, 'dehydrate');
  if (!record || record.v !== 1 || record.state === null) return null;
  return record.state === undefined ? {} : { state: JSON.stringify(record.state) };
}

/** The `dehydrate` payload a Tool writes on the graceful-stop signal, just
 * before it exits: small JSON it reads back with `readRehydrateParam` when the
 * host restarts it, or, with no `state`, word that it kept nothing. Never a
 * document — the host drops one past its limit, so this throws instead. */
export function dehydrateSequence(state: unknown, key: string): string {
  if (state === null) throw new TypeError('dehydrate state must be a JSON value other than null');
  if (state === undefined) return sequence('dehydrate', { v: 1 }, key);
  if (rehydrateValue({ v: 1, state }) === null) throw new RangeError('dehydrate state exceeds its encoded size limit');
  return sequence('dehydrate', { v: 1, state }, key);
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

/** JSON leaves DEL and the C1 controls raw, and a C1 ST inside a string would
 *  end the sequence early; a `dehydrate` state is the Tool's own, so escape
 *  rather than refuse (docs/specs/dor-tool.rationale.md -> OSC 367). */
function sequence(verb: string, payload: object, key: string): string {
  if (!validToolKey(key)) throw new RangeError('not a run\'s key');
  // JSON escaping can expand a field beyond its own bound. The host caps the
  // serialized payload before parsing, so never emit a sequence it will ignore.
  const raw = JSON.stringify(payload).replace(/[\u007f-\u009f]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
  if (!withinBytes(raw, TOOL_PAYLOAD_LIMIT)) throw new RangeError('Tool payload exceeds its serialized size limit');
  return `\x1b]367;${verb};${raw};${key}\x1b\\`;
}
