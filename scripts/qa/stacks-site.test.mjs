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

// Every path that a file imports: in a script, with either kind of quotes, and in a style sheet, where a path needs no dot.
const importsOf = (text) => [
  ...[...text.matchAll(/(?:\bfrom|(?<!@)\bimport)\s*\(?\s*['"](\.[^'"]+)['"]/g)].map(([, path]) => path),
  ...[...text.matchAll(/@import\s+(?:url\(\s*)?['"]?([^'"\s;)]+)/g)].map(([, path]) => path),
];

test('the checks below see every way to import', () => {
  for (const line of ["import a from '../x.js'", 'import a from "../x.js"', "import '../x.js'", 'import "../x.js"', "await import('../x.js')", 'await import("../x.js")', "export { a } from '../x.js'",
    "@import '../x.js';", '@import "../x.js";', '@import url(../x.js);', '@import url("../x.js") screen;']) assert.deepEqual(importsOf(line), ['../x.js'], line);
  assert.deepEqual(importsOf('@import "x.css";'), ['x.css']);
  assert.deepEqual(importsOf("import { test } from 'three'"), []);
});

test('no Stacks component imports data or words of its own', () => {
  for (const f of stackComponents) assert.deepEqual(importsOf(read(f)).filter((path) => /^\.\.\/(data|i18n)\//.test(path)), [], f);
});

test('no Stacks file names the SDL map site', () => { for (const f of sharedFiles) assert.doesNotMatch(read(f), /sdl-map\.discoverylabs|yetiswang\/sdl-map/, f); });

test('the copied files import nothing of this site: every relative import is copied with them', () => {
  const outside = sharedFiles.flatMap((f) => importsOf(read(f))
    .map((path) => relative(src, resolve(src, dirname(f), path)))
    .filter((target) => !sharedFiles.some((s) => s === target || s === `${target}.js`))
    .map((target) => `${f} imports ${target}`));
  assert.deepEqual(outside, []);
});

// It uses node:crypto, and what it makes of a site is all in the page already.
test('site.js never reaches the browser: only the frontmatter of a component imports it', () => {
  const scripts = sharedFiles.filter((f) => f.startsWith('scripts/'));
  assert.deepEqual(scripts.filter((f) => importsOf(read(f)).some((path) => path.endsWith('/site.js'))), []);
  for (const f of stackComponents) assert.doesNotMatch(read(f).split(/^---$/m).slice(2).join(), /site\.js['"]/, f);
});
