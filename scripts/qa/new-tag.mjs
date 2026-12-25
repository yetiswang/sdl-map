// The "New" tag in the menu and the row it sits in: shown at a first visit, gone after the page was
// opened and after its last day; the header keeps its height and nothing in it is covered.
// node scripts/qa/new-tag.mjs --base http://127.0.0.1:4321 [--browser webkit] [--shots <folder>]
import { chromium, webkit } from 'playwright-core';
const arg = (name, other) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? other : process.argv[i + 1]; };
const base = arg('base', 'http://127.0.0.1:4321'), shots = arg('shots'), engine = arg('browser', 'chrome');
const browser = await (engine === 'webkit' ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
let faults = 0;
const check = (ok, what) => { if (!ok) faults++; console.log(ok ? 'ok   ' : 'FAULT', what); };
const look = () => {
  const box = (e) => e.getBoundingClientRect(), tag = document.getElementById('new-tag'), t = box(tag), h = box(document.querySelector('.site-header'));
  const word = document.createRange(); word.selectNodeContents(tag.previousSibling); const w = box(word);
  const others = [...document.querySelectorAll('.view-nav a:not(:last-child), .header-stats span, .lang-btn, .theme-toggle-btn, .brand-h1')].map(box).filter((b) => b.width);
  return { shown: t.width > 0, clear: t.bottom <= w.top + 3 || t.left >= w.right, inside: t.top >= h.top && t.right <= innerWidth, height: h.height, hits: others.filter((b) => t.left < b.right && t.right > b.left && t.top < b.bottom && t.bottom > b.top).length, wide: document.documentElement.scrollWidth > innerWidth };
};
for (const path of ['/about/', '/zh/about/', '/zh/about/?script=Hant', '/ja/about/', '/ko/about/']) for (const width of [1025, 1280, 1512, 1920, 390]) {
  const page = await (await browser.newContext({ viewport: { width, height: 844 } })).newPage();
  await page.goto(base + path, { waitUntil: 'load' });
  const phone = await page.locator('#nav-hamburger').isVisible();
  if (phone) { await page.click('#nav-hamburger'); await page.waitForTimeout(500); }
  const now = await page.evaluate(look);
  if (shots) await page.screenshot({ path: `${shots}/new-${engine}-${path.replace(/\W+/g, '')}-${width}.png` });
  await page.evaluate(() => { document.getElementById('new-tag').hidden = true; });
  const without = await page.evaluate(() => document.querySelector('.site-header').getBoundingClientRect().height);
  check(now.shown && now.clear && (phone || now.inside) && !now.hits && !now.wide && now.height === without, `${path} at ${width}: ${JSON.stringify(now)}`);
  await page.context().close();
}
const context = await browser.newContext({ viewport: { width: 1512, height: 844 } });
const page = await context.newPage();
const shown = () => page.evaluate(() => !document.getElementById('new-tag').hidden);
await page.goto(`${base}/about/`); check(await shown(), 'shown before the page was opened');
await page.goto(`${base}/stacks/`); check(!await shown(), 'not on the page itself');
await page.goto(`${base}/ja/about/`); check(!await shown(), 'gone after the page was opened, in every language');
for (const [day, want] of [['2027-01-31T20:00:00', true], ['2027-02-01T00:30:00', false]]) {
  const later = await browser.newContext(); const p = await later.newPage();
  await p.clock.setFixedTime(new Date(day)); await p.goto(`${base}/about/`);
  check(await p.evaluate(() => !document.getElementById('new-tag').hidden) === want, `${day}: ${want ? 'shown' : 'gone'}`);
  await later.close();
}
await browser.close();
console.log(faults ? `${faults} faults` : 'no faults'); process.exit(faults ? 1 : 0);
