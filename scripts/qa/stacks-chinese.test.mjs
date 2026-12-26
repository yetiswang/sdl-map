// The Chinese of the researched texts (src/i18n/stacks-text.zh.json): complete, with the same numbers, and nothing left over.
// Run: npm test   (node --test scripts/qa/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { makeSite, translator } from '../../src/scripts/stacks/site.js';
import { load, container } from './stacks-render.mjs';

const table = JSON.parse(readFileSync(new URL('../../src/i18n/stacks-text.zh.json', import.meta.url)));
const { default: stacks } = await load('/src/data/sdl_stacks.json');
const { sdlSite } = await load('/src/utils/stacks-site.ts');
const { default: StacksBody } = await load('/src/components/StacksBody.astro');
const key = (english) => createHash('sha256').update(english).digest('hex').slice(0, 12), look = translator(table);

// Every text for which a Chinese page asks the table.
const asked = new Set();
await container.renderToString(StacksBody, { props: { site: makeSite({ ...sdlSite('zh'), translate: (english) => { asked.add(english); return look(english); } }) } });
// The names of tools, programs and models may stay as their makers write them. What says something in ordinary words has its
// Chinese: every question that is calculated, and any name of several words with one in small letters.
const items = stacks.computation.flatMap((c) => c.layers.flatMap((l) => l.items.map((i) => ({ ...i, layer: l.id }))));
const speaks = (name) => name !== 'RXN for Chemistry' && / /.test(name) && /(?<![\p{L}\d-])[a-z]{3,}(?![\p{L}\d-])/u.test(name);
const names = new Set([
  ...stacks.tools.map((t) => t.name),
  ...[...items.filter((i) => i.layer !== 'questions').map((i) => i.name), ...stacks.computation.flatMap((c) => c.used.flatMap((u) => u.software ?? [])), ...stacks.announced.map((n) => n.name), ...stacks.crossings.flatMap((c) => c.today.map((n) => n.name))].filter((name) => !speaks(name)),
]);

test('every researched text that a Chinese page shows has its Chinese', () => {
  assert.ok(asked.size > 2000, `${asked.size}`);
  assert.deepEqual([...asked].filter((english) => !look(english) && !names.has(english)), []);
});

test('no Chinese is left without its English', () => {
  const known = new Set([...asked].map(key));
  assert.deepEqual(Object.entries(table).filter(([k]) => !known.has(k)), []);
});

// The numbers of a text, whichever way they are written: 12 000, twelve, July, 380 million; 3.8 with yi (a hundred million), 1200 with wan (ten thousand).
const WORDS = Object.fromEntries('one two three four five six seven eight nine ten eleven twelve'.split(' ').map((w, i) => [w, i + 1]));
const MONTHS = Object.fromEntries('January February March April May June July August September October November December'.split(' ').map((w, i) => [w, i + 1]));
const TIMES = { million: 1e6, megapixel: 1e6, '\u4ebf': 1e8, '\u4e07': 1e4 };
const digits = (text) => [...text.replace(/\b[23]D\b/g, '').replace(/(?<=\d)[ ,](?=\d{3}(?!\d))/g, '').matchAll(/(\d+(?:\.\d+)?)(?: ?(million|megapixel|\u4ebf|\u4e07))?/g)].map(([, n, times]) => Math.round(n * (TIMES[times] ?? 1) * 1e6) / 1e6);
const spelled = (text) => [...text.matchAll(/[A-Za-z]+/g)].flatMap(([w]) => MONTHS[w] ?? WORDS[w.toLowerCase()] ?? []);
/** What one text has and the other has not. A number that English writes as a word may be a figure in Chinese. */
const unequal = (english, chinese) => {
  const left = digits(english), may = spelled(english), extra = [];
  for (const n of digits(chinese)) { const at = left.indexOf(n), word = may.indexOf(n); if (at >= 0) left.splice(at, 1); else if (word >= 0) may.splice(word, 1); else extra.push(n); }
  return [...left, ...extra];
};

test('the numbers of the English stand in the Chinese', () => {
  assert.deepEqual(unequal('Twelve of 12 000, 380 million in July, a 3D shape', '12 000 \u4e2d\u7684 12\uff0c7 \u6708 3.8 \u4ebf'), []);
  assert.deepEqual(unequal('Made 57 of 58', '58 \u4e2d\u7684 75'), [57, 75]);
  assert.deepEqual([...asked].filter((english) => look(english)).map((english) => [english, look(english), unequal(english, look(english))]).filter(([, , left]) => left.length), []);
});

test('the Chinese has no dashes', () => {
  assert.deepEqual(Object.values(table).filter((text) => !text.trim() || /[\u2013\u2014]/.test(text)), []);
});
