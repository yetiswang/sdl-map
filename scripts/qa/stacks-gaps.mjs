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
