// What is named at one place of the page: a part, or a crossing between labs.
// Standards first, then formats, then the rest, each by name: the order is no ranking. Equipment has a list of its own.
const ORDER = ['standard', 'format'];
const byName = (a, b) => a.name.localeCompare(b.name, 'en');
const rank = ({ kind }) => (ORDER.indexOf(kind) + 1) || ORDER.length + 1;
const inOrder = (tools) => tools.toSorted((a, b) => rank(a) - rank(b) || byName(a, b));
const isEquipment = ({ kind }) => kind === 'equipment';

export const toolsOf = (stacks, part) => inOrder(stacks.tools.filter((t) => !isEquipment(t) && t.parts.includes(part)));
// What a part names for one sample form: the tools its papers used, and what belongs to no form in particular (standards,
// formats, tools for several forms). What only its maker speaks of (`claim`) is found by its name. Everything else stands in the list below the room, so a chemistry lab does not name
// the tools of a film lab.
export const toolsFor = (stacks, part, domain) => toolsOf(stacks, part)
  .filter((t) => ORDER.includes(t.kind) || (!t.uses.length && !t.claim) || t.uses.some((u) => u.domain === domain || u.domain === 'several sample forms'));
export const toolsNamed = (stacks, ids) => inOrder(stacks.tools.filter((t) => ids.includes(t.id)));

// Every name under its first letter; names that begin with a number come first.
const letterOf = (name) => name[0].replace('\u03c7', 'X').toUpperCase().replace(/[^A-Z]/, '0\u20139');
export const byLetter = (stacks) => [...Map.groupBy(stacks.tools.toSorted(byName), (t) => letterOf(t.name))].toSorted(([a], [b]) => (a < b ? -1 : 1)).map(([letter, tools]) => ({ letter, tools }));

// Equipment, by what it does, in the parts that name any.
export const KITS = {
  make: ['coating', 'vapour', 'boxes', 'liquids', 'heating', 'synthesis', 'printing', 'cells', 'culture', 'cleaning'],
  measure: ['thickness', 'diffraction', 'electron', 'optical', 'chemical', 'mechanical', 'lights', 'cameras', 'electrical', 'magnetic'],
  move: ['arms', 'mobile', 'changers', 'guidance'],
  connect: ['controllers'],
};

const PLACES = ['inside', 'unstated'];

// The equipment of a part: what ran inside the automated workflow of any paper, then what a paper does not
// say it of, then what only stood apart. The chosen sample form comes first, in the kinds and within them;
// kinds of which nothing ran inside come last.
export function equipmentOf(stacks, part, domain) {
  const own = (t) => t.uses.some((u) => u.domain === domain);
  const placeOf = (t) => PLACES.find((p) => t.uses.some((u) => u.place === p)) ?? 'apart';
  const first = (a, b) => own(b) - own(a) || byName(a, b);
  const kits = (KITS[part] ?? []).map((kit) => {
    const items = stacks.tools.filter((t) => isEquipment(t) && t.kit === kit).toSorted(first);
    const at = (place) => items.filter((t) => placeOf(t) === place);
    return { kit, inside: at('inside'), unstated: at('unstated'), apart: at('apart') };
  });
  const turn = ({ inside }) => inside.length ? (inside.some(own) ? 0 : 1) : 2;
  return kits.toSorted((a, b) => turn(a) - turn(b));
}

// The same for one sample form alone: its own equipment, by where its own papers used it, and only the kinds that have any.
export const equipmentFor = (stacks, part, domain) => equipmentOf({ tools: stacks.tools.map((t) => ({ ...t, uses: t.uses.filter((u) => u.domain === domain) })).filter((t) => t.uses.length) }, part, domain)
  .filter((k) => k.inside.length + k.unstated.length + k.apart.length > 0);

// What a crossing names: its standards, and the tools among what is usable today.
export const namedIn = (crossing) => [...crossing.standards, ...crossing.today.flatMap((n) => n.tool ?? [])];

// What a card says where a tool has no use in the chosen sample form. "We found no use"
// needs a search recorded in the data (`searched`), which may be about closed loops only (`of`).
// Without one the card only says what it lists, and nothing where a use covers several sample forms or stands under the uses elsewhere.
export function emptyUse(tool, domain) {
  const search = (scope) => tool.searched?.find((r) => r.scope === scope);
  const labs = search('sdl');
  if (labs) return { says: labs.of === 'loop' ? 'none-in-loop' : 'none-in-labs', ...labs };
  if ([...tool.uses, ...tool.elsewhere ?? []].some((u) => u.domain === domain || u.domain === 'several sample forms')) return null;
  return search(domain) ? { says: 'none-in-form', ...search(domain) } : { says: 'not-listed' };
}

// The options that another view of the page (`other`, its data) has in this part and this one lacks, in the order of the other.
export function worldwide(stacks, other, domain, part) {
  const [here, there] = [stacks, other].map((d) => d.lab[domain]?.find((p) => p.id === part)?.options ?? []);
  return there.filter(({ id }) => !here.some((o) => o.id === id)).map(({ id }) => ({ id }));
}

// Papers of which we could read only the abstract: the page counts them, the file names them.
export const abstractOnly = (sources) => Object.keys(sources).filter((key) => sources[key].read === 'abstract');

// ---- What the panel puts first ----------------------------------------------------
// Papers in which a use of a tool is part of a closed loop, so that the page may say so beside the paper.
export const loopPapers = (stacks) => new Set([...stacks.tools.flatMap((t) => t.uses), ...stacks.computation.flatMap((d) => d.layers.flatMap((l) => l.items.flatMap((i) => i.lab ?? [])))]
  .filter((u) => u.loop).map((u) => u.source));

// Whether an example was part of a closed loop: by its own check, else by what the tools of that paper say.
export const inLoop = (example, loops) => example.loop ?? loops.has(example.source);

// Whether a full text says more than its short one: two words that the short text lacks, or one that is a name, a number, a limit or an aim.
// Small words and other endings of the same word do not count.
const SMALL = new Set('a an and are as at be been by each for from has have in into is it its of on or that the their them then these they this to used using was were when where which while with'.split(' '));
const LIMIT = /^(no|not|nor|none|never|only|without|yet|apart|hand|people|person|researchers?|authors?|simulat\w*|beforehand|afterwards|partly|some|most|about|limited|manual\w*|operators?|experts?)$/;
// What a choice aims at: "chose the next mixture, for conductivity".
const CHOICE = /optimis|optimiz|chose|picked|proposed|searched|suggested/i, AIM = /\b(?:for|to) (?:(?:the|a|an|its|their) )?([\p{L}-]+)/gu;
const COUNT = Object.fromEntries('one two three four five six seven eight nine ten eleven twelve'.split(' ').map((word, i) => [word, String(i + 1)]));
const wordsIn = (text) => text.match(/[\p{L}\p{N}]+/gu) ?? [];
const root = (word) => { const w = word.toLowerCase(); return COUNT[w] ?? (w.length > 5 ? w.slice(0, 5) : w.replace(/s$/, '')); };
export function saysMore(full, short) {
  const said = new Set(wordsIn(short ?? full).map(root)), start = new Set(full.split(/[.:;!?]\s+/).map((part) => wordsIn(part)[0]));
  const more = [...new Set(wordsIn(full))].filter((word) => !said.has(root(word)) && !SMALL.has(word.toLowerCase()));
  const aims = CHOICE.test(full) ? [...full.matchAll(AIM)].map(([, word]) => word) : [];
  return more.length > 1 || more.some((word) => aims.includes(word)) || more.some((word) => LIMIT.test(word.toLowerCase()) || /\p{N}/u.test(word) || (/\p{Lu}/u.test(word) && !start.has(word)));
}

// The key paper first: the first closed loop, otherwise the newest. The others follow, the newest first.
export function inReadingOrder(papers) {
  const newest = papers.toSorted((a, b) => b.year - a.year), key = papers.find((p) => p.loop) ?? newest[0];
  return key ? [key, ...newest.filter((p) => p !== key)] : [];
}

// The tools of a part that the papers of one option name, as ids: first what is no equipment, then the equipment
// by where these papers used it.
export function namedInPapers(stacks, part, { examples, tools }) {
  const cited = examples.map((e) => e.source), used = (t) => t.uses.filter((u) => cited.includes(u.source));
  const found = stacks.tools.filter((t) => t.parts.includes(part) && (tools.includes(t.id) || used(t).length));
  const placeOf = (t) => PLACES.find((p) => used(t).some((u) => u.place === p)) ?? 'apart';
  const at = (place) => found.filter((t) => isEquipment(t) && placeOf(t) === place).toSorted(byName).map((t) => t.id);
  return { named: inOrder(found.filter((t) => !isEquipment(t))).map((t) => t.id), inside: at('inside'), unstated: at('unstated'), apart: at('apart') };
}
