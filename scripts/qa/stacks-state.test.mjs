// The state behind the Stacks page and its address (src/scripts/stacks/state.js).
// Run: npm test   (node --test scripts/qa/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { catalogue, initial, setDomain, setView, openPart, openTool, choose, unchoose, close, toHash, fromHash } from '../../src/scripts/stacks/state.js';
import { withSecondDomain } from './stacks-second-domain.mjs';

const read = (p) => JSON.parse(readFileSync(new URL(`../../src/${p}`, import.meta.url), 'utf8'));
const stacks = read('data/sdl_stacks.json');
const published = catalogue(stacks);
// Films alone has parts here, however many domains are published.
const cat = catalogue({ ...stacks, lab: { films: stacks.lab.films } });
const second = withSecondDomain(stacks, read('i18n/stacks.json')).data;
const cat2 = catalogue(second);
const DOMAINS = ['films', 'solution', 'formulations', 'solids', 'devices', 'living', 'drug'];
const { freeze } = Object;
const start = freeze(initial(cat));
const computation = (domain, c = cat) => freeze(setDomain(setView(initial(c), 'computation', c), domain, c));

function allStates(c) {
  return [
    ...Object.entries(c.lab).flatMap(([domain, parts]) => [
      { domain, view: 'lab', part: null, option: null, tool: null },
      ...Object.entries(parts).flatMap(([part, options]) => options.map((option) => ({ domain, view: 'lab', part, option, tool: null }))),
    ]),
    ...c.domains.map((domain) => ({ domain, view: 'computation', part: null, option: null, tool: null })),
    ...c.domains.flatMap((domain) => [null, ...c.between].map((option) => ({ domain, view: 'between', part: null, option, tool: null }))),
  ];
}

test('the catalogue holds the ids of the data', () => {
  assert.deepEqual(published.domains, DOMAINS);
  assert.deepEqual(Object.keys(published.lab), Object.keys(stacks.lab));
  for (const [domain, parts] of Object.entries(stacks.lab)) {
    assert.deepEqual(Object.keys(published.lab[domain]), parts.map((p) => p.id));
    for (const p of parts) assert.deepEqual(published.lab[domain][p.id], p.options.map((o) => o.id));
  }
  assert.deepEqual(published.between, stacks.crossings.map((o) => o.id));
});

for (const [name, c, data] of [['the published data', published, stacks], ['a second, smaller domain', cat2, second]])
  test(`every state survives the address: ${name}`, () => {
    const states = allStates(c);
    // Per form with parts: the whole room and every option. Per form: computation, all crossings together and every one of them.
    const rooms = Object.values(data.lab).map((parts) => 1 + parts.flatMap((p) => p.options).length);
    assert.ok(rooms.length > 0 && rooms.every((n) => n > 8), `${rooms}`);
    assert.equal(states.length, rooms.reduce((a, b) => a + b) + data.computation.length * (2 + data.crossings.length));
    // An address between labs does not name the domain; the history step does.
    for (const s of states) assert.deepEqual(fromHash(toHash(s, c), c, s.domain), s);
    const own = states.filter((s) => s.view !== 'between').map((s) => toHash(s, c));
    assert.equal(new Set(own).size, own.length);
  });

test('the shape of an address', () => {
  assert.deepEqual(fromHash('#films-computation', cat), computation('films'));
  assert.equal(toHash(start, cat), '');
  assert.equal(toHash(openPart(start, 'measure', cat), cat), '#films-measure-apart');
  assert.equal(toHash(computation('devices'), cat), '#devices-computation');
  assert.equal(toHash(setView(computation('devices'), 'between', cat), cat), '#between');
  assert.equal(toHash(choose(setView(start, 'between', cat), 'request', cat), cat), '#between-request');
  assert.equal(toHash(setDomain(initial(cat2), 'solids', cat2), cat2), '#solids');
});

test('ids that contain a hyphen', () => {
  assert.deepEqual(fromHash('#between-raw-data', cat), { domain: 'films', view: 'between', part: null, option: 'raw-data', tool: null });
  assert.deepEqual(fromHash('#films-record-lab-database', cat), { domain: 'films', view: 'lab', part: 'record', option: 'lab-database', tool: null });
});

test('the longest known beginning of an address counts', () => {
  const made = { domains: ['a', 'a-b'], lab: { a: { raw: ['data-x'], 'raw-data': ['x'], b: ['c-d'] }, 'a-b': { c: ['d'] } }, shown: { a: { raw: 'data-x', 'raw-data': 'x', b: 'c-d' }, 'a-b': { c: 'd' } }, between: [] };
  assert.deepEqual(fromHash('#a-raw-data-x', made), { domain: 'a', view: 'lab', part: 'raw-data', option: 'x', tool: null });
  assert.deepEqual(fromHash('#a-b-c-d', made), { domain: 'a-b', view: 'lab', part: 'c', option: 'd', tool: null });
  assert.equal(fromHash('#a-b-computation', made).domain, 'a-b');
});

test('a part opens on the option that the whole room shows', () => {
  const shown = { decide: 'bayesian', make: 'solution', measure: 'apart', analyse: 'fitting', move: 'track' };
  for (const { id, options } of stacks.lab.films) {
    const wanted = { domain: 'films', view: 'lab', part: id, option: shown[id] ?? options[0].id, tool: null };
    assert.deepEqual(openPart(start, id, cat), wanted, 'by its name or its station');
    assert.deepEqual(fromHash(`#films-${id}`, cat), wanted, 'by an address without an option');
  }
  // A tool card lies over the part as it opens.
  const { id } = stacks.tools.find((t) => t.parts[0] === 'measure');
  assert.equal(openTool(start, id, cat).option, 'apart');
});

test('another sample form keeps the option where it has it, and shows its own otherwise', () => {
  const from = (hash, domain) => toHash(setDomain(fromHash(hash, published), domain, published), published);
  assert.equal(from('#films-decide-language-models', 'solution'), '#solution-decide-language-models');
  assert.equal(from('#films-make-vacuum', 'solution'), '#solution-make-steady-flow');
  assert.equal(from('#solution-make-steady-flow', 'drug'), '#drug-make-steady-flow');
  assert.equal(from('#drug-measure-cell-assay', 'films'), '#films-measure-apart');
  assert.equal(from('#films-computation', 'drug'), '#drug-computation');
  for (const d of DOMAINS) assert.deepEqual(fromHash(`#${d}`, published), { ...initial(published), domain: d });
});

test('a part opens on its first option where none is marked', () => {
  assert.equal(openPart(initial(cat2), 'make', cat2).option, 'solution');
  assert.equal(openPart({ ...initial(cat2), domain: 'solids' }, 'measure', cat2).option, 'during');
  assert.equal(openPart({ ...initial(cat2), domain: 'solids' }, 'move', cat2).option, 'arm');
  // The room may hand in what a part shows at that moment.
  assert.equal(openPart(initial(cat2), 'make', cat2, 'vacuum').option, 'vacuum');
  for (const none of [null, undefined, 'unknown']) assert.equal(openPart(initial(cat2), 'make', cat2, none).option, 'solution');
});

test('the room shows the options that the data marks', async () => {
  const { ROOMS } = await import('../../src/scripts/stacks/room/looks.js');
  const cat = catalogue(stacks);
  assert.deepEqual(Object.keys(ROOMS), cat.domains);
  for (const [form, room] of Object.entries(ROOMS)) for (const [part, option] of Object.entries(room)) assert.equal(cat.shown[form][part], option, `${form} ${part}`);
});

test('between labs opens with all eight and none chosen, a sample form its whole room', () => {
  const all = setView(start, 'between', cat);
  assert.deepEqual(fromHash('#between', cat), all);
  assert.equal(all.option, null);
  assert.deepEqual(unchoose(choose(all, 'sample', cat)), all);
  assert.deepEqual(fromHash('#films', cat), start);
});

for (const h of ['#films-measure-xyz', '#nothing', '#', '', '#%E0%A4%A', '#between-', '#Films-measure', '#films-measure-During', '#lab', '#computation', '#devices',
  '#devices-measure-during', '#films-computation-', '#films-computation-data', '#films-theory', '#simulation', '#simulation-before', '#measure-inline',
  '#constructor', '#__proto__', '#toString', '#films-__proto__', '#films-toString', '#films-measure-__proto__', '#toString-computation', '#films-measure'.slice(1)])
  test(`unknown address ${h}`, () => assert.deepEqual(fromHash(h, cat), start));

test('an unknown domain in a history step falls back to the first', () => {
  for (const domain of [undefined, 'x', '__proto__', 'toString']) assert.equal(fromHash('#between-sample', cat, domain).domain, 'films');
});

test('the domain stays when the view changes, where the view has content for it', () => {
  const s = computation('living');
  assert.equal(setView(s, 'between', cat).domain, 'living');
  assert.equal(setView(setView(s, 'between', cat), 'computation', cat).domain, 'living');
  assert.deepEqual(setView(fromHash('#living-computation', cat), 'lab', cat), start);
  assert.equal(setView(computation('solids', cat2), 'lab', cat2).domain, 'solids');
  assert.equal(setView(computation('living', cat2), 'lab', cat2).domain, 'films');
});

test('choosing a domain keeps the view, and the part where the domain has it', () => {
  assert.deepEqual(computation('devices'), { domain: 'devices', view: 'computation', part: null, option: null, tool: null });
  const s = choose(openPart(initial(cat2), 'make', cat2), 'vacuum', cat2);
  assert.deepEqual(setDomain(s, 'solids', cat2), { domain: 'solids', view: 'lab', part: 'make', option: 'press', tool: null });
  assert.deepEqual(setDomain(initial(cat2), 'solids', cat2), { domain: 'solids', view: 'lab', part: null, option: null, tool: null });
});

test('a domain without parts cannot be chosen in one lab, and none between labs', () => {
  assert.equal(setDomain(start, 'devices', cat), start);
  const between = freeze(setView(start, 'between', cat));
  assert.equal(setDomain(between, 'devices', cat), between);
});

test('opening a part leaves the other views', () => {
  assert.equal(openPart(setView(start, 'between', cat), 'move', cat).view, 'lab');
  assert.deepEqual(openPart(computation('living'), 'move', cat), { domain: 'films', view: 'lab', part: 'move', option: 'track', tool: null });
});

test('closing goes back to the whole room of the domain', () => {
  assert.deepEqual(close(openPart(start, 'move', cat), cat), start);
  assert.deepEqual(close(computation('living'), cat), start);
  assert.equal(close(computation('solids', cat2), cat2).domain, 'solids');
});

test('choices are not kept', () => {
  const s = choose(openPart(start, 'measure', cat), 'inline', cat);
  assert.equal(s.option, 'inline');
  assert.equal(openPart(close(s, cat), 'measure', cat).option, 'apart');
});

test('choosing works where there are options and changes no state in place', () => {
  const lab = freeze(openPart(start, 'measure', cat));
  assert.equal(choose(lab, 'inline', cat).option, 'inline');
  assert.equal(choose(freeze(setView(lab, 'between', cat)), 'raw-data', cat).option, 'raw-data');
  assert.equal(lab.option, 'apart');
});

test('an unknown part, view, option or domain returns the same state', () => {
  const s = freeze(openPart(start, 'measure', cat)), t = computation('films');
  for (const x of ['nothing', 'constructor', '__proto__', 'toString']) {
    assert.equal(openPart(s, x, cat), s);
    assert.equal(setView(s, x, cat), s);
    assert.equal(choose(s, x, cat), s);
    assert.equal(choose(t, x, cat), t);
    assert.equal(setDomain(s, x, cat), s);
    assert.equal(setDomain(t, x, cat), t);
  }
  assert.equal(choose(s, 'raw-data', cat), s);
  assert.equal(choose(start, 'during', cat), start);
});

// ---- The card of a tool ----
const card = (state, tool) => freeze(openTool(state, tool, cat));

test('a card opens over the part in view, and closing it returns there', () => {
  const part = freeze(choose(openPart(start, 'connect', cat), 'workarounds', cat)), open = card(part, 'sila-2');
  assert.deepEqual(open, { ...part, tool: 'sila-2' });
  assert.equal(toHash(open, cat), '#tool-sila-2');
  assert.deepEqual(close(open, cat), part);
  assert.deepEqual(close(close(open, cat), cat), start);
});

test('a card opens over the first place that names the tool', () => {
  assert.equal(card(start, 'sila-2').part, 'connect');
  assert.equal(card(openPart(start, 'move', cat), 'sila-2').part, 'connect');
  assert.equal(card(computation('films'), 'nomad-oasis').part, 'record');
  assert.equal(card(start, 'pidinst').option, 'identity-and-words');
});

test('every card survives its address, with what lies under it', () => {
  let n = 0;
  for (const { id, parts } of stacks.tools) {
    assert.deepEqual(fromHash(`#tool-${id}`, cat), openTool(start, id, cat));
    const { crossings } = cat.tools[id];
    for (const from of [...parts.filter((p) => p !== 'between').map((p) => openPart(start, p, cat)), ...crossings.map((c) => choose(setView(start, 'between', cat), c, cat))]) {
      const s = card(from, id), under = toHash(close(s, cat), cat);
      assert.deepEqual(close(s, cat), from);
      assert.deepEqual(fromHash(toHash(s, cat), cat, s.domain, under), s);
      n++;
    }
  }
  assert.ok(n > stacks.tools.length);
});

test('choosing something else puts the card away', () => {
  const open = card(openPart(start, 'connect', cat), 'sila-2');
  for (const next of [choose(open, 'workarounds', cat), openPart(open, 'move', cat), setView(open, 'computation', cat), setView(open, 'between', cat)]) assert.equal(next.tool, null);
  assert.equal(setDomain(openTool(openPart(initial(cat2), 'connect', cat2), 'sila-2', cat2), 'solids', cat2).tool, null);
});

test('an unknown tool changes nothing', () => {
  for (const x of ['nothing', '__proto__', 'toString', '']) {
    assert.equal(openTool(start, x, cat), start);
    assert.deepEqual(fromHash(`#tool-${x}`, cat), start);
  }
  assert.deepEqual(fromHash('#tool-sila-2', cat, 'films', '#tool-sila-2'), openTool(start, 'sila-2', cat));
});
