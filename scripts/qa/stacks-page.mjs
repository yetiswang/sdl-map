// Browser checks for the Stacks page, against a running dev server or preview.
// Every check says how many elements it looked at and fails when it found none,
// so a renamed selector cannot pass on nothing. Exits 1 on any miss.
//   node scripts/qa/stacks-page.mjs --base http://127.0.0.1:4321 [--browser webkit] [--label stacks-page] [--shots] [--only "part of a name"]
// --shots also saves screenshots to scripts/qa/out/<label>/.
// --fps measures instead how smoothly the page runs, in a visible Chrome window: the median and the slowest 5% over 10 s,
// next to a blank page. It says nothing when the blank page is below 58 a second, because then the computer is busy.
// It takes the three views in both themes, or one address: --fps "/stacks/#films-measure". With --menu views (or forms)
// that filter stands open meanwhile; with --along the pointer runs along the samples, with --travel the camera goes to the
// computational stack and back all the time.
import { chromium, webkit } from 'playwright-core';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { catalogue, initial, setDomain, setView, openPart, choose, fromHash, toHash } from '../../src/scripts/stacks/state.js';
import { VARIETY, ROUND } from '../../src/scripts/stacks/room/timing.js';
import { ROOMS, VARIETIES, INSIDE, look as shapeOf } from '../../src/scripts/stacks/room/looks.js';
import { splitLayer, otherForms, namedByLab } from '../../src/scripts/stacks/computation.js';
import { saysMore, toolsFor, toolsNamed, namedIn, equipmentFor, inLoop, namedInPapers, inReadingOrder, loopPapers, byLetter } from '../../src/scripts/stacks/tools.js';
import { rows, toCSV } from '../../src/utils/stacks-csv.js';
import { makers, makersPage } from './stacks-gaps.mjs';
import { HAS_TO_FIND } from './stacks-usual-reviewed.mjs';

const args = Object.fromEntries(process.argv.slice(2).flatMap((a, i, arr) =>
  a.startsWith('--') ? [[a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]] : []));
const BASE = (args.base || 'http://127.0.0.1:4321').replace(/\/$/, '');
const OUT = resolve('scripts/qa/out', args.label || 'stacks-page');
const PAGES_AT_ONCE = 4;

const read = (p) => JSON.parse(readFileSync(new URL(`../../src/${p}`, import.meta.url), 'utf8'));
const stacks = read('data/sdl_stacks.json');
const words = read('i18n/stacks.json');
const shell = read('i18n/ui.json');
const cat = catalogue(stacks);
const START = initial(cat);
const FILLED = cat.domains.filter((d) => stacks.lab[d]);
const allParts = Object.values(stacks.lab).flat();
const PARTS = stacks.lab[FILLED[0]].map((p) => p.id);
const LAYERS_DOWN = stacks.computation[0].layers.map((l) => l.id).reverse();
const ROUTES = { en: '/stacks/', zh: '/zh/stacks/', 'zh-Hant': '/zh/stacks/?script=Hant', ja: '/ja/stacks/', ko: '/ko/stacks/' };
// The page is short, so the room leaves the window only when the list of tools below it stands open.
const scrollAway = (page) => page.evaluate(() => { document.querySelector('#stacks-tools').open = true; scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }); });
const DESKTOP = { width: 1512, height: 900 };
const PHONE = { width: 390, height: 844 };

// Every choice a visitor can make, with the title the panel must show for it.
const computationOf = (domain) => setDomain(setView(START, 'computation', cat), domain, cat);
const CHOICES = [
  ...FILLED.flatMap((d) => PARTS.flatMap((p) => cat.lab[d][p].map((o) => choose(openPart({ ...START, domain: d }, p, cat), o, cat)))),
  ...cat.domains.map(computationOf),
  ...cat.between.map((o) => choose(setView(START, 'between', cat), o, cat)),
].map((state) => ({ state, hash: toHash(state, cat) }));
const CARDS = stacks.tools.map((tool) => ({ tool, hash: `#tool-${tool.id}` }));
// One card of each shape: enough where only the words of the page change with the language.
const shape = ({ kind, maker, page, uses, searched, computation }) => JSON.stringify([kind, page?.kind, maker?.url === null || (maker?.name ? 'named' : maker), [...new Set(uses.map((u) => `${u.place} ${u.loop}`))].sort(), searched?.map((x) => [x.scope, x.of]), computation]);
const SHAPES = CARDS.filter((c, i) => CARDS.findIndex((x) => shape(x.tool) === shape(c.tool)) === i);
const equipment = stacks.tools.filter((x) => x.kind === 'equipment');
const RAN = ['inside', 'unstated', 'apart'];
const COMPUTATION = cat.domains.map((d) => toHash(computationOf(d), cat));
const BETWEEN = toHash(setView(START, 'between', cat), cat);
const titleOf = ({ domain, view, part, option }, t) => ({ lab: () => t.options[`${domain}-${part}-${option}`], computation: () => t.domains[domain], between: () => t.crossings[option] })[view]();

const layerItems = stacks.computation.flatMap((d) => d.layers).flatMap((l) => l.items);
const examples = [...allParts.flatMap((p) => p.options).flatMap((o) => o.examples), ...stacks.computation.flatMap((d) => d.used), ...stacks.crossings.flatMap((c) => c.runs)];
// A lab paper stands with its text under its own sample form; under another form only its link stands.
const labUses = stacks.computation.flatMap((d) => d.layers.flatMap((l) => l.items).flatMap((i) => (i.lab ?? []).filter((u) => u.form === d.id)));
const uses = [...stacks.tools.flatMap((x) => x.uses), ...labUses];
const named = [...stacks.crossings.flatMap((c) => c.today), ...stacks.announced, ...uses, ...stacks.tools.flatMap((x) => x.claim ?? []), ...layerItems];
const chinaNames = read('i18n/china-names.json');
const script = (locale) => ({ zh: 'zh-Hans', 'zh-Hant': 'zh-Hant' })[locale];
// The name of an entry as the map gives it in this language.
const entryNames = new Map(read('data/sdl_data.json').map((e) => [e.id, e.name]));
const entryName = (id, locale) => chinaNames[id]?.[script(locale)]?.name ?? entryNames.get(id);
const usedSources = [...new Set([stacks.networkSource, ...[...examples, ...named].map((x) => x.source)])].map((key) => stacks.sources[key]);

const ENGINE = args.browser === 'webkit' ? 'webkit' : 'chrome';
// What the checks cannot see in WebKit as Playwright ships it: it leaves out the blur and the dimming behind glass, so contrast on glass says nothing there.
const NO_GLASS = ENGINE !== 'webkit' ? [] : ['panel: contrast on the glass', 'filters: contrast on the glass'];
// In Safari a click with the mouse does not give a button the focus, so nothing is there to be handed on.
const CLICK_FOCUSES = ENGINE === 'chrome';
if (args.fps && ENGINE === 'webkit') throw new Error('--fps measures in Chrome only');
const browser = ENGINE === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome', headless: !args.fps, args: args.fps ? ['--window-position=0,0'] : [] });
if (args.fps) {
  const smooth = await fps().catch((e) => { console.log(e.message.split('\n')[0]); return false; });
  await browser.close();
  process.exit(smooth ? 0 : 1);
}

// At most four pages at a time, whichever checks they belong to. A check never
// holds one page while it waits for another.
let free = PAGES_AT_ONCE;
const waiting = [];
// Without `room` the page gets no WebGL, so that a check sees the flat drawing.
async function withPage({ viewport = DESKTOP, theme = 'dark', room = false, ...options }, use) {
  if (free) free--; else await new Promise((r) => waiting.push(r));
  const ctx = await browser.newContext({ viewport, ...options });
  try {
    if (options.javaScriptEnabled !== false) await ctx.addInitScript((t) => { if (location.protocol !== 'about:' && !sessionStorage.qa) { sessionStorage.qa = 1; localStorage.setItem('sdl-map-theme', t); } }, theme);
    if (!room && options.javaScriptEnabled !== false) await ctx.addInitScript(() => {
      const real = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...more) { return kind.startsWith('webgl') ? null : real.call(this, kind, ...more); };
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(5000);
    page.setDefaultNavigationTimeout(30000); // a busy computer is no fault of the page
    page.errors = [];
    page.flat = !room && options.javaScriptEnabled !== false;
    page.on('pageerror', (e) => page.errors.push(e.message));
    return await use(page);
  } finally {
    await ctx.close();
    if (waiting.length) waiting.shift()(); else free++;
  }
}
// Runs a check once per language; a language that found nothing is a miss of its own.
async function perLocale(miss, check) {
  const counts = await Promise.all(Object.entries(ROUTES).map(async ([locale, route]) => {
    const found = await check(locale, route);
    if (!found) miss(`${locale}: nothing was checked`);
    return found;
  }));
  return counts.reduce((a, b) => a + b);
}
const settle = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 40)))));
async function load(page, path) {
  const response = await page.goto(BASE + path, { waitUntil: 'load' });
  // 304: the browser already has this page and the server says it is unchanged (Safari's engine asks, Chrome does not).
  if (response && ![200, 304].includes(response.status())) throw new Error(`${response.status()} on ${path}`);
}
async function go(page, path) {
  await load(page, path);
  await page.waitForSelector('#stacks-stage[data-ready]', { timeout: 20000 });
  // Without WebGL the flat drawing comes once the page knows that there will be no room.
  if (page.flat) await page.waitForSelector('.sk-scene:not(.is-loading)', { timeout: 20000 });
  await settle(page);
}
async function address(page, hash) {
  // Safari refuses more than 100 changes of address in 10 seconds.
  if (ENGINE === 'webkit') await page.waitForTimeout(110);
  await page.evaluate((h) => { location.hash = h; }, hash);
  await settle(page);
}

// Opens the page and waits until the room is on stage with all three views built, or has been given up.
async function goRoom(page, path) {
  await go(page, path);
  await page.waitForFunction(() => { const stage = document.querySelector('#stacks-stage'); return 'room' in stage && (!stage.room || stage.room.info().whole); }, null, { timeout: 20000 });
  await settle(page);
}
// Clicks a view or a sample form, and opens its menu first where it is closed.
async function press(page, choice) {
  const button = page.locator(choice);
  const shut = await button.evaluate((b) => { const head = b.closest('.sk-menu')?.querySelector('.sk-head'); return !!head && !b.closest('.is-standing') && head.getAttribute('aria-expanded') !== 'true'; });
  // The pointer leaves first, and long enough before: a menu closes a moment after it has left.
  if (shut) { await page.mouse.move(1, 1); await page.waitForTimeout(350); await button.evaluate((b) => b.closest('.sk-menu').querySelector('.sk-head').click()); }
  await button.click();
}
// Asks for solid surfaces, as a visitor can in the settings of the computer. Only Chrome can be told so; says whether it was.
async function lessTransparency(page) {
  if (ENGINE !== 'chrome') return false;
  const client = await page.context().newCDPSession(page);
  await client.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
  await page.waitForTimeout(400);
  return true;
}
// What has the focus: a view, a sample form, a part, or the button of a closed filter (`views`, `forms`).
const focused = (page) => page.evaluate(() => { const e = document.activeElement; return e.dataset.view ?? e.dataset.domain ?? e.dataset.part ?? (e.matches('.sk-head') ? e.closest('.sk-views') ? 'views' : 'forms' : e.tagName); });
const roomInfo = (page) => page.evaluate(() => document.querySelector('#stacks-stage').room.info());
// Which drawing is on stage: the canvas, the flat one, or (a fault) both or none.
const onStage = (page) => page.evaluate(() => [['room', '#stacks-canvas'], ['flat', '#stacks-stage .fl']].filter(([, sel]) => [...document.querySelectorAll(sel)].some((e) => e.checkVisibility())).map(([name]) => name).join(' and '));
// Under the pointer at a place in the window lies this part of the room (its name says so), or none.
const partsUnder = (page, places) => page.evaluate((list) => {
  const canvas = document.querySelector('#stacks-canvas');
  return list.map(([x, y]) => {
    canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, pointerType: 'mouse' }));
    return document.querySelector('#stacks-labels [data-part].is-over')?.dataset.part ?? null;
  });
}, places);
// What is drawn there, which is less than what answers the pointer: a name without a box may stand close to its station.
const seenAt = (page, places) => page.evaluate((list) => list.map(([x, y]) => document.querySelector('#stacks-stage').room.seen(x, y)), places);
// Where each part of the lab and each plate is seen, as a list of places in the window that no name covers.
const spotsOf = (page) => page.evaluate(() => {
  const { left, top, width, height } = document.querySelector('#stacks-canvas').getBoundingClientRect(), { room } = document.querySelector('#stacks-stage'), found = {};
  for (let y = top + 4; y < top + height; y += 6) for (let x = left + 4; x < left + width; x += 6) if (document.elementFromPoint(x, y)?.id === 'stacks-canvas') { const what = room.under(x, y); if (what) (found[what] ??= []).push([x, y]); }
  return found;
});
// The plates that the picture does not show, among those that should stand at these places: where nothing is drawn, the
// background is even. A click can hit a plate that is not drawn, so this looks at the pixels.
const platesMissing = async (page, spots) => {
  const shot = (await page.screenshot()).toString('base64');
  return page.evaluate(async ([data, layers, places]) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()), pen = new OffscreenCanvas(image.width, image.height).getContext('2d'), scale = image.width / innerWidth;
    pen.drawImage(image, 0, 0);
    return layers.filter((layer) => {
      const light = (places[layer] ?? []).map(([x, y]) => { const [r, g, b] = pen.getImageData(Math.round(x * scale), Math.round(y * scale), 1, 1).data; return (r + g + b) / 3; });
      // The thin line from a name also crosses the plates, so a few places are not enough.
      const usual = light.toSorted((a, b) => a - b)[light.length >> 1];
      return !(light.filter((x) => Math.abs(x - usual) > 25).length > 0.1 * light.length);
    });
  }, [shot, LAYERS_DOWN, spots]);
};
const GLIDE = 1800; // milliseconds until the camera has arrived
const roomTime = async (page) => (await roomInfo(page)).time;
// How far the room's own time goes in a while.
async function passed(page, ms) {
  const before = await roomTime(page);
  await page.waitForTimeout(ms);
  return await roomTime(page) - before;
}

// Lets a page run ahead: `run(page, seconds)` asks for the pictures of so many seconds one right after the other.
const ownClock = (page) => page.addInitScript(() => {
  const real = window.requestAnimationFrame;
  let waiting = new Map(), ahead = 0, ids = 0, latest = 0;
  // Like a screen, it never goes back in time.
  const flush = (t) => { latest = Math.max(latest, t); const now = waiting; waiting = new Map(); for (const f of now.values()) f(latest); };
  window.requestAnimationFrame = (f) => { waiting.set(++ids, f); return ids; };
  window.cancelAnimationFrame = (id) => waiting.delete(id);
  real.call(window, function refresh(t) { real.call(window, refresh); flush(t + ahead); });
  window.runAhead = (seconds) => { for (let i = 0; i < seconds * 25; i++) { ahead += 40; flush(performance.now() + ahead); } };
});
const run = async (page, seconds) => { for (let left = seconds; left > 0; left -= 5) await page.evaluate((s) => window.runAhead(s), Math.min(5, left)); };
// Counts what a page holds on the graphics card.
const countHeld = (page) => page.addInitScript(() => {
  const gl = WebGL2RenderingContext.prototype, kinds = ['Buffer', 'Texture', 'Program', 'Framebuffer', 'Renderbuffer', 'VertexArray'];
  window.held = Object.fromEntries(kinds.map((k) => [k, new Set()]));
  for (const kind of kinds) {
    const make = gl[`create${kind}`], drop = gl[`delete${kind}`];
    gl[`create${kind}`] = function () { const made = make.call(this); window.held[kind].add(made); return made; };
    gl[`delete${kind}`] = function (made) { window.held[kind].delete(made); return drop.call(this, made); };
  }
});
const heldBy = (page) => page.evaluate(() => Object.fromEntries(Object.entries(window.held).map(([k, set]) => [k, set.size])));

// How many pixels differ to the eye between two pictures. The browser may draw an edge of the flat drawing
// again in a slightly different shade, which is no motion: a few STRAY pixels, where motion changes thousands.
const STRAY = 10;
const pixelsChanged = (page, ...shots) => page.evaluate(async (pictures) => {
  const [a, b] = await Promise.all(pictures.map(async (data) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()), pen = new OffscreenCanvas(image.width, image.height).getContext('2d');
    pen.drawImage(image, 0, 0);
    return pen.getImageData(0, 0, image.width, image.height).data;
  }));
  if (a.length !== b.length) return Infinity;
  let changed = 0;
  for (let i = 0; i < a.length; i += 4) if ([0, 1, 2].some((c) => Math.abs(a[i + c] - b[i + c]) > 32)) changed++;
  return changed;
}, shots.map((shot) => shot.toString('base64')));

// The part of the scene that an open panel leaves free, in the window: x, y, width, height.
const freeScene = (page) => page.evaluate(() => { const e = document.querySelector('.sk-scene'), b = e.getBoundingClientRect(); return [b.x, b.y, b.width - parseFloat(getComputedStyle(e).paddingInlineEnd), b.height]; });
// What folds in the panel: the texts of the buttons that a visitor sees, and opening one by its text.
const foldsOf = (page) => page.evaluate(() => [...document.querySelectorAll('#stacks-panel [data-fold]')].filter((e) => e.checkVisibility({ visibilityProperty: true })).map((e) => e.textContent));
const unfold = (page, text, inside = '') => page.locator(`#stacks-panel ${inside} [data-fold]:visible`).filter({ hasText: text }).first().click();
// Opens every fold around the name of a tool in the panel, as a visitor would, and gives the name.
async function reach(page, id) {
  await page.evaluate((href) => {
    const all = [...document.querySelectorAll(`#stacks-panel a[href="${href}"]`)], name = all.find((n) => !n.closest('.sk-opt') || n.closest('.sk-opt.is-open')) ?? all[0], path = [];
    for (let at = name?.closest('.sk-unfold'); at; at = at.parentElement.closest('.sk-unfold')) path.unshift(at.previousElementSibling);
    for (const button of path) if (button.getAttribute('aria-expanded') !== 'true') button.click();
    document.querySelectorAll('[data-qa-name]').forEach((n) => delete n.dataset.qaName);
    if (name) name.dataset.qaName = '';
  }, `#tool-${id}`);
  return page.locator('#stacks-panel [data-qa-name]');
}

// What the visitor has in front of them.
const look = (page) => page.evaluate(() => {
  const panel = document.querySelector('#stacks-panel');
  const stage = document.querySelector(innerWidth <= 760 ? '.sk-scene' : '.sk-frame').getBoundingClientRect(); // on a phone the filter above the picture makes way
  const css = getComputedStyle(document.documentElement);
  const top = parseFloat(css.getPropertyValue('--shell-top')) || 0;
  const bottom = innerHeight - (parseFloat(css.getPropertyValue('--shell-bottom')) || 0);
  const box = panel.getBoundingClientRect();
  return {
    open: !panel.hidden,
    title: (panel.querySelector('[data-option][aria-expanded="true"] b') ?? panel.querySelector('h2')).textContent,
    head: panel.querySelector('h2').textContent,
    domains: [...document.querySelectorAll('button[data-domain]')].filter((b) => b.closest('.sk-menu')?.checkVisibility() && !b.disabled).map((b) => b.dataset.domain),
    domain: [...document.querySelectorAll('button[data-domain][aria-pressed="true"]')].map((b) => b.dataset.domain).join(),
    view: [...document.querySelectorAll('button[data-view][aria-pressed="true"]')].map((b) => b.dataset.view).join(),
    links: panel.querySelectorAll('a[href^="http"]').length,
    text: panel.innerText,
    pressed: [...panel.querySelectorAll('[data-option][aria-expanded="true"]')].map((b) => b.dataset.option),
    labels: [...document.querySelectorAll('#stacks-labels button')].filter((e) => e.checkVisibility()).length,
    inPanel: panel.contains(document.activeElement),
    folded: !document.querySelector('#stacks-list').checkVisibility(),
    stageInView: stage.top >= top - 1 && stage.top < bottom - 120,
    panelInView: box.top >= top - 1 && box.top < bottom - 80,
    hash: location.hash,
  };
});

const CHECKS = {
  'without JavaScript': (miss) => withPage({ javaScriptEnabled: false }, async (page) => {
    await load(page, '/stacks/');
    const visible = (sel) => page.$$eval(sel, (els) => els.filter((e) => e.checkVisibility() && e.getBoundingClientRect().height > 0).map((e) => e.id));
    const sections = await visible('#stacks-list .sk-section'), articles = await visible('#stacks-list article');
    const wanted = 8 * FILLED.length + cat.domains.length + 1 + 1;
    if (sections.length !== wanted) miss(`${sections.length} sections shown, expected ${wanted}`);
    for (const { hash } of CHOICES) if (![...sections, ...articles].includes(hash.slice(1))) miss(`no list item ${hash}`);
    for (const { hash } of CARDS) if (!articles.includes(hash.slice(1))) miss(`no card ${hash}`);
    const items = CHOICES.length - COMPUTATION.length + CARDS.length;
    if (articles.length !== items) miss(`${articles.length} list items shown, expected ${items}`);
    const names = await page.$$eval('#stacks-tools a:not(.sk-general)', (as) => as.filter((a) => a.checkVisibility()).map((a) => a.hash));
    if (names.toSorted().join() !== CARDS.map((c) => c.hash).toSorted().join()) miss(`${names.length} names shown in the list A to Z, expected ${CARDS.length}`);
    if (!(await page.locator('#stacks-check').innerText()).includes(words.en.ui.aboutScope)) miss('how we check does not stand open');
    if (await page.locator('#stacks-search').isVisible()) miss('a search that cannot work');
    const t = words.en;
    for (const hash of COMPUTATION) {
      const stack = await page.locator(hash).evaluate((e) => ({ heads: [...e.querySelectorAll('h2, h3')].filter((h) => h.checkVisibility()).map((h) => h.textContent), layers: [...e.querySelectorAll('[data-layer]')].filter((l) => l.checkVisibility()).map((l) => l.dataset.layer) }));
      if (![t.ui.howUsed, t.ui.available].every((h) => stack.heads.includes(h)) || stack.layers.join() !== LAYERS_DOWN.join()) miss(`${hash}: headings ${stack.heads}, layers ${stack.layers}`);
    }
    const hrefs = new Set(await page.$$eval('main a', (as) => as.map((a) => a.getAttribute('href'))));
    for (const s of usedSources) if (!hrefs.has(s.url)) miss(`no link to ${s.url}`);
    for (const url of stacks.tools.flatMap((x) => [x.official ?? x.maker.url ?? [], x.page?.url ?? []].flat())) if (!hrefs.has(url)) miss(`no link to ${url}`);
    const dead = (await visible('main button, #stacks-stage')).length;
    if (dead) miss(`${dead} controls shown that cannot work`);
    const below = (sel) => page.locator(sel).evaluate((e) => e.getBoundingClientRect().top - document.querySelector('.site-header').getBoundingClientRect().bottom);
    if (await below('main h1') < 0) miss('the title is under the header');
    await load(page, '/list/');
    await load(page, '/stacks/#films-measure-apart');
    const y = await below('#films-measure-apart');
    if (y < 0 || y > DESKTOP.height / 2) miss(`the address does not jump to its list item (${y} px below the header)`);
    return sections.length + articles.length + usedSources.length;
  }),

  async 'each text as often as in the data'(miss) {
    const response = await fetch(`${BASE}/stacks/`);
    if (!response.ok) throw new Error(`${response.status} on /stacks/`);
    const plain = (await response.text()).replace(/<script[\s\S]*?<\/script>/g, '').replace(/ data-short="[^"]*"/g, '')
      .replace(/&#39;/g, "'").replace(/&quot;|&#34;/g, '"').replace(/&amp;/g, '&');
    // Once for each time the data has it, also within a longer text: a paper on solar cells may stand under films and under devices.
    const texts = [...allParts, ...allParts.flatMap((p) => p.options), ...examples, ...stacks.crossings, ...named].map((x) => x.text).concat(stacks.tools.map((x) => x.what));
    for (const t of new Set(texts)) {
      const n = plain.split(t).length - 1, wanted = texts.reduce((sum, x) => sum + x.split(t).length - 1, 0);
      if (n !== wanted) miss(`${n} times instead of ${wanted}: ${t}`);
    }
    return texts.length;
  },

  // Wherever a paper of a lab on the map stands, its entries follow it, by the names the map gives them, and nothing else has such a link.
  // Under "Details" the same papers stand a second time in the same option, with their source only.
  'papers link to their map entries': (miss) => perLocale(miss, (locale, route) => withPage({}, async (page) => {
    await go(page, route);
    const t = words[locale].ui, prefix = locale === 'en' ? '/' : `/${route.split('/')[1]}/`;
    const byUrl = new Map(Object.values(stacks.sources).map((s) => [s.url, s]));
    const read = (root) => page.$$eval(`${root} .sk-source`, (els, root) => els.filter((e) => root === 'main' ? !e.closest('#stacks-panel') : !e.closest('.sk-card, .sk-lead, .sk-details')).map((e) => {
      const next = e.nextElementSibling?.matches('.sk-form') ? e.nextElementSibling.nextElementSibling : e.nextElementSibling, map = e.closest('.sk-also-source') ? null : next?.matches('.sk-map') ? next : e.closest('.sk-paper')?.querySelector('.sk-map');
      return { inPanel: !!e.closest('.sk-src'), url: e.querySelector('a').getAttribute('href'), text: map?.textContent.trim() ?? '', hrefs: map ? [...map.querySelectorAll('a')].map((a) => a.getAttribute('href')) : [] };
    }), root);
    const compare = (lines, where) => {
      let linked = 0;
      for (const line of lines) {
        const ids = byUrl.get(line.url).entries ?? [];
        const names = ids.map((id) => entryName(id, locale)), text = !ids.length ? '' : line.inPanel ? names.map((name) => t.onMap.replace('{name}', name)).join('') : `${t.seeOnMap} ${names.join(', ')}`;
        if (line.text !== text || line.hrefs.join() !== ids.map((id) => `${prefix}entry/${id}/`).join()) miss(`${locale} ${where}, ${line.url}: "${line.text}" to ${line.hrefs}, expected "${text}"`);
        linked += ids.length ? 1 : 0;
      }
      return linked;
    };
    const lines = await read('main'), all = compare(lines, 'page');
    if (await page.locator('main .sk-map').count() !== all) miss(`${locale}: a map link stands apart from a source`);
    for (const s of usedSources) if (s.entries && !lines.some((l) => l.url === s.url && l.hrefs.length)) miss(`${locale}: ${s.label} has no link to the map`);
    // The panel in each view, and a tool card.
    const at = (list, hash) => list.some((x) => stacks.sources[x.source].entries) ? [hash] : [];
    const places = [
      ...Object.entries(stacks.lab).flatMap(([d, parts]) => parts.flatMap((p) => p.options.flatMap((o) => at(o.examples, `#${d}-${p.id}-${o.id}`)))).slice(0, 2),
      ...stacks.computation.flatMap((d) => at(d.used, `#${d.id}-computation`)), ...stacks.crossings.flatMap((c) => at([...c.today, ...c.runs], `#between-${c.id}`)),
    ];
    for (const hash of places) { await address(page, hash); if (!compare(await read('#stacks-panel'), hash)) miss(`${locale} ${hash}: no map link in the panel`); }
    for (const href of new Set(lines.flatMap((l) => l.hrefs))) {
      const answer = await page.request.get(BASE + href), html = await answer.text();
      if (answer.status() !== 200 || !html.includes(`<html lang="${locale.split('-')[0]}`)) miss(`${locale}: ${href} gives ${answer.status()} or another language`);
    }
    if (locale === 'zh-Hant') {
      // A lab with a Chinese name in place of the first entry, as the server writes it: the page must show the Traditional one.
      const [id, names] = Object.entries(chinaNames).find(([, n]) => n['zh-Hans'].name !== n['zh-Hant'].name);
      await page.route('**/zh/stacks/**', async (r) => { const response = await r.fetch(); await r.fulfill({ response, body: (await response.text()).replace(/(class="sk-map".*?<a[^>]*>)[^<]+/s, `$1${names['zh-Hans'].name}`) }); });
      await go(page, `${route}&trial`);
      const shown = await page.$eval('main .sk-map a', (a) => a.textContent);
      if (shown !== entryName(id, locale)) miss(`${locale}: the name of ${id} is "${shown}", expected "${entryName(id, locale)}"`);
    }
    return all + places.length;
  })),

  'source lines and English text': (miss) => withPage({}, async (page) => {
    await go(page, '/ja/stacks/');
    const t = words.ja.ui;
    const lines = await page.$$eval('main [data-kind]', (els) => els.map((e) => ({ text: e.textContent, href: e.querySelector('a').getAttribute('href') })));
    const labels = { preprint: t.preprint, abstract: t.abstract, maker: t.makerPage };
    const byUrl = new Map(Object.values(stacks.sources).map((s) => [s.url, s]));
    for (const line of lines) {
      const s = byUrl.get(line.href);
      const rest = line.text.replace(s.label, '');
      if (!line.text.includes(s.label)) miss(`no label: ${line.text}`);
      if (['official', 'maker', 'standard'].includes(s.kind) === rest.includes(String(s.year))) miss(`year wrong for ${s.kind}: ${line.text}`);
      if (labels[s.kind] && !/^(, \d{4})? $/.test(rest.split(labels[s.kind])[0].replace(/^.*: (?=, |$)/, ''))) miss(`kind not named, or no space before it: ${line.text}`);
    }
    // Any text of three English words in a row must sit in an element marked as English.
    const loose = await page.$$eval('main *', (els) => els.filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && /[a-z]{2,} [a-z]{2,} [a-z]{2,}/i.test(n.textContent)) && !e.closest('[lang="en"], script, style')).map((e) => e.textContent.slice(0, 60)));
    // In the panel too, down to the name of a maker.
    for (const hash of ['#films-measure', '#formulations-measure']) {
      await address(page, hash);
      loose.push(...await page.$$eval('#stacks-panel *', (els) => els.filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && /[a-z]{2,} [a-z]{2,} [a-z]{2,}/i.test(n.textContent)) && !e.closest('[lang="en"]')).map((e) => e.textContent.slice(0, 60))));
    }
    loose.forEach((x) => miss(`English text not marked: ${x}`));
    if (!(await page.innerText('main')).includes(t.englishNote)) miss('nothing says that the researched text is in English');
    return lines.length;
  }),

  async 'every option by its address'(miss) {
    const visit = (viewport, choices) => withPage({ viewport }, async (page) => {
      let links = 0;
      for (const { state, hash } of choices) {
        await page.goto('about:blank');
        await go(page, `/stacks/${hash}`);
        const v = await look(page);
        links += v.links;
        if (!v.open || v.title !== titleOf(state, words.en)) miss(`${hash}: heading "${v.title}"`);
        if (!v.links && !v.text.includes(words.en.ui.noPublished)) miss(`${hash}: no link in the panel`);
        if (v.pressed.join() !== (state.option ?? '')) miss(`${hash}: marked option ${v.pressed}`);
        if (!v.folded || !v.stageInView || !v.panelInView) miss(`${hash} at ${viewport.width}: folded ${v.folded}, stage in view ${v.stageInView}, panel in view ${v.panelInView}`);
      }
      page.errors.forEach(miss);
      return links;
    });
    const seen = await Promise.all([
      // Every fourth is loaded anew; that each one opens is seen in the check of the panel.
      visit(DESKTOP, CHOICES.filter((c, i) => i % 8 === 0)), visit(DESKTOP, CHOICES.filter((c, i) => i % 8 === 4)),
      visit(PHONE, CHOICES.filter((c, i) => i % 8 === 2)),
    ]);
    return seen.reduce((a, b) => a + b);
  },

  'unknown addresses': (miss) => withPage({}, async (page) => {
    const hashes = ['#films-measure-xyz', '#nothing', '#between-', '#%E0%A4%A', '#stacks-list', '#simulation-before', '#metals', '#toString-computation'];
    let names = 0;
    for (const hash of hashes) {
      await page.goto('about:blank');
      await go(page, `/stacks/${hash}`);
      const v = await look(page);
      names += v.labels;
      if (v.open || v.labels !== PARTS.length) miss(`${hash}: panel open ${v.open}, ${v.labels} names in the drawing`);
    }
    page.errors.forEach(miss);
    return names;
  }),

  'address changed in the page': (miss) => withPage({}, async (page) => {
    await go(page, '/stacks/');
    const steps = ['#films-measure-apart', '#between-raw-data', '#solids-computation', '#nothing', '#films-decide'];
    let links = 0;
    for (const hash of steps) {
      await address(page, hash);
      const v = await look(page), wanted = hash !== '#nothing';
      if (wanted) links += v.links;
      if (v.open !== wanted) miss(`${hash}: panel open ${v.open}`);
      if (wanted && (!v.folded || !v.stageInView)) miss(`${hash}: folded ${v.folded}, stage in view ${v.stageInView}`);
    }
    page.errors.forEach(miss);
    return links;
  }),

  'back button': (miss) => withPage({}, async (page) => {
    await load(page, '/list/');
    await go(page, '/stacks/');
    await page.click('#stacks-labels [data-part="measure"]');
    await page.click('#stacks-panel [data-option="inline"]');
    await page.click('#stacks-panel [data-option="during"]');
    const at = async (steps) => {
      for (let i = 0; i < Math.abs(steps); i++) await (steps < 0 ? page.goBack() : page.goForward());
      await settle(page);
      return look(page);
    };
    let links = 0;
    const expect = (v, hash, what) => {
      links += hash ? v.links : 0;
      const title = hash ? words.en.options[hash.slice(1)] : '';
      if (v.hash !== hash || v.open !== !!hash || (hash && v.title !== title) || !v.folded) miss(`${what}: ${v.hash || 'no address'}, "${v.title}", folded ${v.folded}`);
    };
    expect(await at(-2), '#films-measure-apart', 'two back');
    expect(await at(1), '#films-measure-inline', 'one forward');
    expect(await at(-2), '', 'three back');
    await page.goBack();
    if (!page.url().endsWith('/list/')) miss(`four back: still at ${page.url()}`);
    // Back to another section while the panel stays open: the option that had the focus is gone.
    await go(page, '/stacks/');
    await page.click('#stacks-labels [data-part="measure"]');
    await page.click('#stacks-labels [data-part="move"]');
    await page.focus('#stacks-panel [data-option="mobile"]');
    const v = await at(-1);
    expect(v, '#films-measure-apart', 'back to another part');
    if (!v.inPanel) miss('back to another part: the focus is not in the panel');
    return links;
  }),

  'from a platform to its computation': (miss) => withPage({}, async (page) => {
    let found = 0;
    for (const { tool, hash } of CARDS.filter((c) => c.tool.computation)) {
      await go(page, `/stacks/${hash}`);
      await page.click(`#stacks-panel a[href="#${tool.computation}-computation"]`);
      await settle(page);
      const v = await look(page);
      found += v.links;
      if (v.view !== 'computation' || v.domain !== tool.computation || !v.folded || !v.stageInView) miss(`${tool.name}: ${v.view} for ${v.domain}, folded ${v.folded}`);
      await page.goBack(); await settle(page);
      if ((await look(page)).hash !== hash) miss(`${tool.name}: back does not return`);
    }
    return found;
  }),

  // The panel of each part: one question, then the options with an explainer, one open at a time, on the option of the address.
  // The key paper stands there; the others, the equipment and the rest of the tools fold. Nothing that the part names is lost.
  async 'panel: options, papers and tools of each part'(miss) {
    const loops = loopPapers(stacks), yearOf = (e) => stacks.sources[e.source].year;
    // English on a desktop shows every sample form; the phone and the other languages take turns.
    const runs = [[DESKTOP, 'en', () => true], [PHONE, 'en', (i) => i % 3 === 0], [DESKTOP, 'zh', (i) => i % 3 === 1], [DESKTOP, 'ja', (i) => i % 3 === 2]]
      .flatMap(([viewport, locale, take]) => FILLED.filter((d, i) => take(i)).map((d) => [viewport, locale, d]));
    const counts = await Promise.all(runs.map(([viewport, locale, d]) => withPage({ viewport, reducedMotion: 'reduce' }, async (page) => {
      await go(page, ROUTES[locale]);
      const t = words[locale];
      let found = 0;
      for (const p of stacks.lab[d]) {
        const at = `${locale} ${d} ${p.id} at ${viewport.width}`;
        await address(page, `#${d}-${p.id}`);
        const read = () => page.evaluate(() => {
          const panel = document.querySelector('#stacks-panel'), seen = (e) => e.checkVisibility({ visibilityProperty: true }), texts = (root, sel) => [...root.querySelectorAll(sel)].filter(seen).map((e) => e.textContent);
          return {
            lead: panel.querySelector('.sk-lead').textContent.trim(), names: texts(panel, '[data-option] b'), shorts: texts(panel, '[data-option] > span'), open: [...panel.querySelectorAll('[data-option][aria-expanded="true"]')].map((e) => e.dataset.option),
            papers: [...panel.querySelectorAll('.sk-paper')].filter(seen).map((e) => ({ text: e.querySelector('p').textContent, href: e.querySelector('.sk-source a').getAttribute('href'), loop: !!e.querySelector('.sk-loop') })),
            folds: texts(panel, '[data-fold]'), rows: [...panel.querySelectorAll('.sk-rows li')].filter(seen).map((e) => [e.querySelector('a').hash.slice(6), e.querySelector('span').textContent]), tied: [...panel.querySelectorAll('[aria-expanded]')].every((e) => document.getElementById(e.getAttribute('aria-controls')) === e.nextElementSibling),
          };
        });
        const first = await read(), marked = p.options.find((o) => o.shown) ?? p.options[0];
        if (first.lead !== (t.questions?.[`${d}-${p.id}`] ?? p.question ?? p.text)) miss(`${at}: asks "${first.lead}"`);
        if (first.names.join() !== p.options.map((o) => t.options[`${d}-${p.id}-${o.id}`]).join() || first.shorts.join('|') !== p.options.map((o) => t.shorts?.[`${d}-${p.id}-${o.id}`] ?? o.short ?? o.text).join('|')) miss(`${at}: the options are ${first.names}: ${first.shorts}`);
        if (first.open.join() !== marked.id || !first.tied) miss(`${at}: opens on ${first.open}, expected ${marked.id}; every button names what it opens: ${first.tied}`);
        const reached = new Set();
        for (const o of p.options) {
          if (o.id !== marked.id || p.options.length > 1) { await address(page, `#${d}-${p.id}-${o.id}`); }
          const v = await read(), order = inReadingOrder(o.examples.map((e) => ({ e, year: yearOf(e), loop: inLoop(e, loops) }))).map((x) => x.e);
          const wanted = (list) => list.map((e) => ({ text: e.short ?? e.text, href: stacks.sources[e.source].url, loop: inLoop(e, loops) }));
          const cited = namedInPapers(stacks, p.id, o), equipment = [...cited.inside, ...cited.unstated, ...cited.apart], tools = [...cited.named, ...equipment];
          const folds = [...(order.length > 1 ? [order.length === 2 ? t.ui.morePaper : t.ui.morePapers.replace('{n}', order.length - 1)] : []), ...(saysMore(o.text, o.short) || order.some((e) => saysMore(e.text, e.short)) ? [t.ui.details] : []), ...(tools.length ? [cited.named.length ? t.ui.toolsNamed : t.ui.equipmentHere] : [])];
          if (v.open.join() !== o.id) miss(`${at}, ${o.id}: ${v.open} open`);
          if (JSON.stringify(v.papers) !== JSON.stringify(wanted(order.slice(0, 1)))) miss(`${at}, ${o.id}: the key paper is ${JSON.stringify(v.papers)}`);
          if (v.folds.filter((x) => x !== t.ui.moreTools).join() !== folds.join() || v.rows.length) miss(`${at}, ${o.id}: folded are ${v.folds}, expected ${folds}; ${v.rows.length} rows open`);
          if (order.length > 1) await unfold(page, folds[0], '.sk-opt.is-open');
          if (tools.length) await unfold(page, folds.at(-1), '.sk-opt.is-open');
          const w = await read();
          if (JSON.stringify(w.papers) !== JSON.stringify(wanted(order))) miss(`${at}, ${o.id}: the papers are ${w.papers.map((x) => x.href)}`);
          if (w.rows.map(([id]) => id).join() !== tools.join() || w.rows.some(([, by]) => !by)) miss(`${at}, ${o.id}: the tools are ${w.rows}, expected ${tools}`);
          tools.forEach((x) => reached.add(x));
          found += w.papers.length + w.rows.length;
        }
        // The last row: everything else, the equipment by what it does.
        const all = [...toolsFor(stacks, p.id, d), ...equipmentFor(stacks, p.id, d).flatMap((k) => RAN.flatMap((r) => k[r]))].map((x) => x.id), left = all.filter((x) => !reached.has(x)), has = (await foldsOf(page)).includes(t.ui.moreTools);
        if (has !== left.length > 0) miss(`${at}: "${t.ui.moreTools}" shown ${has} for ${left.length} more`);
        if (!has) continue;
        await address(page, `#${d}-${p.id}`); await address(page, `#${d}-${p.id}-${p.options.at(-1).id}`);
        await unfold(page, t.ui.moreTools, '.sk-last');
        for (const kit of equipmentFor(stacks, p.id, d).filter((k) => RAN.some((r) => k[r].some((x) => left.includes(x.id))))) await unfold(page, t.kits[kit.kit], '.sk-last');
        const rest = await page.$$eval('#stacks-panel .sk-last .sk-rows a', (as) => as.filter((a) => a.checkVisibility({ visibilityProperty: true })).map((a) => a.hash.slice(6)));
        if (rest.toSorted().join() !== left.toSorted().join()) miss(`${at}: at the end stand ${rest}, expected ${left}`);
        found += rest.length;
      }
      // Clicking the open option folds it, and the room and the address stay; a second click opens it again.
      await address(page, '#films-measure-apart');
      const head = page.locator('#stacks-panel [data-option="apart"]');
      for (const wanted of ['false', 'true']) { await head.click(); if (await head.getAttribute('aria-expanded') !== wanted || await page.evaluate(() => location.hash) !== '#films-measure-apart') miss(`${locale}: a click on the open option: ${await head.getAttribute('aria-expanded')}`); }
      page.errors.forEach(miss);
      return found;
    })));
    if (!counts.every(Boolean)) miss('nothing found on one of the screens');
    return counts.reduce((a, b) => a + b);
  },

  // A second site lists what makers say of their own products (stacks-gaps.mjs): closed at first, its row says how many there
  // are, and after the rest of the part. Opened, each has its page and its entry on the map, or by name only the entry.
  async 'panel: what makers say of themselves'(miss) {
    const [[part, list]] = Object.entries(makers.makers.parts), label = makers.words.makers.replace('{n}', list.length);
    const counts = await Promise.all(['en', 'zh'].flatMap((locale) => [DESKTOP, PHONE].map((viewport) => withPage({ viewport, reducedMotion: 'reduce', hasTouch: viewport === PHONE, isMobile: viewport === PHONE }, async (page) => {
      const t = words[locale].ui, entry = (id) => `${locale === 'en' ? '' : `/${locale}`}/entry/${id}/`, at = `${locale} at ${viewport.width}`;
      await page.route((url) => url.pathname.endsWith('/stacks/'), async (route) => { const response = await route.fetch(); await route.fulfill({ response, body: makersPage(await response.text(), { ...t, lang: locale }, entry) }); });
      await go(page, ROUTES[locale]);
      let found = 0;
      for (const d of FILLED) {
        await address(page, `#${d}-${part}`);
        const row = page.locator('#stacks-panel .sk-last > [data-fold]').filter({ hasText: label });
        if (await row.count() !== 1) { miss(`${at}, ${d}: ${await row.count()} rows with "${label}"`); continue; }
        if (await row.textContent() !== label || await row.getAttribute('aria-expanded') !== 'false') miss(`${at}, ${d}: the row says "${await row.textContent()}", open: ${await row.getAttribute('aria-expanded')}`);
        if ((await foldsOf(page)).at(-1) !== label) miss(`${at}, ${d}: it does not stand last`);
        await row.click();
        const seen = await row.evaluate((b) => { const box = b.nextElementSibling, view = (e) => e.checkVisibility({ visibilityProperty: true }); return {
          tied: box.id === b.getAttribute('aria-controls'), day: box.querySelector('.sk-checked time')?.dateTime,
          rows: [...box.querySelectorAll('li')].filter(view).map((li) => ({ text: li.querySelector('p').textContent, links: [...li.querySelectorAll('a')].filter(view).map((a) => [a.getAttribute('href'), a.textContent]) })),
        }; });
        const wanted = list.map((m) => ({ text: m.name + (m.text ? (locale === 'zh' ? '' : ' ') + m.text : ''), links: [...(m.url ? [[m.url, new URL(m.url).hostname.replace('www.', '')]] : []), [entry(m.entry), t.onMap.replace('{name}', m.name)]] }));
        if (JSON.stringify(seen.rows) !== JSON.stringify(wanted)) miss(`${at}, ${d}: it holds ${JSON.stringify(seen.rows)}`);
        if (!seen.tied || seen.day !== makers.makers.checked) miss(`${at}, ${d}: checked on ${seen.day}, the button names what it opens: ${seen.tied}`);
        await row.click();
        if (await row.getAttribute('aria-expanded') !== 'false') miss(`${at}, ${d}: a second click does not fold it`);
        found += seen.rows.length;
      }
      // Not where no maker says anything.
      await address(page, `#${FILLED[0]}-${PARTS.find((p) => p !== part)}`);
      if ((await foldsOf(page)).includes(label)) miss(`${at}: the row stands in another part too`);
      page.errors.forEach((e) => miss(`${at}: ${e}`));
      return found;
    }))));
    if (!counts.every(Boolean)) miss('nothing found on one of the screens');
    return counts.reduce((a, b) => a + b);
  },

  // The room keeps its size and goes on under the panel; names, filters and switches keep to what is free. The focus does not
  // wait for the motion, and what was started twice ends as if nothing had happened between.
  // A tool opened from the panel gives back what was there, folded or not.
  'panel: as it was, after a tool': (miss) => withPage({}, async (page) => {
    await go(page, '/stacks/#films-measure-apart');
    const state = () => page.evaluate(() => [...document.querySelectorAll('#stacks-panel [aria-expanded]')].map((b) => `${b.textContent.trim().slice(0, 25)} ${b.getAttribute('aria-expanded')}`).join('; '));
    await page.click('#stacks-panel [data-option="apart"]'); // folds it
    await page.evaluate(() => document.querySelectorAll('#stacks-panel .sk-last [data-fold]').forEach((b) => b.click())); await page.waitForTimeout(500);
    const before = await state();
    if (!before.includes('true') || await page.locator('#stacks-panel .sk-opt.is-open').count()) miss(`not as meant: ${before}`);
    await page.locator('#stacks-panel .sk-last .sk-rows a').first().click(); await page.waitForTimeout(400);
    if (!(await page.evaluate(() => location.hash)).startsWith('#tool-')) miss('no tool opened');
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    if (await state() !== before) miss(`before ${before}, after ${await state()}`);
    // The folded option still opens with one click.
    await page.click('#stacks-panel [data-option="apart"]');
    if (await page.locator('#stacks-panel [data-option="apart"]').getAttribute('aria-expanded') !== 'true') miss('it does not open again');
    return 3;
  }),

  'panel: over the room, and out of its way': async (miss) => {
    const counts = await Promise.all([DESKTOP, { width: 1024, height: 768 }].flatMap((viewport) => ['dark', 'light'].map((theme) => withPage({ room: true, viewport, theme }, async (page) => {
      await goRoom(page, '/stacks/');
      const size = () => page.evaluate(() => { const c = document.querySelector('#stacks-canvas'), f = document.querySelector('.sk-frame'), s = document.querySelector('#stacks-stage'); return [c.clientWidth, c.width, f.clientWidth === s.clientWidth].join(); });
      const before = await size();
      // Something is done in the page and looked at there after a while, so that a busy computer does not come between.
      const now = (what, sel, ms) => page.evaluate(async ([what, sel, ms]) => {
        if (what === 'press') document.querySelector(sel).click();
        if (what === 'escape') document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        if (ms) await new Promise((done) => setTimeout(done, ms));

        const panel = document.querySelector('#stacks-panel'), box = panel.getBoundingClientRect(), css = getComputedStyle(panel);
        const free = [...document.querySelectorAll('#stacks-labels button, #stacks-layers button, .sk-step, .sk-menu, .sk-switches button')].filter((e) => e.checkVisibility()).filter((e) => e.getBoundingClientRect().right > box.left).map((e) => e.textContent.trim());
        return { hidden: panel.hidden, focus: panel.contains(document.activeElement), under: free, ghosts: document.querySelectorAll('.sk-ghost').length, moving: panel.getAnimations().length, glass: css.backdropFilter, opacity: css.opacity, width: box.width };
      }, [what, sel, ms]);
      let n = 0;
      for (const [open, hash] of [['#stacks-labels [data-part="measure"]', '#films-measure'], ['button[data-view="computation"]', COMPUTATION[0]]]) {
        const at = `${viewport.width} ${theme} ${hash}`, soon = await now('press', open);
        if (soon.hidden || !soon.focus || !soon.moving) miss(`${at}: right after the click hidden ${soon.hidden}, focus in it ${soon.focus}, moving ${soon.moving}`);
        await page.waitForTimeout(GLIDE);
        const rest = await now();
        if (await size() !== before) miss(`${at}: the picture went from ${before} to ${await size()}`);
        if (rest.under.length) miss(`${at}: under the panel: ${rest.under}`);
        if (!rest.glass.startsWith('blur(16px)') || rest.ghosts || rest.opacity !== '1' || rest.width !== 400) miss(`${at}: ${JSON.stringify(rest)}`);
        // Closed and opened again before it is gone, and the other way round.
        const going = await now('escape', '', 60);
        if (!going.hidden || going.focus || going.ghosts !== 1) miss(`${at}: 60 ms after closing ${JSON.stringify(going)}`);
        await page.evaluate((sel) => document.querySelector(sel).click(), open); await page.waitForTimeout(60); await page.keyboard.press('Escape'); await page.waitForTimeout(60);
        await page.evaluate((sel) => document.querySelector(sel).click(), open); await page.waitForTimeout(900);
        const again = await now();
        if (again.hidden || !again.focus || again.ghosts || again.moving || again.opacity !== '1') miss(`${at}, opened again: ${JSON.stringify(again)}`);
        await page.keyboard.press('Escape'); await page.waitForTimeout(500);
        const gone = await now();
        if (!gone.hidden || gone.ghosts) miss(`${at}, closed: ${JSON.stringify(gone)}`);
        n += 5;
      }
      page.errors.forEach(miss);
      return n;
    }))));
    return counts.reduce((a, b) => a + b);
  },

  'panel: another part or option fades over': (miss) => withPage({ room: true }, async (page) => {
    await goRoom(page, '/stacks/#films-measure');
    await page.waitForTimeout(700);
    const box = () => page.evaluate(() => { const b = document.querySelector('#stacks-panel').getBoundingClientRect(), s = document.querySelector('#stacks-stage').getBoundingClientRect(); return [b.x - s.x, b.y - s.y, b.width, b.height].map(Math.round).join(); }), still = await box();
    const head = (option) => page.evaluate((o) => document.querySelector(`#stacks-panel [data-option="${o}"]`).getBoundingClientRect().top, option);
    let n = 0;
    // An option above folds while the one below it opens: the one under the pointer stays where it is, as far as the text reaches.
    await page.evaluate(() => { document.querySelectorAll('#stacks-panel .sk-opt.is-open [data-fold]').forEach((b) => b.click()); document.querySelector('#stacks-panel .sk-last [data-fold]').click(); });
    await page.click('#stacks-panel [data-option="during"]'); await page.waitForTimeout(600);
    await unfold(page, 'more papers', '.sk-opt.is-open'); await unfold(page, 'Equipment', '.sk-opt.is-open'); await page.waitForTimeout(500);
    // At the top of the panel, where the text left is long enough to hold it. Followed inside the page, picture by picture.
    const path = await page.evaluate(() => new Promise((done) => {
      const button = document.querySelector('#stacks-panel [data-option="inline"]'), top = () => button.getBoundingClientRect().top, path = [];
      document.querySelector('#stacks-panel .sk-scroll').style.overflowAnchor = 'none'; // not every browser holds the text by itself
      button.scrollIntoView({ block: 'start' });
      path.push(top());
      button.click();
      const end = performance.now() + 600;
      requestAnimationFrame(function step() { path.push(top()); if (performance.now() < end) requestAnimationFrame(step); else done(path); });
    }));
    const jump = Math.max(...path.map((y) => Math.abs(y - path[0])));
    if (jump > 24) miss(`the option under the pointer jumps ${jump.toFixed(0)} px`);
    if (await page.locator('#stacks-panel .sk-opt.is-open').count() !== 1) miss('more than one option is open');
    for (const part of ['make', 'record']) {
      await page.click(`#stacks-labels [data-part="${part}"]`);
      const during = await page.evaluate(() => ({ ghosts: document.querySelectorAll('.sk-ghost:not(.glass)[inert]').length, slides: document.querySelector('#stacks-panel').getAnimations().length }));
      if (during.ghosts !== 1 || during.slides || await box() !== still) miss(`to ${part}: ${JSON.stringify(during)}, the panel at ${await box()}, before ${still}`);
      await page.waitForTimeout(400);
      if (await page.locator('.sk-ghost').count()) miss(`to ${part}: a copy of the old text stays`);
      n++;
    }
    page.errors.forEach(miss);
    return n + path.length;
  }),

  'panel: at once with reduced motion': (miss) => withPage({ room: true, reducedMotion: 'reduce' }, async (page) => {
    await goRoom(page, '/stacks/');
    let n = 0;
    for (const click of ['#stacks-labels [data-part="measure"]', '#stacks-panel [data-option="inline"]', '#stacks-panel .sk-opt.is-open [data-fold]', '#stacks-labels [data-part="make"]', '#stacks-panel [data-close]']) {
      const moving = await page.evaluate((sel) => { document.querySelector(sel).click(); return [...document.querySelector('#stacks-stage').getAnimations({ subtree: true })].length + document.querySelectorAll('.sk-ghost').length; }, click);
      if (moving) miss(`${click}: ${moving} things move`);
      n++;
    }
    return n;
  }),

  'panel: glass only over the room': async (miss) => {
    const seen = await Promise.all([{ room: true }, { room: false }, { room: true, viewport: PHONE }].map((options) => withPage(options, async (page) => {
      const what = JSON.stringify(options);
      if (options.room) await goRoom(page, '/stacks/#films-measure'); else await go(page, '/stacks/#films-measure');
      await page.waitForTimeout(700);
      const read = () => page.evaluate(() => { const css = getComputedStyle(document.querySelector('#stacks-panel')), e = document.body.appendChild(document.createElement('i')), solid = (token) => { e.style.background = `var(${token})`; return getComputedStyle(e).backgroundColor; }; return { blur: css.backdropFilter, ground: css.backgroundColor, bg: solid('--bg'), overlay: solid('--surface-overlay') }; });
      const v = await read(), wanted = options.room && !options.viewport;
      if ((v.blur !== 'none') !== wanted || (!wanted && v.ground !== v.bg)) miss(`${what}: ${JSON.stringify(v)}`);
      if (!await lessTransparency(page)) return 1;
      const w = await read();
      if (w.blur !== 'none' || ![w.bg, w.overlay].includes(w.ground)) miss(`${what}, without transparency: ${JSON.stringify(w)}`);
      return 2;
    })));
    return seen.reduce((a, b) => a + b);
  },

  // Every text of the panel against what lies behind it, over the brightest and the darkest room, at several moments of a round.
  async 'panel: contrast on the glass'(miss) {
    const worst = {};
    const seen = await Promise.all(['dark', 'light'].flatMap((theme) => [['#films-measure-apart', ''], ['#films-make-solution', ''], ['#films-decide', ''], ['#films-run', ''], ['#films-move-none', ''], [COMPUTATION[0], '[data-enter="engines"]'], ['#tool-smartlab', '']].map(([hash, enter]) => withPage({ room: true, theme }, async (page) => {
      await ownClock(page);
      await goRoom(page, `/stacks/${hash}`);
      if (enter) await page.evaluate((sel) => document.querySelector(sel).click(), enter);
      await page.evaluate(() => document.querySelectorAll('#stacks-panel .sk-opt.is-open [data-fold], #stacks-panel .sk-last > [data-fold]').forEach((b) => b.click()));
      let n = 0;
      for (let moment = 0; moment < 5; moment++) {
        await run(page, 3.1);
        await page.waitForTimeout(moment ? 100 : 700);
        await page.addStyleTag({ content: '.qa-bare #stacks-panel * { color: transparent !important; text-decoration-color: transparent !important; } .qa-bare #stacks-panel :is(svg, .sk-turn, .sk-dot) { visibility: hidden !important; }' });
        const spots = await page.evaluate((last) => {
          const pen = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true }), rgb = (c) => { pen.fillStyle = c; pen.fillRect(0, 0, 1, 1); return [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3); };
          const body = document.querySelector('#stacks-panel .sk-scroll'), frame = body.getBoundingClientRect();
          body.scrollTop = last ? body.scrollHeight : 0;
          const all = [...document.querySelectorAll('#stacks-panel *')].filter((e) => e.checkVisibility({ visibilityProperty: true }) && [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())).flatMap((e) => {
            const range = document.createRange(); range.selectNodeContents(e);
            const b = range.getBoundingClientRect(), top = body.contains(e) ? Math.max(b.top, frame.top) : b.top, bottom = Math.min(b.bottom, frame.bottom);
            return bottom - top > 4 ? [{ what: e.textContent.trim().slice(0, 30), box: [b.x, top, b.width, bottom - top], colour: rgb(getComputedStyle(e).color) }] : [];
          });
          document.documentElement.classList.add('qa-bare');
          return all;
        }, moment % 2);
        await page.waitForTimeout(150);
        const shot = (await page.screenshot()).toString('base64');
        const found = await page.evaluate(async ([data, list]) => {
          document.documentElement.classList.remove('qa-bare');
          const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()), pen = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true });
          pen.drawImage(image, 0, 0);
          const light = ([r, g, b]) => [r, g, b].map((v) => v / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
          return list.map(({ what, box: [x, y, w, h], colour }) => {
            const bytes = pen.getImageData(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))).data, ink = light(colour);
            let ratio = Infinity;
            for (let i = 0; i < bytes.length; i += 4) { const ground = light(bytes.slice(i, i + 3)); ratio = Math.min(ratio, (Math.max(ink, ground) + 0.05) / (Math.min(ink, ground) + 0.05)); }
            return { what, ratio };
          });
        }, [shot, spots]);
        n += found.length;
        for (const f of found) { worst[theme] = Math.min(worst[theme] ?? Infinity, f.ratio); if (f.ratio < 4.5) miss(`${theme} ${hash}, moment ${moment}: "${f.what}" has ${f.ratio.toFixed(2)}`); }
      }
      return n;
    }))));
    console.log(`     lowest contrast in the panel: dark ${worst.dark?.toFixed(2)}, light ${worst.light?.toFixed(2)}`);
    return seen.every(Boolean) && seen.reduce((a, b) => a + b);
  },

  // The card says what the data says, in every language, whatever the use.
  'the card of each tool': (miss) => perLocale(miss, (locale, route) => withPage({}, async (page) => {
    await go(page, route);
    const t = words[locale], kinds = { standard: t.ui.kindStandard, format: t.ui.kindFormat, software: t.ui.kindSoftware, platform: t.ui.kindPlatform, equipment: t.ui.kindEquipment };
    const ran = { inside: t.ui.placeInside, apart: t.ui.placeApart, unstated: t.ui.placeUnstated };
    let found = 0, makers = 0;
    const said = new Set();
    // English shows every card, the other languages one of each shape.
    for (const { tool, hash } of locale === 'en' ? CARDS : SHAPES) {
      await address(page, hash);
      const v = await look(page), under = fromHash(hash, cat);
      const c = await page.evaluate(() => {
        const panel = document.querySelector('#stacks-panel'), shown = (sel, root = panel) => [...root.querySelectorAll(sel)].filter((e) => e.checkVisibility());
        return {
          lead: panel.querySelector('.sk-lead').textContent, tags: shown('.sk-tool-links .sk-tag').map((e) => e.textContent).join(),
          maker: shown('.sk-maker').map((e) => e.textContent.replace(/\s+/g, ' ').trim()).join('|'), advice: shown('[data-not-advice]').map((e) => e.textContent).join('|'),
          named: shown('.sk-tool-links > a').map((e) => e.textContent).join(),
          links: shown('.sk-tool-links a').map((e) => e.getAttribute('href')).join(), none: shown('.sk-use-none, .sk-use-unlisted').map((e) => `${e.classList.contains('sk-use-none') ? 'found none' : 'not listed'}: ${e.textContent}`).join(),
          text: panel.innerText,
          also: shown('.sk-also').map((e) => `${e.textContent} ${[...e.parentElement.children].indexOf(e)}`).join(), claim: shown('.sk-claim').map((e) => [e.querySelector('h4').textContent, e.querySelector('p').textContent, e.querySelector('.sk-source a').getAttribute('href')].join('|')).join(),
          uses: shown('.sk-uses > li:not(.sk-also)').map((li) => ({ tags: shown('.sk-tag', li).map((e) => e.textContent).join(), text: li.querySelector('p').textContent, href: li.querySelector('.sk-source a').getAttribute('href') })),
          date: shown('time').map((e) => e.dateTime).join(), close: panel.querySelector('[data-close]').ariaLabel,
          rest: shown('.sk-opts *, .sk-tabs button, .sk-last *').length,
        };
      });
      const at = `${locale} ${hash}`;
      found += 1 + c.uses.length;
      if (!v.open || v.head !== tool.name || c.lead !== tool.what || c.tags !== kinds[tool.kind] || c.date !== tool.checked) miss(`${at}: "${v.head}", "${c.lead}", ${c.tags}, ${c.date}`);
      if (c.links !== [...[...(tool.general ? [tool.official ?? [], tool.general.url] : [tool.official ?? tool.maker.url ?? []]), tool.page?.url ?? []].flat(), ...(tool.computation ? [`#${tool.computation}-computation`] : [])].join()) miss(`${at}: links ${c.links}`);
      const pages = { product: t.ui.pageProduct, manual: t.ui.pageManual, brochure: t.ui.pageBrochure };
      const names = [...(tool.official ? [t.ui.officialPage] : []), ...(tool.general ? [t.ui.generalPurpose] : []), ...(tool.page ? [pages[tool.page.kind]] : []), ...(tool.computation ? [t.ui.seeComputation] : [])].join();
      if (c.named !== names) miss(`${at}: the links are called ${c.named}, expected ${names}`);
      const { maker } = tool, from = !maker ? '' : maker === 'authors' ? t.ui.builtByAuthors : maker === 'custom' ? t.ui.customBuilt : `${t.ui.maker} ${maker.name}`;
      if (c.maker !== from || c.advice !== (maker ? t.ui.notAdvice : '')) miss(`${at}: maker "${c.maker}", expected "${from}"; "${c.advice}"`);
      makers += maker ? 1 : 0;
      if (c.uses.length !== tool.uses.length) miss(`${at}: ${c.uses.length} uses, expected ${tool.uses.length}`);
      // The uses for the chosen sample form come first.
      const own = under.view === 'lab' ? tool.uses.filter((u) => u.domain === under.domain) : [], others = tool.uses.filter((u) => !own.includes(u)), order = [...own, ...others];
      const also = own.length && others.length ? `${t.ui.alsoUsed} ${own.length}` : '', claim = tool.claim ? [t.ui.makerSays, tool.claim.text, stacks.sources[tool.claim.source].url].join('|') : '';
      if (c.also !== also || c.claim !== claim) miss(`${at}: "${c.also}", expected "${also}"; "${c.claim}", expected "${claim}"`);
      c.uses.forEach((u, i) => {
        const e = order[i], by = e.by && (stacks.sources[e.source].kind === 'preprint' ? t.ui.claimMakersPreprint : t.ui.claimMakersPaper), tags = [t.domains[e.domain] ?? e.domain, ...(e.place ? [ran[e.place]] : []), ...(e.loop ? [t.ui.closedLoop] : []), ...(by ? [by] : [])].join();
        if (u.tags !== tags || u.text !== e.text || u.href !== stacks.sources[e.source].url) miss(`${at}: use ${i + 1} is ${u.tags}, "${u.text}", ${u.href}`);
      });
      // "We found no use" needs a recorded search that covers the chosen form. Without one the card only says what it lists.
      const labs = tool.searched?.find((r) => r.scope === 'sdl'), form = tool.searched?.find((r) => r.scope === under.domain);
      const lacks = under.view === 'lab' && !tool.uses.some((u) => u.domain === under.domain);
      const [open, end] = ['zh', 'zh-Hant', 'ja'].includes(locale) ? ['\uff08', '\uff09'] : [' (', ')'], years = (r) => `${open}${r.from}\u2013${r.to}${end}`;
      const none = labs ? `found none: ${labs.of === 'loop' ? t.ui.noUseLoop : t.ui.noUseLabs}${years(labs)}`
        : lacks && form ? `found none: ${t.noUseIn[under.domain]}${years(form)}`
        : lacks && !tool.uses.some((u) => u.domain === 'several sample forms') ? `not listed: ${t.notListedIn[under.domain]}` : '';
      if (c.none !== none) miss(`${at}: says "${c.none}", expected "${none}"`);
      if (locale === 'en' && /found no|no published use|not found/i.test(c.text) !== Boolean(labs || (lacks && form))) miss(`${at}: "found no" and the recorded searches do not agree`);
      said.add(none.split(':')[0]);
      if (labs?.of === 'loop') said.add('no closed loop');
      if (c.close !== t.ui.back || c.rest) miss(`${at}: the button says ${c.close}, ${c.rest} things of a part are left`);
      if (v.view !== under.view) miss(`${at}: the view is ${v.view}`);
    }
    if (!makers) miss(`${locale}: no card of equipment`);
    for (const kind of ['found none', 'not listed', 'no closed loop']) if (!said.has(kind)) miss(`${locale}: no card with "${kind}"`);
    page.errors.forEach(miss);
    return found;
  })),

  'a card is a step over its part': (miss) => withPage({}, async (page) => {
    let n = 0;
    const at = async (what, hash, head) => {
      await settle(page);
      const v = await look(page);
      n += v.links;
      if (v.hash !== hash || v.head !== head || !v.folded || !v.stageInView) miss(`${what}: ${v.hash || 'no address'}, "${v.head}", folded ${v.folded}, stage in view ${v.stageInView}`);
      return v;
    };
    const part = '#films-connect-workarounds', card = '#tool-sila-2', { connect } = words.en.parts;
    const on = (id) => page.evaluate((href) => { const e = document.activeElement; return e.closest('#stacks-panel') && e.getAttribute('href') === href && e.checkVisibility({ visibilityProperty: true }); }, `#tool-${id}`);
    await go(page, `/stacks/${part}`);
    await (await reach(page, 'sila-2')).click();
    if (!(await at('opened', card, 'SiLA 2')).inPanel) miss('opened: the focus is not in the panel');
    await page.goBack(); await at('back', part, connect);
    await page.goForward(); await at('forward', card, 'SiLA 2');
    await page.reload(); await page.waitForSelector('#stacks-stage[data-ready]'); await at('after a reload', card, 'SiLA 2');
    for (const [what, close] of [['Escape', () => page.keyboard.press('Escape')], ['the back button of the card', () => page.click('#stacks-panel [data-close]')]]) {
      await close(); await at(what, part, connect);
      if (!await on('sila-2')) miss(`${what}: the focus is not on the name`);
      await page.keyboard.press('Enter'); await at(`${what}, opened again`, card, 'SiLA 2');
    }
    // An address of its own: it opens over the first part that names the tool.
    await page.goto('about:blank'); await go(page, `/stacks/${card}`); await at('by its address', card, 'SiLA 2');
    await page.keyboard.press('Escape'); await at('closed', '#films-connect-maker-interface', connect);
    // From the equipment of an option and from the last row: closing, and the back button of the browser, return to the name,
    // with everything unfolded as it was. A part opened anew starts folded.
    const cited = namedInPapers(stacks, 'measure', stacks.lab.films.find((p) => p.id === 'measure').options.find((o) => o.shown)), ofOption = stacks.tools.find((x) => x.id === cited.inside[0]);
    const shown = new Set(stacks.lab.films.find((p) => p.id === 'measure').options.flatMap((o) => Object.values(namedInPapers(stacks, 'measure', o)).flat())), rest = equipmentFor(stacks, 'measure', 'films').flatMap((k) => RAN.flatMap((r) => k[r])).find((x) => !shown.has(x.id));
    const open = () => page.evaluate(() => [...document.querySelectorAll('#stacks-panel [data-fold][aria-expanded="true"]')].map((e) => e.textContent).join());
    for (const x of [ofOption, rest]) for (const [what, back] of [['Escape', () => page.keyboard.press('Escape')], ['the browser', () => page.goBack()]]) {
      await address(page, '#nothing'); await address(page, '#films-measure');
      if (await open()) miss(`${x.name}: unfolded before anyone asked: ${await open()}`);
      await unfold(page, 'more papers', '.sk-opt.is-open');
      const name = await reach(page, x.id), before = await open();
      await name.click(); await at(`${x.name}, opened`, `#tool-${x.id}`, x.name);
      await back(); await settle(page);
      if (!await on(x.id) || await open() !== before) miss(`${x.name}, back with ${what}: focus on it ${await on(x.id)}, unfolded ${await open()}, before ${before}`);
      await page.click('#stacks-labels [data-part="make"]'); await page.click('#stacks-labels [data-part="measure"]'); await settle(page);
      if (await open()) miss(`after ${what}: still unfolded when the part is opened anew`);
      n++;
    }
    page.errors.forEach(miss);
    return n;
  }),

  // The page below the frame: one line, two columns and one row that folds, within one and a half screens.
  'the page below the frame is short': (miss) => perLocale(miss, async (locale, route) => {
    const t = words[locale].ui;
    let n = 0;
    await withPage({}, async (page) => {
      await go(page, route);
      const folded = () => page.evaluate(() => ({
        high: document.documentElement.scrollHeight, blocks: [...document.querySelectorAll('main > *')].filter((e) => e.checkVisibility()).map((e) => e.id || e.className),
        rows: [...document.querySelectorAll('#stacks-more > details')].map((d) => { const head = d.querySelector(':scope > summary'), { top, left } = head.getBoundingClientRect(); return { name: head.textContent, open: d.open, top: Math.round(top + scrollY), left: Math.round(left) }; }),
      }));
      const v = await folded();
      n += v.blocks.length;
      if (v.high > 1.5 * DESKTOP.height) miss(`${locale}: the page is ${v.high} px high`);
      if (v.blocks.join() !== 'ph,stacks-app,sk-block sk-two,stacks-more') miss(`${locale}: on the page stand ${v.blocks}`);
      if (v.rows.map((r) => r.name).join('|') !== [t.allTools, t.howWeCheck].join('|') || v.rows.some((r) => r.open) || new Set(v.rows.map((r) => r.top)).size !== 1) miss(`${locale}: the last row is ${JSON.stringify(v.rows)}`);
      // One is open at a time. It opens under the row, which stays in its place.
      for (const [i, id] of ['stacks-tools', 'stacks-check'].entries()) {
        await page.locator(`#${id} > summary`).focus(); await page.keyboard.press('Enter'); await settle(page);
        const o = await folded();
        if (o.rows.map((r) => r.open).join() !== [0, 1].map((x) => x === i).join()) miss(`${locale}: with ${id} chosen, open are ${o.rows.map((r) => r.open)}`);
        if (o.rows.some((r, x) => r.top !== v.rows[x].top || r.left !== v.rows[x].left)) miss(`${locale}: ${id} moves the row`);
        if (o.high <= v.high) miss(`${locale}: ${id} shows nothing`);
      }
      // The file, in the same row, with its licence beside it.
      const file = page.locator('#stacks-file a').first(), at = await file.boundingBox();
      if (await file.innerText() !== t.downloadCsv || Math.abs(at.y + at.height / 2 + await page.evaluate(() => scrollY) - v.rows[0].top - 18) > 3) miss(`${locale}: the file is called "${await file.innerText()}", or stands outside the row`);
      const answer = await page.request.get(new URL(await file.getAttribute('href'), page.url()).href), csv = await answer.text();
      if (answer.status() !== 200 || csv !== toCSV(rows(stacks, words.en, read('data/sdl_data.json'), (id) => `https://sdl-map.discoverylabs.nl/entry/${id}/`))) miss(`${locale}: the file is not that of the data (${answer.status()}, ${csv.length} characters)`);
      if (await page.locator('#stacks-file a').nth(1).innerText() !== t.citeData) miss(`${locale}: the licence does not stand beside the file`);
      const check = await page.innerText('#stacks-check');
      for (const key of ['aboutScope', 'aboutChecked', 'loopNote', 'computationMeans', 'aboutComputation', 'notAdvice', 'aboutGeneral', 'readAbstract', 'aiHelped', 'tellUs']) if (!check.includes(t[key].replace('{n}', Object.values(stacks.sources).filter((x) => x.read === 'abstract').length))) miss(`${locale}: how we check does not say ${key}`);
      const tell = page.locator('#stacks-check a', { hasText: t.tellUs });
      if (await tell.count() !== 1 || await tell.getAttribute('href') !== await page.locator('.sk-foot a', { hasText: t.missing }).getAttribute('href')) miss(`${locale}: "${t.tellUs}" does not lead where "${t.missing}" goes`);
      const loop = await page.locator('#stacks-check .sk-loop-note').evaluate((e) => ({ text: e.textContent.trim(), href: e.querySelector('a').getAttribute('href') }));
      if (loop.text !== `${t.loopNote} ${t.loopAfter.replace('{source}', 'Tom et al., Chemical Reviews, 2024')}` || loop.href !== stacks.sources.tom2024.url) miss(`${locale}: closed loop is explained as ${JSON.stringify(loop)}`);
      // The name of the author stands after both of the author's paragraphs.
      const about = (await page.innerText('.sk-two')).replace(/\s+/g, ' ');
      [t.about, t.aboutOwn, t.whyStacks, t.whyStacksText, 'Yuyang Wang', t.aboutLinks, t.updated, t.missing].reduce((from, text) => {
        const at = about.indexOf(text, from);
        if (at < 0) miss(`${locale}: about this page does not say "${text}" in its place`);
        return Math.max(at, from);
      }, 0);
      if (await page.locator('.ph-desc').innerText() !== shell[locale].stacksIntro) miss(`${locale}: another line in the header`);
      // The address decides the language of the description; Traditional Chinese has no page of its own.
      if (await page.getAttribute('meta[name="description"]', 'content') !== shell[locale === 'zh-Hant' ? 'zh' : locale].stacksDesc) miss(`${locale}: another description`);
      const links = await page.$$eval('#stacks-find > p a', (as) => as.map((a) => `${a.textContent}|${a.hash}`));
      if (links.join() !== 'SiLA 2|#tool-sila-2,BoTorch|#tool-botorch,Opentrons OT-2|#tool-ot-2,NOMAD|#tool-nomad-oasis') miss(`${locale}: the examples are ${links}`);
      page.errors.forEach(miss);
    });
    // The line under the frame, for a mouse and for a finger.
    for (const [what, options, keys] of [['mouse', {}, ['clickPart', 'clickLayer', 'clickName']], ['finger', { viewport: PHONE, hasTouch: true, isMobile: true }, ['tapPart', 'tapLayer', 'tapName']]]) await withPage(options, async (page) => {
      await go(page, route);
      const gap = locale === 'en' || locale === 'ko' ? ' ' : '';
      for (const [i, [hash, says, see]] of [['', t.exampleRoom, t.seePart], [COMPUTATION[0], t.exampleRoom, t.seeLayer], [BETWEEN, '', t.seeName], ['#drug', t.exampleRoom, t.seePart], ['#living', t.exampleRoom, t.seePart]].entries()) {
        await address(page, hash);
        const line = page.locator('.sk-note:visible'), text = (await line.innerText()).trim(), wanted = `${says && says + gap}${t[keys[i] ?? keys[0]]}${see}${hash === '#drug' ? ` ${t.drugNote}` : hash === '#living' ? ` ${t.livingNote}` : ''}`;
        n++;
        if (text !== wanted) miss(`${locale} ${what} ${hash}: "${text}", expected "${wanted}"`);
        // Between labs the picture itself says that these are no real ones.
        if (hash === BETWEEN && (await page.locator('.sk-scene-note:visible').allInnerTexts()).join() !== t.exampleRooms) miss(`${locale} ${what}: the picture does not say that these are virtual labs`);
        if (await line.evaluate((e) => getComputedStyle(e).fontSize) !== '15px') miss(`${locale}: the line under the frame is not 15 px`);
      }
    });
    return n;
  }),

  // Each block below the frame opens at its address, on arrival and later; the earlier names lead to the list of tools.
  'the blocks below the frame have addresses': async (miss) => {
    const BLOCKS = { '#stacks-tools': 'stacks-tools', '#stacks-equipment': 'stacks-tools', '#stacks-list': 'stacks-tools', '#stacks-check': 'stacks-check' };
    const wrong = (page, id) => page.evaluate((id) => { const e = document.getElementById(id), r = e.querySelector('summary').getBoundingClientRect(); return !e.open || r.top < 0 || r.bottom > innerHeight; }, id);
    for (const [hash, id] of Object.entries(BLOCKS)) await withPage({}, async (page) => {
      await go(page, `/stacks/${hash}`); await settle(page);
      if (await wrong(page, id)) miss(`${hash}: is not open and in sight on arrival`);
      await go(page, '/stacks/#films-make'); await page.evaluate((h) => { location.hash = h; }, hash); await settle(page);
      if (await wrong(page, id)) miss(`${hash}: is not open and in sight later`);
      page.errors.forEach(miss);
    });
    return 8;
  },

  // The list of everything shows only where the frame cannot work. Else it is hidden from the eye and from a screen reader.
  'the list stands in where the frame cannot work': (miss) => withPage({}, async (page) => {
    await go(page, '/stacks/#tool-sila-2');
    if (await page.locator('#stacks-list').isVisible() || await page.getByRole('article').count()) miss('the list is there beside the frame');
    await page.route(/\/_astro\/.*\.js/, (r) => r.abort());
    await load(page, '/stacks/?again#tool-sila-2'); await page.waitForTimeout(300);
    const n = await page.getByRole('article').count();
    if (!await page.locator('#stacks-list').isVisible() || !n || await page.locator('#stacks-app').isVisible()) miss(`without the scripts of the page ${n} items are shown`);
    if (!await page.locator('#tool-sila-2').evaluate((e) => { const { top } = e.getBoundingClientRect(); return top >= 0 && top < innerHeight; })) miss('without the scripts the address does not lead to its item');
    return n;
  }),

  // The field comes with the script that makes it work.
  'no search field when its script fails': (miss) => withPage({}, async (page) => {
    let stopped = 0;
    // The build writes this small script into the page; the dev server sends it as a file.
    await page.route(/StacksSearch[^/]*type=script|stacks\/search\.js/, (r) => { stopped++; return r.abort(); });
    await page.route(/\/stacks\/$/, async (r) => {
      const response = await r.fetch(), body = (await response.text()).replace(/<script type="module">((?:(?!<\/script>)[\s\S])*)<\/script>/g, (all, code) => { if (!code.includes('aria-activedescendant')) return all; stopped++; return ''; });
      return r.fulfill({ response, body });
    });
    await load(page, '/stacks/'); await page.waitForTimeout(300);
    if (!stopped) miss('no script of the search was asked for');
    if (await page.locator('#stacks-search').isVisible()) miss('a field stands there that cannot work');
    if (!await page.locator('#stacks-app').isVisible()) miss('the frame is gone too');
    return stopped;
  }),

  // What the hidden list says, the panel says too, behind buttons and links that a key reaches: every text and every link, apart
  // from the exceptions named here. Under each option "Details" holds the full texts of that option, each with its source.
  'the panel gives what the list holds': (miss) => withPage({ reducedMotion: 'reduce' }, async (page) => {
    await go(page, '/stacks/');
    const t = words.en.ui, loops = loopPapers(stacks);
    // Every text that stands by itself: an element with letters of its own.
    await page.evaluate(() => { window.textsIn = (root) => [...root.querySelectorAll('*')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && /[\p{L}\p{N}]/u.test(n.data))).map((e) => ({ e, text: e.textContent.replace(/\s+/g, ' ').trim() })); });
    const inPanel = { texts: new Set(), links: new Set() };
    const take = async (what) => {
      const v = await page.evaluate(() => {
        const panel = document.querySelector('#stacks-panel');
        // A fold that no key opens, or a link that no key reaches.
        const stuck = [...panel.querySelectorAll('.sk-unfold')].filter((e) => { const b = panel.querySelector(`[aria-controls="${e.id}"]`); return !b?.matches('button') || b.tabIndex < 0; }).length + [...panel.querySelectorAll('a, button:not([role="tab"])')].filter((e) => e.tabIndex < 0).length;
        return { stuck, texts: textsIn(panel).map(({ text }) => text), links: [...panel.querySelectorAll('a')].map((a) => a.getAttribute('href')) };
      });
      if (v.stuck) miss(`${what}: ${v.stuck} things that a key does not reach`);
      v.texts.forEach((x) => inPanel.texts.add(x)); v.links.forEach((x) => inPanel.links.add(x));
    };
    let full = 0;
    for (const d of FILLED) for (const p of stacks.lab[d]) {
      const at = `#${d}-${p.id}`;
      await address(page, at); await take(at);
      const details = await page.evaluate((label) => Object.fromEntries([...document.querySelectorAll('#stacks-panel .sk-opt')].map((opt) => {
        const folds = [...opt.querySelectorAll('[data-fold]')].filter((b) => b.textContent === label);
        return [opt.querySelector('[data-option]').dataset.option, folds.map((b) => ({ open: b.getAttribute('aria-expanded'), checked: !!b.nextElementSibling.querySelector('.sk-checked time'), texts: [...b.nextElementSibling.querySelectorAll('p[lang]')].map((x) => [x.textContent, x.closest('.sk-paper')?.querySelector('.sk-source a')?.getAttribute('href') ?? null]) }))];
      })), t.details);
      for (const o of p.options) {
        const papers = inReadingOrder(o.examples.map((e) => ({ e, year: stacks.sources[e.source].year, loop: inLoop(e, loops) }))).map((x) => x.e).filter((e) => saysMore(e.text, e.short));
        const wanted = [...(saysMore(o.text, o.short) ? [[o.text, null]] : []), ...papers.map((e) => [e.text, stacks.sources[e.source].url])];
        const expected = wanted.length ? [{ open: 'false', checked: true, texts: wanted }] : [];
        if (JSON.stringify(details[o.id]) !== JSON.stringify(expected)) miss(`${at}-${o.id}: the details are ${JSON.stringify(details[o.id])?.slice(0, 200)}, expected ${JSON.stringify(expected).slice(0, 200)}`);
        // Without a full text the day of the check stands by itself, in sight.
        if (!wanted.length && await page.locator(`#stacks-panel .sk-opt:has([data-option="${o.id}"]) .sk-body > .sk-details > .sk-checked time`).count() !== 1) miss(`${at}-${o.id}: does not say when it was checked`);
        full += wanted.length;
      }
    }
    await address(page, '#between'); await take('#between');
    for (const { hash } of CARDS) { await address(page, hash); await take(hash); }
    for (const hash of COMPUTATION) {
      await address(page, ''); await address(page, hash); await take(hash); // an open layer would stay open
      for (const layer of LAYERS_DOWN) { await page.click(`#stacks-layers [data-layer="${layer}"]`); await settle(page); await take(`${hash} ${layer}`); }
    }
    const list = await page.evaluate(() => {
      const root = document.querySelector('#stacks-list');
      return {
        // An item of a layer stands in the panel with its name apart from its text.
        texts: textsIn(root).map(({ e, text }) => [e, !e.closest('[data-item] > p > [lang]') ? text : e.matches('b') ? text.replace(/\.$/, '') : text.slice(e.querySelector('b').textContent.length).trim()]).map(([e, text]) => ({ text, short: e.closest('[data-short]')?.dataset.short ?? null, where: ['[data-text]', '[data-papers] p', '.sk-named > .sk-quiet, .sk-kit > h4', '.sk-section > .sk-lead > p', 'article:not(.sk-tool) .sk-checked', '.sk-checked', 'h2', 'h4', 'summary'].find((sel) => e.closest(sel)) ?? '' })),
        links: [...root.querySelectorAll('a')].map((a) => a.getAttribute('href')),
      };
    });
    // What only the list and the file have.
    const parts = new Set(allParts.map((p) => p.text));
    const EXCEPTIONS = {
      'the description of a part, which repeats its question (ruling of the controller)': (x) => x.where === '.sk-section > .sk-lead > p' && parts.has(x.text),
      'a full text that says no more than its short one': (x) => ['[data-text]', '[data-papers] p'].includes(x.where) && x.short !== null && !saysMore(x.text, x.short) && inPanel.texts.has(x.short),
      'the day on which the sources of a crossing between labs were checked': (x) => x.where === 'article:not(.sk-tool) .sk-checked' && x.short === null,
      'headings over names that stand under an option already; the names are checked as links': (x) => x.where === '.sk-named > .sk-quiet, .sk-kit > h4',
      'the headings of the list itself': (x) => x.where === 'h2' || (x.where === 'h4' && [t.reportedIn, t.publishedBetween].includes(x.text)),
    };
    for (const x of list.texts) if (!inPanel.texts.has(x.text) && !Object.values(EXCEPTIONS).some((fits) => fits(x))) miss(`only in the list: ${x.where} ${x.text}`);
    if (!full) miss('no full text under any option');
    for (const x of new Set(list.links)) if (!inPanel.links.has(x)) miss(`a link only in the list: ${x}`);
    page.errors.forEach(miss);
    return list.texts.length;
  }),

  // The search leads to every card, by pointer and by keys, and says so when it finds none.
  'the search opens the card of a tool': (miss) => perLocale(miss, (locale, route) => withPage({ reducedMotion: 'reduce' }, async (page) => {
    const t = words[locale].ui, field = page.locator('#stacks-search input'), rows = page.locator('#stacks-found li');
    const now = () => page.evaluate(() => {
      const input = document.querySelector('#stacks-search input'), list = document.querySelector('#stacks-found');
      const on = list.querySelectorAll('[aria-selected="true"]');
      return { open: list.checkVisibility(), says: input.getAttribute('aria-expanded'), names: [...list.children].map((li) => li.querySelector('b').textContent), what: [...list.children].map((li) => li.querySelector('span').textContent), on: on.length ? [...list.children].indexOf(on[0]) : -1, many: on.length, active: input.getAttribute('aria-activedescendant'), onId: on[0]?.id ?? null, focus: document.activeElement === input };
    });
    let n = 0;
    await go(page, route);
    if (await field.getAttribute('aria-label') !== t.findLabel || await field.getAttribute('placeholder') !== t.findLabel || !await page.getByRole('combobox', { name: t.findLabel }).count()) miss(`${locale}: the field has another name`);
    await field.fill('o');
    const one = await now();
    if (!one.open || one.says !== 'true' || one.names.length < 9 || one.on !== 0 || one.many !== 1 || one.active !== one.onId) miss(`${locale}: after one letter ${JSON.stringify(one)}`);
    // More than fit are reached by scrolling: a cut row shows that there are more, and the marked one is always in sight.
    const marked = () => page.evaluate(() => { const list = document.querySelector('#stacks-found').getBoundingClientRect(), on = document.querySelector('#stacks-found [aria-selected="true"]').getBoundingClientRect(); return on.top >= list.top && on.bottom <= list.bottom + 0.5; });
    if (!await page.locator('#stacks-found').evaluate((ul) => ul.scrollHeight > ul.clientHeight && [...ul.children].some((li) => li.offsetTop < ul.clientHeight - 20 && li.offsetTop + li.offsetHeight > ul.clientHeight + 8))) miss(`${locale}: nothing shows that there are more than fit`);
    const heard = await page.innerText('#stacks-search [data-says]');
    if (heard !== t.findCount.replace('{n}', one.names.length)) miss(`${locale}: a screen reader hears "${heard}"`);
    one.names.forEach((name, i) => { if (stacks.tools.find((x) => x.name === name)?.what !== one.what[i]) miss(`${locale}: "${name}" is explained as "${one.what[i]}"`); });
    if (await page.locator('#stacks-found').evaluate((e) => e.getBoundingClientRect().bottom > document.querySelector('.site-footer').getBoundingClientRect().top)) miss(`${locale}: the suggestions end below the footer`);
    // Up from the first goes to the last, and down from there to the first.
    for (const [key, at] of [['ArrowDown', 1], ['ArrowUp', 0], ['ArrowUp', one.names.length - 1], ['ArrowDown', 0]]) {
      await page.keyboard.press(key); const v = await now(); n++;
      if (v.on !== at || v.many !== 1 || v.active !== v.onId || !v.focus || !await marked()) miss(`${locale}: ${key} goes to ${v.on}, expected ${at}, named to a screen reader as ${v.active}`);
    }
    await page.keyboard.press('Escape');
    if ((await now()).open || await field.inputValue() !== 'o') miss(`${locale}: Escape does not close the suggestions alone`);
    await page.keyboard.press('Escape');
    if (await field.inputValue()) miss(`${locale}: Escape again does not empty the field`);
    const opened = async (how, tool) => {
      await settle(page); const v = await look(page); n++;
      if (v.head !== tool.name || v.hash !== `#tool-${tool.id}` || !v.stageInView || !v.panelInView || !v.inPanel || (await now()).open || await field.inputValue()) miss(`${locale} ${how}: "${v.head}" at ${v.hash}, frame in view ${v.stageInView}, focus in the panel ${v.inPanel}`);
    };
    const [sila, robot] = ['sila-2', 'ot-2'].map((id) => stacks.tools.find((x) => x.id === id));
    await field.fill('sila'); await page.keyboard.press('Enter'); await opened('by keys', sila);
    await address(page, ''); await field.fill('C++');
    if ((await now()).names.some((name) => !JSON.stringify(stacks.tools.find((x) => x.name === name)).toLowerCase().includes('c++'))) miss(`${locale}: "C++" finds ${(await now()).names}`);
    await address(page, ''); await field.fill('opentrons ot'); await rows.filter({ hasText: robot.name }).click(); await opened('by pointer', robot);
    await address(page, ''); await field.fill(t.kindStandard);
    const standards = (await now()).names;
    if (!standards.length || !standards.every((name) => stacks.tools.find((x) => x.name === name).kind === 'standard')) miss(`${locale}: "${t.kindStandard}" finds ${standards}`);
    // Enter that ends a word in a Chinese, Japanese or Korean input method is no choice. Safari has closed the composition by then and only the key code tells.
    await address(page, ''); await field.fill('sila');
    for (const init of [{ isComposing: true }, { keyCode: 229 }]) await field.evaluate((e, more) => e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...more })), init);
    if (await field.inputValue() !== 'sila' || await page.evaluate(() => location.hash) || !(await now()).open) miss(`${locale}: Enter of an input method opens a card`);
    // The card that is open already takes the focus too.
    await page.keyboard.press('Enter'); await settle(page); await field.fill('sila'); await page.keyboard.press('Enter'); await opened('the same card again', sila);
    for (const { queries, ids } of HAS_TO_FIND) for (const query of queries) {
      await field.fill(query); const { names } = await now(); n++;
      for (const id of ids) if (!names.includes(stacks.tools.find((x) => x.id === id).name)) miss(`${locale}: "${query}" does not find ${id}`);
    }
    const none = page.locator('#stacks-search [data-none]');
    await field.fill('sila');
    if (await none.isVisible()) miss(`${locale}: says that nothing was found beside suggestions`);
    await field.fill('zzqq');
    if (await none.innerText() !== `${t.findNone} ${t.suggestIt}` || !/issues\/new/.test(await none.locator('a').getAttribute('href')) || (await now()).says !== 'false') miss(`${locale}: without a result it says "${await none.innerText()}"`);
    await field.fill(' '); if (await none.isVisible()) miss(`${locale}: an empty search finds nothing`);
    // Every tool by its own name.
    const lost = await page.evaluate((names) => {
      const input = document.querySelector('#stacks-search input');
      return names.filter((name) => { input.value = name; input.dispatchEvent(new Event('input')); return ![...document.querySelectorAll('#stacks-found b')].some((b) => b.textContent === name); });
    }, stacks.tools.map((x) => x.name));
    n += stacks.tools.length;
    lost.forEach((name) => miss(`${locale}: the search does not find ${name}`));
    page.errors.forEach(miss);
    return n;
  })),

  // A preprint, a conference abstract and a paper of which we read only the abstract are marked at every example, wherever the source stands.
  'preprints and abstracts are marked at every example': (miss) => perLocale(miss, (locale, route) => withPage({ reducedMotion: 'reduce' }, async (page) => {
    const t = words[locale].ui, marks = Object.fromEntries(Object.values(stacks.sources).map((s) => [s.url, [['preprint', 'abstract'].includes(s.kind) && t[s.kind], s.read === 'abstract' && s.kind !== 'abstract' && t.abstractOnly].filter(Boolean).join()]).filter(([, says]) => says));
    let n = 0;
    const marked = async (where, root) => {
      const v = await page.evaluate(([sel, m]) => {
        const shown = (e) => e.checkVisibility({ visibilityProperty: true });
        const seen = [...document.querySelectorAll(`${sel} .sk-source a`)].filter((a) => m[a.getAttribute('href')] && shown(a));
        return { n: seen.length, bare: seen.filter((a) => [...a.closest('.sk-source').querySelectorAll('.sk-kind')].filter(shown).map((k) => k.textContent).join() !== m[a.getAttribute('href')]).map((a) => a.textContent) };
      }, [root, marks]);
      if (!v.n) miss(`${locale} ${where}: its preprint is not seen`);
      v.bare.forEach((x) => miss(`${locale} ${where}: ${x} is not marked`));
      n += v.n;
    };
    await go(page, route);
    // Everything in the panel stands unfolded; only one option or entry can be open by a click.
    await page.addStyleTag({ content: '.sk .sk-unfold { grid-template-rows: 1fr; } .sk .sk-unfold > div { visibility: visible; }' });
    await page.$eval('#stacks-list', (list) => { list.hidden = false; list.querySelectorAll('details').forEach((e) => { e.open = true; }); });
    await marked('plain list', '#stacks-list');
    // In the panel all of them in English, and one of each place in the other languages.
    const has = (e) => stacks.sources[e.source].url in marks, some = (found) => locale === 'en' ? found : found.slice(0, 1);
    const at = (view, sources) => some(CHOICES.filter(({ state }) => state.view === view && sources(state).some(has)));
    const places = [
      ...at('lab', (s) => stacks.lab[s.domain].find((p) => p.id === s.part).options.find((o) => o.id === s.option).examples), ...at('computation', (s) => stacks.computation.find((d) => d.id === s.domain).used),
      ...at('between', (s) => ((c) => [...c.today, ...c.runs])(stacks.crossings.find((c) => c.id === s.option))), ...some(CARDS.filter((c) => c.tool.uses.some(has))),
    ];
    for (const { hash } of places) {
      await address(page, ''); await address(page, hash);
      await marked(hash, '#stacks-panel');
    }
    // The layers of computation show the papers of labs.
    const layers = some(stacks.computation.flatMap((d) => d.layers.filter((l) => l.items.some((i) => i.lab?.some((u) => u.form === d.id && has(u)))).map((l) => [d.id, l.id])));
    for (const [domain, layer] of layers) {
      await address(page, ''); await address(page, `#${domain}-computation`); await page.click(`#stacks-layers [data-layer="${layer}"]`); await settle(page);
      await marked(`${domain} ${layer}`, '#stacks-panel');
    }
    page.errors.forEach(miss);
    return n;
  })),

  // Between labs and in the list A to Z: each name opens the card over the place that is in view, or the first that names it.
  'names outside the parts open the same card': (miss) => withPage({ reducedMotion: 'reduce' }, async (page) => {
    let n = 0;
    const open = async (selector, tool, place) => {
      await page.click(selector); await settle(page);
      const v = await look(page), partOpen = await page.evaluate(() => document.querySelector('#stacks-labels [aria-current="true"]')?.dataset.part ?? 'between');
      n++;
      if (v.head !== tool.name || v.hash !== `#tool-${tool.id}` || !v.stageInView || !v.folded || partOpen !== place) miss(`${tool.name} under ${place}: "${v.head}" at ${v.hash}, stage in view ${v.stageInView}, over ${partOpen}`);
    };
    await go(page, '/stacks/');
    await page.click('#stacks-tools > summary');
    const letters = await page.$$eval('#stacks-tools [data-letter]', (els) => els.map((e) => [e.querySelector('h3').textContent, ...[...e.querySelectorAll('li')].map((li) => `${li.querySelector('a').textContent}|${li.querySelector('a').hash}|${li.querySelector('span')?.textContent ?? ''}`)]));
    const wanted = byLetter(stacks).map((g) => [g.letter, ...g.tools.map((x) => `${x.name}|#tool-${x.id}|${x.kind === 'equipment' ? words.en.ui.kindEquipment : ''}`)]);
    if (JSON.stringify(letters) !== JSON.stringify(wanted)) miss(`the list A to Z is not that of the data: ${letters.flat().length} lines, expected ${wanted.flat().length}`);
    for (const g of byLetter(stacks)) {
      const tool = g.tools.at(-1);
      await address(page, ''); if (!await page.locator('#stacks-tools').evaluate((e) => e.open)) await page.click('#stacks-tools > summary');
      await open(`#stacks-tools a[href="#tool-${tool.id}"]`, tool, tool.parts[0]);
    }
    for (const c of stacks.crossings) {
      await address(page, `#between-${c.id}`);
      const names = await page.$$eval('#stacks-panel .sk-opt.is-open .sk-rows:not(.is-brief) a', (as) => as.map((a) => a.textContent).join()), standards = toolsNamed(stacks, c.standards).map((x) => x.name).join();
      if (names !== standards) miss(`${c.id}: names ${names}, expected ${standards}`);
      for (const tool of toolsNamed(stacks, namedIn(c))) {
        await reach(page, tool.id); await open('#stacks-panel [data-qa-name]', tool, 'between');
        await page.keyboard.press('Escape'); await settle(page);
        if ((await look(page)).hash !== `#between-${c.id}`) miss(`${tool.name}: closing does not return to ${c.id}`);
      }
    }
    page.errors.forEach(miss);
    return n;
  }),

  'the two halves of computation': (miss) => withPage({}, async (page) => {
    await go(page, `/stacks/${COMPUTATION[0]}`);
    const t = words.en.ui;
    let seen = 0;
    const expect = async (what, half, focus) => {
      const r = await page.evaluate(() => {
        const tabs = [...document.querySelectorAll('#stacks-panel [role="tablist"] [role="tab"]')].filter((e) => e.checkVisibility());
        return {
          names: tabs.map((e) => e.textContent).join(), chosen: tabs.filter((e) => e.getAttribute('aria-selected') === 'true' && e.tabIndex === 0).map((e) => e.dataset.tab).join(), reach: tabs.filter((e) => e.tabIndex === 0).length,
          halves: [...document.querySelectorAll('#stacks-panel [role="tabpanel"]')].filter((e) => e.checkVisibility()).map((e) => e.dataset.half).join(),
          tied: tabs.every((e) => { const half = document.getElementById(e.getAttribute('aria-controls')); return half?.getAttribute('aria-labelledby') === e.id && half.dataset.half === e.dataset.tab; }),
          focus: document.activeElement.dataset.tab, inView: tabs.every((e) => e.getBoundingClientRect().bottom < document.querySelector('#stacks-panel').getBoundingClientRect().bottom),
        };
      });
      seen += r.names ? 2 : 0;
      if (r.names !== [t.howUsed, t.available].join() || r.chosen !== half || r.halves !== half || r.reach !== 1 || !r.tied || !r.inView) miss(`${what}: ${JSON.stringify(r)}, expected ${half}`);
      if (focus && r.focus !== focus) miss(`${what}: the focus is on ${r.focus}`);
    };
    await expect('at first', 'used');
    await page.click('#stacks-tab-available'); await expect('clicked', 'available', 'available');
    await page.keyboard.press('ArrowRight'); await expect('arrow right goes round', 'used', 'used');
    await page.keyboard.press('ArrowLeft'); await expect('arrow left goes round', 'available', 'available');
    await page.keyboard.press('Home'); await expect('home', 'used', 'used');
    await page.keyboard.press('End'); await expect('end', 'available', 'available');
    await press(page, `button[data-domain="${cat.domains[1]}"]`); await settle(page); await expect('another form keeps the half', 'available');
    await press(page, 'button[data-view="lab"]'); await press(page, 'button[data-view="computation"]'); await expect('coming back', 'used');
    // A layer opens as a section of its own; closing it returns to the stack, on its row.
    for (const [what, open] of [['a plate', '#stacks-layers [data-layer="data"]'], ['a row', '#stacks-panel [data-enter="data"]']]) {
      if (what === 'a row') await page.click('#stacks-tab-available');
      await page.click(open); await settle(page);
      const v = await look(page);
      if (v.head !== words.en.layers.data || !v.inPanel || await page.locator('#stacks-panel [role="tab"]').count()) miss(`${what}: opens "${v.head}", focus in it ${v.inPanel}`);
      await page.keyboard.press('Escape'); await expect(`${what}, closed`, 'available');
      if (await page.evaluate(() => document.activeElement.dataset.enter) !== 'data' || (await look(page)).hash !== COMPUTATION[1]) miss(`${what}, closed: the focus is not on its row`);
      if (await page.locator('#stacks-layers [aria-expanded="true"]').count()) miss('a plate looks open while its layer is out of sight');
    }
    await page.click('#stacks-layers [data-layer="data"]'); await press(page, `button[data-domain="${cat.domains[0]}"]`); await settle(page);
    if ((await look(page)).head !== words.en.layers.data) miss('another sample form closes the layer');
    page.errors.forEach(miss);
    return seen;
  }),

  'closing is a step of its own': (miss) => withPage({}, async (page) => {
    await go(page, '/stacks/');
    const ways = {
      Escape: () => page.keyboard.press('Escape'),
      'the close button': () => page.click('#stacks-panel [data-close]'),
      'a click on the floor': () => page.click('.sk-scene', { position: { x: 4, y: 4 } }),
    };
    let n = 0;
    for (const [name, close] of Object.entries(ways)) for (const [opener, hash] of [['#stacks-labels [data-part="move"]', '#films-move-track'], ['button[data-view="between"]', BETWEEN], ['button[data-view="computation"]', COMPUTATION[0]]]) {
      if (name === 'a click on the floor' && hash === BETWEEN) continue; // there it closes only what is chosen: stacks-connected.mjs
      await press(page, opener); await close(); await settle(page);
      let v = await look(page);
      if (v.open || v.hash) miss(`${name} leaves ${v.hash} open`);
      if (!await page.evaluate((sel) => document.activeElement === document.querySelector(sel) || document.activeElement === document.querySelector(sel).closest('.sk-menu')?.querySelector('.sk-head'), opener)) miss(`${name}: focus is not back on ${opener}`);
      await page.goBack(); await settle(page); v = await look(page);
      if (v.hash !== hash || !v.open) miss(`${name}, then back: ${v.hash}`);
      n += v.links;
      await page.goForward(); await settle(page);
    }
    return n;
  }),

  keyboard: (miss) => withPage({}, async (page) => {
    const seen = [];
    // On a wide frame the sample forms stand open, on a smaller one they have a button of their own.
    for (const [width, forms] of [[1024, ['forms']], [1512, []]]) {
      await page.setViewportSize({ width, height: 900 });
      await go(page, '/stacks/');
      await page.evaluate(() => { const h = document.querySelector('main h1'); h.tabIndex = -1; h.focus(); });
      const at = seen.length, wanted = ['views', 'lab', 'computation', 'between', ...forms, ...FILLED, ...PARTS];
      for (const _ of wanted) { await page.keyboard.press('Tab'); seen.push(await focused(page)); }
      if (seen.slice(at).join() !== wanted.join()) miss(`${width}: Tab order: ${seen.slice(at)}`);
    }
    await page.focus('#stacks-labels [data-part="record"]');
    await page.keyboard.press('Enter');
    if (!await page.evaluate(() => document.querySelector('#stacks-panel').contains(document.activeElement))) miss('Enter does not move into the panel');
    await page.focus('#stacks-panel [data-option="public-deposit"]');
    await page.keyboard.press('Enter');
    const kept = await page.evaluate(() => document.activeElement.dataset.option);
    if (kept !== 'public-deposit') miss(`choosing an option moves focus to ${kept}`);
    await page.keyboard.press('Escape');
    const back = await page.evaluate(() => document.activeElement.dataset.part);
    if (back !== 'record') miss(`Escape gives focus to ${back}`);
    return seen.length;
  }),

  // ---- The filters in the frame -----------------------------------------------------
  // Closed on a phone, with every name on it: the name and the arrow stay on the button, and both are heard.
  'filters: closed they hold every name on a phone': (miss) => perLocale(miss, (locale, route) => withPage({ viewport: PHONE }, async (page) => {
    let n = 0;
    await go(page, route);
    for (const width of [430, 412, 393, 390, 375, 360, 320]) {
      await page.setViewportSize({ width, height: 844 }); await page.waitForTimeout(400);
      for (const hash of [...cat.domains.map((d) => `#${d}`), COMPUTATION[0], BETWEEN]) {
        await address(page, hash); await page.waitForTimeout(60);
        const heads = await page.$$eval('.sk-head', (all) => all.filter((h) => h.checkVisibility()).map((h) => {
          const box = (e) => e.getBoundingClientRect(), frame = box(document.querySelector('.sk-frame')), b = box(h), arrow = box(h.querySelector('.sk-arrow')), said = h.querySelector('[data-chosen]'), name = box(said), label = h.querySelector('.sk-quiet'), text = document.createRange();
          text.selectNodeContents(label);
          const hidden = box(label).width <= 1;
          return { said: said.textContent, out: b.left < frame.left + 9 || b.right > frame.right - 9, arrow: arrow.width > 11 && arrow.right <= b.right - 6 && arrow.left >= name.right, cut: said.scrollWidth > said.clientWidth + 1, heard: getComputedStyle(label).display !== 'none' && !!label.textContent && !label.closest('[aria-hidden]'), clash: !hidden && box(label).right > name.left };
        }));
        n += heads.length;
        for (const h of heads) {
          const at = `${locale} ${width} "${h.said}"`;
          if (h.out) miss(`${at} leaves the picture`);
          if (!h.arrow) miss(`${at}: the arrow is not on the button`);
          if (h.cut && width > 340) miss(`${at} is shortened`);
          if (!h.heard || h.clash) miss(`${at}: what it is, is not heard, or lies on the name`);
        }
      }
    }
    page.errors.forEach((e) => miss(e));
    return n;
  })),

  'filters: once in the page, inside the frame, clear of everything': (miss) => perLocale(miss, (locale, route) => withPage({}, async (page) => {
    await go(page, route);
    let n = 0;
    for (const width of [1512, 1200, 1100, 1024, 768, 390, 320]) for (const view of ['lab', 'computation']) {
      await page.setViewportSize({ width, height: width < 400 ? 844 : 900 });
      await address(page, view === 'lab' ? '' : COMPUTATION[0]);
      const read = () => page.evaluate(() => {
        const box = (e) => e.getBoundingClientRect(), frame = box(document.querySelector('.sk-frame')), faults = [], shown = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.checkVisibility());
        const within = (b, c) => b.left >= c.left - 0.5 && b.right <= c.right + 0.5 && b.top >= c.top - 0.5 && b.bottom <= c.bottom + 0.5, touch = (b, c) => b.left < c.right && c.left < b.right && b.top < c.bottom && c.top < b.bottom;
        const menus = shown('.sk-menu');
        for (const m of menus) {
          if (!within(box(m), frame)) faults.push(`${m.className} leaves the frame`);
          for (const b of [...m.querySelectorAll('.sk-head, .sk-choice')].filter((e) => e.checkVisibility())) {
            if (b.scrollWidth > b.clientWidth + 1) faults.push(`${b.textContent.trim()} does not fit its button`);
            if (b.getBoundingClientRect().height < (m.matches('.is-standing') && matchMedia('(pointer: fine)').matches ? 38 : 44)) faults.push(`${b.textContent.trim()} is ${box(b).height} high`);
          }
        }
        const scroller = document.querySelector('.sk-forms .sk-choices'), at = box(scroller);
        const names = [...document.querySelectorAll('.sk-forms .sk-choice')].map(box);
        return {
          faults, menus: menus.length, standing: !!document.querySelector('.is-standing'), wide: scroller.scrollWidth > scroller.clientWidth + 1, cut: names.some((b) => b.left < at.right - 12 && b.right > at.right + 12),
          touched: menus.flatMap((m) => shown('#stacks-sound, #stacks-pause, #stacks-labels button, #stacks-layers button, .sk-step, #stacks-stack-title').filter((e) => touch(box(m), box(e))).map((e) => `${m.className} touches ${e.textContent.trim()}`)),
          all: [...document.querySelectorAll('[data-view], [data-domain]')].map((b) => [b.dataset.view ?? b.dataset.domain, !!b.closest('.sk-frame')].join()),
          // What says without a click that there is more to choose.
          more: shown('.sk-head').every((h) => h.querySelector('.sk-arrow').checkVisibility() && h.querySelector('.sk-quiet').checkVisibility() && h.querySelector('[data-chosen]').textContent),
        };
      });
      const at = `${locale} ${width} ${view}`, closed = await read();
      if (closed.all.join(' ') !== ['lab', 'computation', 'between', ...cat.domains].map((id) => `${id},true`).join(' ')) miss(`${at}: the buttons are ${closed.all.join(' ')}`);
      if (closed.menus !== 2 || !closed.more) miss(`${at}: ${closed.menus} filters, or one that does not say what it is`);
      if (closed.standing !== (width >= 1200 && view === 'lab')) miss(`${at}: the sample forms ${closed.standing ? 'stand open' : 'are closed'}`);
      if (closed.standing && closed.wide) miss(`${at}: the row of sample forms is too wide`);
      [...closed.faults, ...closed.touched].forEach((f) => miss(`${at}: ${f}`));
      n += closed.all.length;
      for (const menu of ['views', 'forms']) {
        const head = page.locator(`.sk-${menu} .sk-head`);
        if (!await head.isVisible()) continue;
        await head.click(); await page.waitForTimeout(350);
        const open = await read();
        open.faults.forEach((f) => miss(`${at}, ${menu} open: ${f}`));
        if (menu === 'forms' && open.wide && !open.cut) miss(`${at}: the sample forms scroll, but none is seen to be cut`);
        await page.keyboard.press('Escape'); await page.waitForTimeout(350);
      }
    }
    // Between labs is not split by sample form.
    await address(page, BETWEEN);
    if (await page.locator('.sk-forms').isVisible()) miss(`${locale}: between labs shows the sample forms`);
    return n;
  })),

  'filters: large enough for a finger where they stand open': (miss) => withPage({ viewport: { width: 1366, height: 1024 }, hasTouch: true, isMobile: true }, async (page) => {
    await go(page, '/stacks/');
    if (!await page.evaluate(() => matchMedia('(pointer: coarse)').matches && document.querySelector('.sk-forms').matches('.is-standing'))) miss('the forms do not stand open here, or this is no touch screen');
    const all = await page.$$eval('.sk-forms .sk-choice, .sk-views .sk-head', (list) => list.map((e) => { const b = e.getBoundingClientRect(), m = e.closest('.sk-menu').getBoundingClientRect(); return { what: e.textContent.trim(), high: b.height, inside: b.top >= m.top - 0.5 && b.bottom <= m.bottom + 0.5 }; }));
    for (const b of all) if (b.high < 44 || !b.inside) miss(`${b.what} is ${b.high} high, inside its bar: ${b.inside}`);
    return all.length;
  }),

  // Every control of the panel, in each of its states, is at least 44 pixels high and wide for a finger, and none lies on another.
  'panel: large enough for a finger': async (miss) => {
    const counts = await Promise.all([390, 1024, 1366].flatMap((width) => ['en', 'zh', 'ja'].map((locale) => withPage({ viewport: { width, height: 900 }, hasTouch: true, isMobile: true }, async (page) => {
      await go(page, ROUTES[locale]);
      let n = 0;
      const press = (sel) => page.evaluate((s) => { const all = [...document.querySelectorAll(s)]; all.forEach((e) => e.click()); return all.length; }, `#stacks-panel ${sel}`);
      const states = [
        ['an option open', '#films-measure-apart'], ['everything unfolded', '#films-measure-apart', '[data-fold]'], ['a tool', '#tool-sila-2'], ['equipment', '#tool-isoplane-pixis'],
        ['computation', COMPUTATION[0], '[data-fold]'], ['the layers', COMPUTATION[0], '[data-tab="available"]'], ['a layer', COMPUTATION[0], '[data-enter="data"]', '[data-fold]'], ['between labs', BETWEEN, '[data-fold]'], ['a crossing', '#between-request'], ['a crossing unfolded', '#between-request', '[data-fold]'],
      ];
      for (const [what, hash, ...presses] of states) {
        await address(page, hash);
        for (const sel of presses) if (!await press(sel)) miss(`${locale} ${width} ${what}: no ${sel}`);
        await page.waitForTimeout(500);
        const { found, faults } = await page.evaluate(() => {
          if (!matchMedia('(pointer: coarse)').matches) return { found: 0, faults: ['this is no touch screen'] };
          const all = [...document.querySelectorAll('#stacks-panel :is(button, a, summary)')].filter((e) => e.checkVisibility({ visibilityProperty: true })).map((e) => ({ name: e.textContent.trim().slice(0, 30) || e.ariaLabel, b: e.getBoundingClientRect() })), faults = [];
          all.forEach(({ name, b }, i) => {
            if (b.height < 43.9 || b.width < 43.9) faults.push(`${name} is ${b.width.toFixed(0)} x ${b.height.toFixed(0)}`);
            for (const o of all.slice(i + 1)) if (Math.min(b.right, o.b.right) - Math.max(b.left, o.b.left) > 1 && Math.min(b.bottom, o.b.bottom) - Math.max(b.top, o.b.top) > 1) faults.push(`${name} lies on ${o.name}`);
          });
          return { found: all.length, faults };
        });
        if (!found) miss(`${locale} ${width} ${what}: no controls`);
        for (const f of new Set(faults)) miss(`${locale} ${width}, ${what}: ${f}`);
        n += found;
      }
      return n;
    }))));
    return counts.reduce((a, b) => a + b);
  },

  'filters: a click beside an open one only closes it': async (miss) => {
    const counts = await Promise.all([true, false].map((room) => withPage({ room, viewport: { width: 1024, height: 900 } }, async (page) => {
      await (room ? goRoom : go)(page, '/stacks/#films-make');
      await page.waitForTimeout(GLIDE);
      const head = page.locator('.sk-views .sk-head'), [x, y, w, h] = await freeScene(page), places = [[0.5, 0.05], [0.97, 0.3], [0.03, 0.6], [0.97, 0.6]].map(([fx, fy]) => [x + fx * w, y + fy * h]);
      const under = room ? await partsUnder(page, places) : await page.evaluate((list) => list.map(([a, b]) => !!document.elementFromPoint(a, b)?.closest('button, a, [data-part]')), places), corner = places[Math.max(0, under.findIndex((part) => !part))];
      if (under.length && under.every(Boolean)) miss('no place beside the parts');
      await head.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
      await page.mouse.click(...corner); await page.waitForTimeout(400);
      if (await head.getAttribute('aria-expanded') !== 'false' || (await look(page)).hash !== '#films-make') miss(`room ${room}: menu open ${await head.getAttribute('aria-expanded')}, address "${(await look(page)).hash}"`);
      await page.mouse.click(...corner); await settle(page);
      if ((await look(page)).open) miss(`room ${room}: the next click does not close the part`);
      return 2;
    })));
    return counts[0] + counts[1];
  },

  'filters: open and close': async (miss) => {
    const at = (page, menu) => page.evaluate((m) => { const e = document.querySelector(`.sk-${m}`); return { said: e.querySelector('.sk-head').getAttribute('aria-expanded') === 'true', seen: [...e.querySelectorAll('.sk-choice')].every((c) => c.checkVisibility()) }; }, menu);
    let n = 0;
    const expect = async (page, what, open, menu = 'views') => { await page.waitForTimeout(700); const now = await at(page, menu); n++; if (now.said !== open || now.seen !== open) miss(`${what}: ${JSON.stringify(now)}, expected ${open ? 'open' : 'closed'}`); };
    await Promise.all([withPage({ viewport: { width: 1024, height: 900 } }, async (page) => {
      await go(page, '/stacks/');
      const head = page.locator('.sk-views .sk-head'), forms = page.locator('.sk-forms .sk-head');
      await expect(page, 'at first', false);
      await head.hover(); await expect(page, 'under the pointer', true);
      await page.mouse.move(700, 500); await expect(page, 'the pointer leaves', false);
      await head.click(); await expect(page, 'a click right after the pointer comes', true);
      await head.click(); await expect(page, 'a second click', false);
      await page.mouse.move(700, 500);
      await head.focus(); await page.keyboard.press('Enter'); await expect(page, 'Enter', true);
      if (await focused(page) !== 'lab') miss(`Enter moves the focus to ${await focused(page)}`);
      for (const [key, wanted] of [['ArrowDown', 'computation'], ['ArrowRight', 'between'], ['ArrowDown', 'lab'], ['ArrowUp', 'between'], ['Home', 'lab'], ['End', 'between']]) { await page.keyboard.press(key); if (await focused(page) !== wanted) miss(`${key} goes to ${await focused(page)}, expected ${wanted}`); }
      await page.keyboard.press('Escape'); await expect(page, 'Escape', false);
      if (await focused(page) !== 'views') miss(`Escape gives the focus to ${await focused(page)}`);
      // Escape closes the menu first, and what is open on the page after that.
      await address(page, '#films-make-vacuum');
      await head.focus(); await page.keyboard.press('Enter'); await page.keyboard.press('Escape'); await settle(page);
      if ((await look(page)).hash !== '#films-make-vacuum') miss('Escape in a menu also closes the part');
      await address(page, '');
      await page.evaluate(() => { const h = document.querySelector('main h1'); h.tabIndex = -1; h.focus(); });
      await page.keyboard.press('Tab'); await expect(page, 'the focus comes by key', true);
      for (let i = 0; i < 4; i++) await page.keyboard.press('Tab');
      await expect(page, 'the focus goes on', false); await expect(page, 'the focus comes to the forms', true, 'forms');
      await page.keyboard.press('Escape');
      await head.click(); await page.click('[data-view="computation"]'); await expect(page, 'a choice', false);
      await page.mouse.move(400, 860);
      await forms.click(); await page.click(`[data-domain="${cat.domains[3]}"]`); await expect(page, 'a sample form', false, 'forms');
      if (CLICK_FOCUSES && await focused(page) !== 'forms') miss(`a sample form gives the focus to ${await focused(page)}`);
      const said = await forms.innerText();
      if (!said.includes(words.en.domains[cat.domains[3]]) || await forms.locator('.sk-sign').getAttribute('data-sign') !== cat.domains[3]) miss(`the closed filter says "${said}"`);
      page.errors.forEach(miss);
    }),
    withPage({ viewport: PHONE, hasTouch: true, isMobile: true }, async (page) => {
      await go(page, '/stacks/');
      await page.tap('.sk-forms .sk-head'); await expect(page, 'a tap', true, 'forms');
      await page.tap('.sk-forms .sk-head'); await expect(page, 'a second tap', false, 'forms');
      await page.tap('.sk-forms .sk-head'); await page.tap('main h1'); await expect(page, 'a tap beside it', false, 'forms');
    }),
    // Opening grows in 200 to 300 ms, one choice after the other, and can turn round halfway without a jump.
    withPage({ viewport: { width: 1024, height: 900 } }, async (page) => {
      await go(page, `/stacks/${COMPUTATION[0]}`);
      const r = await page.evaluate(async () => {
        const menu = document.querySelector('.sk-forms'), head = menu.querySelector('.sk-head'), pane = menu.querySelector('.sk-pane'), frame = () => new Promise((done) => { requestAnimationFrame(done); });
        // How much of the glass is cut off at its top.
        const cut = () => { const clip = getComputedStyle(pane).clipPath; return clip === 'none' ? 0 : Math.max(0, parseFloat(clip.slice(6))); };
        head.click();
        const first = document.getAnimations().filter((a) => menu.contains(a.effect.target) && !(a instanceof CSSTransition)), times = first.map((a) => a.effect.getComputedTiming());
        const properties = [...new Set(first.flatMap((a) => a.effect.getKeyframes().flatMap((k) => Object.keys(k).filter((key) => !['offset', 'computedOffset', 'easing', 'composite'].includes(key)))))].sort().join();
        const opening = [];
        const begun = performance.now();
        while (performance.now() - begun < 110) { await frame(); opening.push(cut()); }
        const turned = cut();
        head.focus(); head.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
        await frame();
        const after = cut(), back = [];
        for (let i = 0; i < 60 && menu.classList.contains('is-open'); i++) { await frame(); if (menu.classList.contains('is-open')) back.push(cut()); }
        return { properties, durations: times.map((t) => t.endTime), delays: times.map((t) => t.delay).slice(1), opening, turned, after, back, closed: !menu.classList.contains('is-open') };
      });
      n += r.opening.length + r.back.length;
      if (r.properties !== 'clipPath,opacity,transform') miss(`animated: ${r.properties}`);
      if (new Set(r.durations.map(Math.round)).size !== 1 || r.durations[0] < 200 || r.durations[0] > 300) miss(`opening takes ${r.durations}`);
      if (r.delays.length !== cat.domains.length || r.delays.some((d, i) => i && (d - r.delays[i - 1] < 20 || d - r.delays[i - 1] > 30))) miss(`the choices follow after ${r.delays}`);
      if (!(r.opening[0] > r.turned && r.turned > 0)) miss(`no motion on opening: ${r.opening}`);
      if (Math.abs(r.after - r.turned) > 35) miss(`a jump on turning round, from ${r.turned} to ${r.after}`);
      if (!r.closed || r.back.some((c, i) => i && c < r.back[i - 1] - 0.5)) miss(`does not go back steadily: ${r.back}`);
    }),
    withPage({ viewport: { width: 1024, height: 900 }, reducedMotion: 'reduce' }, async (page) => {
      await go(page, '/stacks/');
      const r = await page.evaluate(() => { const menu = document.querySelector('.sk-views'); menu.querySelector('.sk-head').click(); return { open: menu.classList.contains('is-open'), moving: document.getAnimations().filter((a) => menu.contains(a.effect.target) && !(a instanceof CSSTransition)).length }; });
      n++;
      if (!r.open || r.moving) miss(`reduced motion: ${JSON.stringify(r)}`);
    })]);
    return n;
  },

  // One bar of the site's glass for each filter, none on a button, and a solid surface where glass is not wanted.
  'filters: glass': (miss) => withPage({ viewport: { width: 1024, height: 900 } }, async (page) => {
    await go(page, '/stacks/');
    const read = () => page.evaluate(() => [...document.querySelectorAll('.sk-menu')].map((m) => {
      const pane = getComputedStyle(m.querySelector('.sk-pane'));
      return { panes: m.querySelectorAll('.glass').length, blur: pane.backdropFilter, ground: pane.backgroundColor, more: [...m.querySelectorAll('button')].filter((b) => getComputedStyle(b).backdropFilter !== 'none').length };
    }));
    const glass = await read();
    for (const m of glass) if (m.panes !== 1 || !m.blur.startsWith('blur(16px)') || m.more) miss(`glass: ${JSON.stringify(m)}`);
    if (!await lessTransparency(page)) return glass.length;
    const solid = await read(), overlay = await page.evaluate(() => { const e = document.body.appendChild(document.createElement('i')); e.style.background = 'var(--surface-overlay)'; return getComputedStyle(e).backgroundColor; });
    for (const m of solid) if (m.blur !== 'none' || m.ground !== overlay) miss(`without transparency: ${JSON.stringify(m)}`);
    return glass.length + solid.length;
  }),

  // Without the room both filters stand above the drawing while a part is open; the open menu must not be cut off there.
  'filters: whole on a phone with a part open': async (miss) => {
    const seen = await Promise.all([false, true].flatMap((room) => ['views', 'forms'].map((menu) => withPage({ room, viewport: PHONE }, async (page) => {
      if (room) await goRoom(page, '/stacks/#films-decide'); else await go(page, '/stacks/#films-decide');
      await page.locator(`.sk-${menu} .sk-head`).click();
      await page.waitForTimeout(600);
      const cut = await page.evaluate((name) => { const m = document.querySelector(`.sk-${name}`), a = m.getBoundingClientRect(), f = document.querySelector('.sk-frame').getBoundingClientRect(); return !m.matches('.is-open') || a.top < f.top || a.left < f.left || a.right > f.right; }, menu);
      const list = await page.evaluate((name) => { const m = document.querySelector(`.sk-${name}`), h = m.querySelector('.sk-head').getBoundingClientRect(), a = m.getBoundingClientRect(), row = m.querySelector('.sk-choices'); return { slides: row.scrollWidth > row.clientWidth + 1, step: a.width - h.width, under: [...document.querySelectorAll('#stacks-labels button')].filter((e) => e.checkVisibility({ visibilityProperty: true })).filter((e) => { const b = e.getBoundingClientRect(); return b.left < a.right && a.left < b.right && b.top < a.bottom && a.top < b.bottom; }).length }; }, menu);
      if (list.slides || Math.abs(list.step) > 1 || menu === 'forms' && list.under) miss(`${room ? 'with' : 'without'} the room, ${menu}: ${JSON.stringify(list)}`);
      if (cut) miss(`${room ? 'with' : 'without'} the room: the open ${menu} are cut off`);
      return 1;
    }))));
    return seen.length;
  },

  // Over the picture itself: the glass without its text, against the colour of the text, at several moments of a round.
  async 'filters: contrast on the glass'(miss) {
    const seen = await Promise.all(['dark', 'light'].flatMap((theme) => [['', 1512], [COMPUTATION[0], 1512], ['#films-make', 1100], ['#films-analyse', 1100]].map(([hash, width]) => withPage({ room: true, theme, viewport: { width, height: 900 } }, async (page) => {
      await ownClock(page);
      await goRoom(page, `/stacks/${hash}`);
      let n = 0;
      for (const menu of [null, 'views', 'forms']) {
        const head = page.locator(`.sk-${menu} .sk-head`);
        if (menu) { if (!await head.isVisible()) continue; await head.click(); await page.waitForTimeout(400); }
        for (let moment = 0; moment < 6; moment++) {
          await run(page, 2.9);
          await page.addStyleTag({ content: '.qa-bare .sk-menu :is(button, span:not(.sk-pane)) { color: transparent !important; box-shadow: none !important; } .qa-bare .sk-menu :is(svg, canvas) { visibility: hidden; }' });
          const spots = await page.evaluate(() => {
            const pen = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true }), rgb = (c) => { pen.fillStyle = c; pen.fillRect(0, 0, 1, 1); return [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3); };
            const all = [...document.querySelectorAll('.sk-menu :is([data-chosen], [data-name], .sk-quiet, .sk-arrow, .sk-sign)')].filter((e) => e.checkVisibility()).map((e) => { const whole = e.getBoundingClientRect(), row = e.closest('.sk-choices')?.getBoundingClientRect() ?? whole, left = Math.max(whole.left, row.left), b = new DOMRect(left, whole.top, Math.max(0, Math.min(whole.right, row.right) - left), whole.height), text = !e.matches('.sk-arrow, .sk-sign'); return { what: e.textContent.trim() || e.className.baseVal || 'sign', box: [b.x, b.y, b.width, b.height], colour: rgb(getComputedStyle(e)[text ? 'color' : 'stroke'] === 'none' ? getComputedStyle(e.querySelector('svg') ?? e).stroke : getComputedStyle(e)[text ? 'color' : 'stroke']), least: text ? 4.5 : 3 }; });
            document.documentElement.classList.add('qa-bare');
            return all.filter(({ box: [, , w] }) => w > 1); // a row that scrolls hides some
          });
          await page.waitForTimeout(250);
          const shot = (await page.screenshot()).toString('base64');
          const faults = await page.evaluate(async ([data, list]) => {
            document.documentElement.classList.remove('qa-bare');
            const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()), pen = new OffscreenCanvas(image.width, image.height).getContext('2d');
            pen.drawImage(image, 0, 0);
            const light = ([r, g, b]) => [r, g, b].map((v) => v / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
            return list.map(({ what, box: [x, y, w, h], colour, least }) => {
              const bytes = pen.getImageData(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))).data, ink = light(colour);
              let worst = Infinity;
              for (let i = 0; i < bytes.length; i += 4) { const ground = light(bytes.slice(i, i + 3)); worst = Math.min(worst, (Math.max(ink, ground) + 0.05) / (Math.min(ink, ground) + 0.05)); }
              return { what, worst, least };
            });
          }, [shot, spots]);
          n += faults.length;
          for (const f of faults) if (f.worst < f.least) miss(`${theme} ${hash || 'one lab'}${menu ? `, ${menu} open` : ''}, moment ${moment}: ${f.what} has ${f.worst.toFixed(2)}`);
        }
        if (menu) { await page.keyboard.press('Escape'); await page.waitForTimeout(400); }
      }
      return n;
    }))));
    return seen.every(Boolean) && seen.reduce((a, b) => a + b);
  },

  // ---- The small samples on the filter ------------------------------------------------
  // Like the Dock of macOS: the sample under the pointer grows most, those beside it less. Wide enough they stand in one
  // row, beside an open panel or on a smaller window in the opened menu.
  'room: the samples grow under the pointer': async (miss) => {
    // Every sample form at this moment: how large, how sharp, where its name and its button are, and what of the picture lies on a name.
    const look = (page) => page.evaluate(() => {
      const box = (e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }, meet = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0.5 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0.5;
      const textOf = (e) => { const r = document.createRange(); r.selectNodeContents(e); return box(r); };
      const menu = document.querySelector('.sk-forms'), forms = [...menu.querySelectorAll('.sk-choice')].sort((a, b) => a.offsetLeft - b.offsetLeft), row = menu.querySelector('.sk-choices').getBoundingClientRect();
      const words = [...menu.querySelectorAll('.sk-choices :is(.sk-title, [data-name])')].filter((e) => e.checkVisibility()).map((e) => ({ text: e.textContent.trim(), at: textOf(e) })), faults = [];
      const all = forms.map((button) => {
        const sign = button.querySelector('.sk-sign'), canvas = sign.querySelector('canvas'), at = box(sign), size = sign.offsetWidth, scale = (at[2] - at[0]) / size;
        if (canvas?.width) {
          const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height), per = canvas.width / (at[2] - at[0]);
          for (const { text, at: [l, t, r, b] } of words) {
            let hits = 0;
            for (let y = Math.max(t, at[1]) + 2; y < Math.min(b, at[3]) - 2; y++) for (let x = Math.max(l, at[0]); x < Math.min(r, at[2]); x++) if (data[(Math.floor((y - at[1]) * per) * canvas.width + Math.floor((x - at[0]) * per)) * 4 + 3] > 100) hits++;
            if (hits > 3) faults.push(`${button.dataset.domain} at ${scale.toFixed(2)} lies on "${text}" (${hits} points)`);
          }
        }
        return { form: button.dataset.domain, scale, bottom: at[3], top: at[1], button: box(button).map((v) => Math.round(v * 10) / 10).join(), centre: (box(button)[0] + box(button)[2]) / 2, middle: (box(button)[1] + box(button)[3]) / 2, seen: box(button)[0] >= row.left - 1 && box(button)[2] <= row.right + 1, sharp: canvas?.width ? canvas.width / (at[2] - at[0]) / devicePixelRatio : 0 };
      });
      words.forEach((a, i) => words.slice(i + 1).forEach((b) => { if (meet(a.at, b.at)) faults.push(`"${a.text}" and "${b.text}" overlap`); }));
      const pane = box(menu.querySelector('.sk-pane'));
      for (const { text, at } of words) if (menu.matches('.is-standing') && (at[0] < pane[0] + 5 || at[2] > pane[2] - 5)) faults.push(`"${text}" leaves the bar, or touches its edge`);
      return { all, faults, pane: pane.map(Math.round).join() };
    });
    let n = 0;
    const visit = async (locale, width, hash, theme = 'dark') => withPage({ room: true, theme, viewport: { width, height: 900 }, deviceScaleFactor: 2 }, async (page) => {
      const at = `${locale} ${width} ${hash}`;
      await goRoom(page, `${ROUTES[locale]}${hash}`);
      await page.waitForFunction(() => document.querySelectorAll('.sk-choice .has-sample').length === document.querySelectorAll('.sk-choice .sk-sign').length);
      const standing = await page.evaluate(() => document.querySelector('.sk-forms').matches('.is-standing'));
      if (!standing) { await page.hover('.sk-forms .sk-head'); await page.waitForTimeout(900); }
      const rest = await look(page), low = Math.max(...rest.all.map((s) => s.scale));
      if (low > 1.01) miss(`${at}: at rest one is ${low.toFixed(2)} times as large`);
      for (const [i, form] of rest.all.entries()) {
        if (!form.seen) continue;
        // On the sample itself, which is the start of a button in the row.
        await page.mouse.move(standing ? Number(form.button.split(',')[0]) + 22 : form.centre, form.middle); await page.waitForTimeout(450);
        await page.waitForFunction(() => { const c = document.querySelector('.sk-choice .is-grown canvas'); return c && c.width >= c.getBoundingClientRect().width * devicePixelRatio - 1; }, null, { timeout: 2000 }).catch(() => {});
        const now = await look(page), [me, one, two] = [0, 1, 2].map((d) => [now.all[i - d], now.all[i + d]].filter(Boolean).map((s) => s.scale));
        n++;
        if (me[0] < 1.65 || me[0] > 1.9) miss(`${at}: ${form.form} is ${me[0].toFixed(2)} times as large under the pointer`);
        if (one.some((s) => s < 1.1 || s > 1.5) || two.some((s) => s < 1.02 || s > 1.25)) miss(`${at}: beside ${form.form} they are ${[...one, ...two].map((s) => s.toFixed(2))}`);
        now.all.forEach((s, k) => {
          if (Math.abs(s.bottom - rest.all[k].bottom) > 1) miss(`${at}: ${s.form} does not grow upwards only`);
          if (s.button !== rest.all[k].button) miss(`${at}: the button of ${s.form} moves`);
          if (s.seen && s.sharp < 0.99) miss(`${at}: ${s.form} at ${s.scale.toFixed(2)} is drawn with ${s.sharp.toFixed(2)} of the points`);
        });
        if (now.pane !== rest.pane) miss(`${at}: the bar moves`);
        now.faults.forEach((f) => miss(`${at}, on ${form.form}: ${f}`));
        // At the far end of the first and the last button the others are pushed most.
        if (standing && (i === 0 || i === rest.all.length - 1)) for (const share of [0.05, 0.95]) {
          const [left, , right] = form.button.split(',').map(Number);
          await page.mouse.move(left + share * (right - left), form.middle); await page.waitForTimeout(450);
          (await look(page)).faults.forEach((f) => miss(`${at}, at ${share} of ${form.form}: ${f}`));
        }
        // What stands out above the bar takes no click from the room.
        const [x, y] = [form.centre, Number(now.pane.split(',')[1]) - 5];
        if (await page.evaluate(([a, b]) => !!document.elementFromPoint(a, b)?.closest('.sk-forms'), [x, y])) miss(`${at}: above the bar ${form.form} takes the click`);
      }
      return page.errors.forEach(miss);
    });
    await Promise.all([
      ...Object.keys(ROUTES).flatMap((locale, k) => [1512, 1366, 1280, 1024].map((width, i) => visit(locale, width, '', (i + k) % 3 ? 'dark' : 'light'))), visit('en', 1180, ''), visit('zh', 1180, ''), visit('en', 1512, '#drug'), visit('en', 1180, '#solids'), visit('en', 1512, '#films-measure'), visit('en', 1512, COMPUTATION[1], 'light'),
      // Along the row it goes without steps, and back to rest in a quarter of a second.
      withPage({ room: true }, async (page) => {
        await goRoom(page, '/stacks/');
        const { all } = await look(page), sizes = () => page.$$eval('.sk-choice .sk-sign', (l) => l.map((e) => e.getBoundingClientRect().width / e.offsetWidth));
        await page.mouse.move(all[1].centre, all[1].middle); await page.waitForTimeout(500);
        let before = await sizes();
        for (let x = all[1].centre + 6; x < all[3].centre; x += 6) {
          await page.mouse.move(x, all[1].middle); await page.waitForTimeout(200);
          const now = await sizes(), jump = Math.max(...now.map((s, i) => Math.abs(s - before[i])));
          if (jump > 0.12) miss(`6 pixels along the row one changes by ${jump.toFixed(2)}`);
          before = now;
          n++;
        }
        const back = page.evaluate(() => new Promise((done) => {
          const signs = [...document.querySelectorAll('.sk-choice .sk-sign')], largest = () => Math.max(...signs.map((e) => e.getBoundingClientRect().width / e.offsetWidth)), full = largest();
          let first = 0;
          requestAnimationFrame(function step(t) { if (!first && largest() < full - 0.002) first = t; if (first && largest() < 1.02) done(t - first); else if (first && t - first > 2000) done(2000); else requestAnimationFrame(step); });
        }));
        await page.mouse.move(all[1].centre, 300);
        const took = await back;
        if (took > 330 || took < 80) miss(`back to rest in ${took.toFixed(0)} ms`);
        // By key the one with the focus grows.
        await go(page, `/stacks/${COMPUTATION[0]}`); await page.waitForTimeout(800);
        await page.focus('.sk-forms .sk-head'); await page.keyboard.press('Enter'); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(700);
        const byKey = await page.evaluate(() => { const s = document.activeElement.querySelector('.sk-sign'); return s.getBoundingClientRect().width / s.offsetWidth; });
        if (Math.abs(byKey - 1.8) > 0.05) miss(`with the focus it is ${byKey.toFixed(2)} times as large`);
        await page.keyboard.press('Escape'); await goRoom(page, '/stacks/');
        // Paused it still grows, and is sharp.
        await page.click('#stacks-pause'); await page.mouse.move(all[2].centre, all[2].middle); await page.waitForTimeout(500);
        const paused = (await look(page)).all[2];
        if (paused.scale < 1.7 || paused.sharp < 0.99) miss(`paused: ${paused.scale.toFixed(2)} times as large, ${paused.sharp.toFixed(2)} of the points`);
      }),
      withPage({ room: true, reducedMotion: 'reduce' }, async (page) => {
        await goRoom(page, `/stacks/${COMPUTATION[0]}`); await page.hover('.sk-forms .sk-head'); await page.waitForTimeout(500);
        const button = page.locator('.sk-choice[data-domain="devices"]'), css = () => button.evaluate((b) => { const c = getComputedStyle(b); return c.backgroundColor + c.boxShadow; }), before = await css();
        await button.hover(); await page.waitForTimeout(300);
        n++;
        if ((await look(page)).all.some((s) => s.scale > 1.001)) miss('reduced motion: it grows');
        if (await css() === before) miss('reduced motion: no highlight');
      }),
      // A tapped one grows for a moment: in the row itself, and from the opened menu, which closes, on the button that stays.
      ...[[1366, 1024, ''], [390, 844, COMPUTATION[0]], [1366, 1024, COMPUTATION[0]]].map(([width, height, hash]) => withPage({ room: true, hasTouch: true, isMobile: true, viewport: { width, height } }, async (page) => {
        const at = `a tap at ${width} ${hash}`, form = hash ? cat.domains[1] : cat.domains[0];
        await goRoom(page, `/stacks/${hash}`);
        const standing = await page.evaluate(() => document.querySelector('.sk-forms').matches('.is-standing'));
        if (standing !== !hash) miss(`${at}: the forms stand open: ${standing}`);
        if (!standing) { await page.tap('.sk-forms .sk-head'); await page.waitForTimeout(700); }
        await page.waitForFunction(() => document.querySelectorAll('.sk-choice .has-sample').length === document.querySelectorAll('.sk-choice .sk-sign').length);
        // For every picture: the largest that is really seen, and whether it is drawn at that size.
        await page.evaluate(() => {
          window.seen = [];
          (function step(t) {
            const all = [...document.querySelectorAll('.sk-forms .sk-sign')].filter((e) => e.checkVisibility() && (e.closest('.sk-head') || getComputedStyle(e.closest('.sk-choice')).opacity > 0.8)).map((e) => ({ size: e.getBoundingClientRect().width / e.offsetWidth, form: e.dataset.sign, sharp: (e.querySelector('canvas')?.width ?? 0) / e.getBoundingClientRect().width / devicePixelRatio }));
            window.seen.push({ t, ...all.reduce((a, b) => (b.size > a.size ? b : a)) }); requestAnimationFrame(step);
          })(performance.now());
        });
        await page.tap(`.sk-choice[data-domain="${form}"]`); await page.waitForTimeout(1500);
        n++;
        const seen = await page.evaluate(() => window.seen), most = seen.reduce((a, b) => (b.size > a.size ? b : a)), large = seen.filter((s) => s.size > 1.15), long = large.length ? large.at(-1).t - large[0].t : 0;
        if (most.size < 1.3 || most.form !== form) miss(`${at}: ${most.form} as large as ${most.size.toFixed(2)}`);
        if (long < 120 || long > 700) miss(`${at}: large for ${long.toFixed(0)} ms`);
        if (seen.at(-1).size > 1.01) miss(`${at}: afterwards still ${seen.at(-1).size.toFixed(2)}`);
        page.errors.forEach(miss);
      })),
      // What closes while it is grown is at rest when it opens again: the bar makes way for the panel.
      withPage({ room: true }, async (page) => {
        await goRoom(page, '/stacks/');
        const { all } = await look(page), largest = () => page.$$eval('.sk-choice .sk-sign', (l) => Math.max(...l.map((e) => new DOMMatrix(getComputedStyle(e).transform).a)));
        for (const wait of [0, 500]) {
          await page.mouse.move(all[4].centre, all[4].middle); await page.waitForTimeout(500);
          if (await largest() < 1.7) miss('the pointer does not make it grow');
          // At once, as by a quick hand, and with the pointer at rest on the bar.
          await page.evaluate(() => document.querySelector('#stacks-labels [data-part="measure"]').click()); await page.waitForTimeout(wait);
          await page.mouse.move(5, 5); await page.evaluate(() => document.querySelector('#stacks-panel [data-close]').click()); await page.waitForTimeout(900);
          n++;
          if (await largest() > 1.01) miss(`closed while grown, after ${wait} ms: it stays at ${(await largest()).toFixed(2)}`);
        }
      }),
    ]);
    return n;
  },
  'room: a small sample for each form': async (miss) => {
    const forms = cat.domains;
    // The picture on each button, as numbers, and whether the flat sign shows.
    const signs = (page) => page.evaluate(() => [...document.querySelectorAll('.sk-choice .sk-sign')].map((sign) => {
      const canvas = sign.querySelector('canvas'), data = canvas?.width ? [...canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data] : [];
      return { form: sign.dataset.sign, data, flat: getComputedStyle(sign.querySelector('svg')).visibility === 'visible', wide: sign.getBoundingClientRect().width };
    }));
    const differ = (a, b) => { let n = 0; for (let i = 3; i < a.length; i += 4) if ([0, 1, 2, 3].some((c) => Math.abs(a[i - c] - b[i - c]) > 40)) n++; return n / (a.length / 4); };
    const changed = (a, b) => a.filter((s, i) => differ(s.data, b[i].data) > 0.005).map((s) => s.form).join();
    const wait = (page) => page.waitForFunction((count) => document.querySelectorAll('.sk-choice .has-sample').length === count, forms.length);
    let n = 0;
    await Promise.all([
      ...['dark', 'light'].map((theme) => withPage({ room: true, theme }, async (page) => {
        await page.addInitScript(() => { const real = HTMLCanvasElement.prototype.getContext, all = window.contexts = new Set(); HTMLCanvasElement.prototype.getContext = function (kind, ...more) { const made = real.call(this, kind, ...more); if (made && kind.startsWith('webgl')) all.add(made); return made; }; });
        await goRoom(page, '/stacks/'); await wait(page);
        const first = await signs(page);
        n += first.length;
        if (first.map((s) => s.form).join() !== forms.join()) miss(`${theme}: signs for ${first.map((s) => s.form)}`);
        for (const [i, s] of first.entries()) {
          const filled = s.data.filter((v, k) => k % 4 === 3 && v > 128).length / (s.data.length / 4);
          if (s.flat || s.wide < 28 || s.wide > 36 || filled < 0.15 || filled > 0.85) miss(`${theme} ${s.form}: flat sign ${s.flat}, ${s.wide} wide, ${filled.toFixed(2)} filled`);
          for (const o of first.slice(i + 1)) if (differ(s.data, o.data) < 0.2) miss(`${theme}: ${s.form} looks like ${o.form}`);
        }
        // Beside the glass it stands on, a good part of each has a contrast of 3 to 1. Not asked in Safari's engine, which draws no glass here.
        const bar = await page.locator('.sk-forms').boundingBox(), shot = (await page.screenshot({ clip: bar })).toString('base64');
        const clear = await page.evaluate(async ([data, bar]) => {
          const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()), pen = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true });
          pen.drawImage(image, 0, 0);
          const light = (d, i) => [0, 1, 2].map((c) => d[i + c] / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((sum, v, c) => sum + v * [0.2126, 0.7152, 0.0722][c], 0);
          return [...document.querySelectorAll('.sk-choice .sk-sign')].map((sign) => {
            const b = sign.getBoundingClientRect(), x = Math.round(b.x - bar.x), y = Math.round(b.y - bar.y), w = Math.round(b.width), seen = pen.getImageData(x, y, w, w).data, ground = light(pen.getImageData(6, y + (w >> 1), 1, 1).data, 0);
            const canvas = sign.querySelector('canvas'), drawn = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
            let all = 0, strong = 0;
            for (let i = 0; i < w * w; i++) {
              const at = Math.floor((i % w + 0.5) * canvas.width / w) + Math.floor((Math.floor(i / w) + 0.5) * canvas.height / w) * canvas.width, here = light(seen, i * 4);
              if (drawn[at * 4 + 3] < 200) continue;
              all++;
              if ((Math.max(here, ground) + 0.05) / (Math.min(here, ground) + 0.05) >= 3) strong++;
            }
            return { form: sign.dataset.sign, share: strong / all };
          });
        }, [shot, bar]);
        for (const { form, share } of clear) if (ENGINE === 'chrome' && !(share >= 0.4)) miss(`${theme} ${form}: only ${(100 * share).toFixed(0)}% of it differs 3 to 1 from the glass`);
        const contexts = await page.evaluate(() => window.contexts.size);
        if (contexts !== 1) miss(`${contexts} WebGL contexts`);
        await page.waitForTimeout(500);
        const later = await signs(page);
        if (changed(first, later) !== 'films') miss(`${theme}: with films chosen, these turn: ${changed(first, later)}`);
        // Under the pointer another one turns too, and faster than the chosen one.
        const turns = async () => (await roomInfo(page)).signs;
        await page.hover('[data-domain="devices"]', { force: true }); await page.waitForTimeout(100); const from = await turns(); await page.waitForTimeout(700); const to = await turns(), went = (f) => to[f].turn - from[f].turn;
        if (!(went('devices') > 1.5 * went('films') && went('films') > 0) || went('living')) miss(`${theme}: under the pointer devices turns ${went('devices')}, films ${went('films')}, living ${went('living')}`);
        await page.click('#stacks-pause'); await page.waitForTimeout(700); // until all are back at their size
        const paused = await signs(page); await page.waitForTimeout(400);
        if (changed(paused, await signs(page))) miss(`${theme}: paused, these turn: ${changed(paused, await signs(page))}`);
        await page.click('#theme-toggle'); await page.waitForTimeout(700);
        if (changed(paused, await signs(page)) !== forms.join()) miss(`${theme}: the other theme changes only ${changed(paused, await signs(page))}`);
        // Without the room the flat signs are back, at the same place.
        const places = () => page.$$eval('.sk-choice .sk-sign svg', (all) => all.map((e) => { const b = e.getBoundingClientRect(); return [b.x, b.y, b.width].join(); }).join(' ')), before = await places();
        await page.evaluate(() => document.querySelector('#stacks-canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
        await page.waitForTimeout(500);
        if ((await signs(page)).some((s) => !s.flat || s.data.length) || await places() !== before) miss(`${theme}: after a lost context the flat signs are not back in their places`);
        page.errors.forEach((e) => miss(e));
      })),
      withPage({ room: true, reducedMotion: 'reduce' }, async (page) => {
        await goRoom(page, '/stacks/'); await wait(page);
        const first = await signs(page);
        await page.hover('[data-domain="films"]'); await page.waitForTimeout(500);
        n++;
        if (changed(first, await signs(page))) miss(`reduced motion: these turn: ${changed(first, await signs(page))}`);
        // Twice another theme, the second time while the first pictures are still being made.
        for (const gap of [0, 15, 30, 45]) {
          await page.evaluate(async (ms) => { const button = document.querySelector('#theme-toggle'); button.click(); await new Promise((r) => setTimeout(r, ms)); button.click(); }, gap);
          await page.waitForTimeout(700);
          n++;
          if (changed(first, await signs(page))) miss(`another theme and back within ${gap} ms: ${changed(first, await signs(page))} keep the other colours`);
        }
      }),
      withPage({}, async (page) => {
        await go(page, '/stacks/');
        const flat = await signs(page);
        n += flat.length;
        if (flat.length !== forms.length || flat.some((s) => !s.flat || s.wide < 28)) miss('without WebGL a flat sign is missing');
      }),
    ]);
    return n;
  },

  // The sample in the room follows the form, above the stations that are still closed.
  'room: the sample in the room follows the form': (miss) => withPage({ room: true, reducedMotion: 'reduce' }, async (page) => {
    await goRoom(page, `/stacks/${COMPUTATION[0]}`);
    const shots = [];
    for (const hash of COMPUTATION) {
      await address(page, hash); await page.waitForTimeout(200);
      const { sample } = await roomInfo(page);
      if (sample !== cat.domains[COMPUTATION.indexOf(hash)]) miss(`${hash}: the room shows ${sample}`);
      const shot = await page.locator('#stacks-canvas').screenshot();
      for (const [i, other] of shots.entries()) { const d = await pixelsChanged(page, other, shot); if (d < 100) miss(`${hash} looks like ${COMPUTATION[i]}: ${d} pixels`); }
      shots.push(shot);
    }
    return shots.length;
  }),

  // What a highlight changes on the screen, in the light theme: enough pixels must differ 3 to 1 from what was there before.
  'room: highlights show in the light theme': async (miss) => {
    const RING = 0.75, FILL = 0.4; // of the way round a button; of what changes on a part
    const measure = async (page, before, after, box) => page.evaluate(async ([shots, [x, y, w, h]]) => {
      const [a, b] = await Promise.all(shots.map(async (data) => { const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()), pen = new OffscreenCanvas(image.width, image.height).getContext('2d'); pen.drawImage(image, 0, 0); return pen.getImageData(x, y, w, h).data; }));
      const light = (d, i) => [0, 1, 2].map((c) => d[i + c] / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((sum, v, c) => sum + v * [0.2126, 0.7152, 0.0722][c], 0);
      let changed = 0, strong = 0;
      for (let i = 0; i < a.length; i += 4) { const [p, q] = [light(a, i), light(b, i)], ratio = (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05); if (ratio > 1.05) changed++; if (ratio >= 3) strong++; }
      return { changed, strong, round: 2 * (w + h) };
    }, [[before, after].map((s) => s.toString('base64')), box.map(Math.round)]);
    const open = (address, use, width = 1512) => withPage({ room: true, theme: 'light', reducedMotion: 'reduce', viewport: { width, height: 900 } }, async (page) => { await goRoom(page, `/stacks/${address}`); await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await page.mouse.move(2, 400); await page.waitForTimeout(400); return use(page); });
    let n = 0;
    // A button: with the highlight and without it.
    const button = async (page, what, selector, on, off = () => page.mouse.move(2, 400)) => {
      const b = await page.locator(selector).first().boundingBox();
      await off(); await page.waitForTimeout(350); const before = await page.screenshot();
      await on(selector); await page.waitForTimeout(350); const after = await page.screenshot();
      const r = await measure(page, before, after, [b.x - 4, b.y - 4, b.width + 8, b.height + 8]);
      n++;
      if (r.strong < RING * r.round) miss(`${what}: ${r.strong} of ${r.round} pixels round it differ 3 to 1`);
      await off();
    };
    const hover = (page) => (sel) => page.locator(sel).first().hover();
    const chosen = async (page, what, selector, name) => button(page, what, `${selector}[${name}="true"]`, () => page.evaluate(([s, a]) => document.querySelector(`${s}[data-qa]`).setAttribute(a, 'true'), [selector, name]), () => page.evaluate(([s, a]) => { const e = document.querySelector(`${s}[data-qa]`) ?? document.querySelector(`${s}[${a}="true"]`); e.dataset.qa = ''; e.setAttribute(a, 'false'); }, [selector, name]));
    const inRoom = async (page, places) => {
      const spots = await spotsOf(page), canvas = await page.locator('#stacks-canvas').boundingBox();
      for (const place of places) {
        await page.mouse.move(2, 400); await page.waitForTimeout(200); const before = await page.locator('#stacks-canvas').screenshot();
        const [x, y] = spots[place][spots[place].length >> 1];
        await page.mouse.move(x, y); await page.waitForTimeout(250); const after = await page.locator('#stacks-canvas').screenshot();
        // Only where the part itself stands: its name changes too.
        const xs = spots[place].map((p) => p[0] - canvas.x), ys = spots[place].map((p) => p[1] - canvas.y), left = Math.min(...xs), top = Math.min(...ys);
        const r = await measure(page, before, after, [left, top, Math.max(...xs) - left + 1, Math.max(...ys) - top + 1]);
        n++;
        if (r.changed < 100 || r.strong < FILL * r.changed) miss(`${place} under the pointer: ${r.strong} of ${r.changed} changed pixels differ 3 to 1`);
      }
    };
    await Promise.all([
      open('', async (page) => {
        await inRoom(page, ['decide', 'make', 'measure', 'analyse', 'run', 'record', 'connect', 'move']);
        // The opening is held back, so that the closed filter itself is seen.
        await page.evaluate(() => { window.hold = (e) => { if (e.target.matches?.('.sk-menu')) e.stopImmediatePropagation(); }; addEventListener('pointerenter', window.hold, true); });
        await button(page, 'a closed filter under the pointer', '.sk-views .sk-head', async (sel) => { await page.hover(sel); if (await page.locator(sel).getAttribute('aria-expanded') !== 'false') miss('the filter opened, so its highlight was not measured'); });
        await page.evaluate(() => removeEventListener('pointerenter', window.hold, true));
        await button(page, 'a filter with the focus', '.sk-views .sk-head', async (sel) => { await page.locator(sel).evaluate((e) => e.focus()); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab'); }, async () => { await page.keyboard.press('Escape'); await page.evaluate(() => document.activeElement.blur()); });
        await chosen(page, 'the chosen sample form', '.sk-forms .sk-choice', 'aria-pressed');
      }),
      open(COMPUTATION[0], async (page) => {
        await inRoom(page, LAYERS_DOWN);
        await button(page, 'the name of a plate under the pointer', '#stacks-layers [data-layer="data"]', hover(page));
        await page.click('.sk-views .sk-head'); await page.mouse.move(300, 260); await page.waitForTimeout(400);
        await button(page, 'a view under the pointer', '[data-view="between"]', hover(page), () => page.hover('.sk-views .sk-head'));
        await chosen(page, 'the chosen view', '.sk-views .sk-choice', 'aria-pressed');
      }),
      open('#films-make', async (page) => {
        await button(page, 'an option under the pointer', '#stacks-panel [data-option="gas"]', hover(page));
        await button(page, 'the focus', '#stacks-panel [data-option="gas"]', async (sel) => { await page.keyboard.press('Shift'); await page.focus(sel); }, () => page.evaluate(() => document.activeElement.blur()));
      }),
    ]);
    return n;
  },

  'theme and language keep the choice': (miss) => withPage({}, async (page) => {
    await go(page, '/stacks/#films-measure-apart');
    await page.click('#theme-toggle');
    if (await page.evaluate(() => document.documentElement.dataset.theme) !== 'light') miss('the theme did not change');
    let v = await look(page);
    if (v.title !== words.en.options['films-measure-apart'] || !v.open) miss('the theme button closes the option');
    const links = () => page.$$eval('.lang-btn', (as) => as.map((a) => a.getAttribute('href')));
    const all = (await links()).length;
    for (const href of await links()) if (!href.endsWith('#films-measure-apart')) miss(`language link without the address: ${href}`);
    await page.click('.lang-btn[data-lang="en"]'); await settle(page); v = await look(page);
    if (!v.folded || !v.stageInView) miss('the link of the current language jumps to the list');
    await page.click('#stacks-panel [data-option="inline"]');
    if (!(await links()).every((href) => href.endsWith('#films-measure-inline'))) miss('language links do not follow a new choice');
    await page.click('.lang-btn[data-lang="ja"]');
    await page.waitForURL('**/ja/stacks/#films-measure-inline');
    await page.waitForSelector('#stacks-stage[data-ready]'); await settle(page); v = await look(page);
    if (v.title !== words.ja.options['films-measure-inline']) miss(`Japanese page shows "${v.title}"`);
    await page.keyboard.press('Escape');
    if ((await links()).some((href) => href.includes('#'))) miss('language links keep an old address');
    return all;
  }),

  'the domain filters the page': (miss) => withPage({}, async (page) => {
    await go(page, '/stacks/');
    let found = 0;
    const expect = async (what, wanted) => {
      await settle(page);
      const v = await look(page);
      found += v.domains.length;
      for (const [key, value] of Object.entries(wanted)) if (`${v[key]}` !== `${value}`) miss(`${what}: ${key} is ${v[key]}, expected ${value}`);
    };
    const all = cat.domains, last = all.at(-1);
    await expect('one lab', { domains: FILLED, domain: all[0], view: 'lab', hash: '' });
    const row = async () => {
      const head = page.locator('.sk-forms .sk-head'), closed = await head.isVisible();
      if (closed) { await head.click(); await page.waitForTimeout(400); }
      const text = await page.innerText('.sk-forms');
      // The pointer leaves too: resting there it opens the menu again, which then lies over its own button.
      if (closed) { await page.keyboard.press('Escape'); await page.mouse.move(5, 5); await page.waitForTimeout(400); }
      return text;
    };
    for (const name of Object.values(words.en.domains)) if (!(await row()).includes(name)) miss(`one lab: ${name} is not named`);
    // Back to another view: the focus goes to the form shown there, or to the views.
    for (const [view, wanted] of [['lab', all[0]], ['between', 'views']]) {
      await press(page, `button[data-view="${view}"]`);
      await press(page, 'button[data-view="computation"]');
      await press(page, `button[data-domain="${last}"]`);
      await page.goBack(); await page.goBack(); await settle(page);
      if (CLICK_FOCUSES && await focused(page) !== wanted) miss(`back from ${last} to ${view}: the focus is on ${await focused(page)}, expected ${wanted}`);
    }
    await go(page, '/stacks/');
    await press(page, 'button[data-view="computation"]');
    await expect('computation', { domains: all, domain: all[0], view: 'computation', hash: COMPUTATION[0] });
    for (const [i, d] of all.entries()) {
      await press(page, `button[data-domain="${d}"]`);
      await expect(d, { domain: d, view: 'computation', hash: COMPUTATION[i], title: words.en.domains[d], open: true });
    }
    for (const i of [...all.keys()].reverse().slice(1)) { await page.goBack(); await expect(`back to ${all[i]}`, { domain: all[i], view: 'computation', title: words.en.domains[all[i]] }); }
    await page.goBack(); await expect('back to one lab', { domain: all[0], view: 'lab', open: false });
    for (const _ of all) await page.goForward();
    await expect('forward again', { domain: last, view: 'computation' });
    await press(page, 'button[data-view="between"]');
    await expect('between labs', { domains: '', view: 'between' });
    await page.reload(); await page.waitForSelector('#stacks-stage[data-ready]');
    await press(page, 'button[data-view="computation"]');
    await expect('from between labs to computation', { domain: last, view: 'computation' });
    await press(page, 'button[data-view="between"]'); await page.goBack();
    await expect('back from between labs', { domain: last, view: 'computation' });
    await press(page, 'button[data-view="lab"]');
    await expect('the form last seen, in one lab', { domain: last, view: 'lab' });
    page.errors.forEach(miss);
    return found;
  }),

  // Another sample form keeps the view, the part and, where the new form has it, the option; else the one that its room shows.
  'another sample form keeps the place': (miss) => perLocale(miss, (locale, route) => withPage({ reducedMotion: 'reduce' }, async (page) => {
    const t = words[locale];
    let found = 0;
    for (const start of ['', '#films-decide-language-models', '#films-make-vacuum', '#films-move-mobile', '#films-record-public-deposit']) {
      await go(page, route + start);
      for (const d of [...cat.domains.slice(1), cat.domains[0]]) {
        const before = fromHash(await page.evaluate(() => location.hash), cat), own = before.part && cat.lab[d][before.part];
        const wanted = { ...before, domain: d, option: own ? (own.includes(before.option) ? before.option : cat.shown[d][before.part]) : null };
        await press(page, `button[data-domain="${d}"]`); await settle(page);
        const v = await look(page), note = await page.locator('[data-form-note="drug"]').isVisible();
        if (v.hash !== toHash(wanted, cat) || v.domain !== d || v.open !== !!before.part || (v.open && (v.head !== t.parts[before.part] || v.title !== titleOf(wanted, t)))) miss(`${locale} ${start} to ${d}: ${v.hash}, "${v.head}", "${v.title}"`);
        if (note !== (d === 'drug')) miss(`${locale} ${d}: the line on drug discovery is ${note ? 'shown' : 'missing'}`);
        found++;
      }
    }
    page.errors.forEach(miss);
    return found;
  })),

  'computation as a stack for each domain': (miss) => perLocale(miss, (locale, route) => withPage({}, async (page) => {
    await go(page, `${route}${COMPUTATION[0]}`);
    const t = words[locale];
    let found = 0;
    for (const d of stacks.computation) {
      await press(page, `button[data-domain="${d.id}"]`); await settle(page);
      const p = await page.evaluate(() => {
        // The full texts stand in the plain list; the panel is built from them and has a check of its own.
        document.querySelector('#stacks-list').hidden = false;
        const panel = document.querySelector(`#stacks-list [data-address="${location.hash.slice(1)}"]`), shown = (e) => e.checkVisibility() && e.getBoundingClientRect().height > 0;
        const text = (root, sel) => [...root.querySelectorAll(sel)].map((e) => e.textContent.trim());
        return {
          heads: [...panel.querySelectorAll('h2 [data-title], [data-half] > h3')].filter(shown).map((e) => e.textContent),
          empty: text(panel, '.sk-used-empty'), lead: text(panel, '.sk-lead p'), title: text(document, '#stacks-stack-title').join(),
          used: [...panel.querySelectorAll('.sk-used > li')].filter(shown).map((e) => ({ tags: text(e, '.sk-tag'), links: e.querySelectorAll('a[href^="http"]').length, software: text(e, '.sk-quiet').join(), text: e.textContent, form: text(e, '.sk-form').join() })),
          notes: text(panel, '[data-half] > .sk-quiet'), dates: [...panel.querySelectorAll('[data-half]')].map((e) => `${e.dataset.half} ${[...e.querySelectorAll('time')].map((x) => x.dateTime)}`),
          plates: text(document, '#stacks-layers button'), steps: text(document, '.sk-step'),
          layers: [...panel.querySelectorAll('details[data-layer]')].filter(shown).map((e) => ({ id: e.dataset.layer, head: e.querySelector('summary').textContent, open: e.open, text: e.textContent, items: [...e.querySelectorAll('li[data-item]')].map((i) => i.textContent), marked: e.querySelectorAll('.is-learned').length,
            groups: [...e.querySelectorAll('[data-split]:not([data-split=""])')].map((g) => ({
              name: g.querySelector('h4')?.textContent ?? '', none: text(g, '.sk-no-lab').join(), items: text(g, 'li[data-item] > p:first-child b'), others: [...g.querySelectorAll('.sk-other')].map((o) => text(o, ':scope > span').join(' ')), otherLinks: [...g.querySelectorAll('.sk-other .sk-source a')].map((a) => a.getAttribute('href')),
              uses: [...g.querySelectorAll('.sk-lab > li')].map((u) => ({ text: u.querySelector('p > span').textContent, loop: text(u, '.is-loop').join(), href: u.querySelector('a').getAttribute('href') })),
            })) })),
          dashed: [...document.querySelectorAll('#stacks-layers button.is-empty')].map((e) => e.dataset.layer),
        };
      });
      const at = `${locale} ${d.id}`, down = [...d.layers].reverse();
      found += p.used.length + p.layers.length + p.layers.flatMap((l) => l.items).length;
      if (p.heads.join() !== [t.domains[d.id], t.ui.howUsed, t.ui.available].join()) miss(`${at}: headings ${p.heads}`);
      if (p.lead.join('|') !== [t.ui.computationMeans, t.ui.computationWays].join('|')) miss(`${at}: the panel does not say what computation is and how it reaches the lab`);
      if (p.title !== t.ui.stackTitle) miss(`${at}: the title above the plates is "${p.title}"`);
      if (p.notes.join('|') !== [t.ui.howUsedNote, t.ui.availableNote, t.ui.fieldNote].join('|')) miss(`${at}: the notes under the headings are "${p.notes.join('", "')}"`);
      // A date stands with what was checked, never beside "Not checked yet".
      if (p.dates.join('|') !== [`used ${d.used.length ? d.checked : ''}`, `available ${d.checked}`].join('|')) miss(`${at}: the dates are ${p.dates.join('|')}`);
      if (p.plates.join() !== LAYERS_DOWN.map((id) => t.layers[id]).join()) miss(`${at}: the plates are named ${p.plates}`);
      if (p.steps.join() !== ['decide', 'make', 'measure', 'analyse', 'record'].map((id) => t.parts[id]).join()) miss(`${at}: the small lab names ${p.steps}`);
      if (p.used.length !== d.used.length) miss(`${at}: ${p.used.length} papers, expected ${d.used.length}`);
      if (p.empty.join() !== (d.used.length ? '' : d.unchecked ? t.ui.notChecked : t.ui.noPublished)) miss(`${at}: "${p.empty}" for ${d.used.length} papers`);
      p.used.forEach((u, i) => {
        const e = d.used[i] ?? {}, software = e.software?.length ? `${t.ui.softwareNamed} ${e.software.join(', ')}` : '';
        const tags = [{ electrons: t.ui.methodElectrons, phases: t.ui.methodPhases, motion: t.ui.methodMotion, metabolism: t.ui.methodMetabolism, kinetics: t.ui.methodKinetics, binding: t.ui.methodBinding, delivery: t.ui.methodDelivery }[e.method], { before: t.ui.whenBefore, during: t.ui.whenDuring, unstated: t.ui.whenUnstated, shared: t.ui.whenShared }[e.when]];
        if (u.tags.join() !== tags.join()) miss(`${at}: paper ${i + 1} has tags ${u.tags}, expected ${tags}`);
        if (u.form !== (e.form === d.id ? '' : e.form)) miss(`${at}: paper ${i + 1} has the form "${u.form}"`);
        if (u.software !== software) miss(`${at}: paper ${i + 1} has the line "${u.software}", expected "${software}"`);
        if (!u.links || !u.text.includes(e.text) || u.text.includes(t.ui.namedIn)) miss(`${at}: paper ${i + 1} has ${u.links} links or another text`);
      });
      if (p.layers.map((l) => l.id).join() !== LAYERS_DOWN.join()) miss(`${at}: layers ${p.layers.map((l) => l.id)}`);
      p.layers.forEach((l, i) => {
        const { items, id } = down[i] ?? { items: [] };
        if (!l.head.includes(t.layers[id]) || l.open || !l.text.includes(t.layerTexts[id])) miss(`${at} ${l.id}: "${l.head}", open ${l.open}`);
        if (l.items.length !== items.length || l.head.includes(t.ui.noSource) === items.length > 0) miss(`${at} ${l.id}: ${l.items.length} items shown, expected ${items.length}; "${l.head}"`);
        // What labs reported for this form first, with what the item did there; then the rest, with its papers for other forms.
        const split = splitLayer(down[i] ?? {}, d.id), url = (u) => stacks.sources[u.source].url;
        const wanted = !split ? [] : [[t.ui.reportedLab, split.reported], ...(split.field.length ? [[t.ui.usedField, split.field]] : [])].map(([name, list]) => ({
          name, none: list.length ? '' : t.ui.noLabPaper, items: list.map((x) => `${x.name}.`),
          others: list.flatMap((x) => otherForms(x, d.id)).map((o) => `${t.ui.reportedOther} ${t.domains[o.form]}`), otherLinks: list.flatMap((x) => otherForms(x, d.id)).flatMap((o) => o.uses).map(url),
          uses: list.flatMap((x) => (x.lab ?? []).filter((u) => u.form === d.id)).map((u) => ({ text: u.text, loop: u.loop ? t.ui.closedLoop : '', href: url(u) })),
        }));
        if (JSON.stringify(l.groups) !== JSON.stringify(wanted)) miss(`${at} ${l.id}: the groups are ${JSON.stringify(l.groups)}, expected ${JSON.stringify(wanted)}`);
        const inOrder = split ? [...split.reported, ...split.field] : items;
        if (l.items.some((x, n) => x.includes(inOrder[n].also?.some((a) => a.as) ? t.ui.rolePaper : t.ui.namedIn) === namedByLab(inOrder[n]))) miss(`${at} ${l.id}: an item does not say where it is named, or says it twice`);
        if (l.marked !== items.filter((x) => x.learned).length) miss(`${at} ${l.id}: ${l.marked} items marked as learned`);
      });
      if (p.dashed.join() !== down.filter((l) => !l.items.length).map((l) => l.id).join()) miss(`${at}: dashed plates ${p.dashed}`);
    }
    return found;
  })),

  // The panel with computation: the papers, the key one first, the seven layers as rows, and each layer as a section with its items
  // as options, on every screen by its plate too.
  async 'plates open their layer'(miss) {
    const loops = loopPapers(stacks), url = (u) => stacks.sources[u.source].url;
    const counts = await Promise.all([[DESKTOP, 'en'], [PHONE, 'en'], [DESKTOP, 'ko']].flatMap(([viewport, locale]) => stacks.computation.map((d) => withPage({ viewport, reducedMotion: 'reduce' }, async (page) => {
      const hash = toHash(computationOf(d.id), cat), t = words[locale];
      await go(page, `${ROUTES[locale]}${hash}`);
      const read = () => page.evaluate(() => {
        const panel = document.querySelector('#stacks-panel'), css = getComputedStyle(document.documentElement), head = panel.querySelector('h2').getBoundingClientRect(), texts = (sel) => [...panel.querySelectorAll(sel)].map((e) => e.textContent);
        return {
          head: panel.querySelector('h2').textContent, lead: panel.querySelector('.sk-lead').textContent.trim(), rows: texts('.sk-enter b'), papers: [...panel.querySelectorAll('.sk-paper')].map((e) => e.querySelector('.sk-source a').getAttribute('href')), texts: texts('.sk-paper p'),
          items: texts('[data-item] b'), shorts: texts('[data-item] > span > span[lang]'), learned: texts('.is-learned').length, open: [...panel.querySelectorAll('[data-item]')].findIndex((e) => e.getAttribute('aria-expanded') === 'true'), links: [...panel.querySelectorAll('.sk-body .sk-source a')].map((e) => e.getAttribute('href')),
          groups: texts('.sk-group > h4'), none: texts('.sk-no-lab, .sk-scroll > .sk-used-empty'), plates: [...document.querySelectorAll('#stacks-layers [aria-expanded="true"]')].map((e) => e.dataset.layer).join(), focus: panel.contains(document.activeElement),
          seen: head.top >= parseFloat(css.getPropertyValue('--shell-top')) - 1 && head.bottom <= innerHeight - parseFloat(css.getPropertyValue('--shell-bottom')) + 1,
        };
      });
      const at = `${locale} ${d.id} at ${viewport.width}`, whole = await read(), order = inReadingOrder(d.used.map((e) => ({ e, year: stacks.sources[e.source].year, loop: inLoop(e, loops) }))).map((x) => x.e);
      if (whole.head !== t.domains[d.id] || whole.lead !== t.ui.computationQuestion || whole.rows.join() !== LAYERS_DOWN.map((id) => t.layers[id]).join()) miss(`${at}: "${whole.head}", "${whole.lead}", rows ${whole.rows}`);
      if (whole.papers.join() !== order.map(url).join() || whole.texts.join('|') !== order.map((e) => e.short ?? e.text).join('|')) miss(`${at}: the papers are ${whole.papers}`);
      let opened = 0;
      for (const l of [...d.layers].reverse()) {
        await page.click(`#stacks-layers [data-layer="${l.id}"]`); await settle(page);
        const v = await read(), split = splitLayer(l, d.id), items = split ? [...split.reported, ...split.field] : l.items;
        if (v.head !== t.layers[l.id] || v.lead !== t.layerTexts[l.id] || v.plates !== l.id || !v.focus || !v.seen) miss(`${at}, ${l.id}: "${v.head}", plate ${v.plates}, focus ${v.focus}, in view ${v.seen}`);
        if (v.items.join('|') !== items.map((x) => x.name).join('|') || v.shorts.join('|') !== items.map((x) => x.short ?? x.text).join('|') || v.learned !== items.filter((x) => x.learned).length) miss(`${at}, ${l.id}: the items are ${v.items}`);
        if (items.length && v.open !== 0) miss(`${at}, ${l.id}: item ${v.open} is open first`);
        const wanted = items.flatMap((x) => [...(x.also ?? []).map(url), ...(x.lab ?? []).filter((u) => u.form === d.id).map(url), ...(namedByLab(x) ? [] : [url(x)]), ...otherForms(x, d.id).flatMap((o) => o.uses).map(url)]);
        if (v.links.toSorted().join() !== wanted.toSorted().join()) miss(`${at}, ${l.id}: the sources are ${v.links}, expected ${wanted}`);
        const groups = !split ? [] : [t.ui.reportedLab, ...(split.field.length ? [t.ui.usedField] : [])];
        if (items.length && v.groups.join() !== groups.join() || v.none.join() !== (!items.length ? t.ui.noSource : split && !split.reported.length ? t.ui.noLabPaper : '')) miss(`${at}, ${l.id}: groups ${v.groups}, "${v.none}"`);
        opened += v.items.length || v.none.length;
      }
      const address = await page.evaluate(() => location.hash);
      if (address !== hash) miss(`${at}: a layer changes the address to ${address}`);
      await page.click(`#stacks-layers [data-layer="${LAYERS_DOWN.at(-1)}"]`); await settle(page);
      if (await page.locator('#stacks-layers [aria-expanded="true"]').count()) miss(`${at}: a second click on the plate does not close its layer`);
      page.errors.forEach(miss);
      return opened;
    }))));
    if (!counts.every(Boolean)) miss('no layer opened on one of the screens');
    return counts.reduce((a, b) => a + b);
  },

  // No character that only the Simplified texts use may be left on the page.
  'Traditional Chinese': (miss) => withPage({}, async (page) => {
    await go(page, ROUTES['zh-Hant']);
    const characters = (locale) => new Set(JSON.stringify([words[locale], shell[locale]]));
    const hant = characters('zh-Hant');
    const simplified = [...characters('zh')].filter((c) => !hant.has(c) && /\p{Script=Han}/u.test(c));
    let checked = 0;
    const scan = async (where) => {
      const texts = await page.evaluate(() => {
        const out = [], walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode())
          if (n.textContent.trim() && !n.parentElement.closest('script, style, .lang-btn')) out.push(n.textContent.trim());
        for (const e of document.querySelectorAll('body *')) if (!e.matches('.lang-btn')) for (const a of ['aria-label', 'title', 'data-tip', 'alt']) if (e.hasAttribute(a)) out.push(e.getAttribute(a));
        return out;
      });
      checked += texts.length;
      for (const t of texts) { const left = simplified.filter((c) => t.includes(c)); if (left.length) miss(`${where}: ${left.join('')} in "${t.slice(0, 50)}"`); }
    };
    await scan('whole room');
    for (const { state, hash } of CHOICES) {
      await address(page, hash);
      const { title } = await look(page);
      if (title !== titleOf(state, words['zh-Hant'])) miss(`${hash}: "${title}"`);
      await scan(hash);
    }
    for (const { hash } of SHAPES) { await address(page, hash); await scan(hash); }
    return checked;
  }),

  'header on one row': (miss) => perLocale(miss, (locale, route) => withPage({}, async (page) => {
    await go(page, route);
    let items = 0;
    for (const width of [1025, 1080, 1099, 1100, 1280, 1339, 1340, 1440, 1512, 1600, 1719, 1720]) {
      await page.setViewportSize({ width, height: 900 }); await settle(page);
      const h = await page.evaluate(() => {
        const shown = (e) => e.checkVisibility() && e.getBoundingClientRect().width > 0;
        const all = (sel) => [...document.querySelectorAll(sel)].filter(shown);
        const row = all('.site-header .brand-h1, .view-nav a, .lang-btn, #theme-toggle, #nav-hamburger');
        const lines = (e) => { const r = document.createRange(); r.selectNodeContents(e); const y = [...r.getClientRects()].filter((x) => x.width > 1).map((x) => x.bottom); return Math.max(...y) - Math.min(...y) > 12; };
        const menu = all('.nav-cluster, #nav-hamburger').map((e) => e.getBoundingClientRect())[0];
        const brand = document.querySelector('.brand-lockup').getBoundingClientRect();
        return {
          n: row.length, links: all('.view-nav a').length, burger: all('#nav-hamburger').length,
          height: document.querySelector('.site-header').offsetHeight,
          wrapped: row.filter((e) => e.matches('.view-nav a, .brand-h1') && lines(e)).map((e) => e.textContent.trim()),
          second: !!menu && (menu.top >= brand.bottom || menu.height > 44),
          overflow: row.some((e) => e.getBoundingClientRect().right > innerWidth) || document.documentElement.scrollWidth > innerWidth,
          overlap: !!menu && menu.top < brand.bottom && menu.left < brand.right,
          stats: document.querySelector('.header-stats').checkVisibility(),
        };
      });
      items += h.n;
      const small = width < 1100;
      if (h.links !== (small ? 0 : 5) || h.burger !== (small ? 1 : 0)) miss(`${locale} at ${width}: ${h.links} views and ${h.burger} menu buttons shown`);
      if (h.second || h.overflow || h.overlap || h.wrapped.length) miss(`${locale} at ${width}: height ${h.height}, second row ${h.second}, overflow ${h.overflow}, overlap ${h.overlap}, wrapped ${h.wrapped.join(', ') || 'none'}`);
      if (h.stats !== (width >= 1720)) miss(`${locale} at ${width}: counts shown ${h.stats}`);
    }
    return items;
  })),

  'menu on small screens': (miss) => perLocale(miss, (locale, route) => withPage({}, async (page) => {
    await go(page, route);
    let items = 0;
    for (const [width, height] of [[320, 480], [320, 568], [667, 375], [390, 844], [1099, 700]]) {
      await page.setViewportSize({ width, height });
      await page.click('#nav-hamburger');
      await page.waitForTimeout(600);
      const m = await page.evaluate(() => {
        const menu = document.querySelector('.nav-cluster'), box = menu.getBoundingClientRect();
        const entries = [...menu.querySelectorAll('.view-nav a, .lang-btn, #theme-toggle')].filter((e) => e.checkVisibility());
        const reached = entries.filter((e) => { e.scrollIntoView({ block: 'nearest' }); const b = e.getBoundingClientRect(), hit = (y) => e.contains(document.elementFromPoint((b.left + b.right) / 2, y)); return b.top >= box.top && b.bottom <= box.bottom && hit(b.top + 3) && hit(b.bottom - 3); });
        return { n: entries.length, reached: reached.length, bottom: box.bottom, left: box.left, high: document.querySelector('.site-footer').getBoundingClientRect().top };
      });
      items += m.n;
      if (m.n !== 11) miss(`${locale} at ${width}x${height}: ${m.n} entries in the menu, expected 11`);
      if (m.reached !== m.n || m.bottom > m.high || m.left < 0) miss(`${locale} at ${width}x${height}: menu ends at ${m.bottom}, ${m.reached} of ${m.n} entries can be reached`);
      await page.click('#nav-hamburger');
      await page.waitForTimeout(250);
    }
    return items;
  })),

  // Small text needs a contrast of 4.5 to 1, large text 3 to 1.
  async 'text contrast'(miss) {
    const seen = await Promise.all(['dark', 'light'].map((theme) => withPage({ theme }, async (page) => {
      await go(page, '/stacks/');
      let n = 0;
      for (const hash of ['', '#films-connect-workarounds', '#tool-sila-2', '#tool-pidinst', '#films-measure', '#tool-uvo-cleaner-42', ...COMPUTATION, BETWEEN]) {
        await address(page, hash);
        await page.waitForTimeout(200);
        const r = await page.evaluate(() => {
          const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
          const rgba = (c) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data]; };
          const light = (c) => rgba(c).slice(0, 3).map((v) => v / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
          const ground = (e) => { for (; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (rgba(c)[3] === 255) return c; } return 'white'; };
          const texts = [...document.querySelectorAll('main *')].filter((e) => !e.closest('svg') && e.checkVisibility() && [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()));
          const low = texts.flatMap((e) => {
            const s = getComputedStyle(e), [a, b] = [light(s.color), light(ground(e))].sort((x, y) => y - x);
            const ratio = (a + 0.05) / (b + 0.05), size = parseFloat(s.fontSize);
            return ratio < (size >= 24 || (size >= 18.66 && s.fontWeight >= 700) ? 3 : 4.5) ? [`${ratio.toFixed(2)} for "${e.textContent.trim().slice(0, 40)}"`] : [];
          });
          return { n: texts.length, low: [...new Set(low)] };
        });
        n += r.n;
        r.low.forEach((x) => miss(`${theme} ${hash || 'whole room'}: ${x}`));
      }
      if (!n) miss(`${theme}: no text found`);
      return n;
    })));
    return seen.reduce((a, b) => a + b);
  },

  // Round the panel too, on a phone: with the room and with the flat drawing. A name counts with the area that answers around
  // it (`::after`). A link inside a sentence or in a line with a source may be smaller.
  'the page: large enough for a finger on a phone': async (miss) => {
    const counts = await Promise.all([true, false].flatMap((room) => ['en', 'zh', 'ja'].map((locale) => withPage({ room, viewport: PHONE, hasTouch: true, isMobile: true, reducedMotion: 'reduce' }, async (page) => {
      await goRoom(page, ROUTES[locale]);
      let n = 0;
      for (const [what, hash, open] of [['at first', ''], ['the forms open', '', '.sk-forms .sk-head'], ['the views open', '', '.sk-views .sk-head'], ['the tools unfolded', '', '#stacks-tools summary'], ['the check unfolded', '', '#stacks-check summary'], ['a part', '#films-make'], ['computation', COMPUTATION[0]], ['between labs', BETWEEN]]) {
        await address(page, hash || '#x');
        if (open) await page.evaluate((s) => document.querySelector(s).click(), open);
        await page.waitForTimeout(400);
        const { found, faults } = await page.evaluate(() => {
          const all = [...document.querySelectorAll('main :is(button, summary, input, a)')].filter((e) => !e.closest('#stacks-panel') && e.checkVisibility({ visibilityProperty: true, opacityProperty: true })), faults = [];
          const inText = (e) => e.matches('p:not(.sk-foot, #stacks-file) a, .sk-source a, .sk-map a');
          const boxes = all.filter((e) => !inText(e)).map((e) => {
            const b = e.getBoundingClientRect(), after = getComputedStyle(e, '::after'), [top, bottom] = after.content !== 'none' && after.position === 'absolute' ? [after.top, after.bottom].map((v) => Math.min(0, parseFloat(v) || 0)) : [0, 0];
            return { name: e.textContent.trim().slice(0, 30) || e.id, menu: !!e.closest('.sk-menu'), own: [b.left, b.right, b.top, b.bottom], high: b.height - top - bottom, top: b.top + top, bottom: b.bottom - bottom };
          });
          boxes.forEach((b, i) => {
            if (b.high < 43.9) faults.push(`${b.name} is ${b.high.toFixed(0)} high`);
            // What answers for one name never lies on another. An open filter lies over them on purpose.
            for (const o of boxes) if (o !== b && !o.menu && !b.menu && Math.min(b.own[1], o.own[1]) - Math.max(b.own[0], o.own[0]) > 1 && Math.min(b.bottom, o.own[3]) - Math.max(b.top, o.own[2]) > 1) faults.push(`${b.name} lies on ${o.name}`);
          });
          return { found: boxes.length, faults };
        });
        if (open?.includes('sk-head')) await page.keyboard.press('Escape');
        for (const f of new Set(faults)) miss(`${locale}, ${room ? 'room' : 'flat'}, ${what}: ${f}`);
        n += found;
      }
      if (!await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) miss('this is no touch screen');
      return n;
    }))));
    if (!counts.every(Boolean)) miss('nothing found on one of the pages');
    return counts.reduce((a, b) => a + b);
  },

  async 'layout and touch targets'(miss) {
    return perLocale(miss, (locale, route) => withPage({}, async (page) => {
      await go(page, route);
      let targets = 0;
      // In a low window the drawing is small, and two long names stand side by side in it.
      for (const [width, hash, height = 844] of [...[981, 1366].flatMap((w) => [768, 600].flatMap((h) => ['', '#films-make'].map((hash) => [w, hash, h]))), [320, ''], [320, COMPUTATION[0]], ...[390, 768, 1024, 1512].flatMap((w) => ['', '#films-decide-bayesian', '#films-connect-workarounds', '#films-measure', '#tool-sila-2', '#tool-uvo-cleaner-42', '#tool-isoplane-pixis', COMPUTATION[0], COMPUTATION.at(-1), BETWEEN].map((h) => [w, h]))]) {
        await page.setViewportSize({ width, height });
        await address(page, hash);
        // Everything unfolded in the panel, and the list A to Z below the room.
        if (hash === '#films-measure') await page.evaluate(() => {
          document.querySelectorAll('#stacks-panel [data-fold]').forEach((e) => e.click());
          document.querySelector('#stacks-tools').open = true;
        });
        // Without a window WebKit works out some sizes only for a picture, and gives old ones until then. The picture itself is right.
        if (ENGINE === 'webkit') await page.screenshot();
        const r = await page.evaluate(() => {
          const shown = (e) => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().height > 0;
          const box = (e) => e.getBoundingClientRect();
          const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
          const targets = [...document.querySelectorAll('main button, main summary, main :is(.sk-names, .sk-rows) a')].filter(shown);
          const labels = [...document.querySelectorAll('#stacks-labels button, #stacks-layers button')].filter(shown);
          const drawn = [...document.querySelectorAll('#stacks-stage svg [data-part]')].filter(shown);
          const stage = box(document.querySelector('#stacks-stage')), panel = document.querySelector('#stacks-panel');
          const faults = [];
          labels.forEach((l, i) => {
            const b = box(l);
            if (b.left < stage.left || b.right > stage.right || b.top < stage.top || b.bottom > stage.bottom) faults.push(`${l.textContent} leaves the stage`);
            if (!panel.hidden && hit(b, box(panel))) faults.push(`${l.textContent} is under the panel`);
            labels.slice(i + 1).forEach((o) => { if (hit(b, box(o))) faults.push(`${l.textContent} touches ${o.textContent}`); });
            // On the narrowest phone and in a low window the names reach a few pixels over the small drawings between them.
            if (innerWidth > 320 && innerHeight > 800) drawn.forEach((d) => { if (hit(b, box(d))) faults.push(`${l.textContent} covers the drawing of ${d.dataset.part}`); });
          });
          // The title stands above the first plate and touches nothing.
          const title = document.querySelector('#stacks-stack-title');
          if (shown(title)) {
            const range = document.createRange(); range.selectNodeContents(title);
            const b = box(range), plate = box(labels[0]);
            if (b.left < stage.left || b.right > stage.right || b.top < stage.top || b.bottom > plate.top) faults.push('the title of the plates is out of place');
            if (!panel.hidden && hit(b, box(panel))) faults.push('the title of the plates is under the panel');
            [...document.querySelectorAll('#stacks-stage svg :is([data-step], .fl-hub), .sk-step')].filter(shown).forEach((e) => { if (hit(b, box(e))) faults.push('the title of the plates covers the small lab'); });
          }
          // The two lines from the plates keep clear of the names and of each other.
          const lines = [...document.querySelectorAll('#stacks-stage svg .fl-feed')].filter((e) => e.checkVisibility()).map((path) => {
            const m = path.getScreenCTM(), length = path.getTotalLength();
            return Array.from({ length: 101 }, (_, i) => path.getPointAtLength(length * i / 100).matrixTransform(m));
          });
          const names = [...document.querySelectorAll('.sk-step')].filter(shown);
          lines.forEach((points, i) => {
            names.forEach((e) => { const b = box(e); if (points.some((p) => p.x > b.left - 3 && p.x < b.right + 3 && p.y > b.top - 3 && p.y < b.bottom + 3)) faults.push(`line ${i + 1} crosses ${e.textContent}`); });
            lines.slice(i + 1).forEach((other) => { if (points.some((p) => other.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 12))) faults.push('the two lines meet'); });
          });
          names.forEach((e, i) => names.slice(i + 1).forEach((o) => { if (hit(box(e), box(o))) faults.push(`${e.textContent} touches ${o.textContent}`); }));
          // Each line leaves a plate and ends at a drawing: the names on both sides.
          const near = (b, p) => p.x > b.left - 8 && p.x < b.right + 8 && p.y > b.top - 8 && p.y < b.bottom + 8;
          const ends = lines.map((points) => {
            const from = labels.find((e) => near(box(e), points[0])), to = [...document.querySelectorAll('#stacks-stage svg [data-step]')].filter(shown).find((e) => near(box(e), points.at(-1)));
            if (!to) return `${from?.textContent} > nothing`;
            const b = box(to), name = names.find((e) => box(e).left < b.right && box(e).right > b.left && box(e).top > b.top && box(e).top < b.bottom + 16);
            return `${from?.textContent} > ${name?.textContent}`;
          });
          return {
            ends: ends.join(), lines: lines.length, names: names.length, targets: targets.length, labels: labels.length, drawn: drawn.length, plates: [...document.querySelectorAll('#stacks-stage svg [data-plate]')].filter(shown).length, faults,
            low: targets.filter((e) => box(e).height < 35.9).map((e) => `${e.textContent.trim().slice(0, 30)} ${box(e).height}`),
            wide: document.documentElement.scrollWidth - innerWidth,
            spill: [...document.querySelectorAll('main *')].filter((e) => !e.closest('svg') && shown(e) && box(e).right > innerWidth + 1).length,
          };
        });
        const where = `${locale} ${width} by ${height} ${hash || 'whole room'}`;
        targets += r.targets;
        if (r.wide > 0 || r.spill) miss(`${where}: ${r.wide} px too wide, ${r.spill} elements over the edge`);
        r.low.forEach((x) => miss(`${where}: only ${x} px high`));
        r.faults.forEach((x) => miss(`${where}: ${x}`));
        const { layers, parts } = words[locale], ends = COMPUTATION.includes(hash) ? `${layers['lab-link']} > ${parts.decide},${layers.data} > ${parts.record}` : '';
        if (r.ends !== ends) miss(`${where}: the lines run ${r.ends}, expected ${ends}`);
        const wanted = COMPUTATION.includes(hash) ? [7, 0, 7, 2, 5] : hash === BETWEEN ? [0, 0, 0, 0, 0] : [8, 8, 0, 0, 0];
        if ([r.labels, r.drawn, r.plates, r.lines, r.names].join() !== wanted.join()) miss(`${where}: ${r.labels} names, ${r.drawn} drawn parts and ${r.plates} plates, ${r.lines} lines and ${r.names} names in the small lab, expected ${wanted}`);
      }
      return targets;
    }));
  },

  // ---- The 3D room ----------------------------------------------------------------
  'room: shows the state in the address': (miss) => withPage({ room: true, reducedMotion: 'reduce' }, async (page) => {
    await goRoom(page, '/stacks/');
    const states = [{ state: START, hash: '' }, ...CHOICES, CARDS[0]];
    for (const { hash } of states) {
      await address(page, hash);
      const shown = toHash((await roomInfo(page)).state, cat);
      if (shown !== hash) miss(`the room shows "${shown}" at "${hash}"`);
      const drawing = await onStage(page);
      if (drawing !== 'room') miss(`${hash || 'whole room'}: ${drawing || 'nothing'} on stage, expected the room`);
    }
    page.errors.forEach((e) => miss(e));
    return states.length;
  }),

  'room: fast clicks': (miss) => withPage({ room: true }, async (page) => {
    await goRoom(page, '/stacks/');
    await page.evaluate(() => {
      window.clicks = [];
      addEventListener('click', (e) => window.clicks.push({ part: e.target.closest('[data-part]')?.dataset.part, at: e.timeStamp, real: e.isTrusted }), true);
    });
    // With the mouse: first a name in the whole room, then names in the row under the open part.
    await page.click('#stacks-labels [data-part="decide"]');
    const row = await page.$$eval('#stacks-labels [data-part]', (all) => Object.fromEntries(all.map((e) => { const b = e.getBoundingClientRect(); return [e.dataset.part, [b.x + b.width / 2, b.y + b.height / 2]]; })));
    const wanted = ['measure', 'record', 'move', 'make'];
    for (const part of wanted) await page.mouse.click(...row[part]);
    const clicks = (await page.evaluate(() => window.clicks)).slice(1), took = clicks.at(-1).at - clicks[0].at;
    if (clicks.map((c) => c.part).join() !== wanted.join() || !clicks.every((c) => c.real)) miss(`clicked ${clicks.map((c) => c.part)}`);
    if (took > 300) miss(`the clicks took ${took.toFixed(0)} ms, more than 300`);
    await page.waitForTimeout(500);
    const last = openPart(START, 'make', cat), seen = await look(page), { state } = await roomInfo(page);
    if (seen.hash !== toHash(last, cat)) miss(`the address is ${seen.hash}`);
    if (seen.head !== words.en.parts.make || seen.title !== titleOf(last, words.en)) miss(`the panel shows ${seen.head}, ${seen.title}`);
    if (toHash(state, cat) !== toHash(last, cat)) miss(`the room shows ${toHash(state, cat)}`);
    page.errors.forEach((e) => miss(e));
    return clicks.length;
  }),

  // By its name and by a click on it, every part opens where it stands: it is what the camera looks at.
  async 'room: a part opens at its own station'(miss) {
    const counts = await Promise.all(['name', 'station'].map((by) => withPage({ room: true }, async (page) => {
      await goRoom(page, '/stacks/');
      // What each part showed at the moment of the click.
      await page.evaluate(() => addEventListener('click', () => { window.atClick = document.querySelector('#stacks-stage').room.info().shown; }, true));
      // The middle of what the names leave free. Sample transfer is a way, not a place: there it is the middle half.
      const middle = async (part) => {
        const [x, y, w] = await freeScene(page), h = await page.evaluate(() => document.querySelector('#stacks-labels').getBoundingClientRect().y) - y;
        const steps = part === 'move' ? [0.3, 0.4, 0.5, 0.6, 0.7] : [0.5];
        return steps.flatMap((fx) => steps.map((fy) => [x + fx * w, y + fy * h]));
      };
      let opened = 0;
      for (const part of PARTS) {
        if (by === 'name') await page.click(`#stacks-labels [data-part="${part}"]`);
        else {
          const box = await page.locator('#stacks-canvas').boundingBox(), places = [];
          for (let y = box.y + 10; y < box.y + box.height; y += 12) for (let x = box.x + 10; x < box.x + box.width; x += 12) places.push([x, y]);
          const free = await page.evaluate((list) => list.filter(([x, y]) => document.elementFromPoint(x, y)?.id === 'stacks-canvas'), places);
          const under = await partsUnder(page, free), on = free.filter((_, i) => under[i] === part);
          if (!on.length) { miss(`${part} cannot be found with the pointer`); continue; }
          await page.mouse.click(...on[on.length >> 1]);
        }
        await page.waitForTimeout(GLIDE);
        const seen = await look(page), { state } = await roomInfo(page), at = `${part} by its ${by}`;
        if (!seen.open || seen.head !== words.en.parts[part]) miss(`${at}: the panel says "${seen.head}"`);
        if (state.part !== part || state.option !== ((await page.evaluate(() => window.atClick))[part] ?? cat.shown[FILLED[0]][part])) miss(`${at}: the room shows ${state.part}, ${state.option}`);
        const looked = await partsUnder(page, await middle(part));
        if (!looked.includes(part)) miss(`${at}: the camera looks at ${looked[0]}`);
        await page.keyboard.press('Escape');
        const back = await page.evaluate(() => ({ hash: location.hash, focus: document.activeElement.dataset.part }));
        if (back.hash || back.focus !== part) miss(`after closing ${at}: address "${back.hash}", focus on ${back.focus ?? 'nothing'}`);
        await page.waitForTimeout(GLIDE);
        opened++;
      }
      await address(page, '#films-decide');
      await page.waitForTimeout(GLIDE);
      const [x, y, width] = await freeScene(page);
      const corners = [[x + 12, y + 90], [x + width - 12, y + 60]], under = await partsUnder(page, corners);
      if (under.every(Boolean)) miss('no place beside the parts to click on');
      else await page.mouse.click(...corners[under.findIndex((p) => !p)]);
      if ((await look(page)).open) miss('a click beside the parts does not close');
      return opened;
    })));
    return counts[0] && counts[1] && counts[0] + counts[1];
  },

  // From every option, by every name: the panel says what was clicked, and the camera looks at that part's own station.
  async 'room: every name from every option'(miss) {
    // From every option for a film; the stations stand in the same places for the other forms, so there from one way to make.
    const starts = CHOICES.filter(({ state }) => state.view === 'lab' && (state.domain === FILLED[0] || (state.part === 'make' && state.option === cat.lab[state.domain].make.at(-1)))), PAGES = 4;
    const counts = await Promise.all(Array.from({ length: PAGES }, (_, i) => withPage({ room: true }, async (page) => {
      await ownClock(page);
      await goRoom(page, '/stacks/');
      let clicks = 0;
      for (const { state: start, hash } of starts.filter((_, k) => k % PAGES === i)) for (const part of PARTS) {
        await address(page, hash);
        await run(page, 1);
        await page.evaluate((p) => document.querySelector(`#stacks-labels [data-part="${p}"]`).click(), part);
        await run(page, 2.5);
        const { state } = await roomInfo(page), seen = await look(page), at = `${part} from ${hash}`;
        if (seen.head !== words.en.parts[part] || state.part !== part) miss(`${at}: the panel says "${seen.head}"`);
        if (part === 'measure' && state.option !== (start.domain === 'films' && start.option === 'inline' ? 'inline' : ROOMS[start.domain].measure)) miss(`${at}: opens "${state.option}"`);
        if (part === 'move' && state.option === 'none') miss(`${at}: opens without a transfer`);
        // What lies in the middle of what the names leave free. Two stations in line share it, and a transfer is a way.
        const wide = part === 'move' || (state.domain === 'films' && state.option === 'inline'), steps = wide ? [0.3, 0.4, 0.5, 0.6, 0.7] : [0.5];
        const [x, y, w] = await freeScene(page), h = await page.evaluate(() => document.querySelector('#stacks-labels').getBoundingClientRect().y) - y, middle = steps.flatMap((fx) => steps.map((fy) => [x + fx * w, y + fy * h]));
        const under = await partsUnder(page, middle);
        if (!under.includes(part)) miss(`${at}: the camera looks at ${under[under.length >> 1]}`);
        clicks++;
      }
      page.errors.forEach((e) => miss(e));
      return clicks;
    })));
    const clicks = counts.reduce((a, b) => a + b);
    if (clicks !== starts.length * PARTS.length) miss(`${clicks} clicks`);
    return clicks;
  },

  async 'room: sound after the first press, as the visitor left it, and only while the room moves'(miss) {
    // A press beside everything, as a visitor may begin with.
    const press1 = (page) => page.mouse.click(4, 500);
    const contexts = (page) => page.evaluate(() => window.contexts.length);
    // An ear at the loudspeaker, and a count of what is connected.
    const listen = (page) => page.addInitScript(() => {
      window.connected = new Set();
      window.contexts = [];
      const { connect, disconnect } = AudioNode.prototype, Real = window.AudioContext;
      window.AudioContext = class extends Real { constructor(...all) { super(...all); window.contexts.push(this); } };
      AudioNode.prototype.connect = function (to, ...more) {
        window.connected.add(this);
        if (to instanceof AudioDestinationNode) { window.ear = new AnalyserNode(this.context, { fftSize: 2048 }); connect.call(this, window.ear); }
        return connect.call(this, to, ...more);
      };
      AudioNode.prototype.disconnect = function (...all) { window.connected.delete(this); return disconnect.apply(this, all); };
      window.loudness = () => { if (!window.ear || window.ear.context.state !== 'running') return 0; const list = new Float32Array(2048); window.ear.getFloatTimeDomainData(list); return Math.max(...list.map(Math.abs)); };
      window.loudest = (ms) => new Promise((done) => { let most = 0; const end = performance.now() + ms, look = setInterval(() => { most = Math.max(most, window.loudness()); if (performance.now() > end) { clearInterval(look); done(most); } }, 20); });
    });
    const SILENT = 0.0001, sounds = async (page, when) => { if (!(await page.evaluate(() => window.loudest(4500)) > 0.001)) miss(`${when}: nothing is heard`); };
    const silent = async (page, when) => { await page.waitForTimeout(200); const most = await page.evaluate(() => window.loudest(500)); if (most > SILENT) miss(`${when}: ${most.toFixed(4)} is heard`); };
    // A moment in which something sounds, so that silence says something.
    const loud = (page) => page.waitForFunction(() => window.loudness() > 0.001, null, { polling: 20, timeout: 12000 });
    const label = (page) => page.$eval('#stacks-sound', (b) => [b.innerText, b.getAttribute('aria-pressed')].join());
    // A busy computer tells the room late that it is out of view.
    const stopped = (page) => page.waitForFunction(() => !document.querySelector('#stacks-stage').room.info().moving, null, { polling: 20 });
    // Audio that is not needed takes no power: it rests, or is gone.
    const state = async (page, wanted, when) => { const states = await page.evaluate(() => window.contexts.map((c) => c.state)); if (states.at(-1) !== wanted || states.slice(0, -1).some((s) => s !== 'closed')) miss(`${when}: the audio is ${states}, expected ${wanted}`); };
    const { soundOn, soundOff } = words.en.ui;
    const counts = await Promise.all([
      withPage({ room: true }, async (page) => {
        const asked = [], warned = [];
        page.on('request', (r) => asked.push(r.url()));
        page.on('console', (m) => { if (/audio|sound/i.test(m.text())) warned.push(m.text()); });
        await listen(page);
        await goRoom(page, '/stacks/');
        await page.waitForTimeout(500);
        if (await label(page) !== `${soundOn},true`) miss(`at first the switch says ${await label(page)}`);
        // The words show the state; a screen reader hears a steady name and the state from the button.
        if (await page.getByRole('button', { name: words.en.ui.sound, exact: true, pressed: true }).count() !== 1) miss('the switch has no steady name');
        await page.locator('#stacks-labels [data-part="make"]').hover(); await page.mouse.move(5, 5); await page.waitForTimeout(1500);
        if (await contexts(page)) miss('audio was started before the first press');
        const early = asked.length;
        await press1(page);
        await sounds(page, 'after the first press');
        if (await label(page) !== `${soundOn},true`) miss(`after the first press it says ${await label(page)}`);
        if (asked.length === early) miss('the sounds were fetched before the first press');
        asked.filter((u) => !u.startsWith(`${BASE}/`) && !/^(data|blob):/.test(u)).forEach((u) => miss(`a request to ${u}`));
        await loud(page); await page.click('#stacks-pause'); await stopped(page); await silent(page, 'paused'); await state(page, 'suspended', 'paused');
        // Not even the hand is answered then.
        await page.locator('#stacks-labels [data-part="make"]').hover(); await silent(page, 'paused, on a name'); await page.mouse.move(5, 5);
        await state(page, 'suspended', 'paused, after a highlight');
        await page.click('#stacks-pause'); await sounds(page, 'played again');
        const hide = (hidden) => page.evaluate((h) => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, hidden);
        await loud(page); await hide(true); await stopped(page); await silent(page, 'hidden'); await state(page, 'suspended', 'hidden');
        await hide(false); await sounds(page, 'shown again');
        await loud(page); await scrollAway(page); await stopped(page); await silent(page, 'out of view'); await state(page, 'suspended', 'out of view');
        await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
        await press(page, '[data-view="between"]'); await sounds(page, 'between labs');
        if (!await page.locator('#stacks-sound').isVisible()) miss('no sound switch between labs');
        await press(page, '[data-view="lab"]');
        await loud(page); await page.click('#stacks-sound'); await silent(page, 'switched off'); await state(page, 'closed', 'switched off');
        if (await label(page) !== `${soundOff},false`) miss(`switched off it says ${await label(page)}`);
        await page.click('#stacks-sound'); await loud(page);
        await page.emulateMedia({ reducedMotion: 'reduce' }); await stopped(page); await silent(page, 'with reduced motion');
        if (await page.locator('#stacks-sound').isVisible()) miss('a sound switch with reduced motion');
        await page.emulateMedia({ reducedMotion: 'no-preference' }); await loud(page);
        // Another option: the long hum of the last one ends, before the first drop falls.
        await address(page, '#films-make-vacuum'); await loud(page);
        await page.click('#stacks-panel [data-option="solution"]'); await silent(page, 'another option');
        await sounds(page, 'the other option');
        await address(page, ''); await loud(page);
        await page.evaluate(() => document.querySelector('#stacks-stage').room.destroy()); await silent(page, 'after the room was lost'); await state(page, 'closed', 'after the room was lost');
        await page.reload();
        await page.waitForFunction(() => document.querySelector('#stacks-stage').room?.info().whole);
        if (await label(page) !== `${soundOn},true`) miss('switched on, the next visit begins without sound');
        await page.click('#stacks-sound'); await page.waitForTimeout(300);
        if (await contexts(page)) miss('a first press that switches sound off starts audio');
        await page.reload();
        await page.waitForFunction(() => document.querySelector('#stacks-stage').room?.info().whole);
        await press1(page); await page.waitForTimeout(500);
        if (await label(page) !== `${soundOff},false` || await contexts(page)) miss('switched off, the next visit has sound');
        if (warned.length) miss(`the console warns: ${warned[0]}`);
        page.errors.forEach((e) => miss(e));
        return 17;
      }),
      // The first press is answered itself, by hand and by key.
      ...['mouse', 'key'].map((how) => withPage({ room: true }, async (page) => {
        await listen(page);
        await goRoom(page, '/stacks/');
        const name = page.locator('#stacks-labels [data-part="make"]');
        if (how === 'mouse') await name.click(); else { await name.focus(); await page.keyboard.press('Enter'); }
        await page.waitForFunction(() => document.querySelector('#stacks-stage').room.info().sound.touches?.select === 1, null, { timeout: 3000 }).catch(() => miss(`the first press by ${how} is not heard`));
        return 1;
      })),
      // With reduced motion it is off until a visitor chooses; hidden or out of view the first press stays silent.
      withPage({ room: true, reducedMotion: 'reduce' }, async (page) => {
        await listen(page);
        await goRoom(page, '/stacks/');
        await press1(page); await page.waitForTimeout(300);
        if (await page.$eval('#stacks-sound', (b) => b.getAttribute('aria-pressed')) !== 'false' || await contexts(page)) miss('reduced motion: sound is on');
        return 1;
      }),
      withPage({ room: true }, async (page) => {
        await listen(page);
        await goRoom(page, '/stacks/');
        await scrollAway(page); await stopped(page);
        await press1(page); await page.waitForTimeout(600);
        await silent(page, 'a first press out of view'); await state(page, 'suspended', 'a first press out of view');
        return 1;
      }),
      // Where the switch is not shown nothing can sound, so nothing starts, also with sound kept on.
      withPage({ room: true, reducedMotion: 'reduce' }, async (page) => {
        await listen(page);
        await page.addInitScript(() => localStorage.setItem('sdl-stacks-sound', 'on'));
        await goRoom(page, '/stacks/');
        await page.waitForTimeout(500);
        if (await page.locator('#stacks-sound').isVisible()) miss('a switch where nothing sounds');
        await press1(page); await page.waitForTimeout(500);
        if (await contexts(page)) miss('audio is started where nothing sounds');
        return 1;
      }),
      ...Object.entries(ROUTES).map(([locale, route]) => withPage({ room: true }, async (page) => {
        await listen(page);
        await goRoom(page, route);
        const { ui } = words[locale] ?? {}, said = await label(page);
        if (ui ? said !== `${ui.soundOn},true` : !said.endsWith(',true')) miss(`${locale}: at first the switch says ${said}`);
        await page.click('#stacks-sound');
        if (ui ? await label(page) !== `${ui.soundOff},false` : (await label(page)).split(',')[0] === said.split(',')[0]) miss(`${locale}: switched off it says ${await label(page)}`);
        return 1;
      })),
      withPage({ room: true }, async (page) => {
        await listen(page);
        await ownClock(page);
        await goRoom(page, '/stacks/');
        await press1(page);
        await loud(page);
        // Many rounds, much faster than they are heard: nothing may pile up, not even then.
        const rounds = async (n) => { for (let i = 0; i < n; i++) { await run(page, 17); await page.waitForTimeout(100); } await page.click('#stacks-pause'); await page.waitForTimeout(500); const left = await page.evaluate(() => window.connected.size); await page.click('#stacks-pause'); return left; };
        const first = await rounds(2), later = await rounds(6);
        if (later > first) miss(`from ${first} connected nodes after 2 rounds to ${later} after 8`);
        // With a part open, only that one: this one makes no sound at all.
        await address(page, '#films-connect');
        await page.waitForTimeout(300);
        await run(page, 17);
        const { sound } = await roomInfo(page);
        if (sound.sounding) miss(`${sound.sounding} sounds of other parts while one is open`);
        await address(page, '#films-measure');
        await loud(page);
        page.errors.forEach((e) => miss(e));
        return 2;
      }),
      // An error in the sound ends the sound, never the room.
      ...['play', 'hush'].map((where) => withPage({ room: true }, async (page) => {
        await listen(page);
        await goRoom(page, '/stacks/');
        await press1(page);
        await loud(page);
        if (where === 'play') {
          await page.evaluate(() => { window.OscillatorNode = window.AudioBufferSourceNode = class { constructor() { throw new Error('made up'); } }; });
          await page.waitForFunction(() => document.querySelector('#stacks-sound').getAttribute('aria-pressed') === 'false', null, { timeout: 12000 }).catch(() => miss('an error in a sound: the switch stays on'));
        } else {
          await page.evaluate(() => { AudioParam.prototype.linearRampToValueAtTime = () => { throw new Error('made up'); }; });
          await page.click('#stacks-pause');
        }
        await page.waitForTimeout(300);
        if (await onStage(page) !== 'room') { miss(`an error in ${where}: the room went with the sound`); return 1; }
        if (await label(page) !== `${soundOff},false`) miss(`an error in ${where}: the switch says ${await label(page)}`);
        await silent(page, `an error in ${where}`); await state(page, 'closed', `an error in ${where}`);
        if (where === 'hush') await page.click('#stacks-pause');
        if (!(await passed(page, 400) > 0.1)) miss(`an error in ${where}: the room stands still`);
        page.errors.forEach((e) => miss(e));
        return 1;
      })),
      // Without audio there is no switch; audio that will not start puts it back.
      withPage({ room: true }, async (page) => {
        await page.addInitScript(() => { delete window.AudioContext; });
        await goRoom(page, '/stacks/');
        if (await page.locator('#stacks-sound').isVisible()) miss('a switch without audio');
        if (!await page.locator('#stacks-pause').isVisible()) miss('no pause button without audio');
        page.errors.forEach((e) => miss(e));
        return 1;
      }),
      withPage({ room: true }, async (page) => {
        await page.addInitScript(() => { window.AudioContext = class { constructor() { throw new Error('made up'); } }; });
        await goRoom(page, '/stacks/');
        await press1(page);
        await page.waitForTimeout(300);
        if (await label(page) !== `${soundOff},false`) miss('the switch stays on without audio');
        if (await onStage(page) !== 'room') miss('the room went with the sound');
        page.errors.forEach((e) => miss(e));
        return 1;
      }),
    ]);
    return counts.reduce((a, b) => a + b);
  },

  'room: begins to change soon after it is seen': (miss) => withPage({ room: true }, async (page) => {
    await ownClock(page);
    await goRoom(page, '/stacks/');
    const first = {};
    for (const part of Object.keys(VARIETY)) first[part] = cat.shown[FILLED[0]][part];
    const changes = [];
    for (let i = 0; i < 60 && changes.length < 2; i++) {
      const { shown, time } = await roomInfo(page);
      for (const part of Object.keys(first)) if (shown[part] !== first[part] && !changes.some(([p]) => p === part)) changes.push([part, time]);
      await run(page, 0.2);
    }
    if (!(changes[0]?.[1] <= 4.6)) miss(`the first change after ${changes[0]?.[1]} s`);
    if (!(changes[1]?.[1] <= 10.3)) miss(`the second part after ${changes[1]?.[1]} s`);
    return changes.length;
  }),

  // Sounds that answer the hand: for a highlight, a choice and closing. The steps are not counted.
  'room: sounds for the hand': (miss) => withPage({ room: true }, async (page) => {
    await goRoom(page, '/stacks/');
    const touches = async () => { const { touches: t } = (await roomInfo(page)).sound; return t && { ...t }; };
    // What one act of the visitor adds.
    const adds = async (what, wanted, act) => {
      await page.waitForTimeout(180);
      const before = await touches();
      await act();
      await page.waitForTimeout(120);
      const after = await touches(), got = Object.fromEntries(Object.keys(after).map((k) => [k, after[k] - before[k]]));
      for (const [kind, n] of Object.entries({ hover: 0, select: 0, close: 0, ...wanted })) if (n !== null && got[kind] !== n) miss(`${what}: ${got[kind]} of ${kind}, expected ${n}`);
    };
    const name = (part) => page.locator(`#stacks-labels [data-part="${part}"]`);
    await name('make').hover();
    if (await touches()) miss('sounds for the hand before the first press');
    await page.mouse.click(4, 500);
    await page.waitForFunction(() => document.querySelector('#stacks-stage').room.info().sound.touches);
    await page.mouse.move(5, 5);
    await page.waitForTimeout(2500); // until the view stands still
    await adds('onto a name', { hover: 1 }, () => name('make').hover());
    await adds('within the same name', {}, async () => { const b = await name('make').boundingBox(); for (let i = 0; i < 6; i++) await page.mouse.move(b.x + 8 + i * 5, b.y + 12, { steps: 2 }); });
    // A station: one tick on it, none while moving about on it.
    const { x, y, width, height } = await page.locator('#stacks-canvas').boundingBox(), spots = [];
    for (let j = 1; j < 30; j++) for (let i = 1; i < 60; i++) spots.push([x + width * i / 60, y + height * j / 30]);
    const free = await page.evaluate((list) => list.filter(([a, b]) => document.elementFromPoint(a, b)?.id === 'stacks-canvas'), spots), under = await partsUnder(page, free), on = free.filter((_, i) => under[i] === 'analyse'), [px, py] = on[on.length >> 1];
    await page.mouse.move(5, 5);
    await page.waitForTimeout(1500);
    await adds('onto a station', { hover: 1 }, () => page.mouse.move(px, py));
    await adds('within the same station', {}, async () => { for (let i = 0; i < 8; i++) await page.mouse.move(px + i, py + (i % 3)); });
    // Sweeping: at most about ten a second.
    const swept = await touches(), began = Date.now();
    while (Date.now() - began < 1500) for (const part of ['decide', 'measure', 'run', 'make']) await name(part).hover();
    const ticks = (await touches()).hover - swept.hover, most = (Date.now() - began) / 100 + 1;
    if (ticks < 4 || ticks > most) miss(`${ticks} ticks while sweeping, expected at most ${most.toFixed(0)}`);
    await page.mouse.move(5, 5);
    await adds('onto a filter', { hover: 1 }, () => page.hover('.sk-views .sk-head'));
    await page.waitForTimeout(400);
    await adds('the view that is there already', { hover: null }, () => page.click('[data-view="lab"]'));
    await page.mouse.move(5, 5);
    await page.waitForTimeout(600);
    await page.click('.sk-views .sk-head');
    await adds('another view', { select: 1, hover: null }, () => page.click('[data-view="computation"]'));
    await page.mouse.move(5, 5);
    await adds('back in the history', {}, () => page.goBack());
    await page.waitForTimeout(1800);
    await adds('a finger over a name', {}, () => name('make').dispatchEvent('pointerover', { pointerType: 'touch', bubbles: true }));
    await name('make').hover();
    await adds('a part opens', { select: 1, hover: null }, () => page.mouse.down().then(() => page.mouse.up()));
    const gas = await page.$$eval('#stacks-panel [data-option]:not([aria-current="true"])', (all) => `#stacks-panel [data-option="${all.at(-1).dataset.option}"]`); // one that is not open yet
    await adds('onto an option', { hover: 1 }, () => page.hover(gas));
    await adds('another option', { select: 1 }, () => page.click(gas));
    await adds('the open option folds', { close: 1 }, () => page.click(gas));
    await adds('and opens', { select: 1 }, () => page.click(gas));
    await page.mouse.move(5, 5);
    if (!CLICK_FOCUSES) await page.focus(gas);
    await adds('focus by key', { hover: 1 }, () => page.keyboard.press('Shift+Tab'));
    await adds('focus by itself', {}, () => page.evaluate(() => document.querySelector('#stacks-panel [data-option="vacuum"]').focus()));
    await adds('closing', { close: 1 }, () => page.keyboard.press('Escape'));
    // The card of a tool, over its part.
    await address(page, '#films-connect');
    const more = page.locator('#stacks-panel .sk-last [data-fold]').first();
    await adds('a row unfolds', { select: 1, hover: null }, () => more.click()); await adds('and folds', { close: 1, hover: null }, () => more.click());
    await more.click(); await page.waitForTimeout(500);
    const tool = page.locator('#stacks-panel .sk-last a[href^="#tool-"]:visible').first();
    await adds('a tool card opens', { select: 1, hover: null }, () => tool.click());
    await adds('a tool card closes', { close: 1, hover: null }, () => page.click('#stacks-panel [data-close]'));
    // An error in them ends the sound, not the choice.
    await page.evaluate(() => { window.OscillatorNode = class { constructor() { throw new Error('made up'); } }; });
    await page.keyboard.press('Escape');
    await name('make').click();
    await page.waitForTimeout(200);
    if ((await look(page)).head !== words.en.parts.make || await onStage(page) !== 'room') miss('an error in a sound for the hand stops the choice or the room');
    if ((await roomInfo(page)).sound.on) miss('the sound stays on after an error');
    page.errors.forEach((e) => miss(e));
    return 24;
  }),

  // Drawn by the browser without a loudspeaker: every option by itself, and whole rounds.
  'room: every sound is there, soft and without a click': (miss) => withPage({}, async (page) => {
    const [looks, times, sound] = ['looks', 'timing', 'sound'].map((name) => readFileSync(new URL(`../../src/scripts/stacks/room/${name}.js`, import.meta.url), 'utf8'));
    await load(page, '/stacks/');
    const faults = await page.evaluate(async ({ code, options, arrangements, others }) => {
      const { createSound, cues, arrangement, ROOM, TOUCHES } = await import(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))), RATE = 48000, out = [];
      let alones = 0;
      const render = async (room, round) => {
        const context = new OfflineAudioContext(2, RATE * 19, RATE), play = createSound(context, { most: Infinity });
        play.play({ room, round, from: 0, to: 17, end: null });
        const buffer = await context.startRendering();
        return [0, 1].map((c) => buffer.getChannelData(c));
      };
      // The answers to the hand: a highlight is much softer than a choice, and none begins or ends with a jump.
      const peaks = {};
      for (const kind of Object.keys(TOUCHES)) {
        const context = new OfflineAudioContext(1, RATE * 0.4, RATE);
        createSound(context).touch(kind);
        const s = (await context.startRendering()).getChannelData(0).map(Math.abs), first = s.findIndex((x) => x > 1e-5), last = s.findLastIndex((x) => x > 1e-5);
        peaks[kind] = 20 * Math.log10(Math.max(...s));
        if (Math.max(...s.slice(first, first + 12), ...s.slice(last - 12, last + 1)) > 0.01 || last > RATE * 0.2) out.push(`${kind}: a jump, or too long`);
      }
      if (!(peaks.hover > -50 && peaks.hover < peaks.select - 8 && peaks.close < -14 && peaks.select < -14)) out.push(`the hand: ${JSON.stringify(peaks)}`);
      const jobs = [...options.map(([part, option]) => [`${part} ${option}`, arrangement(part, option)]), ...arrangements.map((some) => [Object.values(some).join(' '), { ...ROOM, ...some }]), ['with computation', { ...ROOM, fed: true }], ...others.map(([name, room]) => [name, room])];
      for (const [name, room] of jobs) for (const round of [1, 2]) {
        const sides = await render(room, round), list = cues(room, round);
        const most = Math.max(...sides.map((s) => s.reduce((a, b) => Math.max(a, Math.abs(b)), 0)));
        if (20 * Math.log10(most) > peaks.select) out.push(`${name}: peak ${(20 * Math.log10(most)).toFixed(1)} dB, louder than a click`);
        const between = (from, to) => { let peak = 0; for (const s of sides) for (let i = Math.max(0, Math.round(from * RATE)); i < to * RATE; i++) peak = Math.max(peak, Math.abs(s[i])); return peak; };
        for (const { part, at, length } of list) if (between(at, at + length) < 0.00013) out.push(`${name}: ${part} at ${at.toFixed(2)} is silent`);
        // Each sound by itself, also those that others cover: it comes from nothing and goes to nothing.
        await Promise.all([...new Set(list.map((c) => c.at))].map(async (at) => {
          const longest = Math.max(...list.filter((c) => c.at === at).map((c) => c.length));
          const alone = new OfflineAudioContext(2, Math.ceil(RATE * (longest + 0.1)), RATE);
          createSound(alone, { most: Infinity }).play({ room, round, from: at, to: at + 1e-9, end: null });
          const buffer = await alone.startRendering(), few = RATE * 0.00025;
          for (const c of [0, 1]) {
            const s = buffer.getChannelData(c).map(Math.abs), first = s.findIndex((x) => x > 1e-5), last = s.findLastIndex((x) => x > 1e-5);
            if (Math.max(...s.slice(first, first + few)) > 0.012) out.push(`${name}: the sound at ${at.toFixed(2)} begins with a jump`);
            if (Math.max(...s.slice(last - few, last + 1)) > 0.0007 || last > RATE * (longest + 0.03)) out.push(`${name}: the sound at ${at.toFixed(2)} ends with a jump, or late`);
            alones++;
          }
        }));
        for (let t = 0; t < 18.5; t += 0.1) if (!list.some((c) => c.at < t + 0.1 && c.at + c.length + 0.05 > t) && between(t, t + 0.1) > 0.0001) out.push(`${name}: a sound without a cause at ${t.toFixed(1)}`);
        if (between(18.6, 19) > 0.0001) out.push(`${name}: it does not end`);
      }
      return { n: alones + 3, out };
    }, { code: [looks, times, sound].map((file) => file.replace(/^import .*$/gm, '')).join('\n'), others: Object.keys(ROOMS).slice(1).flatMap((form) => ['make', 'move', 'decide'].flatMap((part) => cat.lab[form][part].map((option) => [`${form} ${part} ${option}`, { ...ROOMS[form], form, [part]: option, inside: false }]))).filter((_, i) => i % 3 === 0), options: ['decide', 'make', 'move', 'measure', 'analyse'].flatMap((part) => cat.lab[FILLED[0]][part].map((o) => [part, o])),
      arrangements: [{ make: 'solution', move: 'track' }, { make: 'solution', move: 'arm', analyse: 'prediction' }, { make: 'vacuum', move: 'vacuum', analyse: 'images' }, { make: 'gas', move: 'mobile', analyse: 'one-score', decide: 'language-models' }] });
    faults.out.forEach((f) => miss(f));
    return faults.n;
  }),

  // With no part open, the room shows other options every round. Measure and all names keep their places.
  async 'room: shows the variety by itself'(miss) {
    const VARIED = Object.keys(VARIETY), shownIn = async (page) => (await roomInfo(page)).shown;
    const nameplates = (page) => page.$$eval('#stacks-labels [data-part]', (all) => all.map((e) => e.style.getPropertyValue('--at')).join());
    const counts = await Promise.all([
      withPage({ room: true }, async (page) => {
        await ownClock(page);
        await countHeld(page);
        await goRoom(page, '/stacks/');
        const seen = Object.fromEntries(PARTS.map((p) => [p, new Set()])), places = await nameplates(page), { x, y, width, height } = await page.locator('#stacks-canvas').boundingBox();
        const spots = [], find = async () => partsUnder(page, spots);
        for (let j = 1; j < 24; j++) for (let i = 1; i < 40; i++) spots.push([x + width * i / 40, y + height * j / 24]);
        const steps = ['make', 'measure', 'analyse', 'decide', 'run', 'record', 'connect'], before = await find();
        let settled;
        for (let i = 0; i < 26 * 4; i++) {
          await run(page, 4.25); // four looks in a round
          for (const [part, option] of Object.entries(await shownIn(page))) seen[part].add(option);
          if (i === 14 * 4 - 1) settled = await heldBy(page); // everything has been drawn, also what is seen for a moment only
          if (i > 23) continue;
          if (await nameplates(page) !== places) miss(`names moved, round ${i / 4}`);
          const now = await find();
          // What stands in front of another part may change with the options, but no station leaves its place.
          for (const part of steps) if (!before.some((p, k) => p === part && now[k] === part)) miss(`${part} left its place, round ${i / 4}`);
        }
        for (const part of VARIED) if (VARIETY[part].some((o) => !seen[part].has(o))) miss(`${part} showed only ${[...seen[part]]}`);
        if ([...seen.measure].join() !== cat.shown[FILLED[0]].measure) miss(`Measure showed ${[...seen.measure]}`);
        const after = await heldBy(page);
        for (const [kind, n] of Object.entries(after)) if (n > settled[kind]) miss(`${kind}: from ${settled[kind]} after 14 rounds to ${n} after 26`);
        page.errors.forEach((e) => miss(e));
        return VARIED.length;
      }),
      withPage({ room: true }, async (page) => {
        await ownClock(page);
        await goRoom(page, '/stacks/');
        let clicks = 0;
        for (const [i, part] of [...VARIED, 'measure', ...VARIED].entries()) {
          await run(page, 13 + i % 3);
          // By its name, or as a click on the station does it; read in the same moment, because time goes on.
          const before = await page.evaluate(([p, byName]) => {
            const stage = document.querySelector('#stacks-stage'), { shown } = stage.room.info();
            if (byName) document.querySelector(`#stacks-labels [data-part="${p}"]`).click(); else stage.dispatchEvent(new CustomEvent('stacks:open', { detail: { part: p } }));
            return shown;
          }, [part, i % 2 === 0]);
          const { state, shown } = await roomInfo(page), seen = await look(page);
          if (state.part !== part || state.option !== before[part]) miss(`${part} showed ${before[part]} and opened on ${state.option}`);
          if (seen.hash !== `#films-${part}-${before[part]}`) miss(`the address of ${part}: ${seen.hash}`);
          if (JSON.stringify(shown) !== JSON.stringify(before)) miss(`opening ${part} changed ${JSON.stringify(before)} to ${JSON.stringify(shown)}`);
          await run(page, 40);
          if (JSON.stringify(await shownIn(page)) !== JSON.stringify(before)) miss(`with ${part} open the room goes on`);
          const after = await page.evaluate(() => {
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
            return document.querySelector('#stacks-stage').room.info();
          });
          if (after.state.part || JSON.stringify(after.shown) !== JSON.stringify(before)) miss(`closing ${part} changes the room`);
          clicks++;
        }
        await run(page, 40);
        await page.click('#stacks-pause');
        const held = await shownIn(page);
        await run(page, 60);
        if (JSON.stringify(await shownIn(page)) !== JSON.stringify(held)) miss('the room goes on while paused');
        // An address without an option opens the marked one, whatever the room shows.
        await address(page, '#films-make');
        if ((await roomInfo(page)).state.option !== cat.shown[FILLED[0]].make) miss('an address without an option does not open the marked one');
        page.errors.forEach((e) => miss(e));
        return clicks;
      }),
      withPage({ room: true, reducedMotion: 'reduce' }, async (page) => {
        await ownClock(page);
        await goRoom(page, '/stacks/');
        const first = JSON.stringify(await shownIn(page));
        await run(page, 60);
        await address(page, '#films-make-gas');
        await address(page, '');
        if (JSON.stringify(await shownIn(page)) !== first) miss('the room varies with reduced motion');
        await page.click('#stacks-labels [data-part="make"]');
        if ((await roomInfo(page)).state.option !== cat.shown[FILLED[0]].make) miss('with reduced motion a name does not open the marked option');
        return 1;
      }),
    ]);
    return counts.reduce((a, b) => a + b);
  },

  // The first picture that is seen holds the shapes of its own room and no others, whatever the address opens.
  async 'room: the first picture shows only its own shapes'(miss) {
    const paths = [...FILLED.map((form) => `#${form}`), '', '#films-move-vacuum', '#films-measure', '#films-computation', '#between'], motions = ['no-preference', 'reduce'];
    const counts = await Promise.all(paths.flatMap((path) => motions.map((reducedMotion) => withPage({ room: true, reducedMotion }, async (page) => {
      await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
        const canvas = document.querySelector('#stacks-canvas'), watch = new MutationObserver(() => {
          if (canvas.hidden) return;
          watch.disconnect();
          window.first = document.querySelector('#stacks-stage').room?.info().strays ?? ['nothing to ask']; // still before this picture is on the screen
        });
        watch.observe(canvas, { attributes: true, attributeFilter: ['hidden'] });
      }));
      await goRoom(page, `/stacks/${path}`);
      await page.waitForFunction(() => window.first, null, { timeout: 20000 });
      const strays = await page.evaluate(() => window.first);
      if (strays.length) miss(`${path || 'the page'}, ${reducedMotion}: ${strays.length} shapes: ${strays.slice(0, 4)}`);
      page.errors.forEach((e) => miss(e));
      return 1;
    }))));
    return counts.reduce((a, b) => a + b);
  },

  // The view turns a little with the mouse, also while the room is paused, and never with a finger or reduced motion.
  async 'room: the view follows the mouse'(miss) {
    const canvasBox = (page) => page.locator('#stacks-canvas').boundingBox();
    // Where the names stand says how the view is turned: they stay with their parts.
    const nameplates = (page) => page.$$eval('#stacks-labels [data-part]', (all) => all.map((e) => e.style.getPropertyValue('--at')).join());
    // Until the names have stood still for a while; a busy computer takes longer.
    const settled = async (page) => { for (let i = 0, last = null; i < 40; i++) { const now = await nameplates(page); if (now === last) return; last = now; await page.waitForTimeout(500); } };
    const counts = await Promise.all([
      withPage({ room: true }, async (page) => {
        await goRoom(page, '/stacks/');
        await page.click('#stacks-pause');
        await page.mouse.move(5, 5);
        await settled(page);
        const { x, y, width, height } = await canvasBox(page), first = await nameplates(page), looks = new Set([first]);
        for (const [fx, fy] of [[0.03, 0.82], [0.97, 0.85], [0.03, 0.18], [0.8, 0.03]]) { // the corners, beside the filters: on a button the view holds still
          await page.mouse.move(x + fx * width, y + fy * height);
          await page.waitForTimeout(60);
          const soon = await nameplates(page);
          await settled(page);
          const there = await nameplates(page);
          if (soon === there) miss(`${fx}, ${fy}: the view jumps, or stands still`);
          looks.add(there);
          const faults = await page.evaluate(() => {
            const list = [...document.querySelectorAll('#stacks-labels [data-part], #stacks-pause')].map((e) => [e.textContent, e.getBoundingClientRect()]);
            return list.flatMap(([a, b], i) => list.slice(i + 1).filter(([, c]) => b.left < c.right && c.left < b.right && b.top < c.bottom && c.top < b.bottom).map(([other]) => `${a} touches ${other}`));
          });
          faults.forEach((f) => miss(`${fx}, ${fy}: ${f}`));
        }
        if (looks.size < 5) miss(`${looks.size - 1} different views for four corners`);
        // It comes to rest: soon nothing is drawn any more. The last bit of the way is too short to move a name by a pixel, so
        // the names stand still a little earlier, and on a busy computer that bit takes longer.
        const pictures = () => page.evaluate(() => new Promise((done) => {
          const real = WebGL2RenderingContext.prototype.clear;
          let n = 0;
          WebGL2RenderingContext.prototype.clear = function (...all) { n++; return real.apply(this, all); };
          setTimeout(() => { WebGL2RenderingContext.prototype.clear = real; done(n); }, 400);
        }));
        let drawn = await pictures();
        for (let i = 0; i < 20 && drawn; i++) drawn = await pictures();
        if (drawn || await pictures()) miss('a paused room goes on drawing after the view has settled');
        // On a name the view holds still.
        const name = await page.locator('#stacks-labels [data-part="run"]').boundingBox();
        await page.mouse.move(name.x + name.width / 2, name.y + name.height / 2);
        const held = await nameplates(page);
        await page.waitForTimeout(400);
        if (await nameplates(page) !== held) miss('the names move under the pointer');
        await page.mouse.move(5, 5);
        await settled(page);
        if (await nameplates(page) !== first) miss('the view does not come back when the mouse has left');
        return 4;
      }),
      // An open part stays whole and clear of the names, wherever the mouse is.
      withPage({ room: true }, async (page) => {
        await goRoom(page, '/stacks/');
        const open = ['decide', 'make', 'measure', 'analyse', 'move'];
        for (const part of open) {
          await address(page, `#films-${part}`);
          await page.waitForTimeout(GLIDE);
          const [x, y, width, height] = await freeScene(page);
          for (const [fx, fy] of [[0.02, 0.5], [0.98, 0.5], [0.5, 0.02]]) {
            await page.mouse.move(x + fx * width, y + fy * height);
            await page.waitForTimeout(900);
            const edge = [];
            for (let i = 0; i <= 40; i++) edge.push([x + 2 + (width - 4) * i / 40, y + 2], [x + 2, y + 2 + (height - 4) * i / 40], [x + width - 2, y + 2 + (height - 4) * i / 40]);
            const names = await page.$$eval('#stacks-labels [data-part]', (all) => all.flatMap((e) => { const b = e.getBoundingClientRect(); return [[b.left, b.top], [b.right, b.top]]; }));
            if ((await partsUnder(page, edge)).includes(part)) miss(`${part} leaves the stage with the mouse at ${fx}, ${fy}`);
            if ((await partsUnder(page, names)).includes(part)) miss(`${part} lies under the names with the mouse at ${fx}, ${fy}`);
          }
        }
        return open.length;
      }),
      // A click hits what is seen there, also while the view still moves.
      withPage({ room: true }, async (page) => {
        await goRoom(page, '/stacks/');
        const { x, y, width, height } = await canvasBox(page), corners = { analyse: [[0.1, 0.45], [0.42, 0.98], [0.98, 0.02]], make: [[0.4, 0.05], [0.65, 0.5], [0.02, 0.98]] };
        for (const [part, [[x1, y1], [x2, y2], far]] of Object.entries(corners)) {
          await page.mouse.move(x + far[0] * width, y + far[1] * height);
          await page.waitForTimeout(1500);
          const places = [];
          for (let py = y1; py < y2; py += 0.02) for (let px = x1; px < x2; px += 0.01) places.push([x + px * width, y + py * height]);
          const free = await page.evaluate((list) => list.filter(([a, b]) => document.elementFromPoint(a, b)?.id === 'stacks-canvas'), places), under = await partsUnder(page, free), on = free.filter((_, i) => under[i] === part);
          await page.mouse.click(...on[on.length >> 1]);
          const { state } = await roomInfo(page);
          if (state.part !== part) miss(`a click on ${part} from the far corner opens ${state.part}`);
          await page.keyboard.press('Escape');
          await page.waitForTimeout(GLIDE);
        }
        return 2;
      }),
      withPage({ room: true, hasTouch: true }, async (page) => {
        await goRoom(page, '/stacks/');
        const { x, y, width, height } = await canvasBox(page), first = await nameplates(page);
        for (const pointerType of ['touch', 'pen']) {
          await page.evaluate(([clientX, clientY, type]) => document.querySelector('#stacks-canvas').dispatchEvent(new PointerEvent('pointermove', { clientX, clientY, pointerType: type, bubbles: true })), [x + 0.95 * width, y + 0.9 * height, pointerType]);
          await page.waitForTimeout(400);
          if (await nameplates(page) !== first) miss(`the view follows a ${pointerType}`);
        }
        return 2;
      }),
      withPage({ room: true, reducedMotion: 'reduce' }, async (page) => {
        await goRoom(page, '/stacks/');
        const { x, y, width, height } = await canvasBox(page), first = await nameplates(page);
        await page.mouse.move(x + 0.95 * width, y + 0.9 * height);
        await page.waitForTimeout(400);
        if (await nameplates(page) !== first) miss('the view follows the mouse with reduced motion');
        return 1;
      }),
    ]);
    return counts.reduce((a, b) => a + b);
  },

  async 'room: the flat drawing stays without WebGL, and comes back when it is lost'(miss) {
    const hasFlat = async (page, when) => {
      if (await onStage(page) !== 'flat') miss(`${when}: ${await onStage(page) || 'nothing'} on stage`);
      if (await page.locator('#stacks-pause').isVisible()) miss(`${when}: the pause button stays`);
      await page.click('#stacks-labels [data-part="measure"]');
      const seen = await look(page);
      if (!seen.open || seen.head !== words.en.parts.measure) miss(`${when}: the panel does not open`);
      page.errors.forEach((e) => miss(`${when}: ${e}`));
    };
    await withPage({}, async (page) => { await goRoom(page, '/stacks/'); await hasFlat(page, 'without WebGL'); });
    // Nobody waits for a room that cannot come: without WebGL its script, the largest file of the page, is not asked for.
    await withPage({}, async (page) => {
      let asked = 0;
      await page.route('**/*.js', async (route) => { const answer = await route.fetch(), body = await answer.text(); if (/WebGLRenderer/.test(body)) { asked++; return; } await route.fulfill({ response: answer, body }); });
      await load(page, '/stacks/');
      await page.waitForSelector('.sk-scene:not(.is-loading)', { timeout: 5000 }).catch(() => {});
      await hasFlat(page, 'without WebGL, on a slow line');
      if (asked) miss('without WebGL the script of the room is asked for');
    });
    await withPage({ room: true }, async (page) => {
      await goRoom(page, '/stacks/');
      if (await onStage(page) !== 'room') miss('there was no room to lose');
      await page.evaluate(() => document.querySelector('#stacks-canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
      await page.waitForTimeout(300);
      await hasFlat(page, 'after losing it');
      if (await page.evaluate(() => document.querySelector('#stacks-stage').room)) miss('the page holds on to a lost room');
    });
    // A call that throws: from the first picture on, or once the room runs.
    for (const from of ['the first picture', 'a later picture']) await withPage({ room: true }, async (page) => {
      await page.addInitScript((broken) => {
        window.broken = broken;
        for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced']) {
          const real = WebGL2RenderingContext.prototype[name];
          WebGL2RenderingContext.prototype[name] = function (...all) { if (window.broken) throw new Error('made up'); return real.apply(this, all); };
        }
        // The flat drawing may not go before there is a picture.
        window.gone = 0;
        addEventListener('DOMContentLoaded', () => new MutationObserver(() => { if (document.querySelector('.has-room')) window.gone++; }).observe(document.querySelector('.sk-scene'), { attributes: true }));
      }, from === 'the first picture');
      await goRoom(page, '/stacks/');
      if (from === 'the first picture') { if (await page.evaluate(() => window.gone)) miss('the flat drawing went before there was a picture'); }
      else {
        if (await onStage(page) !== 'room') miss('there was no room to break');
        await page.evaluate(() => { window.broken = true; });
      }
      await page.waitForTimeout(300);
      await hasFlat(page, `an error in ${from}`);
      if (await page.evaluate(() => document.querySelector('#stacks-stage').room)) miss(`an error in ${from}: the page holds on to the room`);
    });
    return 5;
  },

  // The page has its drawing surface before the script of the room is there, so the browser can take it away in between.
  async 'room: WebGL is lost while the script of the room is loading'(miss) {
    const CASES = { 'once': 'room', 'for good': 'flat', 'the script fails': 'flat' };
    await Promise.all(Object.entries(CASES).map(([fate, wanted]) => withPage({ room: true }, async (page) => {
      let asked, come;
      const held = new Promise((done) => { asked = done; }), wait = new Promise((done) => { come = done; }), said = [];
      page.on('console', (m) => { if (['warning', 'error'].includes(m.type())) said.push(m.text()); });
      await page.route('**/*.js', async (route) => {
        const answer = await route.fetch(), body = await answer.text();
        if (/WebGLRenderer/.test(body)) { asked(); await wait; if (fate === 'the script fails') return route.abort(); }
        return route.fulfill({ response: answer, body });
      });
      await load(page, '/stacks/');
      await held;
      await page.evaluate((all) => {
        window.first = document.querySelector('#stacks-canvas').getContext('webgl2');
        if (all === 'the script fails') return;
        window.first.getExtension('WEBGL_lose_context').loseContext();
        if (all === 'for good') HTMLCanvasElement.prototype.getContext = function () { return this === window.first.canvas ? window.first : null; };
      }, fate);
      come();
      await page.waitForFunction((room) => { const stage = document.querySelector('#stacks-stage'); return room ? stage.room?.info().whole : 'room' in stage; }, wanted === 'room', { timeout: 20000 }).catch(() => miss(`${fate}: the page still waits after 20 s`));
      await settle(page);
      if (await onStage(page) !== wanted) miss(`${fate}: ${await onStage(page) || 'nothing'} on stage instead of ${wanted}`);
      if (!await page.evaluate(() => window.first.isContextLost())) miss(`${fate}: the page keeps a context that nobody uses`);
      const note = said.join(' | ');
      if (fate === 'once' && note) miss(`${fate}: the console says "${note}"`);
      if (fate === 'for good' && !/flat drawing takes its place.*WebGL was lost/s.test(note)) miss(`${fate}: the console says "${note}"`);
      if (fate === 'the script fails' && !/could not be loaded; the flat drawing takes its place/.test(note)) miss(`${fate}: the console says "${note}"`);
      await page.click('#stacks-labels [data-part="measure"]');
      if (!(await look(page)).open) miss(`${fate}: the panel does not open`);
      page.errors.forEach((e) => miss(`${fate}: ${e}`));
    })));
    return Object.keys(CASES).length;
  },

  'room: gives back what it took': (miss) => withPage({ room: true }, async (page) => {
    await countHeld(page);
    await goRoom(page, '/stacks/');
    await address(page, '#films-move-vacuum');
    await page.waitForTimeout(500);
    // Without a small sample on its way from the graphics card: its buffer would go only with the context.
    await page.click('#stacks-pause');
    await page.waitForTimeout(200);
    const before = await heldBy(page);
    if (!(before.Program > 10 && before.Buffer > 100 && before.Texture > 10)) miss(`little to give back: ${JSON.stringify(before)}`);
    await page.evaluate(() => { const { room } = document.querySelector('#stacks-stage'); room.destroy(); room.destroy(); });
    await page.waitForTimeout(100);
    const after = await heldBy(page);
    // What three keeps to itself (empty textures, shaders for shadows, three framebuffers) goes with the context.
    const own = { Texture: 5, Program: 4, Framebuffer: 3 };
    for (const [kind, n] of Object.entries(after)) if (n > (own[kind] ?? 0)) miss(`${n} of ${before[kind]} not deleted: ${kind}`);
    if (!await page.evaluate(() => document.querySelector('#stacks-canvas').getContext('webgl2').isContextLost())) miss('the canvas keeps its context');
    if (await onStage(page) !== 'flat') miss(`${await onStage(page) || 'nothing'} on stage`);
    page.errors.forEach((e) => miss(e));
    return Object.values(before).reduce((a, b) => a + b);
  }),

  async 'room: stands still for reduced motion'(miss) {
    const hashes = ['', ...PARTS.map((p) => `#films-${p}`), COMPUTATION[0], BETWEEN];
    await Promise.all(['dark', 'light'].map((theme) => withPage({ room: true, reducedMotion: 'reduce', theme }, async (page) => {
      await goRoom(page, '/stacks/');
      for (const hash of hashes) {
        await address(page, hash);
        await page.waitForTimeout(200);
        const stage = page.locator('.sk-scene'), first = await stage.screenshot();
        await page.waitForTimeout(1000);
        const second = await stage.screenshot(), changed = first.equals(second) ? 0 : await pixelsChanged(page, first, second);
        if (changed > STRAY) miss(`${theme} ${hash || 'whole room'}: ${changed} pixels change`);
        if (await page.locator('#stacks-pause').isVisible()) miss(`${theme} ${hash || 'whole room'}: a pause button without motion`);
      }
    })));
    return hashes.length * 2;
  },

  'room: calm when paused, out of view or hidden': (miss) => withPage({ room: true }, async (page) => {
    await goRoom(page, '/stacks/');
    const runs = async (when) => { if (!(await passed(page, 400) > 0.1)) miss(`${when}: time stands still`); };
    const stands = async (when) => { await page.waitForTimeout(200); if (await passed(page, 400) !== 0) miss(`${when}: time goes on`); };
    await runs('at first');
    // One picture for each refresh of the screen, not two.
    const asked = await page.evaluate(() => new Promise((done) => {
      const real = window.requestAnimationFrame;
      let asked = 0, refreshes = 0;
      window.requestAnimationFrame = (f) => { asked++; return real.call(window, f); };
      real.call(window, function count() { if (++refreshes < 40) real.call(window, count); else { window.requestAnimationFrame = real; done(asked / refreshes); } });
    }));
    if (asked < 0.8 || asked > 1.1) miss(`${asked.toFixed(2)} pictures for each refresh of the screen`);
    await page.click('#stacks-pause');
    await stands('paused');
    if (await page.locator('#stacks-pause').innerText() !== words.en.ui.play) miss('the button does not offer to play');
    await page.click('#stacks-pause');
    await runs('played again');
    await scrollAway(page);
    await stands('out of view');
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(200);
    await runs('in view again');
    const hide = (hidden) => page.evaluate((h) => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, hidden);
    await hide(true);
    await stands('hidden');
    await hide(false);
    await runs('shown again');
    // The wish for less motion may come while the page is open.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await stands('with reduced motion');
    if (await page.locator('#stacks-pause').isVisible()) miss('a pause button without motion');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await runs('with motion again');
    if (!await page.locator('#stacks-pause').isVisible()) miss('no pause button with motion again');
    return 9;
  }),

  'room: a choice while paused': (miss) => withPage({ room: true }, async (page) => {
    await goRoom(page, '/stacks/');
    await page.click('#stacks-pause');
    const picture = async () => { await page.waitForTimeout(GLIDE); return page.locator('#stacks-canvas').screenshot(); };
    let last = await picture();
    const hashes = ['#films-make', '#films-make-gas', '#films-analyse-images', ''];
    for (const hash of hashes) {
      await address(page, hash);
      const now = await picture();
      if (await pixelsChanged(page, last, now) < 1000) miss(`${hash || 'whole room'}: the picture stays as it was`);
      if (toHash((await roomInfo(page)).state, cat) !== (hash === '#films-make' ? '#films-make-solution' : hash)) miss(`the room does not show ${hash}`);
      if (await passed(page, 300) !== 0) miss(`${hash || 'whole room'}: time goes on`);
      last = now;
    }
    if (await page.locator('#stacks-pause').innerText() !== words.en.ui.play) miss('the pause is over');
    await page.click('#stacks-pause');
    if (!(await passed(page, 400) > 0.1)) miss('it does not play again');
    return hashes.length;
  }),

  // A screen of 30 pictures a second is not a slow computer: fewer pixels bring nothing there.
  'room: keeps its sharpness on a slow screen': (miss) => withPage({ room: true, deviceScaleFactor: 2 }, async (page) => {
    await page.addInitScript(() => {
      const real = window.requestAnimationFrame;
      let last = 0, waiting = [];
      window.requestAnimationFrame = (f) => waiting.push(f);
      real.call(window, function refresh(t) {
        real.call(window, refresh);
        if (t - last < 30) return;
        last = t;
        const now = waiting;
        waiting = [];
        now.forEach((f) => f(t));
      });
    });
    await goRoom(page, '/stacks/');
    const sharpness = () => page.$eval('#stacks-canvas', (c) => c.width / c.clientWidth), first = await sharpness();
    await page.waitForTimeout(13000);
    const { fps } = await roomInfo(page), last = await sharpness();
    if (fps < 20 || fps > 34) miss(`${fps} pictures a second, which is no slow screen`);
    if (Math.abs(last - first) > 0.01) miss(`the sharpness went from ${first.toFixed(2)} to ${last.toFixed(2)}`);
    return 1;
  }),

  // While the room varies: no name on its own part or on the screen of Analyse, whichever option stands there.
  // The names stand where they stand for a film, so each language looks at one or two sample forms.
  'room: names keep clear in every round': (miss) => perLocale(miss, (locale, route) => Promise.all(FILLED.filter((d, i) => i % 5 === Object.keys(ROUTES).indexOf(locale)).map((form) => withPage({ room: true }, async (page) => {
    await ownClock(page);
    await goRoom(page, route);
    if (form !== FILLED[0]) await page.evaluate((id) => document.querySelector(`button[data-domain="${id}"]`).click(), form);
    const VARIETY = VARIETIES[form], seen = Object.fromEntries(Object.keys(VARIETY).map((p) => [p, new Set()]));
    let names = 0;
    await run(page, 5);
    // Two looks in each of six rounds, on every width.
    for (let i = 0; i < 11; i++) {
      for (const width of [1512, 1024, 768, 390, 320]) {
        await page.setViewportSize({ width, height: width < 400 ? 844 : 900 });
        await settle(page);
        await run(page, 2); // until the view has followed
        const { shown } = await roomInfo(page);
        for (const part of Object.keys(seen)) seen[part].add(shown[part]);
        const places = await page.$$eval('#stacks-labels [data-part]', (all) => all.map((e) => { const letters = document.createRange(); letters.selectNodeContents(e.querySelector('span')); const b = letters.getBoundingClientRect(); return { part: e.dataset.part, name: e.textContent, spots: [0, 0.25, 0.5, 0.75, 1].flatMap((fx) => [0, 0.5, 1].map((fy) => [b.left + fx * b.width, b.top + fy * b.height])) }; }));
        const switches = await page.evaluate(() => {
          const box = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.checkVisibility()).map((e) => [e.textContent, e.getBoundingClientRect()]);
          const buttons = box('#stacks-sound, #stacks-pause, .sk-menu'), touch = (b, c) => b.left < c.right && c.left < b.right && b.top < c.bottom && c.top < b.bottom;
          return { n: buttons.length, faults: [...buttons, ...box('#stacks-labels [data-part]')].flatMap(([a, b], i, all) => all.slice(i + 1).filter(([, d]) => touch(b, d)).map(([c]) => `${a} touches ${c}`)) };
        });
        if (switches.n !== 4) miss(`${locale} ${width}: ${switches.n} switches and filters`);
        switches.faults.forEach((f) => miss(`${locale} ${width}: ${f}`));
        const under = await seenAt(page, places.flatMap((p) => p.spots));
        places.forEach(({ part, name, spots }, k) => {
          const covered = under.slice(k * spots.length, (k + 1) * spots.length);
          for (const not of new Set([part, 'analyse', ...(part === 'connect' && width > 1000 ? ['measure'] : []) /* in a narrow frame it may touch it: 'every name holds on to its station' says how much */])) if (covered.includes(not)) miss(`${locale} ${width} ${form} ${shown.make}, ${shown.move}: ${name} covers ${not}`);
          names++;
        });
      }
    }
    for (const [part, options] of Object.entries(VARIETY)) if (seen[part].size !== options.length) miss(`${locale} ${form}: ${part} showed only ${[...seen[part]]}`);
    return names;
  }))).then((all) => all.reduce((a, b) => a + b))),

  // The line of every name ends on its station, for every way in which a sample moves, at every moment and while the view
  // turns. No text lies on a station, an arrow, a line or another text, and no line runs over another station.
  'room: every name holds on to its station': (miss) => perLocale(miss, async (locale, route) => {
    const WAYS = [['films', 'track'], ['films', 'vacuum'], ['films', 'mobile'], ['solids', 'arm'], ['solution', 'tubing'], ['formulations', 'pipette'], ['drug', 'compound-store'], ['drug', 'between-sites'], ['devices', 'by-hand']];
    const turn = Object.keys(ROUTES).indexOf(locale), mine = locale === 'en' ? WAYS : WAYS.filter((_, i) => i % 4 === turn - 1);
    const counts = await Promise.all(mine.map(([form, way]) => withPage({ room: true }, async (page) => {
      await ownClock(page);
      await goRoom(page, `${route}#${form}-move-${way}`);
      await run(page, 2);
      await page.keyboard.press('Escape');
      await run(page, 2);
      let names = 0;
      for (const [k, [width, height]] of [[1512, 900], [1024, 900], [768, 900], [1440, 760], [390, 844], [320, 844], [1512, 900]].entries()) {
        await page.setViewportSize({ width, height });
        await settle(page);
        for (const [to, seconds] of [[[0.5, 0.5], 1.5], [[0.05, 0.95], 0.15], [[0.05, 0.95], 1.2], [[0.95, 0.05], 0.4]]) {
          await page.evaluate((at) => { const c = document.querySelector('#stacks-canvas'), b = c.getBoundingClientRect(); c.dispatchEvent(new PointerEvent('pointermove', { clientX: b.x + at[0] * b.width, clientY: b.y + at[1] * b.height, pointerType: 'mouse', bubbles: true })); }, to);
          await run(page, seconds);
          const r = await page.evaluate(() => {
            const { room } = document.querySelector('#stacks-stage'), faults = [], svg = document.querySelector('#stacks-labels .sk-leaders')?.getBoundingClientRect() ?? { left: 0, top: 0 };
            const { looks: { move: now }, now: t } = room.info(), found = []; // between two ways nothing stands there
            for (const label of document.querySelectorAll('#stacks-labels [data-part]')) {
              if (getComputedStyle(label).position !== 'absolute') continue;
              const range = document.createRange(); range.selectNodeContents(label.querySelector('span'));
              const { part } = label.dataset, path = document.querySelector(`#stacks-labels [data-line="${part}"]`), points = [];
              if (path && !path.classList.contains('is-loose')) for (let i = 0; i <= 24; i++) { const p = path.getPointAtLength(path.getTotalLength() * i / 24); points.push([svg.left + p.x, svg.top + p.y]); }
              found.push({ part, texts: [...range.getClientRects()], points });
            }
            const bar = document.querySelector('#stacks-labels .sk-bar');
            if (bar.checkVisibility()) { const b = bar.getBoundingClientRect(); for (const e of document.querySelectorAll('#stacks-labels .sk-label:not(.is-step) span')) { const r = document.createRange(); r.selectNodeContents(e); const t = r.getBoundingClientRect(); if (t.left < b.left + 8 || t.right > b.right - 8) faults.push(`${e.textContent} touches the edge of its bar`); } }
            for (const { part, texts, points } of found) {
              if (!points.length) { if (part !== 'move' || (now && !(t > 0.7 && t < 2.5))) faults.push(`no line to ${part}`); } else {
                const [x, y] = points.at(-1), near = [[0, 0], ...Array.from({ length: 12 }, (_, i) => [3 * Math.cos(i * Math.PI / 6), 3 * Math.sin(i * Math.PI / 6)])].map(([dx, dy]) => room.seen(x + dx, y + dy));
                if (!near.includes(part)) faults.push(`the line of ${part} ends beside it, at ${near[0]} (${points.at(-1).map(Math.round)})`);
                const crossed = new Set(points.slice(0, -2).map(([px, py]) => room.seen(px, py)).filter((s) => s && s !== part && !(part === 'connect' && ['arm', 'pipette', null].includes(now)) && !(part === 'record' && s === 'arrows' && (innerWidth < 1000 || innerHeight < 850)) /* its name stands in front of them there */));
                for (const other of crossed) faults.push(`the line of ${part} runs over ${other}`);
              }
              const under = texts.flatMap((b) => [0.02, 0.25, 0.5, 0.75, 0.98].flatMap((fx) => [0.25, 0.5, 0.75].map((fy) => room.seen(b.left + fx * b.width, b.top + fy * b.height))));
              // Instrument control stands in a gap that is just wide enough: its last letter may touch an edge there (3 of 30 places).
              // An arm or a pipette passes in front of it; for how long is asked below.
              for (const other of new Set(under)) if (other && !(part === 'connect' && (other === 'move' || under.filter((u) => u === other).length <= 0.1 * under.length))) faults.push(`${part} covers ${other} at ${under.filter((u) => u === other).length} of ${under.length} places`);
              for (const o of found) if (o.part !== part) {
                if (texts.some((b) => o.points.some(([x, y]) => x > b.left && x < b.right && y > b.top && y < b.bottom))) faults.push(`${part} lies on the line of ${o.part}`);
                if (texts.some((b) => o.texts.some((c) => b.left < c.right + 4 && c.left < b.right + 4 && b.top < c.bottom && c.top < b.bottom))) faults.push(`${part} touches ${o.part}`);
              }
            }
            return { n: found.length, faults, now: room.info().now.toFixed(1), now2: now };
          });
          names += r.n;
          if (r.n !== (width < 700 ? 4 : 8)) miss(`${locale} ${width} ${form} ${way}: ${r.n} names with a line`);
          r.faults.forEach((f) => miss(`${locale} ${width}x${height} ${form} ${r.now2} at ${r.now}, ${to}: ${f}`));
        }
        // A round at every picture, with the mouse at rest, in a low frame and in a common one: no station under Instrument
        // control. What passes may touch its edge (6 of 30 places), and stands in front of more of it for at most 0.2 s in a row.
        if (k !== 3 && !(k === 6 && locale === 'en')) continue;
        await page.evaluate(() => { const c = document.querySelector('#stacks-canvas'), b = c.getBoundingClientRect(); c.dispatchEvent(new PointerEvent('pointermove', { clientX: b.x + b.width / 2, clientY: b.y + b.height / 2, pointerType: 'mouse', bubbles: true })); });
        await run(page, 1.5);
        for (let left = 18; left > 0; left -= 2) {
          const over = await page.evaluate(() => {
            const { room } = document.querySelector('#stacks-stage'), range = document.createRange(), faults = new Set();
            range.selectNodeContents(document.querySelector('#stacks-labels [data-part="connect"] span'));
            window.passes ??= 0;
            for (let i = 0; i < 50; i++) {
              window.runAhead(0.04);
              const under = [...range.getClientRects()].flatMap((b) => [0.02, 0.25, 0.5, 0.75, 0.98].flatMap((fx) => [0.25, 0.5, 0.75].map((fy) => room.seen(b.left + fx * b.width, b.top + fy * b.height)))), { looks, now } = room.info();
              for (const part of ['make', 'measure']) if (under.filter((u) => u === part).length > 0.1 * under.length) faults.add(`connect covers ${part} at ${now.toFixed(0)}`);
              window.passes = under.filter((u) => u === 'move').length > 0.2 * under.length ? window.passes + 1 : 0;
              if (window.passes === 6) faults.add(`${looks.move} stands in front of connect for more than 0.2 s, at ${now.toFixed(1)}`);
            }
            return [...faults];
          });
          over.forEach((f) => miss(`${locale} ${width}x${height} ${form} ${way}: ${f}`));
        }
      }
      page.errors.forEach((e) => miss(e));
      return names;
    })));
    return counts.reduce((a, b) => a + b);
  }),

  // The way from Analyse to Decide closes the loop: at least three whole arrows of it are seen at every moment.
  'room: the arrows close the loop': async (miss) => {
    const jobs = ['dark', 'light'].flatMap((theme) => [[1512, 900], [1180, 900], [1024, 900], [390, 844]].flatMap(([width, height]) => ['no-preference', 'reduce'].map((reducedMotion) => [theme, width, height, reducedMotion])));
    const counts = await Promise.all(jobs.map(([theme, width, height, reducedMotion]) => withPage({ room: true, theme, reducedMotion, viewport: { width, height }, deviceScaleFactor: 2 }, async (page) => {
      const moves = reducedMotion !== 'reduce', moments = moves ? 7 : 1;
      if (moves) await ownClock(page);
      await goRoom(page, '/stacks/');
      if (moves) await run(page, 1.5); else await page.waitForTimeout(500);
      const spots = await page.evaluate(() => {
        const b = document.querySelector('#stacks-canvas').getBoundingClientRect(), { room } = document.querySelector('#stacks-stage'), all = [];
        for (let y = b.top; y < b.bottom; y += 3) for (let x = b.left; x < b.left + b.width * 0.36; x += 3) if (room.seen(x, y) === 'arrows') all.push([x, y]);
        return all;
      });
      // Of the two ways on the left side, the one that begins further to the left.
      const left = Math.min(...spots.map((p) => p[0])), way = spots.filter((p) => p[0] < left + (width < 700 ? 24 : 50)), xs = way.map((p) => p[0]), ys = way.map((p) => p[1]);
      const clip = { x: Math.min(...xs) - 3, y: Math.min(...ys) - 3, width: Math.max(...xs) - Math.min(...xs) + 6, height: Math.max(...ys) - Math.min(...ys) + 6 };
      for (let i = 0; i < moments; i++) {
        if (i) await run(page, 0.26);
        const shot = (await page.screenshot({ clip })).toString('base64');
        const arrows = await page.evaluate(async ([src, dark]) => {
          const i = new Image(); i.src = `data:image/png;base64,${src}`; await i.decode();
          const c = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }).getContext('2d'); c.drawImage(i, 0, 0);
          const { data, width: w, height: h } = c.getImageData(0, 0, i.width, i.height), blue = Array.from({ length: w * h }, (_, k) => data[k * 4 + 2] - data[k * 4] > (dark ? 62 : 24)), found = [];
          for (let k = 0; k < blue.length; k++) if (blue[k]) {
            const todo = [k]; let from = w, to = 0, n = 0; blue[k] = false;
            while (todo.length) { const q = todo.pop(), x = q % w; n++; from = Math.min(from, x); to = Math.max(to, x); for (const d of [-1, 1, -w, w, -w - 1, w + 1, 1 - w, w - 1]) if (blue[q + d]) { blue[q + d] = false; todo.push(q + d); } }
            if (n > 12) found.push(to - from);
          }
          const most = Math.max(...found); return found.filter((v) => v > 0.8 * most).length;
        }, [shot, theme === 'dark']);
        if (arrows < 3) miss(`${theme} ${width} ${moves ? `moving, moment ${i}` : 'at rest'}: ${arrows} whole arrows from Analyse to Decide`);
      }
      return moments;
    })));
    return counts.reduce((a, b) => a + b);
  },

  // A name lights its part, and a part its name, with the pointer and with the focus of a key; the line goes along.
  'room: a name and its station answer together': async (miss) => (await Promise.all(['dark', 'light'].map((theme) => withPage({ room: true, reducedMotion: 'reduce', theme }, async (page) => {
    await goRoom(page, '/stacks/');
    const line = (part) => page.evaluate((p) => { const l = document.querySelector(`#stacks-labels [data-line="${p}"]`), n = document.querySelector(`#stacks-labels [data-part="${p}"]`); return l ? { width: getComputedStyle(l).strokeWidth, ink: getComputedStyle(n).color === getComputedStyle(document.querySelector('#stacks-stage')).color } : {}; }, part);
    const spots = await spotsOf(page);
    const shot = async (clip) => { await page.waitForTimeout(250); return page.screenshot({ clip }); };
    for (const part of PARTS) {
      const on = spots[part] ?? [], name = `#stacks-labels [data-part="${part}"]`;
      if (!on.length) { miss(`${part} is not found with the pointer`); continue; }
      const xs = on.map((p) => p[0]), ys = on.map((p) => p[1]), clip = { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs) + 1, height: Math.max(...ys) - Math.min(...ys) + 1 };
      await page.mouse.move(5, 5);
      const before = await shot(clip);
      for (const [how, act, end] of [['the pointer on the name', () => page.hover(name), () => page.mouse.move(5, 5)], ['the focus on the name', async () => { await page.keyboard.press('Shift'); await page.focus(name); }, () => page.evaluate(() => document.activeElement.blur())], ['the pointer on the station', () => page.mouse.move(...on[on.length >> 1]), () => page.mouse.move(5, 5)]]) {
        await act();
        await page.waitForTimeout(200);
        const { width, ink } = await line(part);
        if (width !== '1.5px' || !ink) miss(`${part}, ${how}: the line is ${width}, the name ${ink ? '' : 'not '}in ink`);
        const changed = await pixelsChanged(page, before, await shot(clip));
        if (changed < 400) miss(`${part}, ${how}: the station does not answer (${changed} pixels)`);
        await end();
        await page.waitForTimeout(200);
        if ((await line(part)).width === '1.5px') miss(`${part}, after ${how}: the line stays lit`);
      }
    }
    // With a part open its name is in ink with a line under it, on the bar over the picture.
    for (const part of ['decide', 'measure', 'record']) {
      await address(page, `#films-${part}`); await page.mouse.move(5, 5); await page.waitForTimeout(400);
      const name = `#stacks-labels [data-part="${part}"]`, clip = await page.evaluate((q) => { const r = document.createRange(); r.selectNodeContents(document.querySelector(`${q} span`)); const b = r.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) }; }, name);
      const css = await page.$eval(name, (e) => [getComputedStyle(e).color === getComputedStyle(document.querySelector('#stacks-stage')).color, getComputedStyle(e).textDecorationLine]);
      if (!css[0] || css[1] !== 'underline') miss(`${theme} ${part}: the open part is marked by ${css}`);
      const sheet = await page.addStyleTag({ content: '#stacks-labels .sk-label.sk-label.sk-label { color: transparent !important; transition: none !important; }' });
      await settle(page);
      const bare = await page.screenshot({ clip }); await sheet.evaluate((e) => e.remove());
      const low = await page.evaluate(async ([src, q]) => {
        const i = new Image(); i.src = `data:image/png;base64,${src}`; await i.decode();
        const c = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }).getContext('2d'); c.drawImage(i, 0, 0);
        const { data } = c.getImageData(0, 0, i.width, i.height), light = (a) => a.map((v) => v / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((t, v, k) => t + v * [0.2126, 0.7152, 0.0722][k], 0);
        c.fillStyle = getComputedStyle(document.querySelector('#stacks-stage')).color; c.fillRect(0, 0, 1, 1);
        const ink = light([...c.getImageData(0, 0, 1, 1).data].slice(0, 3)); let least = 99;
        for (let k = 0; k < data.length; k += 4) { const [l, m] = [ink, light([data[k], data[k + 1], data[k + 2]])].sort((a, b) => b - a); least = Math.min(least, (l + 0.05) / (m + 0.05)); }
        return least;
      }, [bare.toString('base64'), name]);
      if (low < 4.5) miss(`${theme} ${part}: the name of the open part has a contrast of ${low.toFixed(2)}`);
    }
    page.errors.forEach((e) => miss(e));
    return PARTS.length * 3 + 3;
  })))).reduce((a, b) => a + b),

  // What lies directly at the letters, halo included, leaves a contrast of 4.5 to 1 at the worst place.
  async 'room: contrast of the names'(miss) {
    const worst = {}, forms = [...FILLED.map((f) => `#${f}`), COMPUTATION[0]];
    const counts = await Promise.all(['dark', 'light'].flatMap((theme) => [DESKTOP, { width: 1024, height: 900 }, PHONE].map((viewport) => withPage({ room: true, theme, viewport, reducedMotion: 'reduce' }, async (page) => {
      await goRoom(page, '/stacks/');
      let n = 0;
      for (const hash of forms) {
        await address(page, hash); await page.waitForTimeout(300);
        await page.evaluate(() => document.querySelector('.sk-scene').scrollIntoView({ block: 'center', behavior: 'instant' }));
        const names = await page.evaluate(() => [...document.querySelectorAll('#stacks-labels [data-part] span, .sk-step')].filter((e) => e.checkVisibility()).map((e) => { const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(); return { name: e.textContent, color: getComputedStyle(e).color, box: [b.x - 2, b.y - 1, b.width + 4, b.height + 2].map(Math.round) }; }));
        const shown = await page.screenshot(), sheet = await page.addStyleTag({ content: '#stacks-labels .sk-label.sk-label.sk-label, .sk-step.sk-step.sk-step { color: transparent !important; transition: none !important; }' });
        await settle(page);
        const bare = await page.screenshot();
        await sheet.evaluate((e) => e.remove());
        const found = await page.evaluate(async ([a, b, list]) => {
          const pixels = async (src) => { const i = new Image(); i.src = `data:image/png;base64,${src}`; await i.decode(); const c = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }).getContext('2d', { willReadFrequently: true }); c.drawImage(i, 0, 0); return c; };
          const [A, B] = [await pixels(a), await pixels(b)], pen = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d');
          const light = ([r, g, l]) => [r, g, l].map((v) => v / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
          return list.map(({ name, color, box: [x, y, w, h] }) => {
            pen.fillStyle = color; pen.fillRect(0, 0, 1, 1);
            const ink = light(pen.getImageData(0, 0, 1, 1).data), with_ = A.getImageData(x, y, w, h).data, without = B.getImageData(x, y, w, h).data, letter = new Set();
            for (let i = 0; i < w * h; i++) if (Math.abs(with_[i * 4] - without[i * 4]) > 60) for (const d of [0, -1, 1, -w, w]) letter.add(i + d);
            const all = [...letter].filter((i) => i >= 0 && i < w * h).map((i) => { const [l, m] = [ink, light(without.slice(i * 4, i * 4 + 3))].sort((p, q) => q - p); return (l + 0.05) / (m + 0.05); }).sort((p, q) => p - q);
            return [name, all.length, all[0]];
          });
        }, [shown.toString('base64'), bare.toString('base64'), names]);
        for (const [name, size, low] of found) {
          n++;
          if (size < 40) miss(`${theme} ${viewport.width} ${hash}: ${name} is not seen`);
          else if (low < 4.5) miss(`${theme} ${viewport.width} ${hash}: ${low.toFixed(2)} for ${name}`);
          worst[theme] = Math.min(worst[theme] ?? 99, low ?? 99);
        }
      }
      return n;
    }))));
    console.log(`     lowest contrast at the names: dark ${worst.dark?.toFixed(2)}, light ${worst.light?.toFixed(2)}`);
    return counts.reduce((a, b) => a + b);
  },

  // In the whole room, and in the row under an open part, which is the same on the widths between a phone and a desktop.
  'room: names keep clear of each other': (miss) => perLocale(miss, (locale, route) => withPage({ room: true, reducedMotion: 'reduce' }, async (page) => {
    let names = 0;
    await goRoom(page, route);
    // The row under an open part has the same names for every sample form, so each language looks at one or two forms there.
    const turn = Object.keys(ROUTES).indexOf(locale), opened = FILLED.filter((d, i) => i % 5 === turn);
    for (const width of [1512, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: width < 400 ? 844 : 900 });
      for (const [form, part] of FILLED.flatMap((d) => [[d, null], ...((width === 1512 || width === 390) && opened.includes(d) ? PARTS.map((p) => [d, p]) : [])])) {
        await address(page, part ? `#${form}-${part}` : `#${form}`);
        await page.waitForTimeout(150);
        const r = await page.evaluate((open) => {
          const canvas = document.querySelector('#stacks-canvas'), stage = canvas.getBoundingClientRect(), pause = document.querySelector('#stacks-pause'), faults = [];
          const labels = [...document.querySelectorAll('#stacks-labels button')].filter((e) => e.checkVisibility({ visibilityProperty: true })), box = (e) => e.getBoundingClientRect();
          const touch = (b, c) => b.left < c.right && c.left < b.right && b.top < c.bottom && c.top < b.bottom;
          const under = (x, y) => {
            canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, pointerType: 'mouse' }));
            return labels.find((l) => l.classList.contains('is-over'))?.dataset.part;
          };
          pause.hidden = false; // it stands there when the room moves
          labels.forEach((l, i) => {
            const b = box(l), name = l.textContent;
            if (b.left < stage.left || b.right > stage.right || b.top < stage.top || b.bottom > stage.bottom) faults.push(`${name} leaves the stage`);
            if (l.scrollWidth > l.clientWidth + 1 || b.height < 36) faults.push(`${name} does not fit its button`);
            if (touch(b, box(pause))) faults.push(`${name} touches the pause button`);
            labels.slice(i + 1).forEach((o) => { if (touch(b, box(o))) faults.push(`${name} touches ${o.textContent}`); });
            // What lies under the name: not the open part, else not its own part, and not the screen of Analyse.
            const letters = document.createRange(); letters.selectNodeContents(l.querySelector('span'));
            const t = letters.getBoundingClientRect(), { room } = document.querySelector('#stacks-stage');
            const covered = new Set([0, 0.25, 0.5, 0.75, 1].flatMap((fx) => open ? [under(b.left + fx * b.width, b.top)] : [0, 0.5, 1].map((fy) => room.seen(t.left + fx * t.width, t.top + fy * t.height))));
            for (const not of open ? [open] : new Set([l.dataset.part, 'analyse'])) if (covered.has(not)) faults.push(`${name} covers ${not}`);
          });
          pause.hidden = true;
          return { n: labels.length, faults, lines: new Set(labels.map((l) => Math.round(box(l).top))).size, current: labels.filter((l) => l.getAttribute('aria-current') === 'true').map((l) => l.dataset.part).join() };
        }, part);
        names += r.n;
        const at = `${locale} ${width} ${form} ${part ?? 'whole room'}`;
        if (r.n !== 8) miss(`${at}: ${r.n} names, expected 8`);
        if (part && r.lines > (width < 400 ? 3 : 2)) miss(`${at}: the names take ${r.lines} lines`);
        if (r.current !== (part ?? '')) miss(`${at}: marked as open: ${r.current || 'nothing'}`);
        r.faults.forEach((x) => miss(`${at}: ${x}`));
      }
    }
    return names;
  })),

  // ---- The computational stack beside the lab ---------------------------------------
  // By its name and by a click on it, every plate opens its layer in the text, for every sample form; again, and it folds.
  async 'room: the stack opens its layers'(miss) {
    const counts = await Promise.all(COMPUTATION.flatMap((hash) => ['name', 'plate'].map((by) => withPage({ room: true, reducedMotion: 'reduce' }, async (page) => {
      await goRoom(page, `/stacks/${hash}`);
      const lookNow = () => page.evaluate(() => ({ hash: location.hash, head: document.querySelector('#stacks-panel h2').textContent, marked: [...document.querySelectorAll('#stacks-layers [data-layer][aria-expanded="true"]')].map((e) => e.dataset.layer).join() }));
      const eye = async () => (await roomInfo(page)).eye.map((x) => x.toFixed(3)).join(), whole = await eye();
      let opened = 0;
      for (const layer of LAYERS_DOWN) for (const wanted of [layer, '']) {
        const at = `${hash} ${layer} by its ${by}, ${wanted ? 'opened' : 'folded'}`;
        if (by === 'name') await page.click(`#stacks-layers [data-layer="${layer}"]`);
        else {
          const on = (await spotsOf(page))[layer] ?? [];
          if (!on.length) { miss(`${at}: cannot be found with the pointer`); continue; }
          await page.mouse.click(...on[on.length >> 1]);
        }
        await page.waitForTimeout(120);
        const seen = await lookNow(), info = await roomInfo(page);
        if ((seen.head === words.en.layers[layer]) !== Boolean(wanted) || seen.marked !== wanted || info.open.join() !== wanted) miss(`${at}: the panel says "${seen.head}", marked "${seen.marked}", in the room "${info.open}"`);
        if (seen.hash !== hash) miss(`${at}: the address became ${seen.hash}`);
        if ((await eye() === whole) === Boolean(wanted)) miss(`${at}: the view ${wanted ? 'stays where it was' : 'does not go back'}`);
        const inView = await spotsOf(page);
        for (const part of ['decide', 'make', 'measure', 'analyse', 'record']) if (!inView[part]) miss(`${at}: ${part} is out of view`);
        for (const other of LAYERS_DOWN) if (!inView[other]) miss(`${at}: the plate ${other} is out of view`);
        const missing = await platesMissing(page, inView);
        if (missing.length) miss(`${at}: not in the picture: ${missing}`);
        opened++;
      }
      page.errors.forEach((e) => miss(e));
      return opened;
    }))));
    if (counts.some((n) => n !== LAYERS_DOWN.length * 2)) miss(`opened ${counts}`);
    return counts.reduce((a, b) => a + b);
  },

  // With reduced motion the stack is there from the first picture, and nothing takes it away.
  async 'room: the stack stands there with reduced motion'(miss) {
    const counts = await Promise.all(['dark', 'light'].map((theme) => withPage({ room: true, theme, reducedMotion: 'reduce' }, async (page) => {
      await goRoom(page, `/stacks/${COMPUTATION[0]}`);
      await page.waitForTimeout(300);
      const spots = await spotsOf(page), name = page.locator('#stacks-layers [data-layer="workflow"]'), first = await page.locator('#stacks-canvas').screenshot();
      let n = 0;
      const stands = async (when) => { await page.waitForTimeout(150); const missing = await platesMissing(page, spots); if (missing.length) miss(`${theme} ${when}: not in the picture: ${missing}`); n++; };
      await stands('on load');
      for (const turn of [1, 2]) {
        await name.hover(); await stands(`on a name, ${turn}`);
        await page.mouse.move(5, 5); await stands(`off the name, ${turn}`);
      }
      const changed = await pixelsChanged(page, first, await page.locator('#stacks-canvas').screenshot());
      if (changed > STRAY) miss(`${theme}: ${changed} pixels differ after a highlight`);
      await page.click('#theme-toggle'); await stands('in the other theme');
      return n;
    })));
    return counts.reduce((a, b) => a + b);
  },

  // What Decide shows does not depend on the sample form, so another form leaves it alone.
  'room: another sample form keeps the map of Decide': (miss) => withPage({ room: true }, async (page) => {
    await ownClock(page);
    await goRoom(page, `/stacks/${COMPUTATION[1]}`);
    const shown = async () => (await roomInfo(page)).shown.decide;
    let n = 0;
    for (const hash of [COMPUTATION[5], COMPUTATION[2], COMPUTATION[0]]) {
      for (let i = 0; i < 40 && (await shown() === cat.shown[FILLED[0]].decide); i++) await run(page, 1);
      const before = await shown();
      await address(page, hash);
      // A form without this option begins with its own.
      const form = (await roomInfo(page)).state.domain, wanted = VARIETIES[form].decide.includes(before) ? before : ROOMS[form].decide;
      if (await shown() !== wanted) miss(`${hash}: Decide goes from ${before} to ${await shown()}`);
      n++;
    }
    return n;
  }),

  async 'room: a signal goes through the network'(miss) {
    const counts = await Promise.all(['dark', 'light'].map((theme) => withPage({ room: true, theme }, async (page) => {
      await ownClock(page);
      await goRoom(page, `/stacks/${COMPUTATION[1]}`);
      await run(page, 3);
      const spots = (await spotsOf(page)).learned, [xs, ys] = [0, 1].map((k) => spots.map((s) => s[k])), clip = { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
      await page.click('#stacks-pause');
      const shots = [];
      for (let i = 0; i < 12; i++) { // long enough for a signal, wherever in the round it begins
        await page.evaluate(() => { const pause = document.querySelector('#stacks-pause'); pause.click(); window.runAhead(0.44); pause.click(); });
        await settle(page);
        shots.push(await page.screenshot({ clip }));
      }
      const changes = await Promise.all(shots.slice(1).map((shot, i) => pixelsChanged(page, shots[i], shot))), most = Math.max(...changes);
      // Without a signal it is 0; a signal is small in a room of this size.
      if (!(most > 20)) miss(`${theme}: at most ${most} pixels of the network change`);
      return 1;
    })));
    return counts.reduce((a, b) => a + b);
  },

  // A lab part does here what the flat drawing does: it goes to One lab. It does not light up, because it is an example.
  'room: the lab beside the stack': (miss) => withPage({ room: true, reducedMotion: 'reduce' }, async (page) => {
    let n = 0;
    for (const hash of [COMPUTATION[0], COMPUTATION[1]]) for (const part of ['decide', 'measure']) {
      await goRoom(page, `/stacks/${hash}`);
      const on = (await spotsOf(page))[part];
      await page.mouse.move(...on[on.length >> 1]);
      if (await page.evaluate(() => document.querySelector('#stacks-canvas').style.cursor === 'pointer' || document.querySelector('#stacks-layers .is-over'))) miss(`${hash}: ${part} lights a plate`);
      await page.mouse.click(...on[on.length >> 1]);
      await settle(page);
      const { state } = await roomInfo(page);
      if (state.view !== 'lab' || state.part) miss(`${hash}: a click on ${part} leads to ${toHash(state, cat) || 'the whole room'} in ${state.view}`);
      n++;
    }
    return n;
  }),

  // Each line starts at its own plate and ends at its own part; what arrives there is answered, and seen.
  async 'room: the lines from the stack'(miss) {
    const counts = await Promise.all(['dark', 'light'].map((theme) => withPage({ room: true, theme, reducedMotion: 'reduce' }, async (page) => {
      await goRoom(page, `/stacks/${COMPUTATION[0]}`);
      const { ends } = await roomInfo(page), { x, y } = await page.locator('#stacks-canvas').boundingBox(), spots = await spotsOf(page);
      const near = (part, [px, py], far) => (spots[part] ?? []).some(([a, b]) => Math.hypot(a - x - px, b - y - py) < far);
      if (Object.keys(ends).sort().join() !== 'decide,record') miss(`lines to ${Object.keys(ends)}`);
      for (const [part, layer] of [['decide', 'lab-link'], ['record', 'data']]) {
        if (ends[part]?.from !== layer || !near(layer, ends[part].begin, 14)) miss(`the line to ${part} does not start at the plate ${layer}`);
      }
      return 2;
    })).concat([[1512, 1024, 768], [390, 320]].map((widths) => withPage({ room: true }, async (page) => {
      // On every width, however the mouse turns the view: the end lies on its own part, and its last stretch on no other station.
      await ownClock(page);
      await goRoom(page, `/stacks/${COMPUTATION[0]}`);
      let n = 0;
      for (const width of widths) {
        await page.setViewportSize({ width, height: width < 400 ? 844 : 900 });
        await settle(page);
        const box = await page.locator('#stacks-canvas').boundingBox();
        for (const [fx, fy] of [[0.5, 0.5], [0.02, 0.03], [0.97, 0.2], [0.02, 0.97], [0.97, 0.97]]) {
          await page.evaluate(([clientX, clientY]) => document.querySelector('#stacks-canvas').dispatchEvent(new PointerEvent('pointermove', { clientX, clientY, pointerType: 'mouse', bubbles: true })), [box.x + fx * box.width, box.y + fy * box.height]);
          await run(page, 2.6);
          const faults = await page.evaluate(() => {
            const { left, top } = document.querySelector('#stacks-canvas').getBoundingClientRect(), { room } = document.querySelector('#stacks-stage');
            return Object.entries(room.info().ends).flatMap(([part, { end: [x, y], last }]) => {
              const around = [[0, 0], [-2, 0], [2, 0], [0, 2], [0, -2]].map(([a, b]) => room.under(left + x + a, top + y + b)), other = around.find((what) => what !== part);
              const over = (last ?? []).map(([a, b]) => room.under(left + a, top + b)).filter((what) => ['make', 'measure', 'analyse', 'run', 'connect'].includes(what));
              return [...(other === undefined ? [] : [`the line to ${part} ends on ${other}`]), ...(over.length ? [`the line to ${part} runs over ${[...new Set(over)]}`] : [])];
            });
          });
          faults.forEach((f) => miss(`${width}, mouse at ${fx}, ${fy}: ${f}`));
          n++;
        }
      }
      return n;
    }))).concat(['dark', 'light'].map((theme) => withPage({ room: true, theme }, async (page) => {
      await ownClock(page);
      await goRoom(page, `/stacks/${COMPUTATION[1]}`); // where the stations are quiet
      await page.click('#stacks-pause');
      // In one go inside the page, so that a busy computer does not run past the moment.
      const until = async (t) => { await page.evaluate(([at, round]) => { const { room } = document.querySelector('#stacks-stage'), pause = document.querySelector('#stacks-pause'); pause.click(); for (let i = 0; i < 1000; i++) { if ((room.info().now - at + round) % round < 0.1) break; window.runAhead(0.04); } pause.click(); }, [t, ROUND]); await settle(page); };
      const box = await page.locator('#stacks-canvas').boundingBox();
      await until(4);
      const { ends } = await roomInfo(page);
      // Beside the end of the line, so that what comes along it is not counted.
      const clip = (part, dx, dy, w, h) => { const [ex, ey] = ends[part].end; return { x: box.x + ex + dx, y: box.y + ey + dy, width: w, height: h }; };
      // Before anything has arrived, and just after: at Data management the pile gets an entry, at Decide the map lights up.
      for (const [part, before, after, ...where] of [['record', 7.35, 8.2, 3, -18, 28, 32], ['decide', 11.15, 11.6, -95, 12, 88, 48]]) {
        const list = [];
        for (const t of [before - 0.45, before, after]) { await until(t); list.push(await page.screenshot({ clip: clip(part, ...where) })); }
        const quiet = await pixelsChanged(page, list[0], list[1]), answer = await pixelsChanged(page, list[1], list[2]);
        if (!(answer > 150 && answer > 2 * quiet)) miss(`${theme}: ${part} changes ${answer} pixels when something arrives, and ${quiet} before`);
      }
      return 2;
    }))));
    return counts.reduce((a, b) => a + b);
  },

  // The room is a film lab. Beside the stack of another sample form its stations are closed, and nothing of a film is shown.
  // Every option of every sample form has a shape of its own in the room, and none stands in a film lab.
  async 'room: every option shows its shape'(miss) {
    const PAGES = 4, counts = await Promise.all(Array.from({ length: PAGES }, (_, i) => withPage({ room: true, reducedMotion: 'reduce' }, async (page) => {
      await goRoom(page, '/stacks/');
      const jobs = Object.keys(ROOMS).flatMap((form) => ['decide', 'make', 'measure', 'analyse', 'move'].flatMap((part) => cat.lab[form][part].map((option) => ({ form, part, option })))).filter((_, k) => k % PAGES === i);
      let last = null;
      for (const { form, part, option } of jobs) {
        await address(page, `#${form}-${part}-${option}`);
        const { looks, sample } = await roomInfo(page), at = `${form} ${part} ${option}`, inside = (part === 'measure' && option === INSIDE[form]?.[0]) || (part === 'move' && option === 'none');
        if (looks[part] !== (part === 'measure' && inside ? 'inside' : shapeOf({ ...ROOMS[form], form, [part]: option }, part))) miss(`${at}: shows ${looks[part]}`);
        if (inside && looks.measure !== 'inside') miss(`${at}: Measure stands apart`);
        // What is pumped or pipetted goes over as liquid, so for a moment no sample stands there.
        if (['make', 'measure', 'move'].includes(part) && sample !== (part === 'move' && ['tubing', 'pipette'].includes(option) ? null : form)) miss(`${at}: the sample is ${sample}`);
        const shot = await page.locator('#stacks-canvas').screenshot();
        if (last && await pixelsChanged(page, last, shot) < 300) miss(`${at}: the picture does not change`);
        last = shot;
      }
      page.errors.forEach((e) => miss(e));
      return jobs.length;
    })));
    return counts.reduce((a, b) => a + b);
  },

  // Twenty changes of the sample form, with a part open and without: afterwards nothing more is held than after the first turn.
  'room: nothing stays behind after many changes of the sample form': (miss) => withPage({ room: true }, async (page) => {
    await ownClock(page);
    await countHeld(page);
    await goRoom(page, '/stacks/');
    const turn = async () => { for (const d of [...cat.domains.slice(1), cat.domains[0]]) { await page.evaluate((id) => document.querySelector(`button[data-domain="${id}"]`).click(), d); await run(page, 2); const { state, looks } = await roomInfo(page); if (state.domain !== d || looks.measure !== shapeOf({ ...ROOMS[d], form: d }, 'measure')) miss(`${d}: the room shows ${state.domain}, ${looks.measure}`); } };
    // Six rounds of every form first, so that each shape has been drawn at every moment: some come out only for a while.
    for (const d of cat.domains) { await page.evaluate((id) => document.querySelector(`button[data-domain="${id}"]`).click(), d); for (let i = 0; i < 6 * ROUND; i += 4.25) await run(page, 4.25); }
    await page.click('#stacks-pause'); await page.waitForTimeout(200);
    const before = await heldBy(page);
    await page.click('#stacks-pause');
    // A few buffers more or less, by what is drawn at that moment; one left behind by each change would be 21.
    for (let i = 0; i < 3; i++) await turn();
    await page.click('#stacks-pause'); await page.waitForTimeout(200);
    for (const [kind, n] of Object.entries(await heldBy(page))) if (n >= before[kind] + 21) miss(`${kind}: from ${before[kind]} to ${n}`);
    if (await page.evaluate(() => document.querySelectorAll('canvas').length) !== cat.domains.length + 1 + (await page.locator('.sk-head canvas').count())) miss('another canvas in the page');
    page.errors.forEach((e) => miss(e));
    return 21;
  }),

  // With computation the lab beside the stack is that of the sample form.
  'room: the lab of the sample form beside the stack': (miss) => withPage({ room: true, reducedMotion: 'reduce' }, async (page) => {
    await goRoom(page, '/stacks/');
    for (const hash of ['#films-make-gas', ...COMPUTATION, '#films-make-vacuum', COMPUTATION[1], '']) {
      await address(page, hash);
      const { looks, state } = await roomInfo(page), spots = await spotsOf(page), form = state.domain;
      if (COMPUTATION.includes(hash)) for (const part of ['make', 'measure', 'move']) if (looks[part] !== shapeOf({ ...ROOMS[form], form }, part)) miss(`${hash}: ${part} shows ${looks[part]}`);
      if (Boolean(spots['lab-link']) !== COMPUTATION.includes(hash)) miss(`${hash || 'whole room'}: the stack ${spots['lab-link'] ? 'stands there' : 'is missing'}`);
    }
    return COMPUTATION.length + 4;
  }),

  // One move of the camera, on the same page; fast changes end at the last one.
  // How much of the free height the stack takes, and which parts of the lab are seen beside it.
  'room: the stack stands large in the picture': async (miss) => {
    const seen = await Promise.all([[DESKTOP, 0.5], [{ width: 1024, height: 768 }, 0.45], [{ width: 768, height: 900 }, 0.48], [PHONE, 0.4]].flatMap(([viewport, least]) => COMPUTATION.slice(0, 2).map((hash) => withPage({ room: true, viewport, reducedMotion: 'reduce' }, async (page) => {
      await goRoom(page, `/stacks/${hash}`);
      const measure = async () => {
        const [x, y, w, h] = await freeScene(page), rows = await page.evaluate(() => { const s = document.querySelector('.sk-scene'), names = document.querySelector('#stacks-layers'); return parseFloat(getComputedStyle(s).paddingTop) + parseFloat(getComputedStyle(s).paddingBottom) + (getComputedStyle(names).position === 'static' ? names.offsetHeight : 0); });
        const places = []; for (let b = y + 3; b < y + h; b += 5) for (let a = x + 3; a < x + w; a += 5) places.push([a, b]);
        const under = await page.evaluate((list) => { const { room } = document.querySelector('#stacks-stage'); return list.map(([a, b]) => room.under(a, b)); }, places), ys = places.filter((_, i) => LAYERS_DOWN.includes(under[i])).map(([, b]) => b);
        return { share: (Math.max(...ys) - Math.min(...ys)) / (h - rows), parts: ['decide', 'make', 'measure', 'analyse', 'record'].filter((id) => under.filter((u) => u === id).length < 12), plates: LAYERS_DOWN.filter((id) => !under.includes(id)) };
      };
      const at = `${hash} at ${viewport.width}`, whole = await measure();
      if (whole.share < least || whole.parts.length || whole.plates.length) miss(`${at}: the stack takes ${(100 * whole.share).toFixed(0)}% of the height; hardly seen: ${[...whole.parts, ...whole.plates]}`);
      await page.click('#stacks-layers [data-layer="data"]'); await page.waitForTimeout(200);
      const near = await measure();
      if (near.share <= whole.share || near.parts.length || near.plates.length) miss(`${at}, a layer open: ${(100 * near.share).toFixed(0)}% after ${(100 * whole.share).toFixed(0)}%; hardly seen: ${[...near.parts, ...near.plates]}`);
      return 2;
    }))));
    return seen.reduce((a, b) => a + b);
  },
  // Slowly away, fast between, slowly to rest, in about 1.2 s; the plates come one after another, and the names when it arrives.
  'room: the way to the stack': (miss) => withPage({ room: true }, async (page) => {
    await ownClock(page);
    await goRoom(page, '/stacks/');
    await run(page, 2);
    const apart = (a, b) => Math.hypot(...a.map((x, i) => x - b[i])), press = (view) => page.evaluate((v) => document.querySelector(`[data-view="${v}"]`).click(), view);
    const now = () => page.evaluate(() => { const { eye, plates, time } = document.querySelector('#stacks-stage').room.info(), css = getComputedStyle(document.querySelector('[data-showing="computation"] #stacks-layers') ?? document.querySelector('#stacks-labels')); return { eye, plates, time, names: +css.opacity }; });
    const walk = async (seconds) => { const path = [await now()]; for (let t = 0; t < seconds; t += 0.04) { await run(page, 0.04); path.push(await now()); } return path; };
    let n = 0;
    for (const view of ['computation', 'lab']) {
      await press(view);
      const path = await walk(1.8), whole = apart(path[0].eye, path.at(-1).eye), gone = path.map((p) => apart(p.eye, path[0].eye) / whole), seconds = path.map((p) => p.time - path[0].time), there = seconds[gone.findIndex((g) => g > 0.999)], soon = gone[seconds.findIndex((t) => t > 0.11) - 1];
      if (soon > 0.06) miss(`${view}: ${(100 * soon).toFixed(0)}% of the way after 0.1 s, so it starts with a jerk`);
      if (there < 0.9 || there > 1.35) miss(`${view}: arrived after ${there.toFixed(2)} s`);
      if (path[8].names > 0.05 || path[8].time - path[0].time > 0.8) miss(`${view}: names are seen on the way`);
      n += path.length;
      if (view === 'lab') continue;
      const come = path[0].plates.map((_, k) => path.findIndex((p) => p.plates[k] > 0.5));
      if (come.some((at, k) => at < 0 || (k && at <= come[k - 1]))) miss(`the plates come at ${come}`);
    }
    await page.waitForTimeout(500);
    if ((await now()).names !== 1) miss('the names do not come back');
    // Another choice on the way: it goes on from where the camera is, with the speed it has.
    await press('computation'); const first = await walk(0.6); await press('lab'); const second = await walk(1.6);
    const steps = [...first.slice(1), ...second.slice(1)].map((p, i, all) => i && p.time > all[i - 1].time ? apart(p.eye, all[i - 1].eye) / (p.time - all[i - 1].time) : 0), turn = first.length - 1, usual = Math.max(...steps);
    if (Math.abs(steps[turn] - steps[turn - 1]) > 0.35 * usual) miss(`turning round halfway it goes from ${steps[turn - 1].toFixed(2)} to ${steps[turn].toFixed(2)} a second`);
    if (apart(second.at(-1).eye, first[0].eye) > 0.05) miss('turned round halfway it does not come back');
    page.errors.forEach(miss);
    return n + 1;
  }),
  'room: by its address the stack is there at once': (miss) => withPage({ room: true }, async (page) => {
    await ownClock(page);
    await goRoom(page, `/stacks/${COMPUTATION[0]}`);
    const first = await roomInfo(page), moved = [];
    for (let i = 0; i < 20; i++) { await run(page, 0.1); moved.push((await roomInfo(page)).eye); }
    if (first.plates?.some((p) => p < 1) !== false) miss(`the plates begin at ${first.plates}`);
    if (moved.some((eye) => eye.some((x, i) => Math.abs(x - first.eye[i]) > 0.01))) miss('the camera still moves');
    return moved.length;
  }),
  'room: from One lab to computation and back': (miss) => withPage({ room: true }, async (page) => {
    await ownClock(page);
    await goRoom(page, '/stacks/');
    await run(page, 2);
    await page.evaluate(() => { window.same = document.querySelector('#stacks-canvas'); });
    const apart = (a, b) => Math.hypot(...a.map((x, i) => x - b[i])), eye = async () => (await roomInfo(page)).eye;
    let n = 0;
    for (const view of ['computation', 'lab']) {
      const path = [await eye()];
      await page.evaluate((v) => document.querySelector(`[data-view="${v}"]`).click(), view);
      for (let i = 0; i < 60; i++) { await run(page, 0.04); path.push(await eye()); }
      const whole = apart(path[0], path.at(-1)), steps = path.slice(1).map((p, i) => apart(p, path[i])), way = steps.reduce((a, b) => a + b, 0);
      if (whole < 0.5) miss(`${view}: the camera does not move`);
      if (Math.max(...steps) > 0.5 * whole) miss(`${view}: the camera jumps ${(100 * Math.max(...steps) / whole).toFixed(0)}% of its way at once`);
      if (way > 1.3 * whole) miss(`${view}: the camera takes a detour, ${way.toFixed(1)} for ${whole.toFixed(1)}`);
      n++;
    }
    const wanted = COMPUTATION[2];
    await page.evaluate((list) => { for (const h of list) location.hash = h; }, [COMPUTATION[0], '#films-make', BETWEEN, COMPUTATION[1], '#films-analyse-images', wanted]);
    for (const view of ['lab', 'computation', 'between', 'lab', 'computation']) await page.evaluate((v) => document.querySelector(`[data-view="${v}"]`).click(), view);
    await page.waitForTimeout(300);
    await run(page, 3);
    const { state, looks } = await roomInfo(page), seen = await look(page);
    if (state.view !== 'computation' || seen.hash !== toHash(state, cat) || looks.measure !== shapeOf({ ...ROOMS[state.domain], form: state.domain }, 'measure')) miss(`after fast changes: ${seen.hash}, the room shows ${toHash(state, cat)}`);
    if (await onStage(page) !== 'room') miss(`after fast changes: ${await onStage(page)} on stage`);
    if (!await page.evaluate(() => window.same === document.querySelector('#stacks-canvas'))) miss('the page was loaded again');
    page.errors.forEach((e) => miss(e));
    return n + 1;
  }),

  // From the room of every sample form, whole or with a part open, to the stack and back: one move, to the place that the
  // address gives, before the lab of that form.
  async 'room: to the stack and back from every sample form'(miss) {
    const counts = await Promise.all(cat.domains.map((form) => withPage({ room: true }, async (page) => {
      await ownClock(page);
      await goRoom(page, `/stacks/#${form}-computation`); await run(page, 2.5);
      const apart = (a, b) => Math.hypot(...a.map((x, i) => x - b[i])), eye = async () => (await roomInfo(page)).eye, there = await eye();
      await address(page, `#${form}-make`); await address(page, ''); await run(page, 2.5);
      const press = (view) => page.evaluate((v) => document.querySelector(`[data-view="${v}"]`).click(), view);
      let n = 0;
      for (const part of [null, 'measure']) {
        await page.evaluate((id) => document.querySelector(`button[data-domain="${id}"]`).click(), form); await run(page, 2.5);
        const whole = await eye();
        if (part) { await page.evaluate((p) => document.querySelector(`#stacks-labels [data-part="${p}"]`).click(), part); await run(page, 2.5); }
        for (const view of ['computation', 'lab']) {
          const at = `${form}, ${part ?? 'whole room'}, to ${view}`, path = [await eye()];
          // The eye at every picture, also at those that the browser draws itself between two of ours.
          await page.evaluate(() => { window.eyes = []; requestAnimationFrame(function note() { window.eyes?.push(document.querySelector('#stacks-stage').room.info().eye); if (window.eyes) requestAnimationFrame(note); }); });
          await press(view); await run(page, 2);
          path.push(...await page.evaluate(() => { const { eyes } = window; window.eyes = null; return eyes; }));
          const { state, looks } = await roomInfo(page), end = path.at(-1), far = apart(path[0], end), steps = path.slice(1).map((p, i) => apart(p, path[i])), way = steps.reduce((a, b) => a + b, 0);
          if (far < 0.5) miss(`${at}: the camera does not move`);
          if (Math.max(...steps) > 0.35 * far) miss(`${at}: ${(100 * Math.max(...steps) / far).toFixed(0)}% of the way at once`);
          if (way > 1.3 * far) miss(`${at}: a detour, ${way.toFixed(1)} for ${far.toFixed(1)}`);
          if (apart(end, view === 'computation' ? there : whole) > 0.05) miss(`${at}: ends ${apart(end, view === 'computation' ? there : whole).toFixed(2)} beside its place`);
          if (state.view !== view || state.domain !== form || looks.measure !== shapeOf({ ...ROOMS[form], form }, 'measure')) miss(`${at}: shows ${state.view} of ${state.domain} with ${looks.measure}`);
          if (await page.evaluate(() => document.querySelector('.is-travelling') !== null)) miss(`${at}: the names stay away`);
          n++;
        }
      }
      page.errors.forEach((e) => miss(`${form}: ${e}`));
      return n;
    })));
    return counts.reduce((a, b) => a + b);
  },

  // Another sample form at a moment when something still moves: the last choice wins, and the page is as if opened by its address.
  'room: another sample form while something moves': async (miss) => {
    const [first, second, last] = [cat.domains[1], cat.domains[3], cat.domains[5]];
    const pick = (page, id) => page.evaluate((d) => document.querySelector(`button[data-domain="${d}"]`).click(), id), press = (page, view) => page.evaluate((v) => document.querySelector(`[data-view="${v}"]`).click(), view);
    const part = (page, id) => page.evaluate((p) => document.querySelector(`#stacks-labels [data-part="${p}"]`).click(), id);
    const point = async (page, id) => { const b = await page.locator(`.sk-choice[data-domain="${id}"]`).boundingBox(); await page.mouse.move(b.x + 22, b.y + b.height / 2, { steps: 4 }); };
    const all = {
      'on the way to the stack': async (page) => { await press(page, 'computation'); await page.waitForTimeout(400); await pick(page, first); await page.waitForTimeout(250); await pick(page, last); },
      'on the way back': async (page) => { await press(page, 'computation'); await page.waitForTimeout(1800); await press(page, 'lab'); await page.waitForTimeout(400); await pick(page, second); await page.waitForTimeout(100); await pick(page, last); },
      'on the way to a part': async (page) => { await part(page, 'measure'); await page.waitForTimeout(300); await pick(page, first); await page.waitForTimeout(60); await pick(page, last); },
      'while the panel opens': async (page) => { await part(page, 'make'); await pick(page, first); await pick(page, last); },
      'while the panel closes': async (page) => { await part(page, 'make'); await page.waitForTimeout(900); await page.keyboard.press('Escape'); await pick(page, last); },
      'while a sample is grown': async (page) => { await point(page, first); await page.waitForTimeout(300); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(60); await point(page, last); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(60); await page.mouse.move(700, 300); },
      'while a sample is grown and the panel opens': async (page) => { await point(page, second); await page.waitForTimeout(250); await part(page, 'measure'); await page.waitForTimeout(80); await pick(page, last); await page.mouse.move(5, 5); },
    };
    const seen = await Promise.all(Object.entries(all).map(([at, act]) => withPage({ room: true }, async (page) => {
      const now = async () => {
        const { state, looks, eye } = await roomInfo(page), place = await page.evaluate(() => ({
          hash: location.hash, pressed: [...document.querySelectorAll('button[data-domain][aria-pressed="true"]')].map((b) => b.dataset.domain).join(), named: document.querySelector('.sk-forms [data-chosen]').textContent,
          panel: document.querySelector('#stacks-panel').hidden ? '' : [...document.querySelectorAll('#stacks-panel :is(h2, [data-option])')].map((e) => e.dataset.option ?? e.textContent).join(), sections: document.querySelectorAll('#stacks-panel .sk-scroll').length,
          grown: [...document.querySelectorAll('.sk-forms .sk-sign')].filter((e) => new DOMMatrix(getComputedStyle(e).transform).a > 1.01).length, away: document.querySelectorAll('.is-travelling').length, open: document.querySelector('.sk-forms .sk-head').getAttribute('aria-expanded'),
        }));
        return { ...place, room: toHash(state, cat), form: state.domain, measure: looks.measure, eye: eye.map((x) => x.toFixed(1)).join() };
      };
      await goRoom(page, '/stacks/');
      await act(page); await page.mouse.move(5, 5); await page.waitForTimeout(3000);
      const after = await now();
      if (after.form !== last || after.pressed !== last || after.measure !== shapeOf({ ...ROOMS[last], form: last, ...(after.room.includes('-measure-') && { measure: after.room.split('-measure-')[1] }) }, 'measure')) miss(`${at}: ${after.form} stands there, ${after.pressed} is marked, Measure shows ${after.measure}`);
      if (after.room !== after.hash) miss(`${at}: the room shows ${after.room} at ${after.hash}`);
      // A page that never moved. The whole room of a form has its choice in the history, not in the address.
      const target = after.hash;
      await goRoom(page, `/stacks/${target}`);
      if ((await roomInfo(page)).state.domain !== last) await pick(page, last);
      await page.mouse.move(5, 5); await page.waitForTimeout(2500);
      const fresh = await now();
      for (const key of Object.keys(fresh)) if (String(after[key]) !== String(fresh[key])) miss(`${at}: ${key} is "${after[key]}", and "${fresh[key]}" when nothing moved`);
      page.errors.forEach((e) => miss(`${at}: ${e}`));
      return 1;
    })));
    return seen.filter(Boolean).length;
  },

  // Orchestration, Data management and Instrument control have one shape for all their options, so another option changes
  // the panel and nothing in the room.
  async 'room: what looks the same stays as it is'(miss) {
    const parts = ['run', 'record', 'connect'];
    const counts = await Promise.all([
      ...cat.domains.map((form) => withPage({ room: true, reducedMotion: 'reduce' }, async (page) => {
        await goRoom(page, `/stacks/#${form}-run`);
        let n = 0;
        for (const part of parts) {
          let first = null;
          for (const option of cat.lab[form][part]) {
            await address(page, `#${form}-${part}-${option}`); await page.mouse.move(5, 5); await page.waitForTimeout(150);
            const [x, y, width, height] = await freeScene(page), shot = await page.screenshot({ clip: { x, y, width, height } }), changed = first ? await pixelsChanged(page, first, shot) : 0;
            if (changed > STRAY) miss(`${form} ${part} ${option}: ${changed} pixels of the picture change`);
            first ??= shot; n++;
          }
        }
        return n;
      })),
      withPage({ room: true }, async (page) => {
        await ownClock(page);
        await goRoom(page, '/stacks/');
        for (const part of parts) {
          await address(page, `#${cat.domains.at(-1)}-${part}`); await run(page, 3);
          const before = await roomInfo(page), other = cat.lab[cat.domains.at(-1)][part].find((o) => o !== before.state.option);
          await page.evaluate((o) => document.querySelector(`#stacks-panel [data-option="${o}"]`).click(), other);
          await settle(page);
          for (let i = 0; i < 10; i++) {
            await run(page, 0.1);
            const now = await roomInfo(page);
            if (now.state.option !== other) miss(`${part}: ${other} is not chosen`);
            if (now.eye.some((x, k) => Math.abs(x - before.eye[k]) > 0.002)) { miss(`${part}: the camera moves for ${other}`); break; }
          }
        }
        return parts.length;
      }),
    ]);
    return counts.reduce((a, b) => a + b);
  },

  // For a finger the name of a part answers on 44 pixels, though its button looks smaller. The box of the button does not
  // tell, so this asks what lies at each place.
  'room: the names are large enough for a finger': (miss) => perLocale(miss, async (locale, route) => {
    const turn = Object.keys(ROUTES).indexOf(locale);
    const counts = await Promise.all([[320, 844], [390, 844], [768, 1024], [1024, 768], [1366, 1024]].map(([width, height]) => withPage({ room: true, reducedMotion: 'reduce', hasTouch: true, isMobile: true, viewport: { width, height } }, async (page) => {
      await goRoom(page, route);
      let n = 0;
      for (const [k, part] of [null, ...PARTS].entries()) {
        const form = cat.domains[(k + turn) % cat.domains.length];
        await address(page, part ? `#${form}-${part}` : ''); await page.waitForTimeout(100);
        await page.evaluate(() => document.querySelector('.sk-scene').scrollIntoView({ block: 'center', behavior: 'instant' }));
        await settle(page);
        const faults = await page.evaluate(() => {
          const names = [...document.querySelectorAll('#stacks-labels [data-part]')].filter((e) => e.checkVisibility({ visibilityProperty: true })), found = [];
          const at = (x, y) => document.elementFromPoint(x, y)?.closest('button');
          for (const name of names) {
            const b = name.getBoundingClientRect(), x = (b.left + b.right) / 2, y = (b.top + b.bottom) / 2;
            let up = 0, down = 0, left = 0, right = 0;
            while (up < 40 && at(x, y - up - 0.5) === name) up += 0.5;
            while (down < 40 && at(x, y + down + 0.5) === name) down += 0.5;
            while (left < 40 && at(x - left - 0.5, y) === name) left += 0.5;
            while (right < 40 && at(x + right + 0.5, y) === name) right += 0.5;
            if (up + down < 43 || left + right < 43) found.push(`${name.textContent.trim()} answers on ${left + right} by ${up + down}`);
            for (const fx of [0.05, 0.5, 0.95]) for (const fy of [0.1, 0.9]) { const other = at(b.left + fx * b.width, b.top + fy * b.height); if (other !== name) found.push(`on ${name.textContent.trim()} answers ${other?.textContent.trim() ?? 'nothing'}`); }
          }
          return { n: names.length, found };
        });
        if (faults.n !== PARTS.length) miss(`${locale} ${width} ${part ?? 'whole room'}: ${faults.n} names`);
        faults.found.forEach((f) => miss(`${locale} ${width} ${part ?? 'whole room'}: ${f}`));
        n += faults.n;
      }
      return n;
    })));
    return counts.reduce((a, b) => a + b);
  }),

  // Highlight, choice and folding of a plate, and what arrives over a line, are heard as in One lab.
  'room: sounds with computation': (miss) => withPage({ room: true }, async (page) => {
    await goRoom(page, `/stacks/${COMPUTATION[0]}`);
    for (const id of ['#stacks-sound', '#stacks-pause']) if (!await page.locator(id).isVisible()) miss(`no ${id}`);
    await page.mouse.click(4, 500);
    await page.waitForFunction(() => document.querySelector('#stacks-stage').room.info().sound.touches);
    await page.mouse.move(5, 5);
    await page.waitForTimeout(2000);
    const adds = async (what, wanted, act) => {
      await page.waitForTimeout(200);
      const before = { ...(await roomInfo(page)).sound.touches };
      await act();
      await page.waitForTimeout(150);
      const after = (await roomInfo(page)).sound.touches;
      for (const [kind, n] of Object.entries({ hover: 0, select: 0, close: 0, ...wanted })) if (n !== null && after[kind] - before[kind] !== n) miss(`${what}: ${after[kind] - before[kind]} of ${kind}, expected ${n}`);
    };
    const name = page.locator('#stacks-layers [data-layer="workflow"]');
    await adds('onto a name', { hover: 1 }, () => name.hover());
    await adds('a layer opens', { select: 1 }, () => name.click());
    await adds('it folds', { close: 1 }, () => name.click());
    await page.mouse.move(5, 5);
    await page.waitForTimeout(2500);
    const on = (await spotsOf(page)).data, spot = on[on.length >> 1];
    await page.mouse.move(5, 5);
    await page.waitForTimeout(1500);
    await adds('onto a plate', { hover: 1 }, () => page.mouse.move(...spot));
    await adds('a click on it', { select: 1, hover: null }, () => page.mouse.down().then(() => page.mouse.up()));
    page.errors.forEach((e) => miss(e));
    return 5;
  }),

  // In every language, on every width, over the rounds: no name on another name, a switch, a plate, a screen or its own part.
  'room: names keep clear of the stack': (miss) => perLocale(miss, async (locale, route) => {
    const counts = await Promise.all([COMPUTATION[0], COMPUTATION[1]].map((hash) => withPage({ room: true }, async (page) => {
      await ownClock(page);
      await goRoom(page, `${route}${hash}`);
      let names = 0;
      await run(page, 5);
      for (let i = 0; i < (hash === COMPUTATION[0] ? 5 : 1); i++) for (const [width, height] of [[1512, 900], [1024, 900], [1280, 720], [1024, 768], [768, 900], ...(i === 1 ? [[560, 900]] : []), [390, 844], [320, 844]]) for (const [open, turn] of !i ? [[null], ['learned']] : i === 1 && width > 400 ? [[null, [0.02, 0.03]], [null, [0.97, 0.2]], [null, [0.02, 0.97]], [null, [0.97, 0.97]]] : [[null]]) {
        await page.setViewportSize({ width, height });
        await settle(page);
        if (open) await page.click(`#stacks-layers [data-layer="${open}"]`);
        await page.mouse.move(0, 0); // at rest over a filter it would open that
        await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); // opening a layer scrolls to its text
        await settle(page);
        // The view turns with the mouse, and the names go along.
        await page.evaluate((to) => { const c = document.querySelector('#stacks-canvas'), b = c.getBoundingClientRect(); c.dispatchEvent(new PointerEvent('pointermove', { clientX: b.x + to[0] * b.width, clientY: b.y + to[1] * b.height, pointerType: 'mouse', bubbles: true })); }, turn ?? [0.5, 0.5]);
        await run(page, 2.6);
        const r = await page.evaluate(() => {
          const stage = document.querySelector('.sk-scene').getBoundingClientRect(), { room } = document.querySelector('#stacks-stage'), faults = [];
          const all = [...document.querySelectorAll('#stacks-layers button, #stacks-stack-title, #stacks-layers .sk-step, #stacks-sound, #stacks-pause, .sk-menu')].filter((e) => e.checkVisibility());
          const box = (e) => e.getBoundingClientRect(), touch = (b, c) => b.left < c.right - 0.5 && c.left < b.right - 0.5 && b.top < c.bottom - 0.5 && c.top < b.bottom - 0.5;
          all.forEach((e, i) => {
            const b = box(e), name = e.textContent.trim();
            if (!e.matches('.sk-menu') && (b.left < stage.left || b.right > stage.right || b.top < stage.top || b.bottom > stage.bottom)) faults.push(`${name} leaves the stage`);
            if (e.scrollWidth > e.clientWidth + 1 || (e.dataset.layer && b.height < 36)) faults.push(`${name} does not fit`);
            all.slice(i + 1).forEach((o) => { if (touch(b, box(o))) faults.push(`${name} touches ${o.textContent.trim()}`); });
            if (e.matches('#stacks-sound, #stacks-pause')) return;
            const covered = new Set([0, 0.25, 0.5, 0.75, 1].flatMap((fx) => (e.dataset.name ? [0.5, 1] : [0, 0.5, 1]).map((fy) => room[e.dataset.name ? 'seen' : 'under'](b.left + fx * b.width, b.top + fy * b.height))));
            const { name: part } = e.dataset, plates = [...document.querySelectorAll('#stacks-layers [data-layer]')].map((l) => l.dataset.layer);
            for (const not of [part, ...plates, ...(part === 'decide' && innerWidth > 480 ? ['arrows', 'analyse'] : []) /* on a phone it may touch the tip of one */]) if (not && covered.has(not)) faults.push(`${name.replace(/\s+/g, ' ').slice(0, 30)} covers ${not}`);
          });
          // The line of Decide reaches it beside the arrows.
          const own = document.querySelector('#stacks-layers [data-line="decide"]');
          if (own.checkVisibility()) for (let i = 0; i < 20; i++) { const p = own.getPointAtLength(own.getTotalLength() * i / 20), on = room.seen(stage.left + p.x, stage.top + p.y); if (innerWidth > 480 && ['arrows', 'analyse'].includes(on)) { faults.push(`the line of decide runs over ${on}`); break; } }
          // A line runs from each name to its own plate.
          const lines = [...document.querySelectorAll('.sk-leaders [data-leader]')].filter((e) => e.checkVisibility());
          for (const path of lines) {
            const { x, y } = path.getPointAtLength(path.getTotalLength()), start = path.getPointAtLength(0), label = box(document.querySelector(`#stacks-layers [data-layer="${path.dataset.leader}"]`));
            const near = [0, 3, 6, 10].flatMap((d) => [-3, 0, 3].map((e) => room.under(stage.left + x + d, stage.top + y + e)));
            for (let at = 0, whole = path.getTotalLength(); at < whole; at += 3) {
              const p = path.getPointAtLength(at), over = all.find((e) => { const b = box(e); return stage.left + p.x > b.left && stage.left + p.x < b.right && stage.top + p.y > b.top && stage.top + p.y < b.bottom; });
              if (over && over !== document.querySelector(`#stacks-layers [data-layer="${path.dataset.leader}"]`)) { faults.push(`${over.textContent.trim()} covers the line of ${path.dataset.leader}`); break; }
            }
            if (!near.includes(path.dataset.leader)) faults.push(`the line of ${path.dataset.leader} ends at ${near[4]}`);
            if (Math.abs(stage.left + start.x - label.right) > 6 || Math.abs(stage.top + start.y - (label.top + label.bottom) / 2) > 3) faults.push(`the line of ${path.dataset.leader} does not begin at its name`);
          }
          return { n: all.length, layers: all.filter((e) => e.dataset.layer).length, lines: lines.length, faults };
        });
        const at = `${locale} ${width}x${height} ${hash}${open ? ' one open' : ''}${turn ? ` turned to ${turn}` : ''} round ${i}`;
        if (r.layers !== 7 || r.lines !== (width > 400 ? 7 : 0)) miss(`${at}: ${r.layers} names, ${r.lines} lines`);
        r.faults.forEach((f) => miss(`${at}: ${f}`));
        names += r.n;
        if (open) await page.click(`#stacks-layers [data-layer="${open}"]`);
      }
      page.errors.forEach((e) => miss(e));
      return names;
    })));
    return counts[0] && counts[1] && counts[0] + counts[1];
  }),

  'room: the theme changes its colours and keeps the part': (miss) => withPage({ room: true, reducedMotion: 'reduce' }, async (page) => {
    await goRoom(page, '/stacks/#films-make-vacuum');
    const brightness = async () => {
      const shot = (await page.locator('#stacks-canvas').screenshot()).toString('base64');
      return page.evaluate(async (data) => {
        const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()), pen = new OffscreenCanvas(image.width, image.height).getContext('2d');
        pen.drawImage(image, 0, 0);
        const { data: bytes } = pen.getImageData(0, 0, image.width, image.height);
        return bytes.reduce((sum, value, i) => i % 4 < 3 ? sum + value : sum, 0) / (bytes.length * 0.75);
      }, shot);
    };
    const dark = await brightness();
    await page.click('#theme-toggle');
    await page.waitForTimeout(500);
    const light = await brightness(), seen = await look(page);
    if (!(light > dark + 60)) miss(`the canvas goes from ${dark.toFixed(0)} to ${light.toFixed(0)}`);
    if (seen.hash !== '#films-make-vacuum' || seen.title !== words.en.options['films-make-vacuum'] || toHash((await roomInfo(page)).state, cat) !== seen.hash) miss(`the choice became ${seen.hash}, ${seen.title}`);
    return 2;
  }),

  'room: the page says that it is loading, and never shows the flat drawing first': async (miss) => {
    const watch = () => {
      window.seen = [];
      requestAnimationFrame(function step() {
        const shows = (sel) => [...document.querySelectorAll(sel)].some((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true })), scene = document.querySelector('.sk-scene');
        const now = scene && [['room', '#stacks-canvas'], ['flat', '#stacks-stage .fl, .sk-scene:not(.has-room) .sk-label'], ['loading', '.sk-loading']].filter(([, sel]) => shows(sel)).map(([name]) => name).join(' and ');
        if (now && window.seen.at(-1)?.now !== now) window.seen.push({ now });
        if (now) Object.assign(window.seen.at(-1), { high: scene.offsetHeight, top: scene.offsetTop }); // the last one: the address is read a moment after the first picture
        requestAnimationFrame(step);
      });
    };
    const counts = await Promise.all(Object.entries({ PHONE, DESKTOP }).flatMap(([size, viewport]) => ['', '#films-make', COMPUTATION[0], BETWEEN].map((hash) => withPage({ room: true, viewport }, async (page) => {
      await page.addInitScript(watch);
      await goRoom(page, `/stacks/${hash}`);
      await page.waitForSelector('.sk-scene.has-room', { timeout: 20000 });
      await settle(page);
      const seen = await page.evaluate(() => window.seen), order = seen.map((s) => s.now).join(', ');
      if (order !== 'loading, room') miss(`${size} ${hash}: ${order}`);
      else for (const side of ['high', 'top']) if (Math.abs(seen[0][side] - seen[1][side]) > 1) miss(`${size} ${hash}: ${side} goes from ${seen[0][side]} to ${seen[1][side]} px`);
      return 1;
    }))));
    // The script of the room comes late: the drawing after 15 s, and then the room after all. Meanwhile a part closes with the focus on its name.
    counts.push(await withPage({ room: true, viewport: PHONE }, async (page) => {
      let come;
      const late = new Promise((done) => { come = done; });
      await page.addInitScript(watch);
      await page.route('**/*.js', async (route) => { const answer = await route.fetch(), body = await answer.text(); if (/WebGLRenderer/.test(body)) await late; await route.fulfill({ response: answer, body }); });
      await go(page, '/stacks/#films-make');
      await page.keyboard.press('Escape');
      const focus = await page.evaluate(() => document.activeElement.dataset.part);
      if (focus !== 'make') miss(`closed while loading: the focus is on ${focus}`);
      await page.evaluate(() => document.activeElement.blur());
      await page.waitForSelector('.sk-scene:not(.is-loading)', { timeout: 20000 });
      await settle(page);
      come();
      await page.waitForSelector('.sk-scene.has-room', { timeout: 20000 });
      await settle(page);
      const order = (await page.evaluate(() => window.seen)).map((s) => s.now).filter((now, i, all) => now !== 'flat and loading' && now !== all[i - 1]).join(', ');
      if (!/^loading, (loading, )?flat, room$/.test(order)) miss(`a late room: ${order}`);
      return 1;
    }));
    // The room cannot be fetched: the flat drawing takes its place.
    counts.push(await withPage({ room: true }, async (page) => {
      await page.route('**/*.js', async (route) => { const answer = await route.fetch(), text = await answer.text(); return /WebGLRenderer/.test(text) ? route.abort() : route.fulfill({ response: answer, body: text }); });
      await go(page, '/stacks/');
      await page.waitForSelector('.sk-scene:not(.is-loading)', { timeout: 10000 }).catch(() => {});
      const shown = await onStage(page);
      if (shown !== 'flat') miss(`without its script: ${shown || 'nothing'} on stage`);
      return 1;
    }));
    return counts.reduce((a, b) => a + b);
  },

  'room: is fetched after the text': (miss) => withPage({ room: true }, async (page) => {
    await page.addInitScript(() => {
      new MutationObserver((_, watch) => {
        if (!document.querySelector('#stacks-panel .sk-scroll')?.textContent.trim()) return;
        window.textAt = performance.now();
        watch.disconnect();
      }).observe(document, { childList: true, subtree: true });
    });
    // Known by what is in it, because a build gives it another name.
    const found = [];
    page.on('response', (r) => { if (r.request().resourceType() === 'script') found.push(r.text().then((text) => /WebGLRenderer/.test(text) ? r.url() : null, () => null)); });
    await goRoom(page, '/stacks/#films-make');
    const rooms = (await Promise.all(found)).filter(Boolean);
    const times = await page.evaluate((urls) => ({ text: window.textAt, room: Math.min(...urls.map((u) => performance.getEntriesByName(u)[0].startTime)) }), rooms);
    if (!(times.text < times.room)) miss(`text after ${times.text?.toFixed(0)} ms, room asked for after ${times.room.toFixed(0)} ms`);
    // No other page of the site asks for it.
    await load(page, '/about/');
    await page.waitForTimeout(500);
    const elsewhere = (await Promise.all(found)).filter(Boolean).length - rooms.length;
    if (elsewhere) miss(`${elsewhere} of its scripts asked for on another page`);
    return rooms.length;
  }),

  async 'no request elsewhere'(miss) {
    const counts = await Promise.all(['dark', 'light'].flatMap((theme) => ['en', 'zh', 'ja', 'ko'].map((locale) => withPage({ theme, room: true }, async (page) => {
      let requests = 0;
      page.on('request', (r) => { requests++; if (!r.url().startsWith(`${BASE}/`) && !/^(data|blob):/.test(r.url())) miss(`${locale} ${theme}: ${r.url()}`); });
      await goRoom(page, `${ROUTES[locale]}${BETWEEN}`);
      if (!(await look(page)).open) miss(`${locale} ${theme}: the choice is not open`);
      if (!requests) miss(`${locale} ${theme}: no request seen`);
      return requests;
    }))));
    return counts.reduce((a, b) => a + b);
  },
};

async function fps() {
  const RUNS = 3, SECONDS = 10, BLANK = 58, ENOUGH = 55, SHARP = 1.5;
  const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
  const measure = async (page, seconds) => {
    const gaps = await page.evaluate((ms) => new Promise((done) => {
      const list = [];
      let first, last;
      requestAnimationFrame(function step(t) {
        if (last === undefined) first = t; else list.push(t - last);
        last = t;
        if (t - first < ms) requestAnimationFrame(step); else done(list);
      });
    }), seconds * 1000);
    gaps.sort((a, b) => a - b);
    return { median: 1000 / middle(gaps), slowest: 1000 / gaps[Math.floor(gaps.length * 0.95)] };
  };
  const addresses = typeof args.fps === 'string' ? [args.fps] : ['', COMPUTATION[0], BETWEEN].map((hash) => `/stacks/${hash}`);
  let smooth = true;
  for (const theme of ['dark', 'light']) {
    const ctx = await browser.newContext({ viewport: DESKTOP, deviceScaleFactor: 2 });
    await ctx.addInitScript((t) => { if (location.protocol !== 'about:') localStorage.setItem('sdl-map-theme', t); }, theme);
    const page = await ctx.newPage();
    for (const path of addresses) {
      const runs = [];
      let sharp = Infinity, renderer = '';
      for (let i = 0; i < RUNS; i++) {
        await page.goto('about:blank');
        await page.bringToFront();
        await page.waitForTimeout(500);
        const { median: blank } = await measure(page, 2);
        if (blank < BLANK) throw new Error(`No judgement: a blank page runs at ${blank.toFixed(0)} a second, so the computer is busy. Try again later.`);
        await load(page, path);
        await page.waitForTimeout(3000);
        if (args.menu) { await page.focus(`.sk-${args.menu} .sk-head`); await page.keyboard.press('Enter'); await page.waitForTimeout(500); }
        // Meanwhile the pointer runs along the samples, or the camera goes to the stack and back.
        let going = true;
        const row = args.along && await page.locator('.sk-forms .sk-choices').boundingBox();
        const busy = (async () => {
          for (let i = 0; going && (args.along || args.travel); i++) {
            if (args.along) { await page.mouse.move(row.x + row.width * (0.5 - 0.48 * Math.cos(i / 25)), row.y + row.height - 24); await page.waitForTimeout(16); }
            else { await page.evaluate((v) => document.querySelector(`[data-view="${v}"]`).click(), i % 2 ? 'lab' : 'computation'); await page.waitForTimeout(1300); }
          }
        })();
        runs.push({ blank, ...await measure(page, SECONDS) });
        going = false;
        await busy;
        const drawn = await page.evaluate(() => {
          const gl = document.createElement('canvas').getContext('webgl2'), info = gl?.getExtension('WEBGL_debug_renderer_info');
          const sizes = [...document.querySelectorAll('canvas')].filter((c) => c.checkVisibility() && c.clientWidth).map((c) => c.width / c.clientWidth);
          return { renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '', sizes };
        });
        renderer = drawn.renderer;
        sharp = Math.min(sharp, ...drawn.sizes);
      }
      if (!renderer || /swiftshader|software|llvmpipe/i.test(renderer)) throw new Error(`No judgement: drawn without a graphics card (${renderer || 'no WebGL'}).`);
      const [median, slowest, blank] = ['median', 'slowest', 'blank'].map((key) => middle(runs.map((r) => r[key])));
      const good = median >= ENOUGH && sharp >= SHARP - 0.01;
      smooth &&= good;
      console.log(`${good ? 'ok  ' : 'FAIL'} ${path} ${theme}: median ${median.toFixed(0)} a second, slowest 5% ${slowest.toFixed(0)}, blank page ${blank.toFixed(0)}, ${sharp === Infinity ? 'no canvas' : `sharpness ${sharp.toFixed(2)}`}`);
    }
    await ctx.close();
  }
  return smooth;
}

async function shots() {
  mkdirSync(OUT, { recursive: true });
  const looks = [['en', 'dark'], ['en', 'light'], ['zh', 'dark'], ['ja', 'light'], ['ja', 'dark'], ['zh-Hant', 'dark'], ['zh-Hant', 'light'], ['ko', 'dark']];
  await Promise.all(looks.flatMap(([locale, theme]) => [DESKTOP, PHONE].map((viewport) =>
    withPage({ viewport, theme, deviceScaleFactor: viewport === PHONE ? 2 : 1 }, async (page) => {
      await go(page, ROUTES[locale]);
      await page.addStyleTag({ content: 'astro-dev-toolbar { display: none; }' });
      for (const [name, hash] of [['room', ''], ['make', '#films-make'], ['measure', '#films-measure-during'], ['move', '#films-move'], ['equipment', '#tool-ot-2'], ['connect', '#films-connect'], ['record', '#films-record'], ['run', '#films-run'], ['sila', '#tool-sila-2'], ...COMPUTATION.map((h) => [h.slice(1), h]), ['between', BETWEEN], ['coordination', '#between-coordination']]) {
        await address(page, hash);
        await page.screenshot({ path: `${OUT}/${viewport.width}-${locale}-${theme}-${name}.png` });
      }
    }))));
  console.log(`     screenshots in ${OUT}`);
}

const started = Date.now();
const wished = Object.entries(CHECKS).filter(([name]) => !args.only || name.includes(args.only)), chosen = wished.filter(([name]) => !NO_GLASS.includes(name));
for (const [name] of wished) if (!chosen.some(([other]) => other === name)) console.log(`skip ${name}: this engine draws glass without its blur; checked in Chrome`);
if (!chosen.length) throw new Error(`no check is called ${args.only}`);
const results = await Promise.all(chosen.map(async ([name, check]) => {
  const misses = [];
  let found = 0;
  try { found = await check((m) => misses.push(m)); } catch (e) { misses.push(e.message.split('\n')[0]); }
  if (!found) misses.push('nothing was checked');
  console.log(`${misses.length ? 'FAIL' : 'ok  '} ${name}: ${found} checked${misses.map((m) => `\n       ${m}`).join('')}`);
  return !misses.length;
}));
console.log(`${results.filter(Boolean).length} of ${results.length} checks passed${args.only ? ` (${Object.keys(CHECKS).length} in all)` : ''} in ${Math.round((Date.now() - started) / 1000)} s`);
if (args.shots) await shots();
await browser.close();
process.exit(results.every(Boolean) ? 0 : 1);
