// Which sound the 3D room makes at which moment (src/scripts/stacks/room/sound.js). How it sounds is checked in stacks-page.mjs.
// Run: npm test   (node --test scripts/qa/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cues, note, TOUCHES } from '../../src/scripts/stacks/room/sound.js';
import { ROOMS } from '../../src/scripts/stacks/room/looks.js';
import * as timing from '../../src/scripts/stacks/room/timing.js';

const { ROOM, ROUND, PLAYS, SCAN, STEP, POINTS, STARTS, LANDED, arrangement, spectrum, pointX } = timing;
const { lab } = JSON.parse(readFileSync(new URL('../../src/data/sdl_stacks.json', import.meta.url), 'utf8')), { films } = lab;
const VARIED = ['decide', 'make', 'measure', 'analyse', 'move'];
const OPTIONS = films.filter((p) => VARIED.includes(p.id)).flatMap((p) => p.options.map((o) => [p.id, o.id]));
const of = (part, option, round = 1) => cues(arrangement(part, option), round);
const span = (list) => [Math.min(...list.map((c) => c.at)), Math.max(...list.map((c) => c.at + c.length))];
const near = (a, b, message, by = 0.12) => assert.ok(Math.abs(a - b) <= by, `${message}: ${a.toFixed(2)}, expected ${b}`);

test('every option of every step has its sound, and only an open part is heard', () => {
  const characters = new Set();
  for (const [part, option] of OPTIONS) {
    const list = of(part, option);
    assert.ok(list.length, `${part} ${option} is silent`);
    assert.ok(list.every((c) => c.part === part), `${part} ${option}`);
    characters.add(JSON.stringify(list.map(({ at, hz, air }) => [at.toFixed(2), air, hz.length])));
  }
  // Measuring in line or apart sounds alike but for the way into the line.
  assert.equal(characters.size, OPTIONS.length, 'every option has a character of its own');
  for (const part of ['run', 'connect']) assert.deepEqual(of(part, 'any'), []);
  assert.deepEqual(new Set(cues(arrangement(null, null), 1).map((c) => c.part)), new Set([...VARIED, 'record']));
});

test('sounds stand at the moments that are seen', () => {
  const clear = (list) => list.reduce((a, b) => b.level > a.level ? b : a);
  near(clear(of('decide', 'bayesian')).at, 2.1, 'the marker has arrived', 0.01);
  near(clear(of('decide', 'active-learning')).at, 2, 'the marker has arrived', 0.01);
  for (const [option, [from, to]] of Object.entries({ solution: [timing.DROPS[0] + timing.FALL, timing.SPIN[1]], vacuum: timing.SOURCE, gas: [timing.GAS, timing.GAS + timing.LAYERS * timing.TURN] })) {
    const [first, last] = span(of('make', option));
    near(first, from, `${option} begins`);
    near(last, to, `${option} ends`);
  }
  const touches = of('measure', 'apart');
  assert.equal(touches.length, POINTS);
  touches.forEach((c, k) => near(c.at, SCAN + k * STEP, `point ${k}`, 0.05));
  for (const option of ['track', 'mobile', 'vacuum']) assert.ok(of('move', option).some((c) => c.at === timing.ALONG[0] && c.at + c.length <= timing.ALONG[1] + 0.001), option);
  cues(arrangement(null, null), 1).filter((c) => c.part === 'record').forEach((c, k) => near(c.at, STARTS[k] + LANDED, 'an entry lands'));
  // Everything falls into the round, and the first moment is never cut off by its start.
  for (const [part, option] of OPTIONS) for (const c of of(part, option)) assert.ok(c.at >= 0.05 && c.at < ROUND, `${part} ${option} at ${c.at}`);
});

test('the tones of a fitted curve rise and fall with it', () => {
  for (let round = 1; round < 8; round++) {
    const { at } = spectrum(round), tones = of('analyse', 'fitting', round).slice(0, POINTS).map((c) => c.hz[0]);
    for (let k = 1; k < POINTS; k++) {
      const rise = at(pointX(k)) - at(pointX(k - 1));
      if (Math.abs(rise) > 0.12) assert.equal(Math.sign(tones[k] - tones[k - 1]), Math.sign(rise), `round ${round}, point ${k}`);
    }
  }
});

test('all tones are of one key, short, and never sudden', () => {
  const key = new Set([0, 2, 4, 7, 9]);
  for (let round = 1; round < 7; round++) for (const [part, option] of OPTIONS) for (const c of of(part, option, round)) {
    if (!c.air) for (const hz of c.hz) { const steps = 12 * Math.log2(hz / note(0)); assert.ok(Math.abs(steps - Math.round(steps)) < 0.01 && key.has((Math.round(steps) % 12 + 12) % 12), `${part} ${option}: ${hz}`); }
    assert.ok(c.length <= 3.2, `${part} ${option} sounds for ${c.length} s`);
    assert.ok(c.level > 0 && c.level < 1.1);
  }
});

test('the same round sounds the same, and the next one a little different', () => {
  assert.deepEqual(cues(ROOM, 3), cues(ROOM, 3));
  for (const [part, option] of OPTIONS) assert.notDeepEqual(of(part, option, 1), of(part, option, 2), `${part} ${option}`);
});

test('the sounds for the hand are short, in key, and the softest for a highlight', () => {
  const loudest = (list) => Math.max(...list.map((c) => c.level)), key = new Set([0, 2, 4, 7, 9]);
  const steps = OPTIONS.map(([part, option]) => loudest(of(part, option))).sort((a, b) => a - b), usual = steps[steps.length >> 1];
  assert.ok(loudest(TOUCHES.hover) < 0.4 * usual && loudest(TOUCHES.hover) < steps[0], `hover ${loudest(TOUCHES.hover)}, steps ${steps}`);
  assert.ok(loudest(TOUCHES.select) > 2 * loudest(TOUCHES.hover), 'fuller to select');
  const tone = (kind) => TOUCHES[kind].find((c) => !c.air);
  assert.ok(tone('close').hz[0] < tone('select').hz[0], 'lower to close');
  for (const c of Object.values(TOUCHES).flat()) {
    assert.ok(c.length <= 0.15);
    if (!c.air) assert.ok(key.has((Math.round(12 * Math.log2(c.hz[0] / note(0))) % 12 + 12) % 12));
  }
});

test('an open part is heard while it plays', () => {
  for (const part of VARIED) { const [from, to] = PLAYS[part]; assert.ok(of(part, ROOM[part]).some((c) => c.at >= from && c.at < to), part); }
});

test('with computation an arrival has a quiet tone', () => {
  const { FEEDS } = timing, plain = cues(ROOM, 1), fed = cues({ ...ROOM, fed: true }, 1), added = fed.filter((c) => !plain.some((p) => p.at === c.at && p.part === c.part && p.hz?.[0] === c.hz?.[0]));
  assert.equal(added.length, 4);
  for (const [part, { arrives }] of Object.entries(FEEDS)) for (const at of arrives) assert.ok(added.some((c) => c.part === part && c.at >= at && c.at < at + LANDED), `${part} at ${at}`);
  const loudest = Math.max(...plain.map((c) => c.level));
  for (const c of added) assert.ok(c.level <= loudest);
});

test('every option of the other sample forms has its sound, within the round', () => {
  for (const [form, parts] of Object.entries(lab)) {
    if (form === 'films') continue;
    const base = { ...ROOMS[form], form };
    for (const p of parts.filter((p) => VARIED.includes(p.id))) for (const o of p.options) {
      const room = arrangement(p.id, o.id, base), list = cues(room, 1), at = `${form} ${p.id} ${o.id}`;
      // Without a transfer nothing moves, so there is nothing to hear.
      assert.equal(list.length > 0, room.move !== 'none' || p.id !== 'move', at);
      for (const c of list) assert.ok(c.part === p.id && c.at >= 0.05 && c.at < ROUND && c.length > 0 && c.level > 0 && c.hz.every(Number.isFinite), `${at}: ${JSON.stringify(c)}`);
    }
  }
});
