#!/usr/bin/env node
// What a pin on the map draws: at rest nothing but its core with the edge in the colour of the map; highlighted or chosen, a thin
// ring that grows and never gets thick. The width is measured on the picture, because engines differ in how they scale a line.
//
//   node scripts/qa/pins.mjs --base http://127.0.0.1:4321 [--browser webkit]
//
// Both themes, desktop 1512×900 and phone 390×844, at two zooms and three moments of the ring; with reduced motion one still ring.
// Exits 1 on any miss.
import { chromium, webkit } from 'playwright-core';
import { readFileSync } from 'node:fs';

const args = Object.fromEntries(process.argv.slice(2).flatMap((a, i, all) => a.startsWith('--') ? [[a.slice(2), all[i + 1]]] : []));
const BASE = (args.base || 'http://127.0.0.1:4321').replace(/\/$/, ''), ENGINE = args.browser === 'webkit' ? 'webkit' : 'chrome';
const DEVICES = {
  desktop: { viewport: { width: 1512, height: 900 }, deviceScaleFactor: 3 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};
const PIN = JSON.parse(readFileSync(new URL('../../src/data/sdl_data.json', import.meta.url))).find((e) => e.id === 'recursion'); // far from any other
const ZOOMS = [12, 100], THIN = [1, 2.5], MOMENTS = [0.1, 0.35, 0.6], REACH = 60; // px around the pin

const browser = ENGINE === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome', headless: true });
const misses = [];
let checked = 0;

// The parts of a pin that can be seen, apart from the core and the ring in question.
const drawn = (frame, except) => frame.evaluate((not) => [...document.querySelectorAll('.marker')].filter((m) => m.style.display !== 'none').flatMap((m) => [...m.querySelectorAll('circle')].filter((c) => {
  const css = getComputedStyle(c), clear = (paint) => paint === 'none' || paint === 'transparent' || /^rgba\(.*, 0\)$/.test(paint);
  return !not.includes(c.getAttribute('class')) && css.display !== 'none' && +css.opacity > 0 && !(clear(css.fill) && (clear(css.stroke) || !parseFloat(css.strokeWidth)));
}).map((c) => c.getAttribute('class'))), except);

// How thick a part looks: the picture with it minus the picture without it, along a line from the pin to the left.
async function width(page, frame, me, part, at) {
  const sel = `${me} .${part}`, other = `${me} .${part === 'ring' ? 'pulse' : 'ring'}`; // both begin at one place
  await frame.evaluate((s) => { document.querySelector(s).style.visibility = 'hidden'; }, other);
  const clip = { x: Math.round(at.x) - REACH, y: Math.round(at.y) - 1, width: REACH, height: 3 }, shots = [];
  for (const shown of [true, false]) {
    await frame.evaluate(([s, on]) => { document.querySelector(s).style.visibility = on ? '' : 'hidden'; }, [sel, shown]);
    await page.waitForTimeout(80);
    shots.push((await page.screenshot({ clip })).toString('base64'));
  }
  await frame.evaluate((all) => { for (const s of all) document.querySelector(s).style.visibility = ''; }, [sel, other]);
  return page.evaluate(async ([a, b, wide]) => {
    const read = async (data) => { const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()), c = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }).getContext('2d'); c.drawImage(image, 0, 0); return { w: image.width, row: c.getImageData(0, image.height >> 1, image.width, 1).data }; };
    const [one, two] = [await read(a), await read(b)], apart = Array.from({ length: one.w }, (_, i) => Math.abs(one.row[4 * i] - two.row[4 * i]) + Math.abs(one.row[4 * i + 1] - two.row[4 * i + 1]) + Math.abs(one.row[4 * i + 2] - two.row[4 * i + 2]));
    const most = Math.max(...apart);
    return most < 12 ? null : apart.filter((v) => v > most / 2).length * wide / one.w;
  }, [...shots, REACH]);
}

for (const [device, options] of Object.entries(DEVICES)) for (const theme of ['dark', 'light']) for (const reducedMotion of ['no-preference', 'reduce']) {
  const ctx = await browser.newContext({ ...options, reducedMotion });
  await ctx.addInitScript((t) => { try { sessionStorage.setItem('sdl-arrived', '1'); localStorage.setItem('sdlmap.tourDone', '1'); localStorage.setItem('sdl-map-theme', t); } catch (e) {} }, theme);
  const page = await ctx.newPage();
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => { const f = document.getElementById('sdl-iframe'); return f?.contentWindow?.__sdlStoryAPI && f.contentDocument.querySelector('.wm-backdrop.is-open'); }, null, { timeout: 30000 });
  const frame = page.frames().find((f) => f.url().includes('map-legacy'));
  await frame.evaluate(() => document.querySelector('.wm-cta').click());
  await page.waitForTimeout(1200);
  for (const zoom of ZOOMS) {
    const where = `${ENGINE} ${device} ${theme}${reducedMotion === 'reduce' ? ' still' : ''} zoom ${zoom}`, me = `.marker[data-id="${PIN.id}"]`;
    await frame.evaluate(([lon, lat, k]) => window.__sdlStoryAPI.flyTo(lon, lat, k, 50), [PIN.lon, PIN.lat, zoom]);
    await frame.waitForFunction((sel) => { const m = document.querySelector(sel); return m.style.display !== 'none' && m.querySelector('.core').getBoundingClientRect().width > 0; }, me, { timeout: 10000 });
    await page.waitForTimeout(700);
    const at = await frame.evaluate((sel) => { const r = document.querySelector(`${sel} .core`).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, me);
    const more = await drawn(frame, ['core']);
    if (more.length) misses.push(`${where}, at rest: ${more.length} pins also draw ${[...new Set(more)]}`);
    checked++;
    // Highlighted by a filter, or chosen: its card is open.
    for (const state of ['hl', 'selected']) {
      await frame.evaluate(([sel, name]) => document.querySelector(sel).classList.add(name), [me, state]);
      await page.waitForTimeout(120);
      const parts = [...await drawn(frame, ['core'])];
      if (!parts.length) misses.push(`${where}, ${state}: no ring`);
      if (parts.includes('ring')) { const w = await width(page, frame, me, 'ring', at); checked++; if (!(w >= THIN[0] && w <= THIN[1])) misses.push(`${where}, ${state}: the ring is ${w?.toFixed(1)} px thick`); }
      if (reducedMotion === 'reduce') {
        if (parts.join() !== 'ring') misses.push(`${where}, ${state}: draws ${parts}, not one still ring`);
        if (await frame.evaluate((sel) => document.querySelector(sel).getAnimations({ subtree: true }).length, me)) misses.push(`${where}, ${state}: something moves`);
      } else for (const moment of MOMENTS) {
        const found = await frame.evaluate(([sel, part]) => { const [a] = document.querySelector(`${sel} .pulse`).getAnimations(); if (!a) return false; a.pause(); a.currentTime = part * a.effect.getComputedTiming().duration; return true; }, [me, moment]);
        if (!found) { misses.push(`${where}, ${state}: nothing grows`); break; }
        const w = await width(page, frame, me, 'pulse', at);
        checked++;
        if (!(w >= THIN[0] && w <= THIN[1])) misses.push(`${where}, ${state} at ${moment}: the growing ring is ${w?.toFixed(1)} px thick`);
      }
      await frame.evaluate(([sel, name]) => { const e = document.querySelector(sel); e.classList.remove(name); e.querySelector('.pulse').getAnimations().forEach((a) => a.cancel()); }, [me, state]);
    }
  }
  await ctx.close();
}
await browser.close();
misses.forEach((m) => console.log(`  ${m}`));
console.log(`${ENGINE}: ${checked} looks, ${misses.length} faults`);
process.exit(misses.length ? 1 : 0);
