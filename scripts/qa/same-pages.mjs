// Says which pages and data files differ between two builds. For changes that a visitor must not see.
// Run: node scripts/qa/same-pages.mjs <before> <after>   (two `dist` folders; exits 1 if anything differs)
// The names under `_astro/` change with every edit of a source, so they are left out, except for their ending: what
// stands in an outside stylesheet or script is not compared.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const [before, after] = process.argv.slice(2);
if (!before || !after) { console.error('usage: same-pages.mjs <before> <after>'); process.exit(2); }

const pages = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && /\.(html|csv)$/.test(f.name)).map((f) => relative(dir, join(f.parentPath, f.name)));
const read = (dir, file) => readFileSync(join(dir, file), 'utf8').replace(/_astro\/[^"'\s()?#]*(\.\w+)/g, '_astro/*$1');

const old = new Set(pages(before)), now = new Set(pages(after)), found = [];
for (const file of [...new Set([...old, ...now])].sort()) {
  if (!now.has(file)) found.push(`${file}: only in ${before}`);
  else if (!old.has(file)) found.push(`${file}: only in ${after}`);
  else if (read(before, file) !== read(after, file)) found.push(file);
}
// Two empty folders would pass for two equal builds.
if (!old.size) found.push(`no pages in ${before}`);
for (const line of found) console.log(line);
console.log(`${found.length} differ (${old.size} and ${now.size} files)`);
process.exit(found.length ? 1 : 0);
