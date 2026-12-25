// StackSource.astro rendered with a made-up source: the entries of a paper by the names
// that the map gives them in each language.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
import { getViteConfig } from 'astro/config';

// A cache of its own, so that a dev server that runs beside it keeps its files.
const cacheDir = mkdtempSync(join(tmpdir(), 'stacks-source-'));
const config = await getViteConfig({ cacheDir, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, ws: false }, logLevel: 'error' })({ mode: 'development', command: 'serve' });
const server = await createServer(config);
after(async () => { await server.close(); rmSync(cacheDir, { recursive: true, force: true }); });
const load = (path) => server.ssrLoadModule(path);
const { experimental_AstroContainer: Container } = await load('astro/container');
const { default: StackSource } = await load('/src/components/StackSource.astro');
const { default: stacks } = await load('/src/data/sdl_stacks.json');
const { sdlSite } = await load('/src/utils/stacks-site.ts');
const { default: names } = await load('/src/i18n/china-names.json');
const { default: labs } = await load('/src/data/sdl_data.json');

const id = Object.keys(names).find((k) => names[k]['zh-Hans'].name !== labs.find((l) => l.id === k)?.name);
const english = labs.find((l) => l.id === id).name;
stacks.sources.trial = { label: 'Trial', url: 'https://example.org/', year: 2026, checked: '2026-12-24', kind: 'paper', entries: [id, 'alab'] };
const container = await Container.create();

for (const [prefix, name, lang] of [['/', english, ' lang="en"'], ['/zh/', names[id]['zh-Hans'].name, ''], ['/ja/', english, ' lang="en"'], ['/ko/', english, ' lang="en"']])
  test(`names of map entries under ${prefix}`, async () => {
    const html = await container.renderToString(StackSource, { props: { id: 'trial', site: sdlSite(prefix.replaceAll('/', '') || 'en') } });
    const links = [...html.matchAll(/<a href="([^"]*entry[^"]*)"([^>]*)>([^<]*)</g)].map(([, href, attributes, text]) => [href, attributes.match(/ lang="[^"]*"/)?.[0] ?? '', text]);
    assert.deepEqual(links, [[`${prefix}entry/${id}/`, lang, name], [`${prefix}entry/alab/`, ' lang="en"', 'A-Lab']]);
  });

test('a site without a page for an entry keeps the paper and leaves out the link', async () => {
  const only = (known) => ({ ...sdlSite('en'), entry: (x) => x === known ? { href: `/map/#${x}`, name: 'Known' } : null });
  const render = (known) => container.renderToString(StackSource, { props: { id: 'trial', site: only(known) } });
  const some = await render('alab'), none = await render('');
  assert.match(some, /href="\/map\/#alab"[^>]*>Known</);
  assert.doesNotMatch(some, new RegExp(id));
  assert.match(none, /href="https:\/\/example\.org\/"/);
  assert.doesNotMatch(none, /sk-map/);
});
