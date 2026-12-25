// The published data with gaps, as a second site may have them: a part without options, a part without the option that
// its room shows, and a tool that is not there. For the tests; the data itself is not changed.
const NONE = 'We have not yet found a paper from a lab in China';

/** Living systems without any option for Data management, and with only the second one for Make. */
export function cut(stacks) {
  const data = structuredClone(stacks), part = (id) => data.lab.living.find((p) => p.id === id);
  part('record').options = [];
  part('make').options = part('make').options.slice(1, 2);
  return data;
}

export const withoutBotorch = (stacks) => ({ ...stacks, tools: stacks.tools.filter((t) => t.id !== 'botorch') });

/** What a site with such data says in place of the options. */
export const extras = { words: { none: NONE, worldwide: 'Worldwide', elsewhere: 'Also used elsewhere', origin: { china: 'Chinese maker', abroad: 'maker abroad', open: 'open source', lab: 'built by the lab', unnamed: 'not named' } } };

/** The same, with another view that has everything: `stacks` and the words of the page. */
export const beside = (stacks, words) => ({ ...extras, other: { stacks, words, href: '/worldwide/' } });

/** What two makers say of their own products, one of them by name only. The entries are two of the map. */
export const makers = { ...extras, words: { ...extras.words, makers: 'Makers, in their own words: {n}' }, makers: { checked: '2026-12-25', parts: {
  record: [{ entry: 'ecl', name: 'Example Instruments', text: 'says its cabinet writes down what it holds.', url: 'https://www.example.org/cabinet' }, { entry: 'ustc', name: 'Example Machines' }],
} } };

/** The same in a finished page, for the browser checks. `ui` are the words of its language, `entry` gives the address of an entry in it. A test compares it with the list built from `makers`. */
export function makersPage(html, ui, entry) {
  const { checked, parts } = makers.makers, day = new Intl.DateTimeFormat(ui.lang === 'en' ? 'en-GB' : ui.lang, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(checked));
  return Object.entries(parts).reduce((page, [part, list]) => {
    const rows = list.map((m) => `<li><p><b>${m.name}</b>${m.text ? `${ui.lang === 'zh' ? '' : ' '}${m.text}` : ''}</p>${m.url ? `<span class="sk-source"><a href="${m.url}" target="_blank" rel="noopener">${new URL(m.url).hostname.replace(/^www\./, '')}</a></span>` : ''}<span class="sk-map"><span>${ui.seeOnMap}</span> <a href="${entry(m.entry)}">${m.name}</a></span></li>`);
    const fold = `<details class="sk-fold" data-makers><summary>${makers.words.makers.replace('{n}', list.length)}</summary><ul class="sk-items">${rows.join('')}</ul><p class="sk-checked"><span>${ui.sourceChecked}</span> <time datetime="${checked}">${day}</time></p></details>`;
    return page.replace(new RegExp(`<section id="[a-z]+-${part}"[^]*?<div class="sk-foot"[^>]*>`, 'g'), (section) => section + fold);
  }, html);
}

// Invented tools, one for each origin, in Make for living systems, and an invented lab without an entry.
const MAKERS = { china: { name: 'Example Instruments', url: 'https://example.org/' }, abroad: { name: 'Example Machines' }, lab: 'authors', unnamed: 'custom' };
export function labelled(stacks) {
  const data = structuredClone(stacks), use = (domain, text) => ({ domain, loop: false, text, source: 'example-paper' });
  data.sources['example-paper'] = { label: 'Example et al.', url: 'https://example.org/paper', year: 2026, checked: '2026-12-25', kind: 'paper', labs: [{ zh: '示例实验室', en: 'Example Laboratory' }] };
  data.tools.push(...Object.keys(extras.words.origin).map((origin) => ({
    id: `example-${origin}`, name: `Example ${origin}`, parts: ['make'], what: 'Invented for the tests.', checked: '2026-12-25', origin,
    ...(MAKERS[origin] ? { kind: 'equipment', kit: 'cells', maker: MAKERS[origin] } : { kind: 'software', official: 'https://example.org/' }),
    uses: [use('living', 'Fed the cells of an invented lab.')], elsewhere: [use('films', 'Used far away for a film.')],
  })));
  data.lab.living.find((p) => p.id === 'make').options[0].examples.push({ text: 'An invented lab fed its cells.', short: 'Fed its cells.', source: 'example-paper', form: 'living', loop: false });
  return data;
}

// Connected labs where little is reported: nothing at all, nothing usable today, and nothing published. The other crossings stay.
export const QUIET = { request: ['today', 'runs'], sample: ['today'], 'raw-data': ['runs'] };
export const quiet = (stacks) => ({ ...stacks, crossings: stacks.crossings.map((c) => ({ ...c, ...Object.fromEntries((QUIET[c.id] ?? []).map((list) => [list, []])) })) });

/** The same in a finished page, for the browser checks, which have only the published one. A test compares it with the list built from `quiet`. */
export const quietPage = (html, noPublished) => Object.entries(QUIET).reduce((page, [id, lists]) => page.replace(new RegExp(`<article id="between-${id}"[^]*?</article>`), (article) => {
  if (lists.includes('today')) article = article.replace(/<h4[^>]*>[^<]*<\/h4>\s*<ul[^>]* data-today[^>]*>[^]*?<\/ul>/, '');
  if (lists.includes('runs')) article = article.replace(/<ul[^>]* data-papers[^>]*>[^]*?<\/ul>/, `<p class="sk-quiet">${noPublished}</p>`);
  return lists.length === 2 ? article.replace(/<p class="sk-checked">[^]*?<\/p>/, '') : article;
}), html);
