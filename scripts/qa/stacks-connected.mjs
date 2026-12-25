// Browser checks for "Connected labs" on the Stacks page, against a running dev server or preview.
//   node scripts/qa/stacks-connected.mjs --base http://127.0.0.1:4321 [--browser webkit] [--only "part of a name"]
// Every check says how many things it looked at and fails when it found none. Exits 1 on any miss.
import { chromium, webkit } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { ROOMS, look } from '../../src/scripts/stacks/room/looks.js';
import { QUIET, quietPage } from './stacks-gaps.mjs';
import { CROSSINGS, LIGHTS, TURN } from '../../src/scripts/stacks/room/crossings.js';

const arg = (name) => { const at = process.argv.indexOf(`--${name}`); return at > 0 ? process.argv[at + 1] : null; };
const BASE = (arg('base') ?? 'http://127.0.0.1:4321').replace(/\/$/, '');
const read = (p) => JSON.parse(readFileSync(new URL(`../../src/${p}`, import.meta.url), 'utf8'));
const stacks = read('data/sdl_stacks.json'), words = read('i18n/stacks.json');
const ROUTES = { en: '/stacks/', zh: '/zh/stacks/', 'zh-Hant': '/zh/stacks/?script=Hant', ja: '/ja/stacks/', ko: '/ko/stacks/' };
const WIDTHS = [1512, 1024, 768, 390, 320];
const FORMS = stacks.computation.map((d) => d.id);
const ENGINE = arg('browser') === 'webkit' ? 'webkit' : 'chrome';
const browser = ENGINE === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome', headless: true });

async function withRoom({ path = '/stacks/#between', width = 1512, height = 900, clock = true, setup, early, cut, ...options }, use) {
  const ctx = await browser.newContext({ viewport: { width, height }, ...options });
  try {
    const page = await ctx.newPage();
    page.setDefaultTimeout(5000);
    page.errors = [];
    page.on('pageerror', (e) => page.errors.push(e.message));
    // The page's own time: `runAhead(seconds)` draws the pictures of so many seconds one right after the other.
    if (clock) await page.addInitScript(() => {
      const real = window.requestAnimationFrame;
      let waiting = new Map(), ahead = 0, ids = 0, latest = 0;
      const flush = (t) => { latest = Math.max(latest, t); const now = waiting; waiting = new Map(); for (const f of now.values()) f(latest); };
      window.requestAnimationFrame = (f) => { waiting.set(++ids, f); return ids; };
      window.cancelAnimationFrame = (id) => waiting.delete(id);
      real.call(window, function refresh(t) { real.call(window, refresh); flush(t + ahead); });
      window.runAhead = (seconds) => { for (let i = 0; i < seconds * 25; i++) { ahead += 40; flush(performance.now() + ahead); } };
    });
    // Counts what is drawn: calls, and triangles.
    await page.addInitScript(() => {
      const gl = WebGL2RenderingContext.prototype;
      window.drawn = { calls: 0, triangles: 0 };
      for (const [name, count, times] of [['drawElements', 1], ['drawArrays', 2], ['drawElementsInstanced', 1, 4], ['drawArraysInstanced', 2, 3]]) {
        const real = gl[name];
        gl[name] = function (...a) { if (a[0] === 4) { window.drawn.calls++; window.drawn.triangles += a[count] / 3 * (times ? a[times] : 1); } return real.apply(this, a); };
      }
    });
    if (setup) await page.addInitScript(setup);
    // `cut`: changes the page on its way to the browser.
    if (cut) await page.route((url) => url.pathname.endsWith('/stacks/'), async (route) => { const response = await route.fetch(); await route.fulfill({ response, body: cut(await response.text()) }); });
    await page.goto(BASE + path, { waitUntil: 'load', timeout: 30000 });
    // `early`: the check itself waits for what it looks at. Otherwise all three views have been built.
    if (!early) await page.waitForFunction(() => document.querySelector('#stacks-stage')?.room?.info().whole, null, { timeout: 30000 });
    return await use(page);
  } finally { await ctx.close(); }
}
const run = (page, seconds) => page.evaluate((s) => window.runAhead(s), seconds);
const info = (page) => page.evaluate(() => document.querySelector('#stacks-stage').room.info());
const hashOf = (page) => page.evaluate(() => location.hash);
const openOptions = (page) => page.$$eval('#stacks-panel [data-option][aria-expanded="true"]', (all) => all.map((b) => b.dataset.option).join());

const CHECKS = {
  // Five rooms come, all eight play one after another at one pace, and the one that plays has its name marked.
  'five rooms and all eight in turn': (miss) => withRoom({}, async (page) => {
    await run(page, 2);
    const { network } = await info(page);
    if (network.grown !== 1 || Object.values(network.come).length !== 4 || Object.values(network.come).some((s) => s < 1)) miss(`the rooms stand at ${JSON.stringify(network.come)}`);
    const seen = [];
    for (let t = 0; t < TURN * 8 + 1; t += 0.4) {
      const { playing, clock, time, marked } = await page.evaluate(() => { window.runAhead(0.4); const { network, time } = document.querySelector('#stacks-stage').room.info(); return { ...network, time, marked: [...document.querySelectorAll('#stacks-crossings button.is-playing')].map((e) => e.dataset.option).join() }; });
      if (marked !== playing) miss(`${playing} plays and ${marked || 'no name'} is marked`);
      if (seen.at(-1)?.id !== playing) seen.push({ id: playing, began: time - clock });
    }
    if (new Set(seen.map((s) => s.id)).size !== 8) miss(`only ${seen.map((s) => s.id)} played`);
    seen.slice(1).forEach(({ id, began }, k) => { const took = began - seen[k].began; if (Math.abs(took - TURN) > 0.15) miss(`${seen[k].id} plays ${took.toFixed(1)} s before ${id}, not ${TURN}`); });
    page.errors.forEach((e) => miss(e));
    return seen.length;
  }),

  // A chosen one plays alone, larger and from nearer; the same click, or Escape, brings all eight back; the X goes to the lab.
  'a chosen crossing plays alone': (miss) => withRoom({}, async (page) => {
    await run(page, 2);
    const far = (await info(page)).eye;
    for (const id of CROSSINGS) {
      await page.evaluate((i) => document.querySelector(`#stacks-crossings [data-option="${i}"]`).click(), id);
      await run(page, 2);
      const { network, eye } = await info(page);
      if (await hashOf(page) !== `#between-${id}` || await openOptions(page) !== id) miss(`${id}: address ${await hashOf(page)}, open in the panel: ${await openOptions(page)}`);
      if (!(Math.hypot(...eye) < Math.hypot(...far) - 0.5)) miss(`${id}: the camera does not come nearer`);
      for (let t = 0; t < TURN + 1; t += 1) { await run(page, 1); if ((await info(page)).network.playing !== id) miss(`${id}: something else plays`); }
      if (network.chosen !== id) miss(`${id}: ${network.chosen} is chosen`);
    }
    await page.evaluate((i) => document.querySelector(`#stacks-panel [data-option="${i}"]`).click(), CROSSINGS.at(-1));
    await run(page, 1);
    if (await hashOf(page) !== '#between' || await openOptions(page) || (await info(page)).network.chosen) miss(`the same click again: ${await hashOf(page)}, ${await openOptions(page)} open`);
    await page.evaluate(() => { location.hash = '#between-sample'; });
    await run(page, 1);
    await page.keyboard.press('Escape');
    if (await hashOf(page) !== '#between') miss(`Escape goes to ${await hashOf(page)}`);
    // Escape from a link inside it: the focus is back on the name that opened it.
    for (const from of ['#stacks-crossings', '#stacks-panel']) {
      await page.evaluate((f) => { const b = document.querySelector(`${f} [data-option="access"]`); b.focus(); b.click(); }, from);
      await run(page, 1);
      const inside = await page.evaluate(() => { document.querySelector('#stacks-panel .sk-opt.is-open [data-fold]').click(); const link = document.querySelector('#stacks-panel .sk-opt.is-open .sk-details a'); link?.focus(); return !!link && document.activeElement === link; });
      if (!inside) miss('no link in the open crossing took the focus');
      await page.keyboard.press('Escape');
      await run(page, 1);
      const there = await page.evaluate((f) => { const e = document.activeElement; return e.matches(`${f} [data-option="access"]`) ? '' : e.dataset.option ?? e.tagName; }, from);
      if (there) miss(`Escape from a link, opened in ${from}: the focus is on ${there}`);
    }
    await page.evaluate(() => { location.hash = '#between-sample'; });
    await run(page, 1);
    await page.evaluate(() => document.querySelector('#stacks-panel [data-close]').click());
    if ((await info(page)).state.view !== 'lab') miss(`the X goes to ${await hashOf(page)}`);
    page.errors.forEach((e) => miss(e));
    return CROSSINGS.length + 3;
  }),

  // A sign in the room answers to the pointer and to a click like its name.
  'signs in the room can be chosen': (miss) => withRoom({ reducedMotion: 'reduce' }, async (page) => {
    await run(page, 1);
    const spots = await page.evaluate(() => {
      const { left, top, width, height } = document.querySelector('#stacks-canvas').getBoundingClientRect(), { room } = document.querySelector('#stacks-stage'), found = {};
      for (let y = top + 4; y < top + height; y += 6) for (let x = left + 4; x < left + width; x += 6) if (document.elementFromPoint(x, y)?.id === 'stacks-canvas') { const what = room.under(x, y); if (what) (found[what] ??= []).push([x, y]); }
      return found;
    });
    let n = 0;
    for (const id of CROSSINGS) {
      if (!spots[id]?.length) { miss(`${id} cannot be hit`); continue; }
      await page.mouse.move(...spots[id][spots[id].length >> 1]);
      await run(page, 0.2);
      const over = await page.$$eval('#stacks-crossings button.is-over', (all) => all.map((e) => e.dataset.option).join());
      if (over !== id) miss(`over the sign of ${id} the name of ${over || 'none'} answers`);
      n++;
    }
    const strange = Object.keys(spots).filter((id) => !CROSSINGS.includes(id));
    if (strange.length) miss(`parts of the lab answer too: ${strange}`);
    const spot = spots.request[spots.request.length >> 1];
    await page.mouse.click(...spot);
    if (await hashOf(page) !== '#between-request') miss(`a click on the slip goes to ${await hashOf(page)}`);
    return n;
  }),

  // Also what is on its way can be chosen, and a click beside everything never leaves the view.
  'what moves can be chosen, empty floor leaves nothing': (miss) => withRoom({}, async (page) => {
    await run(page, 2);
    const scan = () => page.evaluate(() => {
      const { left, top, width, height } = document.querySelector('#stacks-canvas').getBoundingClientRect(), { room } = document.querySelector('#stacks-stage'), found = { none: [] };
      for (let y = top + 6; y < Math.min(top + height, innerHeight - 60); y += 9) for (let x = left + 6; x < left + width; x += 9) if (document.elementFromPoint(x, y)?.id === 'stacks-canvas') (found[room.under(x, y) ?? 'none'] ??= []).push([x, y]);
      return found;
    });
    const clickOn = async (spots) => { await page.mouse.click(...spots[spots.length >> 1]); await run(page, 0.3); return hashOf(page); };
    // How far it reaches across the picture while it plays, in pixels: the ways of the stream and of the pieces, the lock, the tags.
    const wide = { 'raw-data': 90, 'identity-and-words': 150, access: 60, 'shared-models': 150 };
    let n = 0;
    for (const [id, least] of Object.entries(wide)) {
      for (let k = 0; k < 200; k++) { const { network: { playing, clock } } = await info(page); if (playing === id && clock > 0.8) break; await run(page, 0.2); }
      const spots = (await scan())[id] ?? [], reach = spots.length ? Math.max(...spots.map(([x]) => x)) - Math.min(...spots.map(([x]) => x)) : 0;
      if (reach < least) miss(`${id} on its way answers over ${reach} px only`);
      if (id === 'raw-data' && spots.length) { const now = await clickOn(spots); if (now !== '#between-raw-data') miss(`a click on the stream goes to ${now}`); await page.evaluate(() => { location.hash = '#between'; }); await run(page, 1); }
      n++;
    }
    const beside = await clickOn((await scan()).none);
    if (beside !== '#between') miss(`a click beside everything goes to ${beside || 'the lab'}`);
    await page.evaluate(() => document.querySelector('#stacks-crossings [data-option="sample"]').click());
    await run(page, 2);
    const closed = await clickOn((await scan()).none);
    if (closed !== '#between') miss(`with a choice open, a click beside everything goes to ${closed || 'the lab'}`);
    return n + 2;
  }),

  // That these are no real labs is read with the picture: without scrolling on a wide screen, above the panel on a phone.
  async 'the note stands with the picture'(miss) {
    let n = 0;
    for (const [locale, route] of Object.entries(ROUTES)) n += await withRoom({ path: `${route}#between`, reducedMotion: 'reduce', clock: false }, async (page) => {
      const sizes = [[1512, 900], [1512, 982], [1024, 900], [768, 900], [390, 844], [320, 700]];
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(300);
        const r = await page.evaluate(() => {
          const note = [...document.querySelectorAll('[data-room-note="between"]')].find((e) => e.checkVisibility()), b = note.getBoundingClientRect(), box = (e) => e.getBoundingClientRect();
          const names = [...document.querySelectorAll('#stacks-crossings button')].filter((e) => { const c = box(e); return c.left < b.right && b.left < c.right && c.top < b.bottom && b.top < c.bottom; }).map((e) => e.textContent.trim());
          return { text: note.innerText, top: b.top, bottom: b.bottom, right: b.right, left: b.left, names, cut: note.scrollWidth > note.clientWidth + 1, end: innerHeight - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--shell-bottom')) || 0), panel: box(document.querySelector('#stacks-panel')), beside: innerWidth > 980 };
        });
        const at = `${locale} ${width}x${height}`;
        if (!r.text.includes(words[locale].ui.exampleRooms)) miss(`${at}: the note says "${r.text}"`);
        if (r.beside ? r.bottom > r.end || r.right > r.panel.left : r.bottom > r.panel.top) miss(`${at}: the note ends at ${Math.round(r.bottom)}, ${r.beside ? `the footer begins at ${Math.round(r.end)}` : `the panel at ${Math.round(r.panel.top)}`}`);
        if (r.names.length) miss(`${at}: the note touches ${r.names}`);
        if (r.cut || r.left < 0 || r.right > width) miss(`${at}: the note does not fit`);
      }
      return sizes.length;
    });
    return n;
  },

  // On a choice the other names stay on their side of the sign, unless that would take one over the edge or onto another.
  async 'names stay on their side'(miss) {
    let n = 0, forced = [];
    for (const [locale, route] of Object.entries(ROUTES)) await withRoom({ path: `${route}#between`, reducedMotion: 'reduce', clock: false }, async (page) => {
      const sides = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#stacks-crossings button')].map((e) => {
        const stage = document.querySelector('.sk-scene').getBoundingClientRect(), id = e.dataset.option, b = e.getBoundingClientRect(), line = document.querySelector(`[data-tie="${id}"]`), end = line.getPointAtLength(line.getTotalLength()), dot = [end.x, end.y];
        const way = [(b.left + b.right) / 2 - stage.left - dot[0], (b.top + b.bottom) / 2 - stage.top - dot[1]], long = Math.hypot(...way);
        return [id, { way: way.map((x) => x / long), box: { x: b.left - stage.left, y: b.top - stage.top, w: b.width, h: b.height }, dot }];
      })));
      for (const width of [1512, 1024, 768]) {
        await page.setViewportSize({ width, height: 900 });
        await page.evaluate(() => { location.hash = '#between'; });
        await page.waitForTimeout(300);
        const rest = await sides(), stage = await page.evaluate(() => { const s = document.querySelector('.sk-scene'), c = getComputedStyle(s); return [s.clientWidth - parseFloat(c.paddingInlineEnd), s.clientHeight]; });
        for (const id of CROSSINGS) {
          await page.evaluate((h) => { location.hash = h; }, `#between-${id}`);
          await page.waitForTimeout(250);
          const now = await sides(), { spots } = await info(page);
          for (const [other, { way, box }] of Object.entries(now)) if (other !== id) {
            n++;
            const [a, b] = rest[other].way;
            if (a * way[0] + b * way[1] > 0.5) continue;
            // It moved to another side: is there no free place on the old one?
            const spot = spots[other], edge = Math.min(spot.w / Math.max(1e-6, Math.abs(a)), spot.h / Math.max(1e-6, Math.abs(b)));
            const free = [14, 22, 32, 45].some((far) => {
              const reach = edge + far + Math.min(Math.abs(a) < 0.01 ? 1e9 : box.w / 2 / Math.abs(a), Math.abs(b) < 0.01 ? 1e9 : box.h / 2 / Math.abs(b)), x = spot.x + a * reach - box.w / 2, y = spot.y + b * reach - box.h / 2;
              return x > 10 && y > 62 && x + box.w < stage[0] - 10 && y + box.h < stage[1] - 34 && !Object.entries(now).some(([k, o]) => k !== other && x < o.box.x + o.box.w + 8 && o.box.x < x + box.w + 8 && y < o.box.y + o.box.h + 8 && o.box.y < y + box.h + 8);
            });
            if (free) miss(`${locale} ${width}, ${id} chosen: the name of ${other} changes side`); else forced.push(`${locale} ${width} ${id}: ${other}`);
          }
        }
      }
    });
    if (forced.length) console.log(`     had no place on their side: ${forced.length} of ${n}`);
    return n;
  },

  // From each sample form, there and back to the same form and its room.
  'from every sample form and back': (miss) => withRoom({ path: '/stacks/' }, async (page) => {
    for (const form of FORMS) {
      await page.evaluate((f) => document.querySelector(`button[data-domain="${f}"]`).click(), form);
      await run(page, 1.5);
      await page.evaluate(() => document.querySelector('[data-view="between"]').click());
      await run(page, 2);
      const there = await info(page), kinds = Object.values(there.network.kinds);
      if (there.state.domain !== form || new Set(kinds).size !== 4) miss(`${form}: ${there.state.domain}, rooms ${kinds}`);
      // The lab in the middle is as the data has it, and stays so from round to round.
      await run(page, 40);
      const { decide, make, analyse } = ROOMS[form], { looks } = await info(page), plain = { decide, make, analyse };
      for (const [part, option] of Object.entries(plain)) if (looks[part] !== look({ ...ROOMS[form], form }, part)) miss(`${form}: ${part} shows ${looks[part]}, not ${option}`);
      await page.evaluate(() => document.querySelector('[data-view="lab"]').click());
      await run(page, 3);
      const back = await info(page);
      if (back.state.domain !== form || back.state.view !== 'lab' || back.network.grown !== 0) miss(`${form}: back at ${back.state.view} of ${back.state.domain}, rooms at ${back.network.grown}`);
    }
    page.errors.forEach((e) => miss(e));
    return FORMS.length;
  }),

  // The camera glides in one go, without a jump, within its 1.4 seconds.
  'the camera pulls back': (miss) => withRoom({ path: '/stacks/' }, async (page) => {
    await run(page, 2);
    const apart = (a, b) => Math.hypot(...a.map((x, i) => x - b[i])), eye = async () => (await info(page)).eye;
    let ways = 0;
    for (const view of ['between', 'lab']) {
      const path = [await eye()];
      await page.evaluate((v) => document.querySelector(`[data-view="${v}"]`).click(), view);
      for (let i = 0; i < 60; i++) { await run(page, 0.04); path.push(await eye()); }
      const whole = apart(path[0], path.at(-1)), steps = path.slice(1).map((p, i) => apart(p, path[i])), there = path.findIndex((p) => apart(p, path.at(-1)) < 0.02 * whole) * 0.04;
      if (whole < 10) miss(`${view}: the camera hardly moves`);
      if (Math.max(...steps) > 0.3 * whole) miss(`${view}: it jumps ${(100 * Math.max(...steps) / whole).toFixed(0)}% of the way at once`);
      if (steps.reduce((a, b) => a + b, 0) > 1.2 * whole) miss(`${view}: it takes a detour`);
      if (there > 1.6) miss(`${view}: it arrives after ${there.toFixed(1)} s`);
      const { state } = await info(page);
      if (state.view !== view || state.option) miss(`${view}: the room shows ${state.view}, ${state.option}`);
      ways++;
    }
    return ways;
  }),

  // No name on another, on a filter or a switch, or over the edge, in every language on every width, chosen or not.
  async 'names keep clear'(miss) {
    let all = 0;
    for (const [locale, route] of Object.entries(ROUTES)) all += await withRoom({ path: `${route}#between`, reducedMotion: 'reduce', clock: false }, async (page) => {
      let n = 0;
      for (const width of WIDTHS) for (const id of [null, ...(locale === 'en' || width === 1024 ? CROSSINGS : ['shared-models'])]) {
        await page.setViewportSize({ width, height: width < 400 ? 844 : 900 });
        await page.evaluate((h) => { location.hash = h; }, id ? `#between-${id}` : '#between');
        await page.waitForTimeout(250);
        const r = await page.evaluate(() => {
          const stage = document.querySelector('.sk-scene').getBoundingClientRect(), faults = [], panel = document.querySelector('#stacks-panel');
          const names = [...document.querySelectorAll('#stacks-crossings button')].filter((e) => e.checkVisibility()), others = [...document.querySelectorAll('#stacks-sound, #stacks-pause, .sk-menu, #stacks-panel')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().width);
          const box = (e) => e.getBoundingClientRect(), touch = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
          names.forEach((e, i) => {
            const b = box(e), text = e.textContent.trim();
            if (b.left < stage.left || b.right > stage.right || b.top < stage.top || b.bottom > stage.bottom) faults.push(`${text} leaves the stage`);
            if (innerWidth < 480 && (e.scrollWidth > e.clientWidth + 1 || b.height < 44)) faults.push(`${text} does not fit`);
            for (const o of [...names.slice(i + 1), ...others]) if (touch(b, box(o))) faults.push(`${text} touches ${o === panel ? 'the panel' : o.textContent.trim().slice(0, 20)}`);
          });
          // From each name a line, which ends in its dot; no line runs through another name.
          const lines = [...document.querySelectorAll('#stacks-crossings .sk-leaders path')].filter((e) => e.checkVisibility());
          for (const path of lines) {
            const id = path.dataset.tie, own = names.find((e) => e.dataset.option === id), whole = path.getTotalLength(), end = path.getPointAtLength(whole), start = path.getPointAtLength(0), b = box(own), sign = document.querySelector('#stacks-stage').room.info().spots[id];
            if (whole > 130) faults.push(`the line of ${id} is ${whole.toFixed(0)} px long`);
            if (Math.abs(end.x - sign.x) > sign.w + 2 || Math.abs(end.y - sign.y) > sign.h + 2) faults.push(`the line of ${id} does not end on its sign`);
            if (!path.getAttribute('marker-end')) faults.push(`the line of ${id} has no dot`);
            if (start.x + stage.left < b.left - 8 || start.x + stage.left > b.right + 8 || start.y + stage.top < b.top - 4 || start.y + stage.top > b.bottom + 4) faults.push(`the line of ${id} does not begin at its name`);
            for (let at = 0; at < whole; at += 3) { const p = path.getPointAtLength(at), over = names.find((e) => { const c = box(e); return e !== own && stage.left + p.x > c.left && stage.left + p.x < c.right && stage.top + p.y > c.top && stage.top + p.y < c.bottom; }); if (over) { faults.push(`the line of ${id} runs through ${over.textContent.trim()}`); break; } }
          }
          return { lines: lines.length, n: names.length, faults, wide: document.documentElement.scrollWidth - innerWidth, chosen: names.filter((e) => e.getAttribute('aria-current') === 'true').length };
        });
        const at = `${locale} ${width} ${id ?? 'at rest'}`;
        if (r.n !== 8 || r.lines !== (width > 400 ? 8 : 0)) miss(`${at}: ${r.n} names, ${r.lines} lines`);
        if (r.chosen !== (id ? 1 : 0)) miss(`${at}: ${r.chosen} names chosen`);
        if (r.wide > 0) miss(`${at}: the page is ${r.wide} px too wide`);
        r.faults.forEach((f) => miss(`${at}: ${f}`));
        n += r.n;
      }
      return n;
    });
    return all;
  },

  // The panel asks its question and is read like that of a part: at first the names of what works today with a few words each;
  // the full sentences with their sources, and what was published, fold under "Details"; what is only announced is marked.
  async 'the panel says what is reported'(miss) {
    let all = 0;
    for (const [locale, route] of Object.entries(ROUTES)) all += await withRoom({ path: `${route}#between`, reducedMotion: 'reduce', clock: false }, async (page) => {
      const t = words[locale], text = await page.innerText('#stacks-panel');
      if (!text.includes(t.ui.crossingQuestion)) miss(`${locale}: no question`);
      for (const id of CROSSINGS) if (!text.includes(t.crossings[id]) || !text.includes(t.crossingShorts[id])) miss(`${locale}: ${id} or its explainer is missing`);
      for (const { id, today, runs, standards } of stacks.crossings) {
        await page.evaluate((h) => { location.hash = h; }, `#between-${id}`);
        await page.waitForTimeout(60);
        const { seen, first, details, folds } = await page.evaluate((label) => {
          const open = document.querySelector('#stacks-panel .sk-opt.is-open'), fold = [...open.querySelectorAll('[data-fold]')].filter((b) => b.textContent === label);
          return { seen: open.textContent, first: open.innerText, folds: fold.map((b) => b.getAttribute('aria-expanded')).join(), details: { text: fold[0]?.nextElementSibling.textContent ?? '', links: [...fold[0]?.nextElementSibling.querySelectorAll('.sk-source a') ?? []].map((a) => a.getAttribute('href')) } };
        }, t.ui.details);
        if (folds !== 'false') miss(`${locale} ${id}: Details is there ${folds || 'not'}, expected once and closed`);
        for (const { name, short } of today) if (!first.includes(name) || !first.includes(short)) miss(`${locale} ${id}: ${name} with its short line is not seen at first`);
        for (const { text, source } of [...today, ...runs]) { if (first.includes(text)) miss(`${locale} ${id}: a long sentence stands open: ${text.slice(0, 50)}`); if (!details.text.includes(text) || !details.links.includes(stacks.sources[source].url)) miss(`${locale} ${id}: not in Details with its source: ${text.slice(0, 50)}`); }
        if (!details.text.includes(t.ui.publishedBetween) || first.includes(t.ui.publishedBetween)) miss(`${locale} ${id}: what was published is not under Details`);
        for (const { text } of [...today, ...runs]) if (!seen.includes(text)) miss(`${locale} ${id}: not in the panel: ${text.slice(0, 60)}`);
        if (!seen.includes(t.ui.usableToday) || !seen.includes(t.ui.publishedBetween)) miss(`${locale} ${id}: a heading is missing`);
        if (standards?.length && !seen.includes(t.ui.toolsStandards)) miss(`${locale} ${id}: no standards`);
      }
      const whole = await page.evaluate(() => { const opt = document.querySelector('#stacks-panel'); return { text: opt.textContent, seen: opt.innerText }; });
      for (const { text } of stacks.announced) if (!whole.text.includes(text) || whole.seen.includes(text)) miss(`${locale}: an announced programme is missing or not folded: ${text.slice(0, 50)}`);
      return CROSSINGS.length;
    });
    return all;
  },

  // A site with fewer papers (stacks-gaps.mjs): no heading over nothing, and "no published case" once, only where none is.
  async 'a crossing with little or nothing reported opens'(miss) {
    let all = 0;
    for (const [locale, route] of Object.entries(ROUTES)) for (const width of [1512, 390]) {
      const t = words[locale].ui;
      let opened = 0;
      all += await withRoom({ path: route, width, reducedMotion: 'reduce', clock: false, early: true, cut: (html) => quietPage(html, (locale === 'zh-Hant' ? words.zh : words[locale]).ui.noPublished) }, async (page) => {
        await page.waitForSelector('#stacks-stage[data-ready]', { state: 'attached' });
        for (const { id, today, runs } of stacks.crossings) {
          const at = `${locale} at ${width}, ${id}`, gone = QUIET[id] ?? [], has = { today: today.length && !gone.includes('today'), runs: runs.length && !gone.includes('runs') };
          await page.evaluate((h) => { location.hash = h; }, `#between-${id}`);
          await page.waitForTimeout(110); // Safari refuses more than 100 changes of address in 10 seconds
          const seen = await page.evaluate(() => {
            const open = document.querySelector('#stacks-panel .sk-opt.is-open');
            return open && { text: open.textContent, first: open.innerText, hollow: open.querySelectorAll('ul:empty').length, sources: open.querySelectorAll('.sk-source').length };
          });
          if (!seen) { miss(`${at}: does not open`); continue; }
          const times = (what) => seen.text.split(what).length - 1, wanted = { [t.usableToday]: has.today ? 1 : 0, [t.publishedBetween]: has.today || has.runs ? 1 : 0, [t.noPublished]: has.runs ? 0 : 1 };
          for (const [what, n] of Object.entries(wanted)) if (times(what) !== n) miss(`${at}: "${what}" stands there ${times(what)} times, expected ${n}`);
          if (!has.today && !has.runs && !seen.first.includes(t.noPublished)) miss(`${at}: that nothing is published is folded away`);
          if (seen.hollow) miss(`${at}: ${seen.hollow} empty lists`);
          if (seen.sources !== (has.today ? today.length : 0) + (has.runs ? runs.length : 0)) miss(`${at}: ${seen.sources} sources`);
          opened++;
        }
        for (const error of page.errors) miss(`${locale} at ${width}: ${error}`);
        return opened;
      });
    }
    return all;
  },

  // With reduced motion the picture stands still, with all eight in place.
  'reduced motion is a still picture': (miss) => withRoom({ reducedMotion: 'reduce', clock: false }, async (page) => {
    await page.waitForTimeout(500);
    let n = 0;
    for (const [hash, id] of [['#between', null], ...CROSSINGS.map((id) => [`#between-${id}`, id])]) {
      await page.evaluate((h) => { location.hash = h; }, hash);
      await page.waitForTimeout(150);
      await page.waitForTimeout(600);
      const calls = () => page.evaluate(() => window.drawn.calls), before = await calls(), { network, state } = await info(page);
      if (state.view !== 'between' || state.option !== id) miss(`${hash}: the room shows ${state.view}, ${state.option}`);
      await page.waitForTimeout(150);
      if (await calls() !== before) miss(`${hash}: pictures are still drawn`);
      if (hash === '#between' && network.front.length !== CROSSINGS.length) miss(`nothing is chosen, and only ${network.front} stand in front`);
      if (hash === '#between') for (const [id, { size }] of Object.entries(network.signs)) if (!(size > 0.5)) miss(`${id} is not in the still picture`);
      n++;
    }
    return n;
  }),

  // Sound is on, and begins with the first press on the page; then something arrives with a tone. Which tones, and when, is in
  // stacks-connected.test.mjs.
  'silent until the first press, then a tone at arrivals': (miss) => withRoom({ path: '/stacks/#between-coordination', setup: () => {
    window.tones = 0;
    for (const kind of ['OscillatorNode', 'AudioBufferSourceNode']) { const start = window[kind].prototype.start; window[kind].prototype.start = function (...a) { window.tones++; return start.apply(this, a); }; }
  } }, async (page) => {
    await run(page, 6);
    if (await page.evaluate(() => window.tones)) miss('it sounds before the visitor has pressed anything');
    await page.click('h1');
    await page.waitForFunction(() => document.querySelector('#stacks-stage').room.info().sound.touches);
    const before = await page.evaluate(() => window.tones);
    for (let i = 0; i < TURN * 4; i++) { await run(page, 0.25); await page.waitForTimeout(20); }
    const added = await page.evaluate(() => window.tones) - before;
    if (!added) miss('it stays silent when it is on');
    await page.click('#stacks-sound');
    await run(page, 1); await page.waitForTimeout(200);
    const off = await page.evaluate(() => window.tones);
    await run(page, TURN);
    if (await page.evaluate(() => window.tones) !== off) miss('it sounds after it was switched off');
    return LIGHTS.coordination.length;
  }),

  // Twenty times there and away: one canvas, one context, and nothing left on the graphics card at each change.
  'nothing is left behind after twenty changes': (miss) => withRoom({ path: '/stacks/', setup: () => {
    const gl = WebGL2RenderingContext.prototype, kinds = ['Buffer', 'Texture', 'Program', 'Framebuffer', 'Renderbuffer', 'VertexArray'];
    window.held = Object.fromEntries(kinds.map((k) => [k, new Set()]));
    for (const kind of kinds) {
      const make = gl[`create${kind}`], drop = gl[`delete${kind}`];
      gl[`create${kind}`] = function () { const made = make.call(this); window.held[kind].add(made); return made; };
      gl[`delete${kind}`] = function (made) { window.held[kind].delete(made); return drop.call(this, made); };
    }
    window.contexts = new Set();
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...more) { const made = real.call(this, kind, ...more); if (kind.startsWith('webgl') && made) window.contexts.add(made); return made; };
  } }, async (page) => {
    const held = () => page.evaluate(() => Object.fromEntries(Object.entries(window.held).map(([k, set]) => [k, set.size])));
    const round = async () => { for (const view of ['between', 'computation', 'between', 'lab']) { await page.evaluate((v) => document.querySelector(`[data-view="${v}"]`).click(), view); await run(page, 2); } };
    // Everything has been drawn once: all eight signs, and the samples and shapes of several rounds of the lab.
    await round(); await run(page, 80);
    await page.evaluate(() => { location.hash = '#between'; }); await run(page, 40); await round();
    const before = await held();
    for (let i = 0; i < 20; i++) { await page.evaluate((v) => document.querySelector(`[data-view="${v}"]`).click(), i % 2 ? 'lab' : 'between'); await run(page, 1.6); }
    await round();
    const after = await held(), { contexts, canvases } = await page.evaluate(() => ({ contexts: window.contexts.size, canvases: document.querySelectorAll('canvas').length }));
    // A shape of the lab that was not seen before may still come; something left at every change would be 20 or more.
    for (const [kind, n] of Object.entries(after)) if (n >= before[kind] + 20) miss(`${kind}: from ${before[kind]} to ${n}`);
    if (contexts !== 1) miss(`${contexts} WebGL contexts`);
    page.errors.forEach((e) => miss(e));
    return 20 + canvases;
  }),

  // A choice never moves the page while the room is in view: on a name, in the panel, or by a new address.
  async 'a choice does not scroll the page'(miss) {
    let n = 0;
    for (const [width, height] of [[1512, 900], [1280, 720], [390, 844]]) await withRoom({ width, height, clock: false }, async (page) => {
      const y = () => page.evaluate(() => Math.round(scrollY)), start = await y();
      const ways = {
        'on a name': () => page.evaluate(() => document.querySelector('#stacks-crossings [data-option="sample"]').click()),
        'in the panel': () => page.evaluate(() => document.querySelector('#stacks-panel [data-option="access"]').click()),
        'by address': () => page.evaluate(() => { location.hash = '#between-result'; }),
        'back to all': () => page.evaluate(() => document.querySelector('#stacks-crossings [data-option="result"]').click()),
      };
      for (const [name, act] of Object.entries(ways)) { await act(); await page.waitForTimeout(700); const now = await y(); if (now !== start) miss(`${width}, ${name}: from ${start} to ${now}`); n++; }
      const { top, header } = await page.evaluate(() => ({ top: document.querySelector('.sk-scene').getBoundingClientRect().top, header: document.querySelector('.site-header').getBoundingClientRect().bottom }));
      if (top < header - 5) miss(`${width}: the top of the picture lies ${Math.round(header - top)} px under the header`);
    });
    return n;
  },

  // The one exception: a finger on a phone taps a name in the picture, and the text would begin below the screen. Then its
  // heading comes into the lower part of the screen, with as much of the picture above it as fits, and stays there.
  async 'a tap on a name brings its text up'(miss) {
    const CASES = [['/stacks/', '#stacks-labels [data-part="make"]', 'h2'], ['/stacks/', '#stacks-labels [data-part="connect"]', 'h2'], ['/stacks/#films-computation', '#stacks-layers [data-layer]', 'h2'],
      ...CROSSINGS.map((id) => ['/stacks/#between', `#stacks-crossings [data-option="${id}"]`, '.sk-opt.is-open .sk-oh'])];
    let n = 0;
    const seen = (page, heading) => page.evaluate((h) => {
      const box = document.querySelector(`#stacks-panel ${h}`)?.getBoundingClientRect(), lower = document.querySelector('.site-footer')?.getBoundingClientRect().top ?? innerHeight, scene = document.querySelector('.sk-scene').getBoundingClientRect();
      return { y: Math.round(scrollY), top: box ? Math.round(box.top) : null, bottom: box ? Math.round(box.bottom) : null, lower: Math.round(Math.min(innerHeight, lower)), scene: Math.round(scene.top), header: Math.round(document.querySelector('.site-header').getBoundingClientRect().bottom), end: Math.round(scene.bottom) };
    }, heading);
    const phone = { width: 390, height: 844, clock: false, hasTouch: true, isMobile: true };
    for (const [size, reducedMotion] of [[{}, 'no-preference'], [{ height: 667, width: 375 }, 'no-preference'], [{}, 'reduce']]) for (const [path, name, heading] of CASES) await withRoom({ ...phone, ...size, path, reducedMotion }, async (page) => {
      const at = `${name}, ${size.height ?? phone.height}, ${reducedMotion}`, start = await seen(page, heading);
      await page.waitForTimeout(600);
      await page.evaluate(() => { window.ys = []; requestAnimationFrame(function note() { window.ys.push(Math.round(scrollY)); requestAnimationFrame(note); }); });
      await page.locator(name).first().tap();
      await page.waitForTimeout(1300);
      const now = await seen(page, heading), places = new Set(await page.evaluate(() => window.ys));
      if (now.top === null) { miss(`${at}: nothing opened`); return; }
      if (now.bottom > now.lower || now.top < now.lower / 2) miss(`${at}: the heading stands at ${now.top} to ${now.bottom} of ${now.lower}`);
      if (now.end - now.header < (now.end - now.scene) / 3) miss(`${at}: ${now.end - now.header} of ${now.end - now.scene} px of the picture are left`);
      // Further up than that only where the picture still begins below the header.
      if (now.top < now.lower - 210 && now.scene < 0) miss(`${at}: the page went ${now.lower - 200 - now.top} px further than it had to`);
      if (reducedMotion === 'reduce' ? places.size > 3 : Math.abs(now.y - start.y) > 60 && places.size < 6) miss(`${at}: the page went from ${start.y} to ${now.y} in ${places.size} places`);
      n++;
      if (reducedMotion === 'reduce') return;
      // Closing it by its name leaves the page where it is.
      if (path.includes('between')) { await page.evaluate((s) => document.querySelector(s).click(), name); await page.waitForTimeout(700); const after = (await seen(page, heading)).y; if (after !== now.y) miss(`${at}: closing moved the page from ${now.y} to ${after}`); n++; }
    });
    // Not for a mouse, a key, the back button or an address, on the same small screen.
    const id = '#stacks-crossings [data-option="shared-models"]';
    const ways = {
      mouse: (page) => page.locator(id).click(),
      key: async (page) => { await page.locator(id).focus(); await page.keyboard.press('Enter'); },
      address: (page) => page.evaluate(() => { location.hash = '#between-shared-models'; }),
      'the back button': async (page) => { await page.evaluate(() => { location.hash = '#between-shared-models'; }); await page.waitForTimeout(500); await page.evaluate(() => { location.hash = '#between'; }); await page.waitForTimeout(500); await page.goBack(); },
    };
    for (const [way, act] of Object.entries(ways)) await withRoom({ ...phone, hasTouch: way !== 'mouse', isMobile: way !== 'mouse' }, async (page) => {
      const start = (await seen(page, 'h2')).y;
      await act(page); await page.waitForTimeout(900);
      const now = await seen(page, '.sk-opt.is-open .sk-oh');
      if (now.top === null) miss(`${way}: nothing opened`);
      if (now.y !== start) miss(`${way}: the page went from ${start} to ${now.y}`);
      n++;
    });
    return n;
  },

  // On a phone the chosen crossing is the first in the panel, also in the document, and the usual order comes back.
  async 'the chosen crossing stands first on a phone'(miss) {
    const order = (page) => page.$$eval('#stacks-panel [data-option]', (all) => all.map((b) => b.dataset.option).join()), usual = CROSSINGS.join(), focus = (page) => page.evaluate(() => document.activeElement.dataset.option ?? document.activeElement.tagName);
    let n = 0;
    for (const [width, height] of [[390, 844], [1512, 900]]) await withRoom({ width, height, clock: false }, async (page) => {
      const is = async (at, chosen, focused) => {
        await page.waitForTimeout(500);
        const now = await order(page), wanted = chosen && width < 761 ? [chosen, ...CROSSINGS.filter((c) => c !== chosen)].join() : usual, on = await focus(page), open = await openOptions(page);
        if (now !== wanted) miss(`${width}, ${at}: ${now}`);
        if (open !== (chosen ?? '')) miss(`${width}, ${at}: open is ${open}`);
        if (focused && on !== focused) miss(`${width}, ${at}: the focus is on ${on}`);
        n++;
      };
      const press = async (id) => { await page.locator(`#stacks-panel [data-option="${id}"]`).focus(); await page.keyboard.press('Enter'); };
      await is('at rest', null);
      await press('access'); await is('chosen in the panel', 'access', 'access');
      await press('sample'); await is('another one', 'sample', 'sample');
      await press('sample'); await is('closed', null, 'sample');
      await page.evaluate(() => { location.hash = '#between-shared-models'; }); await is('by address', 'shared-models');
      await page.goBack(); await is('back', null);
      await page.goForward(); await is('forward', 'shared-models');
      if (width < 761) { await page.setViewportSize({ width: 1512, height: 900 }); await page.waitForTimeout(300); if (await order(page) !== usual) miss('made wide, the usual order does not come back'); n++; }
    });
    return n;
  },

  // Two quick taps at one place: the page moves in between, so the second one must not choose what has come under the finger.
  async 'a second tap never chooses another name'(miss) {
    let n = 0;
    for (const reducedMotion of ['no-preference', 'reduce']) for (const [path, names] of [['/stacks/#between', CROSSINGS.map((id) => `#stacks-crossings [data-option="${id}"]`)], ['/stacks/', ['decide', 'make', 'measure', 'analyse', 'connect'].map((id) => `#stacks-labels [data-part="${id}"]`)], ['/stacks/#films-computation', [0, 3, 6]]]) {
      for (const name of names) await withRoom({ width: 390, height: 844, clock: false, hasTouch: true, isMobile: true, path, reducedMotion }, async (page) => {
        await page.waitForTimeout(600);
        const target = typeof name === 'number' ? page.locator('#stacks-layers [data-layer]').nth(name) : page.locator(name), id = await target.evaluate((e) => e.dataset.option ?? e.dataset.part ?? e.dataset.layer);
        await target.scrollIntoViewIfNeeded();
        const b = await target.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
        await page.touchscreen.tap(x, y); await page.waitForTimeout(150); await page.touchscreen.tap(x, y);
        await page.waitForTimeout(1200);
        const { state, open } = await info(page), now = path.includes('between') ? state.option : path.includes('computation') ? open.join() : state.part;
        if (now !== id) miss(`${id}, ${reducedMotion}: ${now} is chosen`);
        // Then taps count again.
        const other = page.locator(path.includes('between') ? `#stacks-crossings [data-option="${id === 'access' ? 'request' : 'access'}"]` : path.includes('computation') ? '#stacks-layers [data-layer][aria-expanded="false"]' : `#stacks-labels [data-part="${id === 'run' ? 'make' : 'run'}"]`).first();
        await other.tap().catch((e) => { throw new Error(`${id}, ${reducedMotion}: ${e.message}`); }); await page.waitForTimeout(700);
        const later = await info(page);
        if ((path.includes('between') ? later.state.option : path.includes('computation') ? later.open.join() : later.state.part) === id) miss(`${id}, ${reducedMotion}: a later tap does not count`);
        n++;
      });
    }
    return n;
  },

  // Where the visitor closes a crossing in the picture, the picture stays, also when the name under it is out of view.
  async 'a tap in the picture that closes a crossing leaves the page where it is'(miss) {
    let n = 0;
    for (const id of ['request', 'shared-models']) for (const from of ['#stacks-crossings', '#stacks-panel']) for (const where of ['its sign', 'beside it']) await withRoom({ width: 390, height: 664, clock: false, hasTouch: true, isMobile: true }, async (page) => {
      const at = `${id}, chosen in ${from}, ${where}`;
      await page.locator(`${from} [data-option="${id}"]`).tap(); await page.waitForTimeout(900);
      const under = await page.evaluate((id) => {
        const name = document.querySelector(`#stacks-crossings [data-option="${id}"]`), lower = document.querySelector('.site-footer').getBoundingClientRect().top;
        scrollBy({ top: name.getBoundingClientRect().top - lower - 4, behavior: 'instant' });
        return name.getBoundingClientRect().bottom > lower;
      }, id);
      await page.waitForTimeout(400);
      if (!under) miss(`${at}: its name is still in view`);
      const spot = await page.evaluate(([id, where]) => {
        const { left, top, width, height } = document.querySelector('#stacks-canvas').getBoundingClientRect(), { room } = document.querySelector('#stacks-stage'), found = [];
        for (let y = top + 4; y < top + height; y += 4) for (let x = left + 4; x < left + width; x += 4) if (document.elementFromPoint(x, y)?.id === 'stacks-canvas' && room.under(x, y) === (where === 'its sign' ? id : null)) found.push([x, y]);
        return found[found.length >> 1];
      }, [id, where]);
      if (!spot) { miss(`${at}: no place to tap`); return; }
      const y = () => page.evaluate(() => Math.round(scrollY)), start = await y();
      await page.touchscreen.tap(...spot); await page.waitForTimeout(900);
      if (await hashOf(page) !== '#between') miss(`${at}: it did not close (${await hashOf(page)})`);
      if (await y() !== start) miss(`${at}: the page went from ${start} to ${await y()}`);
      n++;
    });
    return n;
  },

  // On a phone the usual order comes back when a crossing is closed, and its name may go far down. Where it keeps the focus it stays in view.
  async 'a crossing that closes keeps its name in view'(miss) {
    let n = 0;
    for (const [how, reducedMotion] of [['Enter', 'no-preference'], ['Escape', 'no-preference'], ['tap', 'no-preference'], ['Enter', 'reduce']]) for (const id of ['request', 'coordination', 'shared-models']) for (const from of [391, 950]) await withRoom({ width: 390, height: 844, clock: false, hasTouch: true, isMobile: true, reducedMotion }, async (page) => {
      const at = `${id}, ${how}, page at ${from}, ${reducedMotion}`, name = page.locator(`#stacks-panel [data-option="${id}"]`);
      await name.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(600);
      await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), from); await page.waitForTimeout(100);
      if (how === 'tap') await name.tap(); else await page.keyboard.press(how);
      await page.waitForTimeout(900);
      const now = await page.evaluate((id) => {
        const b = document.querySelector(`#stacks-panel [data-option="${id}"]`).getBoundingClientRect(), edge = (sel, side) => Math.round(document.querySelector(sel).getBoundingClientRect()[side]);
        return { hash: location.hash, focus: document.activeElement.dataset.option, inPanel: !!document.activeElement.closest('#stacks-panel'), top: Math.round(b.top), bottom: Math.round(b.bottom), from: edge('.site-header', 'bottom'), to: edge('.site-footer', 'top') };
      }, id);
      if (now.hash !== '#between') miss(`${at}: it did not close (${now.hash})`);
      if (how !== 'tap' && (now.focus !== id || !now.inPanel)) miss(`${at}: the focus is on ${now.focus}`);
      if (now.top < now.from - 1 || now.bottom > now.to + 1) miss(`${at}: its name stands at ${now.top} to ${now.bottom}, in view is ${now.from} to ${now.to}`);
      n++;
    });
    return n;
  },

  // The room is built in turns, so that a click never waits long: from the load of the page until all three views are there,
  // nothing holds the page up for more than HELD ms. Measured by a message that the page sends itself again and again.
  async 'the page answers while the room is built'(miss) {
    const HELD = 400, all = [];
    for (const path of ['/stacks/', '/stacks/#films-computation', '/stacks/#between']) await withRoom({ path, clock: false, setup: () => {
      window.turns = { seen: 0, longest: 0 };
      const { port1, port2 } = new MessageChannel();
      let last = null;
      port1.onmessage = () => { const now = performance.now(); if (last !== null) { window.turns.seen++; window.turns.longest = Math.max(window.turns.longest, now - last); } last = now; port2.postMessage(0); };
      addEventListener('load', () => port2.postMessage(0));
    } }, async (page) => {
      const { seen, longest } = await page.evaluate(() => ({ ...window.turns, longest: Math.round(window.turns.longest) }));
      if (seen < 50) miss(`${path}: only ${seen} turns were seen`);
      if (longest > HELD) miss(`${path}: the page is held up for ${longest} ms`);
      all.push(longest);
    });
    console.log(`     longest without a turn, in ms: ${all.join(', ')}`);
    return all.length;
  },

  // A view that is asked for in the moment the lab appears, before it is built: the lab stays until all of the new view is there.
  async 'a view that is not built yet comes whole'(miss) {
    let n = 0;
    for (const reducedMotion of ['no-preference', 'reduce']) for (const view of ['computation', 'between']) for (const asked of ['with the lab', 'before the lab']) await withRoom({ path: '/stacks/', clock: false, early: true, reducedMotion, setup: `window.wanted = '${view}';
      window.seen = [];
      addEventListener('DOMContentLoaded', () => {
        const scene = document.querySelector('.sk-scene'), stage = document.querySelector('#stacks-stage');
        const ask = () => {
          window.before = !scene.classList.contains('has-room');
          window.early = !stage.room.info().whole;
          document.querySelector('button[data-view="' + window.wanted + '"]').click();
          let last = performance.now();
          requestAnimationFrame(function note(now) {
            const { state, network, plates } = stage.room.info(), names = document.querySelector(window.wanted === 'between' ? '#stacks-crossings' : '#stacks-layers');
            window.seen.push({ gap: performance.now() - last, view: state?.view, built: !!(window.wanted === 'between' ? network : plates), room: scene.classList.contains('has-room'), names: +getComputedStyle(names).opacity, travelling: scene.classList.contains('is-travelling') });
            last = performance.now();
            requestAnimationFrame(note);
          });
        };
        if (${asked === 'before the lab'}) { let room = null; Object.defineProperty(stage, 'room', { get: () => room, set: (r) => { room = r; if (r) setTimeout(ask); } }); return; }
        new MutationObserver((_, watch) => { if (scene.classList.contains('has-room')) { watch.disconnect(); ask(); } }).observe(scene, { attributes: true, attributeFilter: ['class'] });
      });` }, async (page) => {
      const at = `${view}, asked for ${asked}, ${reducedMotion}`;
      await page.waitForFunction(() => document.querySelector('#stacks-stage')?.room?.info().whole, null, { timeout: 30000 });
      await page.waitForTimeout(2500);
      const { early, before, all } = await page.evaluate(() => ({ early: window.early, before: window.before, all: window.seen })), seen = all.slice(all.findIndex((s) => s.room)), { state, network, plates } = await info(page);
      if (!early) miss(`${at}: it was built already`);
      if (before !== (asked === 'before the lab')) miss(`${at}: the lab ${before ? 'did not stand yet' : 'stood already'}`);
      if (asked === 'with the lab' && !seen.some((s) => s.view === 'lab')) miss(`${at}: the lab did not stay until the view was built`);
      if (seen.some((s) => !s.room)) miss(`${at}: the room went away meanwhile`);
      if (seen.some((s) => s.view === view && !s.built)) miss(`${at}: it was shown before it was built`);
      if (seen.some((s) => s.view === 'lab' && s.names > 0)) miss(`${at}: its names stood over the lab`);
      const longest = Math.round(Math.max(...seen.map((s) => s.gap)));
      if (longest > 400) miss(`${at}: a picture took ${longest} ms`);
      if (state.view !== view || (view === 'between' ? network.grown !== 1 : plates.some((s) => s !== 1))) miss(`${at}: it is not there in the end`);
      if (seen.at(-1).names !== 1) miss(`${at}: the names did not come back`);
      page.errors.forEach((e) => miss(`${at}: ${e}`));
      n++;
    });
    return n;
  },

  // Not more to draw than in the computation view.
  'as light as the computation view': (miss) => withRoom({ path: '/stacks/#films-computation' }, async (page) => {
    await run(page, 3);
    const picture = async () => { await page.evaluate(() => { window.drawn = { calls: 0, triangles: 0 }; }); await run(page, 0.4); return page.evaluate(() => ({ calls: window.drawn.calls / 10, triangles: Math.round(window.drawn.triangles / 10) })); };
    let other = { calls: 0, triangles: 0 };
    for (let i = 0; i < 10; i++) { const now = await picture(); if (now.triangles > other.triangles) other = now; await run(page, 1.5); }
    await page.evaluate(() => { location.hash = '#between'; });
    let most = 0, calls = 0, looks = 0;
    const played = new Set();
    for (let i = 0; i < 36; i++) {
      await run(page, i ? 0.7 : 3);
      const now = await picture(), { state, network } = await info(page);
      if (state.view !== 'between' || state.option) miss(`the room shows ${state.view}, ${state.option}`);
      played.add(network.playing);
      most = Math.max(most, now.triangles); calls = Math.max(calls, now.calls);
      looks++;
    }
    if (played.size !== CROSSINGS.length) miss(`only ${[...played]} were counted`);
    console.log(`     triangles: computation ${other.triangles}, connected labs at most ${most}; calls ${other.calls}, ${calls}`);
    if (!(most > 0) || most > other.triangles) miss(`${most} triangles, the computation view has ${other.triangles}`);
    return looks;
  }),
};

const only = arg('only'), started = Date.now(), chosen = Object.entries(CHECKS).filter(([name]) => !only || name.includes(only));
if (!chosen.length) throw new Error(`no check is called ${only}`);
let good = 0;
// One page at a time, and still pictures wherever a check does not need motion: the computer has other work too.
try {
  for (const [name, check] of chosen) {
    const misses = [];
    let found = 0;
    try { found = await check((m) => misses.push(m)); } catch (e) { misses.push(e.message.split('\n')[0]); }
    if (!found) misses.push('nothing was checked');
    if (!misses.length) good++;
    console.log(`${misses.length ? 'FAIL' : 'ok  '} ${name}: ${found} checked${misses.slice(0, 25).map((m) => `\n       ${m}`).join('')}`);
  }
} finally { await browser.close(); }
console.log(`${good} of ${chosen.length} checks passed in ${Math.round((Date.now() - started) / 1000)} s`);
process.exit(good === chosen.length ? 0 : 1);
