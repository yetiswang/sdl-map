#!/usr/bin/env node
// Pin click check: at full zoom every pin must open its own entry. Pins that
// sit too close to separate by zoom are fanned out on a ring; when that ring
// goes wrong, pins land on each other and a click opens the neighbour.
//
//   node scripts/qa/pin-clicks.mjs --base http://127.0.0.1:4321 [--browser webkit]
//
// For each entry this flies the map to the entry at full zoom and checks that
// its pin keeps MIN_GAP to the nearest other pin and, if a ring is drawn round
// a fanned-out group, that at least two pins sit on it. Then it clicks the pin
// (a tap on the phone) and reads which entry opened. On the desktop the pointer
// comes from the nearest pin, because hovering a neighbour first is what makes
// the map keep it. Desktop 1512×900 and phone 390×844. Exits 1 on any miss.
import { chromium, webkit } from 'playwright-core';
import { readFileSync } from 'node:fs';

const args = Object.fromEntries(process.argv.slice(2).flatMap((a, i, arr) =>
  a.startsWith('--') ? [[a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]] : []));
const BASE = (args.base || 'http://127.0.0.1:4321').replace(/\/$/, '');
const ENGINE = args.browser === 'webkit' ? 'webkit' : 'chrome';
const LABS = JSON.parse(readFileSync(new URL('../../src/data/sdl_data.json', import.meta.url)));
const FULL_ZOOM = 100;   // view.max in map-legacy.html, as a multiple of the base scale
const DEVICES = {
  desktop: { viewport: { width: 1512, height: 900 } },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};

const MIN_GAP = 20;      // px between pin centres: two 10 px pins with a pin's width between them

// Runs in the map frame: the pin's centre, its nearest other pin, and the
// rings on screen that fewer than two pins sit on. Null until the pin is drawn.
const PIN = (id) => {
  const box = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; };
  const shown = (el) => el.style.display !== 'none';
  const pins = [...document.querySelectorAll('.marker')].filter(shown).map((m) => ({ id: m.dataset.id, ...box(m.querySelector('.core')) }));
  const me = pins.find((p) => p.id === id);
  if (!me) return null;
  const gap = (p) => Math.hypot(p.x - me.x, p.y - me.y);
  const near = pins.filter((p) => p !== me).sort((a, b) => gap(a) - gap(b))[0];
  const looseRings = [...document.querySelectorAll('.spider-ring')].filter(shown).map(box)
    .filter((c) => c.x > 0 && c.x < innerWidth && c.y > 0 && c.y < innerHeight)   // off screen, a partner may not be drawn
    .filter((c) => pins.filter((p) => Math.abs(Math.hypot(p.x - c.x, p.y - c.y) - c.r) < 1.5).length < 2).length;
  return { x: me.x, y: me.y, near: near && { ...near, gap: gap(near) }, looseRings };
};

const browser = ENGINE === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome', headless: true });
let misses = 0;
for (const [dev, opts] of Object.entries(DEVICES)) {
  const ctx = await browser.newContext({ ...opts, reducedMotion: 'reduce' });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('sdl-arrived', '1'); localStorage.setItem('sdlmap.tourDone', '1'); } catch (e) {} });
  const page = await ctx.newPage();
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => { const f = document.getElementById('sdl-iframe'); return f?.contentWindow?.__sdlStoryAPI && f.contentDocument.querySelector('.wm-backdrop.is-open'); }, null, { timeout: 30000 });
  const frame = page.frames().find((f) => f.url().includes('map-legacy'));
  await frame.evaluate(() => document.querySelector('.wm-cta').click());
  await page.waitForTimeout(1200);
  const bad = [];
  let checked = 0;
  for (const lab of LABS) {
    await frame.evaluate(([lon, lat, k]) => window.__sdlStoryAPI.flyTo(lon, lat, k, 0), [lab.lon, lab.lat, FULL_ZOOM]);
    await page.waitForTimeout(200);
    let p = null;
    for (let i = 0; i < 20 && !(p = await frame.evaluate(PIN, lab.id)); i++) await page.waitForTimeout(100);
    if (!p) { bad.push(`${lab.id}: no pin shown`); continue; }
    if (p.near && p.near.gap < MIN_GAP) bad.push(`${lab.id}: ${p.near.gap.toFixed(1)} px from ${p.near.id}`);
    if (p.looseRings) bad.push(`${lab.id}: ${p.looseRings} ring(s) with fewer than two pins on them`);
    if (opts.hasTouch) await page.touchscreen.tap(p.x, p.y);
    else {
      if (p.near && p.near.gap < 100) await page.mouse.move(p.near.x, p.near.y);
      await page.mouse.click(p.x, p.y);
    }
    await page.waitForTimeout(200);
    const text = await frame.evaluate(() => document.getElementById('sdl-sheet')?.innerText || '');
    checked++;
    if (!text.includes(lab.name)) bad.push(`${lab.id}: opened "${text.replace(/\s+/g, ' ').replace(/^[^A-Za-z]*/, '').slice(0, 40) || 'nothing'}"`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(60);
  }
  if (checked !== LABS.length) bad.push(`only ${checked} of ${LABS.length} pins could be clicked`);
  console.log(`${ENGINE} ${dev.padEnd(7)} ${checked} pins clicked, ${bad.length} faults`);
  bad.forEach((b) => console.log('  ' + b));
  misses += bad.length;
  await ctx.close();
}
await browser.close();
process.exit(misses ? 1 : 0);
