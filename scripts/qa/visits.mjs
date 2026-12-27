// The counting of visits (public/visits.js): what it sends, and that it stays silent where it should.
// Nothing leaves this machine: the site's address is answered from a folder, and every other address is caught.
// npm run build && node scripts/qa/visits.mjs [--dist dist] [--one <folder of a one-page site>] [--browser webkit]
import { chromium, webkit } from 'playwright-core';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';

const arg = (name, other) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? other : process.argv[i + 1]; };
const one = arg('one'), root = one ?? arg('dist', 'dist'), site = 'https://sdl-map.discoverylabs.nl';
const browser = await (arg('browser') === 'webkit' ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
let faults = 0;
const check = (ok, what) => { if (!ok) faults++; console.log(ok ? 'ok   ' : 'FAULT', what); };

async function visit(path, { referer, reach = true, viewport = { width: 1400, height: 900 }, code } = {}) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const sent = [], errors = [];
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.host.endsWith('.goatcounter.com')) {
      sent.push({ host: url.host, ...Object.fromEntries(url.searchParams), cookie: (await route.request().allHeaders()).cookie });
      return reach ? route.fulfill({ status: 200, contentType: 'image/gif', body: '' }) : route.abort();
    }
    if (url.origin !== site) return route.fulfill({ contentType: 'text/html', body: 'elsewhere' });
    let file = join(root, decodeURIComponent(url.pathname));
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) return route.fulfill({ status: 404, body: '' });
    let body = readFileSync(file);
    if (one && file.endsWith('index.html')) body = body.toString().replace(/data-counter="[^"]*"/, (was) => code === undefined ? was : `data-counter="${code}"`);
    return route.fulfill({ contentType: TYPES[extname(file)] ?? 'application/octet-stream', body });
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(site + path, { waitUntil: 'load', referer });
  await page.waitForTimeout(500);
  const waitFor = async (p) => { for (let i = 0; i < 40 && !sent.some((s) => s.p === p); i++) await page.waitForTimeout(100); return sent.filter((s) => s.p === p).length; };
  return { context, page, sent, errors, waitFor };
}

if (one) {
  const v = await visit('/');
  check(v.sent.length >= 1 && v.sent[0].p === '/' && v.sent[0].host === 'discoverylabs.goatcounter.com', 'the page is counted');
  check(await v.page.locator('#visits-note').evaluate((e) => !e.hidden), 'the footer says so');
  await v.page.locator('#contact').evaluate((e) => { document.documentElement.style.scrollBehavior = 'auto'; e.scrollIntoView({ block: 'center', behavior: 'instant' }); });
  check(await v.waitFor('section/contact') === 1, 'a section that is read counts');
  check(!v.sent.some((s) => s.p === 'section/pillars'), 'a section that is passed does not');
  await v.page.locator('footer a').first().evaluate((e) => e.click());
  check(await v.waitFor('out/tue-flagship-advanced-materials.nl') === 1, 'a link to another site counts');
  check(!(await v.context.cookies()).length, 'no cookies');
  await v.context.close();
  const none = await visit('/', { code: '' });
  check(!none.sent.length && await none.page.locator('#visits-note').evaluate((e) => e.hidden), 'without a code: nothing counted, nothing said');
  await none.context.close();
} else {
  for (const path of ['/about/', '/zh/list/', '/watch/', '/404.html']) {
    const v = await visit(path);
    check(v.sent.length === 1 && v.sent[0].p === path && v.sent[0].host === 'sdl-map.goatcounter.com' && v.sent[0].t && !v.sent[0].e && !v.errors.length, `${path}: counted once ${JSON.stringify(v.sent)}`);
    await v.context.close();
  }
  const from = await visit('/list/?utm_source=linkedin&script=Hant', { referer: 'https://www.linkedin.com/feed/?secret=1' });
  check(from.sent[0].r === 'https://www.linkedin.com/' && from.sent[0].q === '?utm_source=linkedin', `where a visitor came from, without the rest of the address: ${from.sent[0].r} ${from.sent[0].q}`);
  const [download] = await Promise.all([from.page.waitForEvent('download'), from.page.locator('a[download="sdl-landscape.csv"]').first().click()]);
  check(download && await from.waitFor('file/sdl-landscape.csv') === 1, 'a download counts');
  check(!(await from.context.cookies()).length && from.sent.every((s) => !s.cookie), 'no cookies');
  check(await from.page.evaluate(() => !Object.keys(localStorage).some((k) => /visit|count|goat/i.test(k))), 'nothing kept on the device');
  await from.context.close();

  const map = await visit('/');
  check(map.sent.filter((s) => s.p === '/').length === 1, 'the map counts once, not again for its frame');
  const frame = map.page.frames().find((f) => f.url().includes('map-legacy'));
  await frame.waitForFunction(() => window.__sheet?.openSheet && window.SDL_DATA);
  const [first, second] = await frame.evaluate(() => { const [a, b] = window.SDL_DATA; for (const d of [a, a, b]) window.__sheet.openSheet(d); return [a, b].map((d) => ({ id: d.id, name: d.name })); });
  await map.waitFor(`lab/${second.id}`);
  check(map.sent.filter((s) => s.p === `lab/${first.id}` && s.e === 'true' && s.t === first.name).length === 1 && await map.waitFor(`lab/${second.id}`) === 1, `opened labs count, one opening once: lab/${first.id}, lab/${second.id}`);
  await frame.locator('#sdl-sheet a[target="_blank"]').first().evaluate((a) => a.click());
  await map.page.waitForTimeout(500);
  check(map.sent.some((s) => s.p.startsWith('out/')), `a link on a lab's card counts: ${map.sent.at(-1).p}`);
  check(!map.errors.length, `no errors on the map ${map.errors}`);
  await map.context.close();

  const zh = await visit('/zh/');
  const inner = zh.page.frames().find((f) => f.url().includes('map-legacy'));
  await inner.waitForFunction(() => window.__sheet?.openSheet && window.SDL_DATA);
  const third = await inner.evaluate(() => { window.__sheet.openSheet(window.SDL_DATA[2]); return window.SDL_DATA[2].id; });
  check(await zh.waitFor(`lab/${third}`) === 1, 'opened labs count on the map in another language');
  // As public/export.js hands over a picture: PNG and JPG as data, SVG and PDF as a blob.
  for (const [kind, href] of [['png', 'data:image/png;base64,AAAA'], ['svg', null]]) {
    await inner.evaluate(([k, h]) => { const a = document.createElement('a'); a.href = h ?? URL.createObjectURL(new Blob(['<svg/>'])); a.download = `map.${k}`; document.body.append(a); a.click(); a.remove(); }, [kind, href]);
    check(await zh.waitFor(`file/map-picture.${kind}`) === 1, `a picture of the map counts (${kind})`);
  }
  await zh.context.close();

  const stacks = await visit('/stacks/');
  await stacks.page.waitForSelector('[data-ready]');
  await stacks.page.evaluate(() => document.querySelector('#stacks-labels button[data-part]').click());
  await stacks.page.waitForTimeout(600);
  const opened = stacks.sent.filter((s) => s.p.startsWith('stacks/'));
  check(opened.length === 1 && `#${opened[0].p.slice(7)}` === await stacks.page.evaluate(() => location.hash), `an option on Stacks counts: ${opened.map((s) => s.p)}`);
  await stacks.page.evaluate(() => document.querySelector('#stacks-panel a[href^="#tool-"]').click());
  await stacks.page.waitForTimeout(400);
  const tools = stacks.sent.filter((s) => s.p.startsWith('stacks/tool-')).length;
  await stacks.page.keyboard.press('Escape'); await stacks.page.waitForTimeout(400);
  check(tools === 1 && stacks.sent.filter((s) => s.p.startsWith('stacks/')).length === 2, 'a tool counts, and closing its card does not');
  await stacks.context.close();

  const about = await visit('/about/');
  check(await about.page.locator('#visits').count() === 1, 'the About page says so');
  await about.page.goto(`${site}/about/?count=off`); about.sent.length = 0;
  await about.page.goto(`${site}/list/`); await about.page.waitForTimeout(400);
  check(!about.sent.length, 'one\'s own browser can be left out');
  await about.page.goto(`${site}/list/?count=on`); await about.page.waitForTimeout(400);
  check(about.sent.length === 1, 'and taken in again');
  await about.context.close();

  const cut = await visit('/about/', { reach: false });
  check(cut.sent.length === 1 && !cut.errors.length, 'where GoatCounter cannot be reached, the page does not mind');
  await cut.context.close();
}
await browser.close();
console.log(faults ? `${faults} faults` : 'all well');
process.exitCode = faults ? 1 : 0;
