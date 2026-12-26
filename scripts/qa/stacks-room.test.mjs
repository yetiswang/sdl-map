// What the whole room shows from round to round (src/scripts/stacks/room/timing.js).
// Run: npm test   (node --test scripts/qa/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROOM, VARIETY, CHANGES, ROUND, START, arrangement, vary, varied, standing, shownIn, PLATES, FEEDS, TRAVEL, STARTS, LANDED, LANDS_FED, plateAt, onItsWay, answerOf, framed, PLACES, SPOTS, TOP } from '../../src/scripts/stacks/room/timing.js';
import { ROOMS, VARIETIES, ELSEWHERE, INSIDE, BY_TUBE, look } from '../../src/scripts/stacks/room/looks.js';
import { three } from '../../src/scripts/stacks/room/stage.js';
import { buildLab } from '../../src/scripts/stacks/room/lab.js';
import { atOnce } from '../../src/scripts/stacks/room/turns.js';
import { createCamera } from '../../src/scripts/stacks/room/camera.js';
import { createNames } from '../../src/scripts/stacks/room/names.js';

const { lab, computation } = JSON.parse(readFileSync(new URL('../../src/data/sdl_stacks.json', import.meta.url), 'utf8'));
const { films } = lab;
const ids = (part) => films.find((p) => p.id === part).options.map((o) => o.id);
// The room at the end of each of so many rounds.
function rounds(count, first = ROOM) {
  const list = [first];
  while (list.length < count) list.push(CHANGES.reduce((room, [, what]) => vary(room, what), list.at(-1)));
  return list;
}

test('every option of Decide, Make, Analyse and Sample transfer comes by within four rounds', () => {
  for (const part of ['decide', 'make', 'analyse']) assert.deepEqual(VARIETY[part].toSorted(), ids(part).toSorted(), part);
  assert.deepEqual(VARIETY.move.toSorted(), ids('move').filter((o) => o !== 'none').toSorted());
  const seen = rounds(4);
  for (const [part, options] of Object.entries(VARIETY)) assert.deepEqual(new Set(seen.map((r) => r[part])), new Set(options), part);
});

test('each round shows another option, in the same order every time', () => {
  const list = rounds(40);
  assert.deepEqual(list, rounds(40));
  for (let i = 1; i < list.length; i++) for (const part of Object.keys(VARIETY)) assert.notEqual(list[i][part], list[i - 1][part], `round ${i}, ${part}`);
});

test('Measure keeps its place, and a transfer under vacuum has a film made in vacuum', () => {
  for (const room of rounds(40)) {
    assert.equal(room.measure, 'apart');
    assert.ok(room.move !== 'vacuum' || room.make === 'vacuum');
    const { open, inside, mask, ...stands } = arrangement(null, null, room);
    for (const part of Object.keys(ROOM)) assert.equal(stands[part], room[part], 'the arrangement changes nothing');
  }
});

test('one part changes at a time, while nothing happens at it', () => {
  // When each part is at work or holds the sample, in seconds of a round.
  const busy = { decide: [[0, 3.9], [15.4, 17]], make: [[3.8, 8.35]], analyse: [[0, 9.9], [10.5, 15.4]], move: [[5.6, 11.8]] };
  const moments = CHANGES.map(([at]) => at);
  assert.deepEqual(moments, moments.toSorted((a, b) => a - b));
  let room = ROOM;
  for (let i = 0; i < 12; i++) for (const [at, what] of CHANGES) {
    const next = vary(room, what), changed = Object.keys(VARIETY).filter((part) => next[part] !== room[part]);
    assert.ok(changed.length <= 1, `${what}: ${changed}`);
    for (const part of changed) assert.ok(at < ROUND && busy[part].every(([from, to]) => at + 0.6 <= from || at >= to), `${part} changes at ${at}`);
    if (changed[0] === 'make') assert.equal(next.move, null, 'nothing connects Make while it changes');
    room = next;
  }
});

test('the room starts changing within five seconds', () => {
  const changes = [];
  let room = ROOM;
  for (let time = START; time < START + 30; time += 0.02) {
    const next = varied(room, time, 0.02), part = Object.keys(VARIETY).find((p) => next[p] !== room[p]);
    if (part) changes.push([time - START, part]);
    room = next;
  }
  // The new shape takes half a second to stand there.
  const [[first, part]] = changes, [second] = changes.find(([, other]) => other !== part);
  assert.ok(first > 1 && first + 0.6 <= 5, `the first change after ${first.toFixed(1)} s`);
  assert.ok(second <= 10, `the second part after ${second.toFixed(1)} s`);
});

test('time brings the changes, whatever the steps it takes', () => {
  const after = (rounds, step) => { let room = ROOM; for (let time = START; time < rounds * ROUND; time += step) room = varied(room, time, step); return room; };
  assert.deepEqual(after(1, 0.05), ROOM, 'the visitor comes into the room that the flat drawing shows');
  for (const step of [0.008, 0.02, 0.04]) assert.deepEqual(after(6, step), after(6, 0.05), `steps of ${step} s`);
  assert.deepEqual(varied(ROOM, 5 * ROUND + 9, 0), ROOM, 'no time, no change');
});

test('a click opens what a part shows, always at its own station', () => {
  for (const room of rounds(12)) for (const part of Object.keys(ROOM)) assert.equal(shownIn(arrangement(null, null, room), part), room[part]);
  const half = vary(ROOM, 'move out');
  assert.equal(shownIn(half, 'make'), ROOM.make);
  assert.ok(VARIETY.move.includes(shownIn(half, 'move')));
  // With a part open, its neighbours show what it made of them.
  assert.equal(shownIn(arrangement('measure', 'during'), 'make'), 'vacuum');
  // Measured inside Make, or without a transfer, a part has no place of its own: it opens where it has one.
  for (const room of [arrangement('measure', 'during'), arrangement('move', 'none')]) {
    assert.equal(shownIn(room, 'measure'), 'apart');
    assert.equal(shownIn(room, 'move'), null, 'the marked one');
  }
  assert.equal(shownIn(arrangement('measure', 'inline'), 'measure'), 'inline', 'it stands in line and is seen there');
  assert.equal(shownIn(arrangement('measure', 'inline'), 'move'), null, 'no transfer is seen');
  assert.equal(shownIn(ROOM, 'record'), null, 'a part without variety');
});

test('the round goes on from what a visitor leaves behind', () => {
  for (const [part, option] of films.flatMap((p) => p.options.map((o) => [p.id, o.id]))) {
    const left = standing(arrangement(part, option, rounds(3)[2]));
    assert.equal(left.measure, 'apart');
    if (part in VARIETY && VARIETY[part].includes(option)) assert.equal(left[part], option);
    for (const [key, options] of Object.entries(VARIETY)) assert.ok(options.includes(left[key]), `${part} ${option}: ${key} is ${left[key]}`);
    assert.ok(left.move !== 'vacuum' || left.make === 'vacuum', `${part} ${option}`);
    const seen = rounds(5, left);
    for (const [key, options] of Object.entries(VARIETY)) assert.deepEqual(new Set(seen.map((r) => r[key])), new Set(options), `${part} ${option}: ${key}`);
  }
  // A part that is left between two moments skips its change, and never ends in a half one.
  assert.equal(vary(ROOM, 'make').make, ROOM.make);
  assert.equal(vary(ROOM, 'move in').move, ROOM.move);
});

test('the stack has the layers of the data, each a step further forward than the one above it', () => {
  for (const { id, layers } of computation) assert.deepEqual(layers.map((l) => l.id), PLATES, id);
  PLATES.slice(1).forEach((_, i) => assert.ok(plateAt(i + 1).y > plateAt(i).y && plateAt(i + 1).front < plateAt(i).front));
});

test('what comes from the stack arrives when nothing else lands there, and is answered then', () => {
  for (const [part, { from, arrives }] of Object.entries(FEEDS)) {
    assert.ok(PLATES.includes(from));
    for (const at of arrives) {
      assert.ok(onItsWay(part, at - 0.01) > 0.99 && onItsWay(part, (at - TRAVEL + 0.05 + ROUND) % ROUND) < 0.03, `${part} ${at}: on its way until it arrives`);
      assert.ok(answerOf(part, at) < 0.01 && answerOf(part, at + 0.5) > 0.9 && answerOf(part, (at + 2) % ROUND) < 0.01, `${part} ${at}: answered at once, and not for long`);
    }
    // One at a time on a line.
    const [a, b] = arrives;
    assert.ok(b - a > TRAVEL && a + ROUND - b > 1);
  }
  LANDS_FED.forEach(([at], i) => { const next = LANDS_FED[i + 1]?.[0] ?? ROUND; assert.ok(next - at > LANDED, `an entry lands on another at ${at}`); });
  assert.equal(LANDS_FED.length, STARTS.length + 2);
});

// ---- The other sample forms ------------------------------------------------------
const others = Object.keys(lab).filter((form) => form !== 'films'), roomOf = (form) => ({ ...ROOMS[form], form });

test('each sample form shows all its options in turn, but for those that move, remove or replace a station', () => {
  for (const form of others) {
    const options = (part) => lab[form].find((p) => p.id === part).options.map((o) => o.id), list = [roomOf(form)];
    while (list.length < 12) list.push(CHANGES.reduce((room, [, what]) => vary(room, what), list.at(-1)));
    for (const [part, varied] of Object.entries(VARIETIES[form])) {
      assert.deepEqual(varied.toSorted(), options(part).filter((o) => part !== 'move' || (o !== 'none' && (o !== 'tubing' || BY_TUBE.includes(ROOMS[form].measure)))).toSorted(), `${form} ${part}`);
      assert.deepEqual(new Set(list.map((room) => room[part])), new Set(varied), `${form} ${part}`);
      for (let i = 1; i < list.length; i++) assert.notEqual(list[i][part], list[i - 1][part], `${form} ${part}, round ${i}`);
    }
    for (const room of list) assert.deepEqual([room.form, room.measure], [form, ROOMS[form].measure]);
  }
});

test('measured where it is made, or without a transfer, the sample stays in Make', () => {
  for (const form of others) for (const p of lab[form]) for (const { id } of p.options) {
    const room = arrangement(p.id, id, roomOf(form)), [within, vessel, stays = vessel] = INSIDE[form] ?? [], inside = (p.id === 'measure' && id === within) || (p.id === 'move' && id === 'none');
    // A tube leads to an instrument in line. To one that stands apart a robot brings the sample, and afterwards the tube is back.
    const way = p.id === 'move' ? id : p.id === 'measure' && ROOMS[form].move === 'tubing' && !['inline', 'auto-sample'].includes(id) ? 'arm' : ROOMS[form].move;
    assert.deepEqual([room.inside, room.make, room.move], inside ? [true, p.id === 'move' ? stays : vessel, 'none'] : [false, p.id === 'make' ? id : ROOMS[form].make, way], `${form} ${p.id} ${id}`);
    if (p.id === 'measure') assert.equal(standing(room).move, ROOMS[form].move, `${form} ${id}: the way is back`);
    for (const part of ['make', 'move']) assert.ok([null, ...lab[form].find((q) => q.id === part).options.map((o) => o.id)].includes(shownIn(room, part)), `${form} ${p.id} ${id}: a click on ${part} opens an option`);
    assert.equal(framed({ domain: form, part: p.id, option: id }), p.id !== 'measure' ? id : inside ? 'during' : null);
    const left = standing(room);
    for (const part of Object.keys(ROOMS[form])) assert.ok((VARIETIES[form][part] ?? [ROOMS[form].measure]).includes(left[part]), `${form} ${p.id} ${id} leaves ${part} on ${left[part]}`);
    assert.equal(left.form, form);
  }
  for (const [form, [, vessel]] of Object.entries(INSIDE)) assert.ok(VARIETIES[form].make.includes(vessel), form);
});

// The real builders, with plain materials and without a screen: a name in looks.js or an option in the data that nobody
// builds a shape for would leave an empty station, which otherwise only a browser shows.
test('every option in the data has a shape that stands in the room', () => {
  const plain = () => new three.MeshBasicMaterial();
  const materials = { colour: () => new three.Color(), glowOf: () => 1, of: plain, glow: plain, glass: plain, beam: (part, role, { uniforms, ...shader }) => new three.ShaderMaterial({ ...shader, uniforms: { color: { value: new three.Color() }, on: { value: 1 }, ...uniforms } }), focus() {}, hover() {}, pixels() {}, step: () => false };
  const room = atOnce(buildLab(three, materials, Object.keys(lab))), empty = [];
  let looked = 0;
  const choices = Object.entries(lab).flatMap(([form, parts]) => parts.filter((p) => p.id in ROOMS[form]).flatMap(({ id: part, options }) => options.map(({ id }) => [form, part, id])));
  const further = Object.entries(ELSEWHERE).flatMap(([form, parts]) => Object.entries(parts).flatMap(([part, ids]) => ids.map((id) => [form, part, id])));
  assert.ok(further.length);
  for (const [form, part, id] of [...choices, ...further]) {
    room.show(part, id, true, { form });
    room.rest();
    room.step(0, Infinity);
    const stands = room.looks();
    looked++;
    if (stands[part] === null && look({ ...ROOMS[form], form, [part]: id }, part) !== 'none') empty.push(`${form} ${part} ${id}`);
    // Nor does a choice leave a neighbour empty. Only a transfer may be missing: made and measured in one place.
    for (const other of ['decide', 'make', 'measure', 'analyse']) if (other !== part && stands[other] === null) empty.push(`${form} ${part} ${id}: nothing at ${other}`);
  }
  assert.deepEqual(empty, []);
  assert.ok(looked > 140, `${looked} options`);
});

test('an option that only the data of another site has is not in this data, and never comes by here', () => {
  for (const [form, parts] of Object.entries(ELSEWHERE)) for (const [part, ids] of Object.entries(parts)) for (const id of ids) {
    assert.ok(!lab[form].find((p) => p.id === part).options.some((o) => o.id === id), `${form} ${part} ${id}`);
    assert.ok(!VARIETIES[form][part].includes(id), `${form} ${part} ${id}, in its rounds`);
  }
});

test('a tube leads to an instrument in line, in every sample form', () => {
  for (const form of others) {
    if (lab[form].find((p) => p.id === 'move').options.some((o) => o.id === 'tubing')) assert.ok(BY_TUBE.includes(arrangement('move', 'tubing', roomOf(form)).measure), form);
    if (VARIETIES[form].move.includes('tubing')) assert.ok(BY_TUBE.includes(ROOMS[form].measure), `${form}, in its rounds`);
    assert.equal(standing(arrangement('move', 'tubing', roomOf(form))).measure, ROOMS[form].measure, `${form}: the marked instrument is back`);
  }
});

test('no sample form has a shape made for a film', () => {
  const film = new Set([...VARIETY.make, 'inline', 'apart', 'during']);
  for (const form of others) for (const part of ['make', 'measure']) for (const { id } of lab[form].find((p) => p.id === part).options) assert.ok(!film.has(look({ ...roomOf(form), [part]: id }, part)), `${form} ${part} ${id}`);
  for (const { id } of films.find((p) => p.id === 'measure').options) assert.equal(look({ ...ROOM, measure: id }, 'measure'), id);
});

// The name of Instrument control has a gap of about its own height, between the front of Make and the measuring head, which
// stands highest over the row of spots at the back. The view leans with the mouse, and the gap with it. In pixels, as in a browser.
test('Instrument control stays between Make and Measure however the view leans', (t) => {
  t.after(() => { delete globalThis.devicePixelRatio; });
  globalThis.devicePixelRatio = 1;
  const pictures = [['768 x 900', 710, 426], ['1440 x 760', 1382, 560], ['1512 x 900', 1454, 690], ['1024 x 900', 966, 580]], tight = [];
  for (const [size, width, height] of pictures) for (const across of [-0.9, 0, 0.9]) for (const down of [-0.9, 0, 0.9]) for (const lines of [30, 32]) {
    const view = createCamera(), text = { offsetHeight: lines }, box = lines + 12;
    view.size(width, height, { top: 0, bottom: 0 }, width);
    view.aim({ view: 'lab' }, true);
    view.lean([across, down]);
    for (let i = 0; i < 200; i++) view.step(0.05);
    let at = '';
    const label = { dataset: { part: 'connect' }, querySelector: () => text, classList: { contains: () => false }, offsetWidth: 86, offsetHeight: box, style: { setProperty: (_, value) => { at = value; } } };
    const row = { querySelectorAll: () => [label], querySelector: () => ({ classList: { toggle() {} }, setAttribute() {} }) };
    createNames({ row, view, lab: {} }).place({ width, height, rows: {}, switches: [] });
    const [left, top] = at.split(' ').map(parseFloat), first = top + 6, last = first + lines;
    const front = [-1.7, 1.7].map((x) => view.onStage(PLACES.make[0] + x, 0, PLACES.make[1] + 1.2)), edge = front[0][1] + (front[1][1] - front[0][1]) * (left - front[0][0]) / (front[1][0] - front[0][0]);
    const head = view.onStage(PLACES.measure[0] + SPOTS[1][0], TOP + 1.8, PLACES.measure[1] + SPOTS[1][1])[1];
    // Above and below its letters a line of text has some 4 px of its own. Make may take more, because only its corner reaches down there.
    if (last > head + 3 || first < edge - 16) tight.push(`${size}, ${across} ${down}, ${lines} px: ${Math.round(last - head)} px into Measure, ${Math.round(edge - first)} px into Make`);
  }
  assert.deepEqual(tight, []);
});
