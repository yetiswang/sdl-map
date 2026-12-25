// What a visitor has chosen on the Stacks page, and the address that holds it.
// Pure: no DOM and no dependencies. A state is never changed in place.
// The domain (sample form) filters one lab and computation; between labs shows them all.
// The card of a tool lies over the part or crossing it was opened from.
import { namedIn } from './tools.js';

/** @typedef {{domain:string, view:'lab'|'computation'|'between', part:string|null, option:string|null, tool:string|null}} State */

const ids = (items) => items.map((i) => i.id);

/** @param {string} [first] the sample form on which the page opens, where that is not the first of the data */
export function catalogue(stacks, first) {
  return {
    ...(first && { first }),
    domains: ids(stacks.computation),
    lab: Object.fromEntries(Object.entries(stacks.lab).map(([domain, parts]) =>
      [domain, Object.fromEntries(parts.map((p) => [p.id, ids(p.options)]))])),
    // The option on which a part opens: the one that the whole room shows (marked in the data), else the first; null where the part has none.
    shown: Object.fromEntries(Object.entries(stacks.lab).map(([domain, parts]) =>
      [domain, Object.fromEntries(parts.map((p) => [p.id, (p.options.find((o) => o.shown) ?? p.options[0])?.id ?? null]))])),
    between: ids(stacks.crossings),
    // Where each tool is named: parts, and crossings between labs.
    tools: Object.fromEntries(stacks.tools.map((t) => [t.id, { parts: t.parts.filter((p) => p !== 'between'), crossings: ids(stacks.crossings.filter((c) => namedIn(c).includes(t.id))) }])),
  };
}

/** @returns {State} */
export function initial(cat) {
  return { domain: cat.first ?? cat.domains[0], view: 'lab', part: null, option: null, tool: null };
}

// Kept for a sample form that is added with computation only: the lab view then falls back to the first form.
function hasLab(domain, cat) {
  return Object.hasOwn(cat.lab, domain);
}

export function setView(state, view, cat) {
  const { domain } = state;
  if (view === 'lab') return hasLab(domain, cat) ? { ...initial(cat), domain } : initial(cat);
  if (view === 'computation') return { ...initial(cat), domain, view };
  if (view === 'between') return { ...initial(cat), domain, view }; // all eight crossings, none of them chosen
  return state;
}

// Opens a part on the option it shows at that moment, when the caller knows it (the 3D room does), else on the marked one.
export function openPart(state, part, cat, option) {
  const room = setView(state, 'lab', cat), shown = cat.shown[room.domain];
  if (!Object.hasOwn(shown, part)) return state;
  return { ...room, part, option: cat.lab[room.domain][part].includes(option) ? option : shown[part] };
}

export function setDomain(state, domain, cat) {
  if (!cat.domains.includes(domain) || state.view === 'between') return state;
  if (state.view === 'computation') return { ...state, domain };
  if (!hasLab(domain, cat)) return state;
  const room = { ...initial(cat), domain };
  // The same option where the new form has it, else the one that its room shows.
  return state.part ? openPart(room, state.part, cat, state.option) : room;
}

export function choose(state, option, cat) {
  const options = state.view === 'between' ? cat.between : state.part && cat.lab[state.domain][state.part];
  return options && options.includes(option) ? { ...state, option, tool: null } : state;
}

// Opens the card of a tool over the part or crossing in view. Where that one does not name the
// tool, it opens over the first that does.
export function openTool(state, tool, cat) {
  if (!Object.hasOwn(cat.tools, tool)) return state;
  const { parts, crossings } = cat.tools[tool];
  const here = state.view === 'between' ? crossings.includes(state.option) : parts.includes(state.part);
  if (here) return { ...state, tool };
  return { ...(parts.length ? openPart(state, parts[0], cat) : choose(setView(state, 'between', cat), crossings[0], cat)), tool };
}

/** Between labs: back from one crossing to all eight. */
export const unchoose = (state) => ({ ...state, option: null, tool: null });

// Closing a card shows what lies under it; closing that, the whole room.
export function close(state, cat) {
  if (state.tool) return { ...state, tool: null };
  return setView(state, 'lab', cat);
}

export function toHash({ domain, view, part, option, tool }, cat) {
  if (tool) return `#tool-${tool}`;
  if (view === 'between') return option ? `#between-${option}` : '#between';
  if (view === 'computation') return `#${domain}-computation`;
  if (part) return option ? `#${domain}-${part}-${option}` : `#${domain}-${part}`;
  return domain === initial(cat).domain ? '' : `#${domain}`;
}

/** The address of this state in another view of the page, whose data (`other`) may lack some of it: the same choice, or what
 * lies around it. The two may open on different sample forms, so the whole room is named too. */
export function across(state, cat, other) {
  const { domain, view, part, option, tool } = state;
  if (tool && !Object.hasOwn(other.tools, tool)) return across(close(state, cat), cat, other);
  if (tool || view === 'computation') return toHash(state, cat);
  if (view === 'between') return toHash(other.between.includes(option) ? state : unchoose(state), cat);
  if (!part) return `#${domain}`;
  return toHash(other.lab[domain]?.[part].includes(option) ? state : { ...state, option: null }, cat);
}

// Every address that opens something without naming an option, with what it opens.
function openings(cat, domain) {
  const start = initial(cat);
  return new Map([
    ...Object.entries(cat.lab).flatMap(([d, parts]) => {
      const room = { ...start, domain: d };
      return [[d, room], ...Object.keys(parts).map((p) => [`${d}-${p}`, openPart(room, p, cat)])];
    }),
    ...cat.domains.map((d) => [`${d}-computation`, setView({ ...start, domain: d }, 'computation', cat)]),
    ['between', setView({ ...start, domain: cat.domains.includes(domain) ? domain : start.domain }, 'between', cat)],
  ]);
}

// Between labs the address does not name the domain, and the address of a tool not what lies under its
// card (`from`, an address too), so the caller may hand in the ones to go back to.
// Ids are plain letters and hyphens, so nothing is percent-decoded and no address can throw.
export function fromHash(hash, cat, domain, from = '') {
  if (!hash.startsWith('#')) return initial(cat);
  const body = hash.slice(1), known = openings(cat, domain);
  if (body.startsWith('tool-')) return openTool(from.startsWith('#tool-') ? initial(cat) : fromHash(from, cat, domain), body.slice(5), cat);
  if (known.has(body)) return known.get(body);
  // The longest known beginning wins: ids may hold hyphens themselves.
  const [head] = [...known.keys()].filter((h) => body.startsWith(`${h}-`)).sort((a, b) => b.length - a.length);
  if (!head) return initial(cat);
  const option = body.slice(head.length + 1), chosen = choose(known.get(head), option, cat);
  return chosen.option === option ? chosen : initial(cat);
}
