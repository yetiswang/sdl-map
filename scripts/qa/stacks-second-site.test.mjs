// What the Stacks page shows only for a site that asks for it: translated texts, where a maker is from, uses elsewhere, a lab
// without an entry, and the line on what only the other view has.
// Run: npm test   (node --test scripts/qa/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { makeSite, translator, inLanguage } from '../../src/scripts/stacks/site.js';
import { worldwide } from '../../src/scripts/stacks/tools.js';
import * as gaps from './stacks-gaps.mjs';
import { load, container } from './stacks-render.mjs';

const { default: stacks } = await load('/src/data/sdl_stacks.json');
const { sdlSite } = await load('/src/utils/stacks-site.ts');
const { default: StacksBody } = await load('/src/components/StacksBody.astro');
const data = gaps.cut(stacks), WORDS = gaps.extras.words;
// Without the marks that the dev server leaves on every element.
const render = async (more = {}, lang = 'en') => (await container.renderToString(StacksBody, { props: { site: makeSite({ ...sdlSite(lang), ...more }) } })).replace(/ data-astro-source-(?:file|loc)="[^"]*"/g, '');
const partOf = (html, tag, id) => html.match(new RegExp(`<${tag} id="${id}"[^]*?</${tag}>`))[0];
const count = (text, what) => text.split(what).length - 1;
const optionsOf = (d, domain, part) => d.lab[domain].find((p) => p.id === part).options;

// ---- The rules ----
test('a translation is found by its English, and no longer after a change of one letter', () => {
  const translate = translator({ ba7816bf8f01: '\u5b57\u6bcd' }); // the published SHA-256 of "abc" begins with this
  assert.equal(translate('abc'), '\u5b57\u6bcd');
  assert.equal(translate('abd'), undefined);
});

test('a translation is used in Chinese only, and the one beside the text wins', () => {
  const site = { lang: 'zh', translate: (english) => english === 'known' ? 'table' : undefined };
  assert.deepEqual(inLanguage(site, 'known'), { text: 'table' });
  assert.deepEqual(inLanguage(site, 'known', 'own'), { text: 'own' });
  assert.deepEqual(inLanguage(site, 'new'), { text: 'new', lang: 'en' });
  assert.deepEqual(inLanguage({ lang: 'zh' }, 'known'), { text: 'known', lang: 'en' });
  for (const lang of ['en', 'zh-Hant', 'ja', 'ko']) assert.deepEqual(inLanguage({ ...site, lang }, 'known', 'own'), { text: 'known', lang: 'en' }, lang);
});

test('the other view has exactly the options that were taken out, in its own order', () => {
  const ids = (list) => list.map((o) => o.id), make = ids(optionsOf(stacks, 'living', 'make'));
  assert.deepEqual(ids(worldwide(data, stacks, 'living', 'record')), ids(optionsOf(stacks, 'living', 'record')));
  assert.deepEqual(ids(worldwide(data, stacks, 'living', 'make')), [make[0], ...make.slice(2)]);
  assert.deepEqual(worldwide(data, stacks, 'films', 'make'), []);
  for (const [domain, parts] of Object.entries(stacks.lab)) for (const { id } of parts) assert.deepEqual(worldwide(stacks, stacks, domain, id), [], `${domain} ${id}`);
  assert.deepEqual(worldwide(stacks, data, 'living', 'record'), []);
});

// ---- What a site must bring ----
test('a site is refused by name when its data needs something that is missing', () => {
  const site = (more) => () => makeSite({ ...sdlSite('en'), ...more }), full = gaps.labelled(stacks);
  assert.throws(site({ first: 'nonsense' }), /first.*nonsense/);
  assert.doesNotThrow(site({ first: 'living' }));
  assert.throws(site({ stacks: data }), /extras\.words\.none/);
  assert.throws(site({ stacks: data, extras: { words: {} } }), /extras\.words\.none/);
  assert.doesNotThrow(site({ stacks: data, extras: gaps.extras }));
  assert.throws(site({ stacks: full, extras: { words: { ...WORDS, elsewhere: '' } } }), /extras\.words\.elsewhere/);
  assert.throws(site({ stacks: full, extras: { words: { ...WORDS, origin: { ...WORDS.origin, lab: undefined } } } }), /extras\.words\.origin\.lab/);
  assert.throws(site({ extras: { ...gaps.beside(stacks, {}), words: { none: 'x' } } }), /extras\.words\.worldwide/);
  full.tools.at(-1).origin = 'moon';
  assert.throws(site({ stacks: full, extras: gaps.extras }), new RegExp(`${full.tools.at(-1).id}.*moon`));
  const broken = (id, change) => { const d = gaps.labelled(stacks); Object.assign(d.tools.find((t) => t.id === id), change); return site({ stacks: d, extras: gaps.extras }); };
  for (const kind of ['standard', 'format']) assert.throws(broken('example-open', { kind }), new RegExp(`example-open.*${kind}.*origin`));
  assert.throws(broken('example-lab', { elsewhere: [{ domain: 'films', text: 'x', source: 'lost-paper' }] }), /example-lab.*lost-paper/);
  const { ['living-record-lab-database']: gone, ...options } = sdlSite('en').words.options;
  assert.throws(site({ stacks: data, extras: gaps.beside(stacks, { options }) }), /living-record-lab-database/);
  assert.doesNotThrow(site({ extras: gaps.beside(stacks, { options }) }), 'only the options of the line need a name');
});

// ---- The page with extras ----
const en = sdlSite('en').words, whole = gaps.labelled(stacks), cutWhole = gaps.cut(whole);
const extended = await render({ stacks: cutWhole, extras: gaps.beside(whole, en) });

test('each origin stands word for word on the card, and only there where the data gives one', () => {
  for (const [origin, label] of Object.entries(WORDS.origin)) {
    const card = partOf(extended, 'article', `tool-example-${origin}`);
    assert.equal(count(card, `>${label}<`), 1, origin);
    assert.match(card, new RegExp(`^<article[^>]* data-origin="${label}"`), 'for the lists of the panel');
  }
  assert.equal(count(extended, 'class="sk-origin"'), 5);
});

test('uses elsewhere stand in a closed fold, and are not among the uses', () => {
  const card = partOf(extended, 'article', 'tool-example-china'), fold = card.match(/<details[^]*?<\/details>/)[0];
  assert.doesNotMatch(fold, /<details[^>]* open/);
  assert.match(fold, new RegExp(`<summary>${WORDS.elsewhere}</summary>`));
  assert.equal(count(fold, 'Used far away for a film.'), 1);
  assert.equal(count(card, 'Used far away for a film.'), 1);
  assert.equal(count(extended, `<summary>${WORDS.elsewhere}</summary>`), 5);
});

test('a lab without an entry stands beside its paper, without a link', async () => {
  const card = partOf(extended, 'article', 'tool-example-china');
  assert.match(card, /<span class="sk-map"><span data-lab[^>]*>Example Laboratory<\/span><\/span>/);
  assert.doesNotMatch(extended, /<a[^>]*>Example Laboratory/);
  const zh = await render({ stacks: whole, extras: gaps.extras }, 'zh');
  assert.match(zh, /<span data-lab>\u793a\u4f8b\u5b9e\u9a8c\u5ba4<\/span>/);
  assert.doesNotMatch(zh, /Example Laboratory/);
  assert.match(await render({ stacks: whole, extras: gaps.extras }, 'ja'), /<span data-lab lang="en">Example Laboratory<\/span>/);
});

test('one line names what only the other view has, in an empty part too, and links there', () => {
  for (const part of ['record', 'make']) {
    const [line, ...more] = partOf(extended, 'section', `living-${part}`).match(/<div[^>]* data-worldwide[^]*?<\/div>/g);
    assert.equal(more.length, 0);
    const missing = worldwide(cutWhole, whole, 'living', part);
    assert.ok(missing.length);
    assert.deepEqual([...line.matchAll(/<a href="([^"]*)">([^<]*)</g)].map(([, href, name]) => [href, name]), missing.map(({ id }) => [`/worldwide/#living-${part}-${id}`, en.options[`living-${part}-${id}`]]));
    assert.match(line, />Worldwide</);
    assert.equal(line.match(/<ul[^>]*>(?:<li><a [^>]*>[^<]*<\/a><\/li>)+<\/ul>/)?.[0].match(/<li>/g).length, missing.length, 'a list, so that the names do not run together');
  }
  assert.equal(count(extended, 'data-worldwide'), 2);
});

test('what makers say of themselves is a list of its own in that part of every sample form, and changes nothing else', async () => {
  const site = sdlSite('en'), plain = await render({ stacks: data, extras: gaps.extras }), html = await render({ stacks: data, extras: gaps.makers });
  const lists = html.match(/<details[^>]* data-makers[^]*?<\/details>/g);
  assert.equal(lists.length, Object.keys(stacks.lab).length);
  for (const domain of Object.keys(stacks.lab)) assert.ok(partOf(html, 'section', `${domain}-record`).includes(lists[0]), domain);
  assert.match(lists[0], /^<details(?![^>]* open)[^>]*><summary>Makers, in their own words: 2<\/summary>/);
  const [first, second] = lists[0].match(/<li>[^]*?<\/li>/g);
  assert.match(first, /<p><b>Example Instruments<\/b> says its cabinet writes down what it holds\.<\/p>/);
  assert.match(first, /<a href="https:\/\/www\.example\.org\/cabinet"[^>]*>example\.org<\/a>/);
  assert.ok(first.includes(`<a href="${site.entry('ecl').href}">Example Instruments</a>`));
  assert.match(second, /<p><b>Example Machines<\/b><\/p>/);
  assert.equal(count(second, '<a '), 1, 'by name only: the link to the map');
  assert.ok(partOf(html, 'section', 'living-record').includes(gaps.extras.words.none), 'an empty part stays empty');
  assert.equal(html.replaceAll(lists[0], ''), plain);
});

test('the browser checks get the same list of makers as a second site', async () => {
  // What stands between two elements is not compared.
  const plain = (html) => html.replace(/ data-astro-cid-\w+(?:="")?/g, '').replace(/>\s+</g, '> <').replace(/> </g, '><');
  for (const lang of ['en', 'zh']) {
    const page = await render({}, lang), built = await render({ extras: gaps.makers }, lang), site = sdlSite(lang);
    assert.equal(plain(gaps.makersPage(page, { ...site.words.ui, lang }, (id) => site.entry(id).href)), plain(built).replace(/ data-gaps(?:="")?/, ''), lang);
  }
});

test('a list of makers is refused without its heading, in an unknown part, or with an entry that the site has not', () => {
  const entry = (id) => id === 'lost-lab' ? null : { href: `/${id}`, name: id };
  const site = (change) => () => { const extras = structuredClone(gaps.makers); change(extras); return makeSite({ ...sdlSite('en'), stacks: data, extras, entry }); };
  assert.doesNotThrow(site(() => {}));
  assert.throws(site((e) => { delete e.words.makers; }), /extras\.words\.makers/);
  assert.throws(site((e) => { e.words.makers = 'Makers'; }), /extras\.words\.makers.*\{n\}/, 'it has to say how many there are');
  assert.throws(site((e) => { e.makers.parts.nonsense = []; }), /nonsense/);
  assert.throws(site((e) => { e.makers.parts.record[0].entry = 'lost-lab'; }), /lost-lab/);
});

test('a name with a Chinese one beside it is shown in Chinese on a page in Chinese only', async () => {
  const own = structuredClone(stacks), item = own.crossings[0].today.find((n) => !n.tool);
  Object.assign(item, { name_zh: '\u540d\u5b57', text_zh: '\u8bd1\u6587' });
  assert.ok((await render({ stacks: own }, 'zh')).includes('<b>\u540d\u5b57</b>'));
  assert.doesNotMatch(await render({ stacks: own }, 'ja'), /\u540d\u5b57/);
});

test('a crossing leaves out the list of what works today, and says once that nothing is published', async () => {
  const { noPublished, usableToday } = en.ui, page = await render(), built = await render({ stacks: gaps.quiet(stacks) });
  // The day of the check follows the sources that are left.
  const plain = (html, id) => partOf(html, 'article', `between-${id}`).replace(/<time[^]*?<\/time>/, '').replace(/\s+/g, ' ');
  for (const { id } of stacks.crossings) {
    const lists = gaps.QUIET[id] ?? [], article = plain(built, id);
    assert.equal(count(article, usableToday), lists.includes('today') ? 0 : 1, id);
    assert.equal(count(article, noPublished), lists.includes('runs') ? 1 : 0, id);
    assert.equal(plain(gaps.quietPage(page, noPublished), id), article, `${id}: what the browser checks get`);
  }
});

test('a site may have words of its own for a crossing without a case and for the row of an empty layer', async () => {
  const quiet = gaps.quiet(stacks), own = structuredClone(quiet), layer = own.computation[0].layers[0], { noPublished, noSource } = en.ui;
  layer.items = []; own.computation[0].used = [];
  const parts = (html) => {
    const all = partOf(html, 'section', `${own.computation[0].id}-computation`);
    return { crossing: partOf(html, 'article', 'between-request'), used: all.slice(0, all.indexOf('data-half="available"')), row: all.match(new RegExp(`data-layer="${layer.id}"[^]*?</summary>`))[0] };
  };
  const plain = parts(await render({ stacks: own })), asked = await render({ stacks: own, words: { ...en, ui: { ...en.ui, noRun: 'No case yet', noSourceRow: 'None yet' } } }), said = parts(asked);
  assert.deepEqual([count(plain.crossing, noPublished), count(plain.used, noPublished), count(plain.row, noSource)], [1, 1, 1]);
  assert.deepEqual([count(said.crossing, 'No case yet'), count(said.crossing, noPublished), count(said.used, noPublished), count(said.row, '>None yet<'), count(said.row, noSource)], [1, 0, 1, 1, 0]);
  assert.equal(count(asked, 'No case yet'), 2, 'in the crossings only');
});

test('a tool and its maker with a Chinese name beside them show it in Chinese only, and are still found in English', async () => {
  const [TOOL, MAKER] = ['\u793a\u4f8b\u673a\u68b0\u81c2', '\u793a\u4f8b\u673a\u5668\u4eba'], own = structuredClone(whole), tool = own.tools.find((t) => t.maker?.url && t.uses.some((u) => u.place === 'inside')), { name } = tool, maker = tool.maker.name;
  Object.assign(tool, { name_zh: TOOL, maker: { ...tool.maker, name_zh: MAKER } });
  const zh = await render({ stacks: own, extras: gaps.extras }, 'zh'), card = partOf(zh, 'article', `tool-${tool.id}`), start = card.slice(0, card.indexOf('>'));
  assert.ok(card.includes(`<span data-title>${TOOL}</span>`));
  assert.match(card, new RegExp(`<a href="[^"]*"[^>]*>${MAKER}</a>`));
  assert.doesNotMatch(card, new RegExp(`lang="en"[^>]*>${MAKER}`));
  assert.ok(start.includes(` data-by="${MAKER}"`) && !start.includes(' data-maker'), 'in the panel it is not marked as English');
  assert.ok(start.includes(` data-english="${name}, ${maker}"`), start);
  for (const link of [`<a class="sk-pill" href="#tool-${tool.id}">${TOOL}</a>`, `<li><a href="#tool-${tool.id}">${TOOL}</a>`]) assert.ok(zh.includes(link), link);
  const ja = partOf(await render({ stacks: own, extras: gaps.extras }, 'ja'), 'article', `tool-${tool.id}`);
  assert.ok(ja.includes(`<span lang="en" data-title>${name}</span>`) || ja.includes(`<span data-title lang="en">${name}</span>`), ja.slice(0, 600));
  assert.doesNotMatch(ja.slice(ja.indexOf('>')), new RegExp(MAKER));
  assert.match(ja.slice(0, ja.indexOf('>')), new RegExp(` data-usual="[^"]*${TOOL}, ${MAKER}"`), 'only the search knows it there');
});

test('a paper of which only the abstract was read says so beside its source, in every language', async () => {
  const words = Object.fromEntries(['en', 'zh', 'zh-Hant', 'ja', 'ko'].map((lang) => [lang, sdlSite(lang).words.ui]));
  assert.equal(new Set(Object.values(words).map((w) => w.abstractOnly)).size, 5);
  const [id, paper] = Object.entries(stacks.sources).find(([, s]) => s.kind === 'paper' && s.read === 'abstract'), [, whole] = Object.entries(stacks.sources).find(([, s]) => s.kind === 'paper' && !s.read);
  for (const [lang, w] of Object.entries(words)) {
    const html = await render({}, lang), lines = (s) => [...html.matchAll(/<span class="sk-source"[^]*?<\/a>[^]*?<\/span>(?=<)/g)].map(([line]) => line).filter((line) => line.includes(`href="${s.url}"`));
    assert.ok(lines(paper).length, id);
    assert.ok(lines(paper).every((line) => line.includes(`<span class="sk-kind">${w.abstractOnly}</span>`)), `${lang} ${lines(paper)[0]}`);
    assert.ok(lines(whole).every((line) => !line.includes(w.abstractOnly)));
    // A conference abstract is what was published, not all we could read of it.
    for (const s of Object.values(stacks.sources).filter((s) => s.kind === 'abstract')) assert.ok(lines(s).every((line) => line.includes(w.abstract) && !line.includes(`>${w.abstractOnly}<`)));
  }
  // A preprint of which we read the abstract has both.
  const both = structuredClone(stacks), preprint = Object.values(both.sources).find((s) => s.kind === 'preprint' && !s.read);
  preprint.read = 'abstract';
  assert.ok((await render({ stacks: both })).includes(`${words.en.preprint}</span> <span class="sk-kind">${words.en.abstractOnly}</span>`));
});

test('without extras the page shows none of this', async () => {
  const marks = [/ class="sk-origin"/, / data-origin="/, / data-lab[ >]/, / data-worldwide[ >]/, / data-makers[ >]/, / data-says-more="/];
  const folded = (html) => html.match(/<article id="tool-[^]*?<\/article>/g).filter((card) => card.includes('<details'));
  const html = await render();
  assert.deepEqual(marks.filter((mark) => mark.test(html)), []);
  assert.deepEqual(folded(html), []);
  // The same patterns find each of them where the site asks for it.
  const asked = await render({ stacks: cutWhole, extras: { ...gaps.makers, ...gaps.beside(whole, sdlSite('zh').words), words: gaps.makers.words }, translate: () => '\u8bd1' }, 'zh');
  assert.deepEqual(marks.filter((mark) => !mark.test(asked)), []);
  assert.equal(folded(asked).length, 5);
});

test('a card does not say that a sample form is not listed when a use elsewhere is of that form', async () => {
  const unlisted = (html) => partOf(html, 'article', 'tool-example-china').match(/ data-unlisted="([^"]*)"/)?.[1].split(' ') ?? [];
  assert.deepEqual(unlisted(extended), Object.keys(stacks.lab).filter((d) => !['living', 'films'].includes(d)));
  const own = structuredClone(whole), tool = own.tools.find((t) => t.id === 'example-china');
  tool.elsewhere[0].domain = 'several sample forms';
  assert.deepEqual(unlisted(await render({ stacks: own, extras: gaps.extras })), []);
  // A search that found nothing in films is not repeated above a use in films either.
  Object.assign(tool, { searched: [{ scope: 'films', from: 2024, to: 2026, date: '2026-12-25' }] }).elsewhere[0].domain = 'films';
  assert.doesNotMatch(partOf(await render({ stacks: own, extras: gaps.extras }), 'article', 'tool-example-china'), / data-no-use="films"/);
});

// ---- Translated texts ----
// Every researched text gets a translation that names it: in the table, except for those that carry their own.
const HAN = '\u8bd1';
test('every researched text is translated or marked as English', async () => {
  const translate = (english) => `${HAN}${createHash('sha256').update(english).digest('hex').slice(0, 6)}`;
  const own = structuredClone(whole), plates = optionsOf(own, 'living', 'make')[0];
  Object.assign(plates, { text_zh: '\u81ea\u5df1\u7684\u6587\u5b57', short_zh: '\u81ea\u5df1\u7684\u77ed\u6587' });
  own.tools.at(-1).what_zh = '\u81ea\u5df1\u7684\u8bf4\u660e';
  const html = await render({ stacks: own, extras: gaps.extras, translate }, 'zh');
  // The texts themselves, wherever they stand: none is left in English.
  const texts = [
    ...Object.values(own.lab).flat().flatMap((p) => [p.text, ...p.options.flatMap((o) => [o.text, ...o.examples.flatMap((e) => [e.text, e.short])])]),
    ...own.tools.flatMap((t) => [t.what, t.claim?.text, ...[...t.uses, ...(t.elsewhere ?? [])].map((u) => u.text)]),
    ...own.computation.flatMap((c) => [...c.used.map((u) => u.text), ...c.layers.flatMap((l) => l.items.flatMap((i) => [i.text, ...(i.lab ?? []).filter((u) => u.form === c.id).map((u) => u.text)]))]),
    ...own.crossings.flatMap((c) => [c.text, ...c.today.flatMap((n) => [n.text, n.short]), ...c.runs.map((r) => r.text)]), ...own.announced.map((n) => n.text),
  ].filter(Boolean), plain = html.replaceAll('&#39;', "'").replaceAll('&#34;', '"').replaceAll('&quot;', '"').replaceAll('&amp;', '&').replaceAll('&lt;', '<').replaceAll('&gt;', '>');
  assert.ok(texts.length > 1500, `${texts.length}`);
  assert.deepEqual(texts.filter((text) => plain.includes(`>${text}<`) || plain.includes(` ${text}<`) || plain.includes(`"${text}"`)), []);
  for (const text of [plates.text_zh, plates.short_zh, own.tools.at(-1).what_zh]) assert.ok(html.includes(text), text);
  // What is marked as English holds no translation, and what is translated is not marked.
  assert.doesNotMatch(html, new RegExp(`lang="en"[^>]*>[^<]*${HAN}`));
  for (const [li] of html.matchAll(/<(?:li|article)[^>]* data-short="[^"]*"[^>]*>/g)) assert.equal(/ data-translated/.test(li), !/data-short="[ -~\u2010-\u2030]*"/.test(li), li);
});

test('a translation beside any researched text is used, without a table', async () => {
  const own = structuredClone(whole), wanted = [];
  // Beside every `text`, `short` and `what` in the data, wherever it stands; what the page never prints is left out.
  const hidden = new Set(own.computation.flatMap((c) => c.layers.flatMap((l) => l.items.flatMap((i) => (i.lab ?? []).filter((u) => u.form !== c.id)))));
  (function walk(node) {
    if (!node || typeof node !== 'object' || hidden.has(node)) return;
    Object.values(node).forEach(walk);
    for (const field of ['text', 'short', 'what']) if (typeof node[field] === 'string') { node[`${field}_zh`] = `${HAN}${wanted.length}.`; wanted.push([node[`${field}_zh`], node[field]]); }
  })({ ...own, sources: null });
  const html = await render({ stacks: own, extras: gaps.extras }, 'zh');
  assert.ok(wanted.length > 2000, `${wanted.length}`);
  assert.deepEqual(wanted.filter(([chinese]) => !html.includes(chinese)), []);
});

test('what says more than its short text is decided by the English', async () => {
  const own = structuredClone(stacks), [first, second] = optionsOf(own, 'living', 'make')[0].examples;
  Object.assign(first, { text: 'A robot fed cells.', short: 'A robot fed cells.', text_zh: '\u673a\u5668\u4eba\u5582\u517b\u7ec6\u80de\uff0c\u5171 24 \u5c0f\u65f6' });
  Object.assign(second, { text: 'A robot fed cells for 15 hours.', short: 'A robot fed cells.', short_zh: '\u5582\u517b' });
  const article = partOf(await render({ stacks: own }, 'zh'), 'article', 'living-make-plates');
  assert.deepEqual([...article.matchAll(/data-says-more="(\w+)"/g)].map(([, v]) => v), ['false', 'true']);
});

test('untranslated texts beside translated ones stay marked as English', async () => {
  const [first] = optionsOf(stacks, 'living', 'make')[0].examples, own = structuredClone(stacks);
  const item = own.computation[0].layers[0].items[0], today = own.crossings[0].today.find((n) => n.tool);
  item.text_zh = today.text_zh = '\u8bd1\u6587';
  const html = await render({ stacks: own }, 'zh');
  assert.ok(html.includes(`<p lang="en">${first.text}</p>`));
  assert.ok(html.includes(`<span><b lang="en">${item.name}.</b> \u8bd1\u6587</span>`), 'a name before a translated sentence');
  assert.match(html, new RegExp(`<p><a href="#tool-${today.tool}" lang="en"><b>${today.name}</b></a><b>.</b> \u8bd1\u6587</p>`));
});

test('a name that is a description is translated everywhere, and its English stays for the search', async () => {
  const [NAME, CODE] = ['\u81ea\u5236\u5de5\u5177', '\u81ea\u5236\u4ee3\u7801'], own = structuredClone(whole), used = own.computation[0].used.find((u) => u.software.length > 1), other = used.software[1];
  used.software[0] = 'Example in-house code';
  const translate = (english) => ({ 'Example lab': NAME, 'Example in-house code': CODE })[english];
  const html = await render({ stacks: own, extras: gaps.extras, translate }, 'zh');
  assert.doesNotMatch(html, />Example (lab|in-house code)[<,]/);
  assert.match(html, new RegExp(`<article id="tool-example-lab"[^>]* data-english="Example lab"`));
  assert.ok(partOf(html, 'article', 'tool-example-lab').includes(`<span data-title>${NAME}</span>`));
  assert.ok(html.includes(`<a class="sk-pill" href="#tool-example-lab">${NAME}</a>`), 'among the names of a part');
  assert.ok(html.includes(`<li><a href="#tool-example-lab">${NAME}</a>`), 'in the list A to Z');
  assert.ok(html.includes(`<span><span>${CODE}</span>, <span lang="en">${other}</span>`), 'software of a paper');
  assert.equal(count(html, ' data-english="'), 1, 'only where the name is translated');
});
