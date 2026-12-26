// The 3D room of a site whose data has gaps (restrictTo in src/scripts/stacks/room/looks.js): only machines whose option is
// in the data, and a covered station for a part without any. In a file of its own, because the tables are changed in place;
// `restrict` puts them back first.
// Run: npm test   (node --test scripts/qa/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROOMS, VARIETIES, ELSEWHERE, COVERED, POURED, isCovered, restrictTo } from '../../src/scripts/stacks/room/looks.js';
import { ROUND, CHANGES, arrangement, vary, standing, shownIn } from '../../src/scripts/stacks/room/timing.js';
import { cues } from '../../src/scripts/stacks/room/sound.js';
import { three } from '../../src/scripts/stacks/room/stage.js';
import { buildLab } from '../../src/scripts/stacks/room/lab.js';
import { atOnce } from '../../src/scripts/stacks/room/turns.js';
import { catalogue } from '../../src/scripts/stacks/state.js';
import { cut } from './stacks-gaps.mjs';

const stacks = JSON.parse(readFileSync(new URL('../../src/data/sdl_stacks.json', import.meta.url), 'utf8'));
const whole = catalogue(stacks), full = whole.lab, cutLab = catalogue(cut(stacks)).lab;
const FORMS = Object.keys(full), PARTS = Object.keys(full.films), CENTRE = ['run', 'record', 'connect'];
const before = structuredClone({ ROOMS, VARIETIES });
const idsIn = (lab, domain, part) => lab[domain][part];
/** The data with some lists of options replaced: { living: { make: [] } }. */
const having = (lists) => Object.fromEntries(FORMS.map((form) => [form, { ...full[form], ...lists[form] }]));
const EMPTY = having(Object.fromEntries(FORMS.map((form) => [form, Object.fromEntries(PARTS.map((part) => [part, []]))])));
/** What the catalogue marks where only options were taken out: the mark of this site, else the first one left. */
const marks = (lab) => Object.fromEntries(FORMS.map((form) => [form, Object.fromEntries(PARTS.map((part) => [part, lab[form][part].includes(whole.shown[form][part]) ? whole.shown[form][part] : lab[form][part][0] ?? null]))]));
function restrict(data, shown = marks(data)) {
  for (const form of FORMS) { Object.assign(ROOMS[form], before.ROOMS[form]); Object.assign(VARIETIES[form], structuredClone(before.VARIETIES[form])); }
  restrictTo({ lab: data, shown });
}
const plain = () => new three.MeshBasicMaterial();
const materials = { colour: () => new three.Color(), glowOf: () => 1, of: plain, glow: plain, glass: plain, beam: (part, role, { uniforms, ...shader }) => new three.ShaderMaterial({ ...shader, uniforms: { color: { value: new three.Color() }, on: { value: 1 }, ...uniforms } }), focus() {}, hover() {}, pixels() {}, step: () => false };
const build = () => atOnce(buildLab(three, materials, FORMS));
const roomOf = (form) => ({ ...ROOMS[form], form });
function rounds(count, first) {
  const list = [first];
  while (list.length < count) list.push(CHANGES.reduce((room, [, what]) => vary(room, what), list.at(-1)));
  return list;
}
// Every machine that a room shows has its option in the data. `none`, no transfer, shows none.
function onlyGiven(data, form, room, what) {
  for (const part of ['decide', 'make', 'measure', 'analyse', 'move']) if (room[part] !== null && !['covered', 'none', 'cell-in-test'].includes(room[part])) assert.ok(idsIn(data, form, part).includes(room[part]), `${form}, ${what}: ${part} shows ${room[part]}`);
}
// The rounds go on, and the sample goes along.
function runs(lab, form, covered, seconds = 0.1) {
  lab.show(null, null, false, { form });
  lab.step(0, Infinity);
  const places = new Set();
  for (let i = 0; i < ROUND * 4 / seconds; i++) {
    lab.step(seconds);
    const looks = lab.looks();
    for (const part of covered) if (part in looks) assert.equal(looks[part], 'covered', `${form} ${part} at ${lab.now().toFixed(1)} s`);
    // Liquid in a tube or a pipette goes over by itself, and the sample stands on the other side a moment later.
    if (lab.now() > 7 && lab.now() < 16 && !(POURED.includes(lab.passed().room.move) && lab.now() > 8.8 && lab.now() < 9.8)) { assert.equal(lab.sample(), form, `${form}: the sample at ${lab.now().toFixed(1)} s`); places.add(Math.floor(lab.now())); }
  }
  assert.ok(places.size > 8);
  assert.deepEqual(lab.strays(), [], form);
  for (const part of covered) assert.equal(lab.shown(part), null, `${form} ${part}: a click opens the marked option, or none`);
}

test('the room begins with and shows only what is in the data', () => {
  restrict(cutLab);
  for (const [domain, parts] of Object.entries(VARIETIES)) for (const [part, options] of Object.entries(parts)) {
    assert.ok(options.length, `${domain} ${part}`);
    for (const o of options) assert.ok(o === 'covered' || idsIn(cutLab, domain, part).includes(o), `${domain} ${part} ${o}`);
  }
  assert.equal(ROOMS.living.make, idsIn(cutLab, 'living', 'make')[0]);
  assert.deepEqual(COVERED.living, new Set(['record']));
  assert.ok(isCovered(roomOf('living'), 'record') && !isCovered(roomOf('films'), 'record'));
  restrict(full);
  assert.deepEqual({ ROOMS, VARIETIES }, before, 'the whole data changes nothing');
  assert.ok(FORMS.every((form) => !COVERED[form].size));
});

test('the room begins with the option that the page opens', () => {
  // Another mark than that of this site, and no mark at all while the option of this site is there but not the first.
  const marked = (form, part, change) => {
    const data = structuredClone(stacks), p = data.lab[form].find((q) => q.id === part);
    p.options = change(p.options.map(({ shown, ...option }) => option));
    return catalogue(data);
  };
  const stands = (form, part, id) => part === 'measure' ? !['during', 'in-vessel', ...(form === 'films' ? ['inline'] : [])].includes(id) : before.VARIETIES[form][part].includes(id) && !(part === 'move' && id === 'vacuum');
  let looked = 0;
  for (const form of FORMS) for (const part of Object.keys(ROOMS.films)) {
    const own = before.ROOMS[form][part], others = full[form][part].filter((id) => id !== own && stands(form, part, id));
    const cats = others.flatMap((other) => [
      marked(form, part, (options) => options.map((o) => ({ ...o, ...(o.id === other && { shown: true }) }))),
      marked(form, part, (options) => options.toSorted((a, b) => (b.id === other) - (a.id === other))),
    ]);
    for (const cat of cats) {
      restrict(cat.lab, cat.shown);
      assert.notEqual(cat.shown[form][part], own);
      assert.equal(ROOMS[form][part], cat.shown[form][part], `${form} ${part}`);
      const { [part]: _, ...rest } = ROOMS[form], { [part]: __, ...usual } = before.ROOMS[form];
      // Without an instrument in line a tube has nowhere to lead, so another way may stand there.
      if (part === 'measure' && usual.move === 'tubing') { delete rest.move; delete usual.move; }
      assert.deepEqual(rest, usual, `${form} ${part}: the other parts begin as marked`);
      looked++;
    }
  }
  assert.ok(looked > 100, `${looked} marks`);
});

test('an option that only this site has comes by in its rounds, stays when its part is closed, and may be the marked one', () => {
  for (const [form, parts] of Object.entries(ELSEWHERE)) for (const [part, ids] of Object.entries(parts)) for (const id of ids) {
    const data = having({ [form]: { [part]: [...full[form][part], id] } }), what = `${form} ${part} ${id}`;
    restrict(data);
    assert.deepEqual(ROOMS, before.ROOMS, what);
    assert.ok(rounds(12, roomOf(form)).some((room) => room[part] === id), `${what} comes by`);
    assert.equal(standing(arrangement(part, id, roomOf(form)))[part], id, `${what} stays`);
    assert.equal(shownIn(arrangement(part, id, roomOf(form)), part), id, `${what}: a click opens it`);
    restrict(data, { ...marks(data), [form]: { ...marks(data)[form], [part]: id } });
    assert.equal(ROOMS[form][part], id, `${what} is marked`);
    runs(build(), form, [], 0.25);
    // Alone, and with sounds of its own part.
    restrict(having({ [form]: { [part]: [id] } }));
    assert.equal(ROOMS[form][part], id);
    assert.ok(cues(arrangement(part, id, roomOf(form)), 1).length, `${what} is silent`);
  }
});

test('a lab with nothing in it runs four whole rounds, in every sample form', () => {
  restrict(EMPTY);
  const lab = build();
  for (const form of FORMS) {
    runs(lab, form, PARTS);
    assert.deepEqual(new Set(Object.values(lab.looks())), new Set(['covered']), form);
    assert.deepEqual(cues({ ...roomOf(form), fed: true }, 1), [], `${form} is silent`);
  }
});

test('each part can be covered on its own', () => {
  for (const part of PARTS) {
    restrict(having(Object.fromEntries(FORMS.map((form) => [form, { [part]: [] }]))));
    const lab = build();
    for (const form of FORMS) {
      runs(lab, form, [part], 0.25);
      const looks = lab.looks();
      for (const [other, name] of Object.entries(looks)) assert.equal(name === 'covered', other === part, `${form}, without ${part}: ${other} is ${name}`);
      assert.ok(cues({ ...roomOf(form), fed: true }, 1).every((c) => c.part !== part), `${form} ${part} is silent`);
      // Open, moving and still.
      for (const still of [false, true]) {
        lab.show(part, null, still, { form });
        lab.rest();
        for (let i = 0; i < 12; i++) lab.step(0.5);
        if (part in looks) assert.equal(lab.looks()[part], 'covered', `${form} ${part}, open`);
        assert.deepEqual(lab.strays(), []);
      }
    }
  }
});

test('no choice brings back a machine whose own option is missing', () => {
  // Without one option at a time, and with only one, every choice that is left.
  for (const part of ['make', 'measure', 'move']) for (const form of FORMS) for (const option of full[form][part]) for (const list of [[option], full[form][part].filter((o) => o !== option)]) {
    const data = having({ [form]: { [part]: list } }), what = `${part} has ${list}`;
    restrict(data);
    for (const room of rounds(9, roomOf(form))) {
      onlyGiven(data, form, room, `${what}, in the rounds`);
      assert.ok(room.move !== 'vacuum' || room.make === 'vacuum', what);
      for (const p of PARTS) assert.ok([null, ...data[form][p]].includes(shownIn(room, p)), `${what}: a click on ${p}`);
    }
    for (const p of PARTS) for (const id of [null, ...data[form][p]]) {
      const room = arrangement(p, id, roomOf(form));
      onlyGiven(data, form, room, `${what}, ${p} ${id} is open`);
      if (id && p in ROOMS[form]) assert.ok(room[p] === id || (p === 'measure' && room.inside), `${what}: ${p} ${id} is shown`);
      const left = standing(room);
      for (const [key, options] of Object.entries(VARIETIES[form])) assert.ok(options.includes(left[key]), `${what}: ${p} ${id} leaves ${key} on ${left[key]}`);
    }
  }
});

test('a covered Measure is not made and measured in one place', () => {
  restrict(EMPTY);
  for (const form of FORMS) for (const part of [null, ...PARTS]) assert.equal(arrangement(part, null, roomOf(form)).inside, false, `${form} ${part}`);
  // Nothing is carried, and nothing is said about measuring: the sample stays in Make, and the cover where it was.
  for (const form of FORMS.filter((f) => full[f].move.includes('none'))) {
    restrict(having({ [form]: { measure: [] } }));
    const room = arrangement('move', 'none', roomOf(form));
    assert.deepEqual([room.inside, room.kept, room.measure], [false, true, 'covered'], form);
  }
  // Measured only inside Make: nothing stands at the place of Measure in the whole room, and the choice shows it.
  restrict(having({ living: { measure: ['during'] } }));
  assert.equal(ROOMS.living.measure, 'covered');
  assert.equal(arrangement('measure', 'during', roomOf('living')).inside, true);
});

test('a covered way stays while Make changes', () => {
  restrict(having({ living: { move: [] } }));
  assert.ok(CHANGES.reduce((list, [, what]) => [...list, vary(list.at(-1), what)], [roomOf('living')]).every((room) => room.move === 'covered'));
});
