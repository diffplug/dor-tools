/**
 * Chat owners (`PROTOCOL.md` -> Chat owners): a Tool that shows an agent
 * coordinator's chats answers its host's questions about them through a
 * command of its own, run once per request, with one JSON request on its
 * standard input and one JSON reply on its standard output.
 *
 * The reply is untrusted process output that reaches the user's screen and the
 * host's other commands, so every field is checked and bounded here, and an
 * invalid chat or message is dropped alone.
 */

import { validChatId, validChatOwner, validToolOpenPath } from './osc.js';
import { isRecord, sanitizeText, withinBytes } from './sanitize.js';

export { validChatId, validChatOwner };

/** The questions a host asks. `fork` alone changes anything, and a host asks it only for its user. */
export const CHAT_VERBS = ['list', 'show', 'read', 'fork'] as const;
export type ChatVerb = typeof CHAT_VERBS[number];

export type ChatRequest =
  /** Every chat; with `all`, those other agents started too. */
  | { v: 1; verb: 'list'; all: boolean }
  /** One chat, its messages, or a new branch of it. */
  | { v: 1; verb: 'show' | 'read' | 'fork'; id: string };

/** One chat, as its owner describes it. */
export interface OwnedChat {
  /** The owner's id for it: 1 to 256 letters, digits, `_`, `.`, `:` and `-`. */
  id: string;
  /** What the user or the agent called it; null when nothing did. */
  title: string | null;
  /** The absolute local folder it works in, when it has one. */
  cwd: string | null;
  /** When it last changed, as ISO 8601. */
  updated: string;
  /** The id of the chat that started it, when another one did. */
  parent: string | null;
  /** Another agent started it, rather than a person, so a host lists it only with `all`. */
  subagent: boolean;
  /** The arguments that start the declaring Tool on this chat. */
  open: string[];
}

/** One message of a chat. `tool` is one line per tool call; `summary` is a recap of what came before. */
export interface OwnedChatMessage {
  role: 'user' | 'assistant' | 'tool' | 'summary';
  text: string;
}

/** Why the owner could not answer. `unavailable`: what it reaches is not running, as a server not started. */
export interface ChatReplyError {
  code: 'unavailable' | 'not_found' | 'failed';
  message: string;
}

export type ChatReply =
  | { chats: OwnedChat[] }
  | { chat: OwnedChat | null }
  | { chat: OwnedChat; messages: OwnedChatMessage[] }
  | { error: ChatReplyError };

/** Cap, in UTF-8 bytes, on a reply a host reads: a whole chat's messages fit. */
export const CHAT_REPLY_LIMIT = 64 * 1024 * 1024;
const TITLE_LIMIT = 200;
const ERROR_LIMIT = 2000;
/** Cap, in UTF-16 code units, on one message's text: a long reply fits whole. */
const TEXT_LIMIT = 1024 * 1024;
const OPEN_ARG_LIMIT = 2048;
const OPEN_ARGS = 16;
const ROLES: readonly OwnedChatMessage['role'][] = ['user', 'assistant', 'tool', 'summary'];
const ERROR_CODES: readonly ChatReplyError['code'][] = ['unavailable', 'not_found', 'failed'];
const CONTROLS = /[\x00-\x1f\x7f-\x9f]/;
/** Every control character but the line feed and the tab, which a message keeps. */
const TEXT_CONTROLS = /[\x00-\x08\x0b-\x1f\x7f-\x9f]/g;

/** Read a request, as a Tool's chat command does from its standard input; null when it is not one. */
export function parseChatRequest(input: string): ChatRequest | null {
  const record = parseJson(input);
  if (!record || record.v !== 1 || !(CHAT_VERBS as readonly unknown[]).includes(record.verb)) return null;
  if (record.verb === 'list') return { v: 1, verb: 'list', all: record.all === true };
  return validChatId(record.id) ? { v: 1, verb: record.verb as Exclude<ChatVerb, 'list'>, id: record.id } : null;
}

/** Read the reply to a request of `verb`; null when it is malformed whole. */
export function parseChatReply(verb: ChatVerb, output: string): ChatReply | null {
  const record = parseJson(output);
  if (!record || record.v !== 1) return null;
  if (record.error !== undefined) {
    const { code, message } = isRecord(record.error) ? record.error : {};
    if (!(ERROR_CODES as readonly unknown[]).includes(code)) return null;
    const text = typeof message === 'string' ? sanitizeText(message, ERROR_LIMIT) : null;
    return { error: { code: code as ChatReplyError['code'], message: text ?? String(code) } };
  }
  if (verb === 'list') return Array.isArray(record.chats) ? { chats: record.chats.flatMap((chat) => ownedChat(chat) ?? []) } : null;
  const chat = ownedChat(record.chat);
  if (verb === 'show') return chat || record.chat === null ? { chat } : null;
  if (!chat) return null;
  if (verb === 'fork') return { chat };
  return Array.isArray(record.messages) ? { chat, messages: record.messages.flatMap((message) => ownedMessage(message) ?? []) } : null;
}

function ownedChat(value: unknown): OwnedChat | null {
  if (!isRecord(value) || !validChatId(value.id)) return null;
  const { title, cwd, updated, parent, subagent, open } = value;
  if (typeof updated !== 'string' || Number.isNaN(Date.parse(updated))) return null;
  if (!Array.isArray(open) || open.length > OPEN_ARGS || !open.every(validOpenArg)) return null;
  return {
    id: value.id,
    title: typeof title === 'string' ? sanitizeText(title, TITLE_LIMIT) : null,
    cwd: validToolOpenPath(cwd) ? cwd : null,
    updated: new Date(updated).toISOString(),
    parent: validChatId(parent) ? parent : null,
    subagent: subagent === true,
    open: [...open],
  };
}

function ownedMessage(value: unknown): OwnedChatMessage | null {
  if (!isRecord(value) || !(ROLES as readonly unknown[]).includes(value.role) || typeof value.text !== 'string') return null;
  const text = value.text.replace(/\r\n?/g, '\n').replace(TEXT_CONTROLS, '');
  // Never half a surrogate pair at the cut.
  const cut = text.length <= TEXT_LIMIT ? text : text.slice(0, /[\ud800-\udbff]/.test(text[TEXT_LIMIT - 1]) ? TEXT_LIMIT - 1 : TEXT_LIMIT);
  return cut.trim() ? { role: value.role as OwnedChatMessage['role'], text: cut } : null;
}

function validOpenArg(value: unknown): value is string {
  return typeof value === 'string' && withinBytes(value, OPEN_ARG_LIMIT) && !CONTROLS.test(value);
}

function parseJson(text: string): Record<string, unknown> | null {
  if (!withinBytes(text, CHAT_REPLY_LIMIT)) return null;
  try {
    const value: unknown = JSON.parse(text);
    return isRecord(value) ? value : null;
  } catch {
    return null;
  }
}
