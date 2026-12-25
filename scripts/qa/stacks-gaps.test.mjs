// The Stacks page with data that has gaps: a part without options, a first sample type of choice, and the address of a
// choice in another view of the page that lacks some of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogue, initial, setDomain, setView, openPart, openTool, choose, close, toHash, fromHash, across } from '../../src/scripts/stacks/state.js';
import { rows } from '../../src/utils/stacks-csv.js';
import * as gaps from './stacks-gaps.mjs';
import { load, container } from './stacks-render.mjs';

const { default: stacks } = await load('/src/data/sdl_stacks.json');
const { default: labs } = await load('/src/data/sdl_data.json');
const { sdlSite } = await load('/src/utils/stacks-site.ts');
const { default: StacksBody } = await load('/src/components/StacksBody.astro');
const data = gaps.cut(stacks);
const [full, cut, withoutBotorch] = [stacks, data, gaps.withoutBotorch(stacks)].map((d) => catalogue(d));
const NONE = gaps.extras.words.none;

// ---- The state and its address ----
test('a part without options opens on none, and has an address', () => {
  const cat = cut, living = { ...initial(cat), domain: 'living' }, open = openPart(living, 'record', cat);
  assert.equal(cat.shown.living.record, null);
  assert.equal(cat.shown.living.make, 'bioreactors');
  assert.deepEqual(open, { domain: 'living', view: 'lab', part: 'record', option: null, tool: null });
  assert.equal(toHash(open, cat), '#living-record');
  assert.deepEqual(fromHash('#living-record', cat), open);
  assert.equal(openPart(living, 'record', cat, 'lab-database').option, null, 'the room cannot hand in an option that is not there');
  assert.equal(choose(open, 'lab-database', cat), open);
  assert.deepEqual(close(open, cat), living);
});

test('another sample form and back, over a part without options', () => {
  const films = fromHash('#films-record-lab-database', cut), living = setDomain(films, 'living', cut);
  assert.equal(toHash(living, cut), '#living-record');
  assert.equal(toHash(setDomain(living, 'films', cut), cut), '#films-record-lab-database');
});

test('a card over a part without options closes to that part', () => {
  const open = fromHash('#living-record', cut), { id } = stacks.tools.find((t) => t.parts.includes('record')), card = openTool(open, id, cut);
  assert.deepEqual(card, { ...open, tool: id });
  assert.deepEqual(fromHash(toHash(card, cut), cut, 'living', '#living-record'), card);
  assert.deepEqual(close(card, cut), open);
});

test('the first sample form can be chosen, and only its whole room has no address', () => {
  const cat = catalogue(stacks, 'living');
  assert.equal(initial(cat).domain, 'living');
  assert.equal(toHash(initial(cat), cat), '');
  assert.equal(toHash(fromHash('#films', cat), cat), '#films');
  assert.deepEqual(cat.domains, full.domains, 'the order stays');
  assert.ok(!('first' in full), 'a site without a choice has the catalogue it had');
});

test('no address throws where something is missing', () => {
  for (const wrong of ['#', '#living-make-nonsense', '#living-make-plates', '#living-record-lab-database', '#living-record-', '#tool-nonsense', '#%E4%B8']) assert.deepEqual(fromHash(wrong, cut), initial(cut), wrong);
});

// ---- The same choice in the other view ----
test('the other view opens on the same choice, or on what it has of it', () => {
  const to = (hash, from = full, other = cut) => across(fromHash(hash, from), from, other);
  assert.equal(to('#living-make-bioreactors'), '#living-make-bioreactors');
  assert.equal(to('#living-make-plates'), '#living-make');
  assert.equal(to('#living-record-lab-database'), '#living-record');
  assert.equal(to('#living-record', cut, full), '#living-record');
  assert.equal(to(''), '#films'); // never '': the two views open on different sample forms
  assert.equal(across(initial(cut), cut, catalogue(stacks, 'living')), '#films');
  assert.equal(to('#living-computation'), '#living-computation');
  assert.equal(to('#between'), '#between');
  assert.equal(to('#between-raw-data'), '#between-raw-data');
  assert.equal(to('#between-raw-data', full, { ...cut, between: ['sample'] }), '#between');
});

test('a card stays open in the other view only where that has the tool', () => {
  const under = choose(openPart(initial(full), 'decide', full), 'active-learning', full), card = openTool(under, 'botorch', full);
  assert.equal(across(card, full, cut), '#tool-botorch');
  assert.equal(across(card, full, withoutBotorch), '#films-decide-active-learning');
  assert.equal(across(openTool(initial(full), 'botorch', full), full, withoutBotorch), '#films-decide-bayesian');
  // Neither the tool nor the option under it.
  const both = catalogue(gaps.withoutBotorch(data)), living = openTool(fromHash('#living-make-plates', full), 'botorch', full);
  assert.equal(across({ ...living, part: 'make', option: 'plates' }, full, both), '#living-make');
});

test('every address for the other view opens there, and names nothing that it lacks', () => {
  let n = 0;
  for (const [from, other] of [[full, cut], [cut, full], [full, withoutBotorch]]) {
    const states = from.domains.flatMap((domain) => {
      const room = { ...initial(from), domain }, parts = Object.entries(from.lab[domain]).flatMap(([part, options]) => (options.length ? options : [null]).map((option) => ({ ...room, part, option })));
      return [room, ...parts, setView(room, 'computation', from), ...[null, ...from.between].map((option) => ({ ...room, view: 'between', option }))];
    });
    for (const s of [...states, ...Object.keys(from.tools).map((tool) => openTool(initial(from), tool, from))]) {
      const address = across(s, from, other), there = fromHash(address, other, s.domain);
      assert.notEqual(address, '');
      assert.deepEqual([there.domain, there.view, there.part], [s.domain, s.view, s.part], address);
      assert.ok(!there.option || address.startsWith('#tool-') || there.option === s.option || there.option === other.shown[s.domain][s.part], address);
      n++;
    }
  }
  assert.ok(n > 900, `${n}`);
});

// ---- The page ----
const render = (more) => container.renderToString(StacksBody, { props: { site: { ...sdlSite('en'), ...more } } });
const sectionOf = (html, id) => html.match(new RegExp(`<section id="${id}"[^]*?</section>`))[0];
const count = (text, what) => text.split(what).length - 1;

test('an empty part is a section that says so once, without an option', async () => {
  const html = await render({ stacks: data, extras: gaps.extras }), section = sectionOf(html, 'living-record');
  assert.equal(count(section, NONE), 1);
  assert.match(section, /<p[^>]* data-none[^>]*>/);
  assert.equal(count(section, '<article'), 0);
  assert.match(section, /class="sk-names"/, 'the tools of the part stay');
  assert.equal(count(html, NONE), 1, 'no other part says it');
  assert.equal(count(sectionOf(html, 'living-make'), '<article'), 1);
});

test('the filter and the page open on the chosen sample form', async () => {
  for (const [first, name] of [[undefined, 'films'], ['living', 'living']]) {
    const html = await render({ first });
    assert.match(html, new RegExp(`data-domain="${name}" aria-pressed="true"`));
    assert.equal(html.match(/data-domain="[^"]*" aria-pressed="true"/g).length, 1);
    assert.match(html, new RegExp(`<span data-chosen[^>]*>${sdlSite('en').words.domains[name]}<`));
    assert.equal(html.includes('&#34;first&#34;:&#34;living&#34;') || html.includes('&quot;first&quot;:&quot;living&quot;'), first === 'living');
  }
});

test('the line of examples names only tools that are there', async () => {
  const line = async (ids) => {
    const html = await render({ stacks: { ...stacks, tools: stacks.tools.filter((t) => !['sila-2', 'botorch', 'ot-2', 'nomad-oasis'].includes(t.id) || ids.includes(t.id)) } });
    return sectionOf(html, 'stacks-find').match(/<p[^>]*>(For example[^]*?)<\/p>/)?.[1].replace(/<[^>]*>/g, '') ?? null;
  };
  assert.equal(await line(['sila-2', 'botorch', 'ot-2', 'nomad-oasis']), 'For example SiLA 2, BoTorch, Opentrons OT-2 or NOMAD.');
  assert.equal(await line(['botorch', 'nomad-oasis']), 'For example BoTorch or NOMAD.');
  assert.equal(await line(['ot-2']), 'For example Opentrons OT-2.');
  assert.equal(await line([]), null);
});

test('the file has no row for an empty part, and keeps the others', () => {
  const { words } = sdlSite('en'), count = (d, part) => rows(d, words, labs, (id) => `/${id}/`)
    .filter((r) => r.view === words.ui.viewLab && r['sample form'] === words.domains.living && r['part or layer'] === words.parts[part]).length;
  assert.ok(count(stacks, 'record') > 0);
  assert.equal(count(data, 'record'), 0);
  assert.equal(count(data, 'decide'), count(stacks, 'decide'));
});
