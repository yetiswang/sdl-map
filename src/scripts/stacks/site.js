// What the Stacks components need to know of the website that shows them. They are used by a second site too, so they
// import no data, no words and no address of their own: each page hands them one `site` object.
// Only the build reads this file: no script of the page may import it (node:crypto).
import { createHash } from 'node:crypto';
import { worldwide } from './tools.js';

/** @typedef {{
 *   stacks: object, words: object, lang: string,
 *   head: { title: string, desc: string },
 *   entry: (id: string) => { href: string, name: string, lang?: string } | null,
 *   suggest: string, csv: string, cite?: string, first?: string,
 *   translate?: (english: string) => string | undefined,
 *   extras?: { words: { none?: string, worldwide?: string, elsewhere?: string, origin?: Record<string, string>, makers?: string }, other?: { stacks: object, words: object, href: string },
 *     makers?: { checked: string, parts: Record<string, { entry: string, name: string, text?: string, url?: string }[]> } },
 * }} Site
 * `words` are those of `lang`; `head` is what the page puts above the drawing; `entry` gives the page of a lab on the
 * site's map, or null where it has none; `suggest` takes a missing lab or tool; `csv` is the address of the data file;
 * `cite` says under which licence it may be used; `first` is the sample form on which the page opens, where that is not
 * the first of the data; `translate` gives the Chinese of a researched English text (see `translator`), for a page in Chinese.
 * With `extras` the 3D room shows only the options of this data (room/looks.js). `extras.words` says what this site has no need of:
 * `none` in a part without options, `elsewhere` over the uses of a tool elsewhere (`elsewhere` in the data), `origin` where its
 * maker is from (`origin`: china, abroad, open, lab or unnamed), and `worldwide` before the options that only `extras.other` has,
 * another view of the page with its data, the words of this language and its address.
 * `extras.makers` gives, for a part of the lab in every sample form, what makers say of their own products, under the heading
 * `extras.words.makers`, with `{n}` for how many there are: the `entry` on the map, the name, and a `text` that goes on after it, with the page (`url`) that says so.
 * It shows no use, so it stands apart from the data: the room, the counts, the search and the file never see it.
 * `words.ui` may have two more: `noRun` for a crossing without a published case, in place of `noPublished`, and `noSourceRow`
 * in the row of an empty layer of computation, in place of `noSource`: the row has one line, and a phone cuts a long one. */

// Where the maker of a tool is from. Standards and formats have none.
const ORIGINS = ['china', 'abroad', 'open', 'lab', 'unnamed'];
const REQUIRED = ['stacks', 'words', 'lang', 'head', 'entry', 'suggest', 'csv'];

/** @param {Site} site @returns {Readonly<Site>} */
export function makeSite(site) {
  const missing = REQUIRED.filter((field) => !site[field]);
  if (missing.length) throw new Error(`The Stacks page needs: ${missing.join(', ')}`);
  const { stacks, first, extras } = site, { lab = {}, tools = [], computation = [], sources = {} } = stacks;
  if (first && !computation.some((d) => d.id === first)) throw new Error(`The Stacks page cannot open on \`first\`: the data has no sample form "${first}"`);
  const stray = tools.find((t) => t.origin && !ORIGINS.includes(t.origin));
  if (stray) throw new Error(`The tool ${stray.id} has the unknown origin "${stray.origin}"`);
  const plain = tools.find((t) => t.origin && ['standard', 'format'].includes(t.kind));
  if (plain) throw new Error(`The tool ${plain.id} is a ${plain.kind}, which has no origin`);
  for (const { id, elsewhere = [] } of tools) for (const { source } of elsewhere) if (!sources[source]) throw new Error(`The tool ${id} has a use elsewhere whose source is not in the data: ${source}`);
  const says = extras?.words ?? {}, unsaid = [
    ['none', !says.none && Object.values(lab).flat().some((p) => !p.options.length)],
    ['worldwide', !says.worldwide && extras?.other],
    ['makers with {n}', !says.makers?.includes('{n}') && extras?.makers],
    ['elsewhere', !says.elsewhere && tools.some((t) => t.elsewhere)],
    ...ORIGINS.map((origin) => [`origin.${origin}`, !says.origin?.[origin] && tools.some((t) => t.origin === origin)]),
  ].filter(([, needed]) => needed).map(([word]) => `extras.words.${word}`);
  if (unsaid.length) throw new Error(`The data of the Stacks page needs: ${unsaid.join(', ')}`);
  const { other } = extras ?? {}, nameless = other && Object.entries(lab).flatMap(([domain, parts]) => parts.flatMap((p) => worldwide(stacks, other.stacks, domain, p.id).map((o) => `${domain}-${p.id}-${o.id}`))).filter((id) => !other.words.options?.[id]);
  if (nameless?.length) throw new Error(`\`extras.other.words.options\` has no name for: ${nameless.join(', ')}`);
  for (const [part, list] of Object.entries(extras?.makers?.parts ?? {})) {
    if (!Object.values(lab).flat().some((p) => p.id === part)) throw new Error(`\`extras.makers\` names a part that the lab has not: ${part}`);
    for (const { entry } of list) if (!site.entry(entry)) throw new Error(`\`extras.makers\` names an entry that the map has not: ${entry}`);
  }
  return Object.freeze(site);
}

/** Looks up translations by the first 12 hex digits of the SHA-256 of the English, so that a text that has changed loses its old one.
 * @param {Record<string, string>} table @returns {(english: string) => string | undefined} */
export const translator = (table) => (english) => table[createHash('sha256').update(english).digest('hex').slice(0, 12)];

/** A researched text as the page prints it. In Chinese the one that stands beside it in the data (`own`) comes first, then the
 * table; `word` is one from the words of the page, in any language. Without any of them it is the English, and marked as such.
 * @returns {{ text: string, lang?: 'en' }} */
export function inLanguage(site, english, own, word) {
  const chinese = site.lang === 'zh' && english;
  const text = (chinese && own) || word || (chinese && site.translate?.(english));
  return text ? { text } : { text: english, lang: 'en' };
}

/** The name before the text of an item, with its language only where the text has another one. */
export function nameOf(site, item) {
  const { text, lang } = inLanguage(site, item.name, item.name_zh), around = inLanguage(site, item.text, item.text_zh).lang;
  return { text, lang: lang === around ? undefined : lang ?? site.lang };
}

/** The short text of an item for its attributes, from which the panel takes it. */
export function shortOf(site, item) {
  const { text, lang } = inLanguage(site, item.short, item.short_zh);
  return { 'data-short': text, 'data-translated': lang ? undefined : '' };
}
