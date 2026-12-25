// What the Stacks components need to know of the website that shows them. They are used by a second site too, so they
// import no data, no words and no address of their own: each page hands them one `site` object.

/** @typedef {{
 *   stacks: object, words: object, lang: string,
 *   head: { title: string, desc: string },
 *   entry: (id: string) => { href: string, name: string, lang?: string } | null,
 *   suggest: string, csv: string, cite?: string, first?: string,
 *   translate?: (english: string) => string | undefined,
 *   extras?: { words: object, other: { stacks: object, words: object, href: string } },
 * }} Site
 * `words` are those of `lang`; `head` is what the page puts above the drawing; `entry` gives the page of a lab on the
 * site's map, or null where it has none; `suggest` takes a missing lab or tool; `csv` is the address of the data file;
 * `cite` says under which licence it may be used; `first` is the sample form on which the page opens, where that is not
 * the first of the data; `extras.words.none` is what a part without options says, and with `extras` the 3D room shows only the options
 * of this data (room/looks.js). */

const REQUIRED = ['stacks', 'words', 'lang', 'head', 'entry', 'suggest', 'csv'];

/** @param {Site} site @returns {Readonly<Site>} */
export function makeSite(site) {
  const missing = REQUIRED.filter((field) => !site[field]);
  if (missing.length) throw new Error(`The Stacks page needs: ${missing.join(', ')}`);
  return Object.freeze(site);
}
