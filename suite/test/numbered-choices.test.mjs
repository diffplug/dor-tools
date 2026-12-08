import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { load } from './bundle.mjs';

const { chooseByNumber } = await load('../viewer/numbered-choices.ts');

test('a second key while a choice is held commits the held one first, then presses its own', () => {
  const { window: w } = new JSDOM('<div id="list"><button>1 One</button><button>2 Two</button></div>');
  const list = w.document.getElementById('list');
  const clicked = [];
  for (const button of list.querySelectorAll('button')) button.addEventListener('click', () => clicked.push(button.textContent));
  list.addEventListener('keydown', event => chooseByNumber(event, list));
  const send = (type, key) => list.dispatchEvent(new w.KeyboardEvent(type, { key, code: `Digit${key}`, bubbles: true, cancelable: true }));
  send('keydown', '1');
  send('keydown', '2');
  assert.deepEqual(clicked, ['1 One']);
  send('keyup', '1');
  send('keyup', '2');
  assert.deepEqual(clicked, ['1 One', '2 Two']);
});
