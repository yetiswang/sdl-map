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
export const extras = { words: { none: NONE } };
