// The five rooms of "Connected labs" and what passes between them, as plain numbers (src/scripts/stacks/room/crossings.js).
// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CROSSINGS, WAYS, LIGHTS, STILLS, TURN, PLAN, gateHome, LAYOUTS, ROOM, PLACES_AROUND, around, after, arch, lightAt, sizeAt, wayAt, layoutFor, inView } from '../../src/scripts/stacks/room/crossings.js';
import { cues, LOUDEST } from '../../src/scripts/stacks/room/sound.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../../src/${p}`, import.meta.url), 'utf8'));
const stacks = read('data/sdl_stacks.json'), words = read('i18n/stacks.json');

test('the same eight crossings as in the data, in their order, one after another at one pace', () => {
  assert.deepEqual(CROSSINGS, stacks.crossings.map((c) => c.id));
  let id = CROSSINGS[0];
  const seen = CROSSINGS.map(() => { const now = id; id = after(id); return now; });
  assert.deepEqual(seen, CROSSINGS);
  assert.equal(id, CROSSINGS[0]);
  assert.ok(TURN >= 3.5 && TURN <= 5, 'about four seconds each');
});

test('five different kinds of room for every sample form, always with the shared instrument', () => {
  const own = { films: 'films', solution: 'solution', formulations: 'solution', devices: 'batteries', living: 'cells' };
  for (const { id } of stacks.computation) {
    const kinds = around(id);
    assert.deepEqual(Object.keys(kinds).toSorted(), PLACES_AROUND.toSorted(), id);
    assert.equal(new Set([own[id] ?? id, ...Object.values(kinds)]).size, 5, `${id}: ${Object.values(kinds)}`);
    assert.equal(kinds['front-right'], 'instrument');
  }
});

test('no room stands on another, on any stage', () => {
  for (const [name, places] of Object.entries(LAYOUTS)) {
    const floors = Object.entries(places).map(([where, [x, z]]) => ({ where, x, z, w: where === 'centre' ? 15.2 : ROOM[0], d: where === 'centre' ? 12 : ROOM[1] }));
    floors.forEach((a, i) => floors.slice(i + 1).forEach((b) => assert.ok(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.z - b.z) >= (a.d + b.d) / 2, `${name}: ${a.where} on ${b.where}`)));
  }
  assert.deepEqual([layoutFor(712, 420), layoutFor(676, 570), layoutFor(350, 370)], ['wide', 'square', 'tall']);
});

test('every crossing leaves a room, arrives and lights it, within its turn', () => {
  for (const id of CROSSINGS) {
    assert.ok(WAYS[id].stops.length > 1, id);
    assert.ok(LIGHTS[id].length && LIGHTS[id].every(([where, at]) => where in LAYOUTS.wide && at > 0 && at < TURN - 0.5), id);
    assert.ok(STILLS[id] > 0 && STILLS[id] < TURN, id);
    for (const [where, at] of LIGHTS[id]) {
      assert.ok(lightAt(id, where, at + 0.4) > 0.9, `${id} at ${where}`);
      assert.ok(lightAt(id, where, 0) < 0.01 && lightAt(id, where, TURN) < 0.01, `${id} at ${where}: dark at both ends`);
    }
  }
  // All rooms take part where the name says so: the same tag in five, one plan for the four around.
  assert.equal(new Set(LIGHTS['identity-and-words'].map(([where]) => where)).size, 5);
  assert.deepEqual(LIGHTS.coordination.map(([where]) => where).toSorted(), PLACES_AROUND.toSorted());
  assert.deepEqual([wayAt(0), wayAt(TURN), sizeAt(0), sizeAt(TURN)], [0, 1, 0, 0]);
  assert.deepEqual(arch([0, 1, 2], [4, 5, 6], 3, 1), [4, 5, 6]);
});

test('one plan for four labs: a block begins where one in another row ends', () => {
  assert.deepEqual([...new Set(PLAN.map((b) => b.row))].toSorted(), [0, 1, 2, 3]);
  assert.equal(PLAN[0].from, 0);
  assert.equal(PLAN.at(-1).to, 1);
  PLAN.slice(1).forEach((b, k) => { assert.equal(b.from, PLAN[k].to); assert.notEqual(b.row, PLAN[k].row); });
  const long = PLAN.map((b) => b.to - b.from).toSorted((a, b) => a - b);
  long.slice(1).forEach((l, k) => assert.ok(l > 1.2 * long[k], `blocks of clearly different lengths: ${long[k].toFixed(2)} and ${l.toFixed(2)}`));
  assert.ok(long[0] > 0.11, 'long enough to be read when small');
  // The rooms light up in the order of the plan, and in the still picture the plan is full and all four are lit.
  const order = [...new Set(PLAN.map((b) => b.row))].map((row) => PLACES_AROUND[row]);
  assert.deepEqual(LIGHTS.coordination.map(([where]) => where), order);
  assert.ok(PLAN.every((b) => STILLS.coordination >= b.ends));
  for (const where of PLACES_AROUND) assert.equal(lightAt('coordination', where, STILLS.coordination), 1, where);
});

test('the lock hangs at the edge of its room, not over what stands in the middle', () => {
  for (const [layout, places] of Object.entries(LAYOUTS)) { const [x] = places['back-right'], [at] = gateHome(layout); assert.ok(Math.abs(at - x) > 0.36 * ROOM[0] && Math.abs(at - x) < 0.6 * ROOM[0], `${layout}: ${at - x}`); }
});

test('a chosen crossing is seen from nearer, with its rooms whole', () => {
  for (const id of CROSSINGS) for (const layout of Object.keys(LAYOUTS)) {
    const near = inView(id, layout), [w, d] = ROOM.map((x) => x / 2);
    for (const where of WAYS[id].stops) { const [x, z] = LAYOUTS[layout][where]; for (const s of [-1, 1]) assert.ok(near.some(([px, , pz]) => Math.abs(px - x - s * w) < 0.01 && Math.abs(pz - z - d) < 0.01), `${id} ${layout} ${where}`); }
  }
});

test('one soft tone at each arrival, and nothing else', () => {
  for (const id of CROSSINGS) {
    const list = cues({ crossing: id }, 1), moments = [...new Set(LIGHTS[id].map(([, at]) => at))];
    assert.deepEqual(list.map((c) => c.at), moments, id);
    for (const cue of list) assert.ok(!cue.air && cue.level <= 0.12 && cue.length <= 1.4 && cue.level < LOUDEST, id);
  }
});

test('the question and an explainer of at most five words, in every language', () => {
  for (const [locale, t] of Object.entries(words)) {
    assert.ok(t.ui.crossingQuestion, locale);
    assert.deepEqual(Object.keys(t.crossingShorts), CROSSINGS, locale);
    assert.equal(new Set(Object.values(t.crossingShorts)).size, 8, locale);
    if (locale !== 'en') for (const [id, text] of Object.entries(t.crossingShorts)) assert.notEqual(text, words.en.crossingShorts[id], `${locale} ${id}`);
  }
  for (const text of Object.values(words.en.crossingShorts)) assert.ok(text.split(' ').length <= 5, text);
});
