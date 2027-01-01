import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHAT_REPLY_LIMIT, parseChatReply, parseChatRequest } from '../dist/chats.js';

const chat = (fields = {}) => ({ id: 'thread-1', title: 'Fix the build', cwd: '/repo', updated: '2026-12-17T12:05:00Z', parent: null, subagent: false, open: ['env-1', 'thread-1'], ...fields });
const reply = (verb, body) => parseChatReply(verb, JSON.stringify({ v: 1, ...body }));

test('a Tool reads each request, and nothing else', () => {
  assert.deepEqual(parseChatRequest('{"v":1,"verb":"list","all":true}'), { v: 1, verb: 'list', all: true });
  assert.deepEqual(parseChatRequest('{"v":1,"verb":"list"}'), { v: 1, verb: 'list', all: false });
  assert.deepEqual(parseChatRequest('{"v":1,"verb":"fork","id":"mcp:1"}'), { v: 1, verb: 'fork', id: 'mcp:1' });
  for (const input of ['{"v":2,"verb":"list"}', '{"v":1,"verb":"delete","id":"a"}', '{"v":1,"verb":"read","id":"a/b"}', '{"v":1,"verb":"show"}', 'list', '[]']) {
    assert.equal(parseChatRequest(input), null, input);
  }
});

test('a host keeps each valid chat of a listing, bounded, and drops an invalid one alone', () => {
  const listed = reply('list', { chats: [
    chat({ title: `a\u0007${'x'.repeat(300)}`, updated: '2026-12-17T13:05:00+01:00', extra: 1 }),
    chat({ id: 'a/b' }),
    chat({ id: 'sub', cwd: 'relative', parent: 'thread-1', subagent: true, title: 7 }),
    chat({ id: 'bad-time', updated: 'yesterday' }),
    chat({ id: 'bad-open', open: ['a\nb'] }),
    chat({ id: 'no-open', open: undefined }),
    // 2,048 characters, but three bytes each.
    chat({ id: 'wide-open', open: ['界'.repeat(2048)] }),
  ] });
  assert.deepEqual(listed.chats.map((entry) => entry.id), ['thread-1', 'sub']);
  assert.equal(listed.chats[0].title, `a ${'x'.repeat(198)}`);
  assert.equal(listed.chats[0].updated, '2026-12-17T12:05:00.000Z');
  assert.equal('extra' in listed.chats[0], false);
  assert.deepEqual(listed.chats[1], { id: 'sub', title: null, cwd: null, updated: '2026-12-17T12:05:00.000Z', parent: 'thread-1', subagent: true, open: ['env-1', 'thread-1'] });
  assert.equal(reply('list', { chats: {} }), null);
});

test('show may find nothing; read and fork always name their chat', () => {
  assert.deepEqual(reply('show', { chat: null }), { chat: null });
  assert.equal(reply('show', {}), null);
  assert.equal(reply('fork', { chat: null }), null);
  assert.deepEqual(reply('fork', { chat: chat({ id: 'fork-1' }) }).chat.id, 'fork-1');
  const read = reply('read', { chat: chat(), messages: [{ role: 'user', text: 'ask\nmore' }, { role: 'system', text: 'x' }, { role: 'tool', text: 7 }, { role: 'summary', text: 'recap' }] });
  assert.deepEqual(read.messages, [{ role: 'user', text: 'ask\nmore' }, { role: 'summary', text: 'recap' }]);
  assert.equal(reply('read', { chat: chat() }), null);
});

test('a message keeps its lines and tabs, loses every other control character, and is cut when huge', () => {
  const text = (value) => reply('read', { chat: chat(), messages: [{ role: 'assistant', text: value }] }).messages.map((message) => message.text);
  assert.deepEqual(text('one\r\ntwo\rthree\n\tfour'), ['one\ntwo\nthree\n\tfour']);
  assert.deepEqual(text('\x1b]52;c;aGk=\x07\x1b[2Jclean\u009b'), [']52;c;aGk=[2Jclean']);
  assert.deepEqual(text('\x1b\x07'), []);
  const [cut] = text(`${'a'.repeat(1024 * 1024 - 1)}😀`);
  assert.equal(cut.length, 1024 * 1024 - 1);
});

test('an error reply names its code, and a malformed one is nothing', () => {
  assert.deepEqual(reply('read', { error: { code: 'unavailable', message: 'T3 Code is not running\n' } }), { error: { code: 'unavailable', message: 'T3 Code is not running' } });
  assert.deepEqual(reply('list', { error: { code: 'failed' } }), { error: { code: 'failed', message: 'failed' } });
  assert.equal(reply('list', { error: { code: 'teapot', message: 'x' } }), null);
  for (const output of ['', 'not json', '{"v":2,"chats":[]}', '[]']) assert.equal(parseChatReply('list', output), null, output);
  assert.equal(parseChatReply('list', ' '.repeat(CHAT_REPLY_LIMIT + 1)), null);
});
