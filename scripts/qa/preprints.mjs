// Which preprints on the Stacks page have been published since? Asks arXiv and Crossref, prints what it finds, changes nothing.
// Run by hand before each release: node scripts/qa/preprints.mjs [source id ...]
// Not part of npm test: it needs the network and several minutes. A line of the report is a hint: open both papers before changing the data.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const plain = (text) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const pairs = (text) => { const list = new Map(); for (let i = 0; i < text.length - 1; i++) { const pair = text.slice(i, i + 2); list.set(pair, (list.get(pair) ?? 0) + 1); } return list; };
/** How alike two titles are, from 0 to 1, by the pairs of letters they share. */
export function alike(a, b) {
  const [x, y] = [a, b].map((text) => pairs(plain(text)));
  let shared = 0;
  for (const [pair, n] of x) shared += Math.min(n, y.get(pair) ?? 0);
  return (2 * shared) / ([...x.values(), ...y.values()].reduce((sum, n) => sum + n, 0) || 1);
}
/** The works that may be the published version: the same title and first author, in a journal or proceedings, no conference abstract. */
export function published(preprint, works) {
  return works.filter((w) => ['journal-article', 'proceedings-article'].includes(w.type)
    && !/abstract|meeting/i.test(w['container-title']?.[0] ?? '')
    && !(/^Acta Cryst/.test(w['container-title']?.[0] ?? '') && /^[ac]\d/i.test(w.page ?? '')) // its congress abstracts, on pages with a letter
    && alike(preprint.title, w.title?.[0] ?? '') > 0.75
    && plain(w.author?.[0]?.family ?? '').split(' ').at(-1) === plain(preprint.author).split(' ').at(-1));
}

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
// arXiv asks for three seconds between two requests. Nothing about the person who runs this is sent.
async function get(url, pause) {
  for (let turn = 1; turn <= 4; turn++) {
    await wait(pause * turn);
    try {
      const answer = await fetch(url, { headers: { 'User-Agent': 'reference-check/1.0' }, signal: AbortSignal.timeout(30000) });
      if (answer.ok) return await answer.text();
      if (answer.status === 404) return null;
    } catch { /* again, after a longer pause */ }
  }
  return null;
}
const crossref = async (path) => { const text = await get(`https://api.crossref.org/${path}`, 1200); return text ? JSON.parse(text).message : null; };
const tidy = (xml) => xml.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

async function main(only) {
  const { sources } = JSON.parse(readFileSync(new URL('../../src/data/sdl_stacks.json', import.meta.url), 'utf8'));
  const list = Object.entries(sources).filter(([id, s]) => s.kind === 'preprint' && (!only.length || only.includes(id))).map(([id, s]) => ({ id, ...s, arxiv: s.url.match(/arxiv\D*(\d{4}\.\d{4,5})/i)?.[1] }));
  // What arXiv knows, fifty at a time: title, first author, and the published version where the authors gave one.
  const known = new Map(), numbers = list.flatMap((p) => p.arxiv ?? []);
  for (let i = 0; i < numbers.length; i += 50) {
    const xml = await get(`https://export.arxiv.org/api/query?max_results=50&id_list=${numbers.slice(i, i + 50)}`, 3200) ?? '';
    for (const [, entry] of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
      const field = (name) => tidy(entry.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`))?.[1] ?? '');
      known.set(field('id').match(/\d{4}\.\d{4,5}/)?.[0], { title: field('title'), author: field('name'), given: field('arxiv:doi') || field('arxiv:journal_ref') });
    }
  }
  const failed = [];
  let found = 0;
  for (const p of list) {
    let paper = known.get(p.arxiv), linked = paper?.given ? [paper.given] : [];
    const doi = !paper && p.url.match(/10\.\d{4,}\/[^\s?#]+/)?.[0].replace(/v\d+(\.full.*)?$/, ''), work = doi && await crossref(`works/${encodeURIComponent(doi)}`);
    if (work) { paper = { title: work.title?.[0] ?? '', author: work.author?.[0]?.family ?? '' }; linked = (work.relation?.['is-preprint-of'] ?? []).map((x) => x.id); }
    const works = paper?.title && await crossref(`works?rows=6&query.bibliographic=${encodeURIComponent(`${paper.title} ${paper.author}`)}`);
    if (!works) failed.push(p.id);
    const same = works ? published(paper, works.items) : [];
    if (!linked.length && !same.length) continue;
    found++;
    console.log(`${p.id}  ${p.label}, ${p.year}  ${p.url}`);
    for (const x of linked) console.log(`    given with the preprint: ${x}`);
    for (const w of same) console.log(`    same title and first author: ${w['container-title']?.[0]}, ${w.issued?.['date-parts']?.[0]?.[0]}, https://doi.org/${w.DOI}`);
  }
  console.log(`${list.length} preprints, ${found} with a published version, ${failed.length} not looked up${failed.length ? `: ${failed.join(', ')}` : ''}`);
  if (failed.length) process.exitCode = 1;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main(process.argv.slice(2));
