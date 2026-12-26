// Everything the Stacks page shows, as one table: a row for each example, layer item, link between labs, and use of a tool.
// Built at every deploy for /stacks/sdl-stacks.csv, so the file cannot differ from the page. Plain JavaScript for the tests.
import { inLoop, loopPapers, abstractOnly } from '../scripts/stacks/tools.js';

export const COLUMNS = ['view', 'sample form', 'part or layer', 'question', 'about it', 'option', 'other names', 'description', 'in short', 'example', 'sample', 'closed loop', 'made or used',
  'tools', 'equipment', 'kind of tool', 'general purpose', 'maker', 'official page', 'source', 'kind of source', 'read', 'year', 'link', 'second source', 'on the map', 'last checked'];

/** One object per row. `words` are the English texts of the page, `labs` the entries of the map, `entryUrl` the address of one. */
export function rows({ lab, computation, crossings, announced, tools, networkSource, sources }, words, labs, entryUrl) {
  const t = words.ui, loops = loopPapers({ tools, computation }), short = new Set(abstractOnly(sources));
  const names = (found) => found.map((x) => x.name).join('; ');
  const split = (found) => ({ tools: names(found.filter((x) => x.kind !== 'equipment')), equipment: names(found.filter((x) => x.kind === 'equipment')) });
  const from = (key) => {
    const { label, url, year, kind, entries = [], labs: without = [], checked } = sources[key];
    return {
      source: label, 'kind of source': { maker: t.makerPage, abstract: t.abstract, official: t.officialPage }[kind] ?? kind, read: short.has(key) ? 'abstract only' : '', link: url, year: ['official', 'maker', 'standard'].includes(kind) ? '' : year,
      'on the map': [...entries.map((id) => `${labs.find((l) => l.id === id).name} (${entryUrl(id)})`), ...without.map(({ en }) => `${en} (not on the map)`)].join('; '), 'last checked': checked,
    };
  };
  // Criticism, a correction, or what it is about, with its link.
  const second = ({ also = [] }) => ({ 'second source': also.map((a) => `${{ criticism: t.roleCriticism, correction: t.roleCorrection }[a.as] ?? `${a.name}:`} ${sources[a.source].label}, ${sources[a.source].year} (${sources[a.source].url}${short.has(a.source) ? ', abstract only' : ''})`).join('; ') });
  const loop = (yes) => ({ 'closed loop': yes ? 'yes' : 'not shown' });
  const places = { inside: t.placeInside, apart: t.placeApart, unstated: t.placeUnstated };
  const when = { before: t.whenBefore, during: t.whenDuring, unstated: t.whenUnstated, shared: t.whenShared };
  const methods = { electrons: t.methodElectrons, phases: t.methodPhases, motion: t.methodMotion, metabolism: t.methodMetabolism, kinetics: t.methodKinetics, binding: t.methodBinding, delivery: t.methodDelivery };
  // A sample form by the name the page gives it; what a paper names more closely stays as it is.
  const formOf = (form) => form === 'any' ? 'any sample form' : words.domains[form] ?? form;
  const byMakers = ({ source }) => sources[source].kind === 'preprint' ? t.claimMakersPreprint : t.claimMakersPaper;
  const makerOf = ({ maker }) => ({ authors: t.builtByAuthors, custom: t.customBuilt })[maker] ?? maker?.name ?? '';

  return [
    ...Object.entries(lab).flatMap(([domain, parts]) => parts.flatMap((p) => p.options.flatMap((o) => o.examples.map((e) => ({
      view: t.viewLab, 'sample form': words.domains[domain], 'part or layer': words.parts[p.id], question: p.question, 'about it': p.text, option: words.options[`${domain}-${p.id}-${o.id}`], description: o.text,
      'in short': e.short, example: e.text, sample: formOf(e.form), ...loop(inLoop(e, loops)), ...split(tools.filter((x) => x.parts.includes(p.id) && x.uses.some((u) => u.source === e.source))), ...from(e.source), 'last checked': o.checked,
    }))))),
    ...computation.flatMap((d) => {
      const at = { view: t.viewComputation, 'sample form': words.domains[d.id] };
      return [
        ...d.used.map((e) => ({ ...at, 'part or layer': t.howUsed, option: methods[e.method], example: e.text, sample: formOf(e.form), ...loop(inLoop(e, loops)), 'made or used': when[e.when], tools: e.software.join('; '), ...from(e.source), ...second(e) })),
        ...d.layers.flatMap((l) => l.items.flatMap((i) => {
          const item = { ...at, 'part or layer': words.layers[l.id], 'about it': words.layerTexts[l.id], option: i.name, description: i.text, 'made or used': i.learned ? t.learnedTag : '' };
          return [{ ...item, ...from(i.source), ...second(i) }, ...(i.lab ?? []).map((u) => ({ ...item, example: u.text, sample: formOf(u.form), ...loop(u.loop), ...from(u.source) }))];
        })),
      ];
    }),
    { view: t.viewNetwork, description: t.networkSubheading, ...from(networkSource) },
    ...crossings.flatMap((c) => {
      const at = { view: t.viewNetwork, option: words.crossings[c.id], description: c.text, tools: names(tools.filter((x) => c.standards.includes(x.id))) };
      return [
        ...c.today.map((n) => ({ ...at, 'part or layer': t.usableToday, 'in short': n.short, example: `${n.name}. ${n.text}`, sample: formOf(n.form), ...from(n.source) })),
        ...c.runs.map((e) => ({ ...at, 'part or layer': t.publishedBetween, example: e.text, sample: formOf(e.form), ...loop(inLoop(e, loops)), ...from(e.source) })),
      ];
    }),
    ...announced.map((n) => ({ view: t.viewNetwork, 'part or layer': t.announced, option: n.name, description: n.text, ...from(n.source) })),
    ...tools.flatMap((x) => {
      const at = {
        view: t.toolsEquipment, 'part or layer': x.parts.map((p) => words.parts[p] ?? t.viewNetwork).join('; '), option: x.name, 'other names': x.aka ?? '', description: x.what, ...split([x]),
        'kind of tool': t[`kind${x.kind[0].toUpperCase()}${x.kind.slice(1)}`], 'general purpose': x.general?.url ?? '', maker: makerOf(x), 'official page': x.official ?? x.page?.url ?? x.maker?.url ?? '',
      };
      const searched = x.searched?.find((r) => r.scope === 'sdl'), none = searched && `${searched.of === 'loop' ? t.noUseLoop : t.noUseLabs}${t.searchYears.replace('{years}', `${searched.from}\u2013${searched.to}`)}`;
      const found = [
        ...x.uses.map((u) => ({ ...at, 'sample form': formOf(u.domain), example: u.text, ...loop(u.loop), 'made or used': [places[u.place], u.by && byMakers(u)].filter(Boolean).join('; '), ...from(u.source), 'last checked': x.checked })),
        ...(x.claim ? [{ ...at, example: x.claim.text, 'made or used': t.makerSays, ...from(x.claim.source), 'last checked': x.checked }] : []),
      ];
      return found.length ? found : [{ ...at, 'made or used': none, 'last checked': x.checked }];
    }),
  ];
}

// A cell that begins like a formula would be run by a spreadsheet; the apostrophe keeps it a text.
const cell = (value) => {
  const text = String(value ?? '').replace(/^[=+\-@\t\r]/, "'$&");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** The table as a file; with the mark at its start Excel reads it as UTF-8. */
export const toCSV = (table) => `\ufeff${[COLUMNS, ...table.map((row) => COLUMNS.map((name) => row[name]))].map((line) => line.map(cell).join(',')).join('\r\n')}\r\n`;
