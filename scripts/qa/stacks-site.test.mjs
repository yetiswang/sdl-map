// The Stacks page is reused by a second website, which copies the components, their scripts and the CSV table.
// So they receive everything of a site as one object (src/scripts/stacks/site.js), and reach nothing outside themselves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeSite } from '../../src/scripts/stacks/site.js';

const src = fileURLToPath(new URL('../../src/', import.meta.url));
const read = (f) => readFileSync(join(src, f), 'utf8');
const stackComponents = readdirSync(join(src, 'components')).filter((f) => /^Stack.*\.astro$/.test(f)).map((f) => `components/${f}`);
const sharedFiles = [
  ...stackComponents,
  ...readdirSync(join(src, 'scripts/stacks'), { recursive: true }).map((f) => `scripts/stacks/${f}`).filter((f) => statSync(join(src, f)).isFile()),
  'utils/stacks-csv.js',
];
const good = { stacks: {}, words: {}, lang: 'en', head: { title: 'T', desc: 'D' }, entry: () => null, suggest: 'https://example.org/', csv: '/x.csv' };

test('a whole site is returned, and cannot be changed afterwards', () => {
  const site = makeSite({ ...good });
  assert.deepEqual(site, good);
  assert.ok(Object.isFrozen(site));
});

test('a site without an entry function is refused by name', () => assert.throws(() => makeSite({ ...good, entry: undefined }), /entry/));

test('every other required field is missed by name too', () => {
  for (const field of Object.keys(good)) assert.throws(() => makeSite({ ...good, [field]: undefined }), new RegExp(`\\b${field}\\b`), field);
});

test('no Stacks component imports data or words of its own', () => {
  for (const f of stackComponents) assert.doesNotMatch(read(f), /from '\.\.\/(data|i18n)\//, f);
});

test('no Stacks file names the SDL map site', () => { for (const f of sharedFiles) assert.doesNotMatch(read(f), /sdl-map\.discoverylabs|yetiswang\/sdl-map/, f); });

test('the copied files import nothing of this site: every relative import is copied with them', () => {
  const outside = sharedFiles.flatMap((f) => [...read(f).matchAll(/(?:\bfrom|\bimport)\s*\(?\s*'(\.[^']+)'/g)]
    .map(([, path]) => relative(src, resolve(src, dirname(f), path)))
    .filter((target) => !sharedFiles.some((s) => s === target || s === `${target}.js`))
    .map((target) => `${f} imports ${target}`));
  assert.deepEqual(outside, []);
});
