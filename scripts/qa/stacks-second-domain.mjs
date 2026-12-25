// The data with made-up parts for a second sample form: the eight parts, each with
// one or two options, so far fewer than films, and computation with nothing in it. Shows that a new domain needs
// data only, and what the page says about what is missing. It starts from films
// alone, so it stays the same when more domains are published.
// The tests use it. To see it in a browser, write it over the two files in a copy of the site:
//   node scripts/qa/stacks-second-domain.mjs <copy>
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function withSecondDomain(stacks, i18n) {
  const data = structuredClone(stacks), texts = structuredClone(i18n);
  data.lab = { films: data.lab.films, solids: structuredClone(data.lab.films) };
  data.lab.solids.forEach((p, i) => { p.options = p.options.slice(0, 1 + i % 2); });
  const make = data.lab.solids[1], [{ shown, ...option }] = make.options;
  make.text = 'Turns powders into a solid.';
  make.options = ['press', 'raw-mix'].map((id, i) => ({ ...option, id, ...(i ? {} : { shown }), text: `A made-up option: ${id}.` }));
  const { unchecked, ...living } = data.computation.at(-1);
  data.computation[data.computation.length - 1] = { ...living, used: [], layers: living.layers.map((l, i) => i % 2 ? l : { ...l, items: [] }) };
  const kept = new Set(JSON.stringify({ ...data, sources: null }).match(/"source":"[^"]+/g).map((s) => s.slice(10)));
  for (const key of Object.keys(data.sources)) if (!kept.has(key) && key !== data.networkSource) delete data.sources[key];
  for (const words of Object.values(texts)) {
    words.options = Object.fromEntries(Object.entries(words.options).filter(([key]) => key.startsWith('films-')));
    for (const p of data.lab.solids) for (const o of p.options) words.options[`solids-${p.id}-${o.id}`] = words.options[`films-${p.id}-${o.id}`] ?? `Made up: ${o.id}`;
    // Questions and short texts in the other languages, for the parts and options that are here.
    for (const [group, keys] of Object.entries({
      questions: Object.entries(data.lab).flatMap(([d, parts]) => parts.filter((p) => p.question).map((p) => [`${d}-${p.id}`, `films-${p.id}`])),
      shorts: Object.entries(data.lab).flatMap(([d, parts]) => parts.flatMap((p) => p.options.filter((o) => o.short).map((o) => [`${d}-${p.id}-${o.id}`, `films-${p.id}-${o.id}`]))),
    })) if (words[group]) words[group] = Object.fromEntries(keys.map(([key, films]) => [key, words[group][films] ?? 'Made up']));
  }
  return { data, texts };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [copy] = process.argv.slice(2);
  if (!copy) throw new Error('name the folder of a copy of the site');
  const paths = ['data/sdl_stacks.json', 'i18n/stacks.json'].map((p) => `${copy}/src/${p}`);
  const { data, texts } = withSecondDomain(...paths.map((p) => JSON.parse(readFileSync(p, 'utf8'))));
  [data, texts].forEach((x, i) => writeFileSync(paths[i], `${JSON.stringify(x, null, 2)}\n`));
}
