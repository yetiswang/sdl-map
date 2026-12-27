// Rules for the data behind the Stacks page (src/data/sdl_stacks.json, src/i18n/stacks.json).
// Run: npm test   (node --test scripts/qa/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { REVIEWED_USES, REVIEWED_TOOL_USES, REVIEWED_MAKERS, REVIEWED_MAKER_OF, REVIEWED_PAGES, REVIEWED_COMPUTATION_LOOPS, LOOP_SOURCES } from './stacks-equipment-reviewed.mjs';
import { withSecondDomain } from './stacks-second-domain.mjs';
import { SPLIT, splitLayer, otherForms, namedByLab } from '../../src/scripts/stacks/computation.js';
import { toolsOf, namedIn, emptyUse, equipmentOf, inReadingOrder, saysMore, abstractOnly, namedInPapers, loopPapers, byLetter, KITS } from '../../src/scripts/stacks/tools.js';
import { rows, toCSV, COLUMNS } from '../../src/utils/stacks-csv.js';
import { find } from '../../src/scripts/stacks/search.js';
import { USUAL, usualNames } from '../../src/scripts/stacks/usual-names.js';
import { HAS_TO_FIND, NOT_TO_FIND, ABSTRACT_ONLY } from './stacks-usual-reviewed.mjs';

const read = (p) => JSON.parse(readFileSync(new URL(`../../src/${p}`, import.meta.url), 'utf8'));
const stacks = read('data/sdl_stacks.json');
const i18n = read('i18n/stacks.json');
const ui = read('i18n/ui.json');
const ids = new Set(read('data/sdl_data.json').map((e) => e.id));
const entryUrl = (id) => `https://example.org/${id}`;

const LOCALES = ['en', 'zh', 'zh-Hant', 'ja', 'ko'];
const DOMAINS = ['films', 'solution', 'formulations', 'solids', 'devices', 'living', 'drug'];
const PARTS = ['decide', 'make', 'measure', 'analyse', 'run', 'record', 'connect', 'move'];
const LAYERS = ['questions', 'methods', 'engines', 'data', 'workflow', 'learned', 'lab-link'];
// The options for films. The other sample forms bring their own.
const OPTIONS = {
  decide: ['bayesian', 'active-learning', 'language-models'],
  make: ['solution', 'vacuum', 'gas'],
  measure: ['during', 'inline', 'apart'],
  analyse: ['fitting', 'images', 'one-score', 'prediction'],
  run: ['own-software', 'shared-orchestrators', 'industrial-control', 'language-agents'],
  record: ['lab-database', 'shared-platform', 'public-deposit'],
  connect: ['maker-interface', 'industrial-standards', 'own-protocol', 'workarounds'],
  move: ['arm', 'vacuum', 'mobile', 'track', 'none'],
};
const CROSSINGS = ['request', 'sample', 'raw-data', 'result', 'coordination', 'identity-and-words', 'access', 'shared-models'];
const STEPS = { decide: 'decide', make: 'make', measure: 'measure', analyse: 'measure', run: null, record: null, connect: null, move: null };
const PRIVATE = /\/Users\/|\[\[|obsidian|vault/i;
const BANNED = /state of the art|\u2014|this lab has/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const KINDS = ['paper', 'preprint', 'abstract', 'maker', 'news', 'repository', 'standard', 'official'];
const TOOL_KINDS = ['standard', 'format', 'software', 'platform', 'equipment'];
// What the link to a product leads to.
const PAGE_KINDS = ['product', 'manual', 'brochure'];
const PLACES = ['inside', 'apart', 'unstated'];
// Makers whose own page we could not confirm: the name stands without a link.
const NO_LINK = ['MHT Products', 'Toyama'];
// Makers whose page answers without https only.
const HTTP_ONLY = ['PASCAL', 'Daken Technology'];
// Tools and equipment that a paper with a closed loop used, while they themselves were no part of that loop:
// their result did not steer it, or came after it.
const BESIDE_LOOP = [
  'battinfo vogler2024', 'autohotkey harris2023', 'hdf5 harris2023', 'jsm-it700hr nishio2025', 'pherastar-fsx smith2026',
  'blackfly-s macleod2020', 'mic-209 macleod2020', 'ihr320 nishio2025', 'uv-2600i nishio2025', 'fp-01 nishio2025', 'pi-max-4 harris2023', 'mso64 harris2023',
  'pilz-safety dahms2025', 'mzml striethkalthoff2024',
];
// An equipment card says what a paper reports: never what a lab has, what something costs or who owns a maker.
const NOT_FOR_EQUIPMENT = /\b(the|this|that|their|its) lab\b|\bowns?\b|\bprice|[€$]|Spectris|KKR|\b(best|leading|popular)\b/i;
// Where a use is in none of the seven sample forms, its card names one of these.
const OTHER_FORMS = ['imaging', 'microscopy', 'X-ray scattering', 'catalysts, computed', 'metal parts', 'carbon nanotubes', 'several sample forms'];
// Literature searches that found no use: tool, scope, years, and "closed loop" where
// the search found a use, but none in a closed loop.
// The page says "we found no use" only for a search in this list. Add a line only after doing that search.
const SEARCHED = [
  'sila-2 films 2024-2026', 'pidinst sdl 2024-2026', 'aarc sdl 2024-2026',
  'optimade sdl 2024-2026', 'allotrope sdl 2024-2026 closed loop', 'autoprotocol sdl 2024-2026',
];
// The closed loop tag of each use, by our check of the source: a line is one use, ending in "loop" or "no-loop".
const useLine = (x, u) => x.kind === 'equipment' ? `${x.id} ${u.source} ${u.place} ` : `${x.id} ${u.source} | ${u.domain} | `;
const computationLine = (domain, layer, i, u) => `${domain} ${layer} | ${i.name} | ${u.source} | ${u.form}`;
const loopTag = (u) => u.loop ? 'loop' : 'no-loop';
const reviewedTag = (x, u) => [...REVIEWED_USES, ...REVIEWED_TOOL_USES].find((line) => line.startsWith(useLine(x, u)))?.slice(useLine(x, u).length);
// The sample form of each paper that stands under no option, as the paper itself gives it. A paper on several names them all.
const FORMS = {
  sawatzki2018: ['living'], yoshikawa2026: ['formulations'], du2026: ['imaging'], chandrasekhar2026: ['catalysts, computed'], takahara2026: ['films'],
  lim2026: ['microscopy'], gauthier2025: ['solution'], rauschen2024: ['solution'], striethkalthoff2024: ['solution'], cornell2026: ['metal parts'], intersectreport: ['several sample forms'],
  tamura2026: ['several sample forms', 'formulations', 'solution'], vescovi2023: ['several sample forms', 'living'], zhang2025: ['devices'], yik2023: ['devices'], langner2019: ['films'],
  lei2025: ['films'], sloan2026: ['carbon nanotubes'], unlu2025: ['films'], culka2026: ['living'],
  wang2025b: ['living'], sharma2026: ['living'], bennett2026: ['solution'], mcclymont2025: ['living'],
  oppelt2026: ['living'], zhong2025: ['solution'], zhang2023: ['drug'], geminiscience2026: ['films'], bran2024: ['solution'],
  dunlap2023: ['solution'], noack2019: ['films'], maffettone2023: ['films'], ke2025: ['living'], greenberg2023: ['solution'],
  sanin2024: ['devices'], tom2024: ['solution'], jorayev2025: ['solution'], pelkie2025: ['solution'], du2026b: ['devices'],
  fong2021: ['solution'], pithan2023: ['films'], wieczorek2026: ['films'], putz2025: ['solution'], photonsci2026: ['X-ray scattering'],
};
// Papers under an option that also hold a use in another sample form.
const ALSO_FORMS = { cakan2024: ['devices'], ivoryos2025: ['drug'], unilabos2025: ['solution'] };
const searchLine = (id, r) => `${id} ${r.scope} ${r.from}-${r.to}${r.of === 'loop' ? ' closed loop' : ''}`;
const FOUND_NONE = /\bfound no|\bno (published )?use\b|not found/i;
const UI_KEYS = ['stacks', 'navTipStacks', 'stacksIntro', 'stacksDesc'];
const LAB_USED = /\bUsed (in|by|with|for|before|beforehand)\b|\bNot yet reported as used\b/;
// The source stands under each sentence with its kind, so the sentence says what was done and never talks about the source.
const FRAME = /\b(This|An?) (paper|preprint|abstract) reports\b|\bIts makers? reports?\b|\bnamed in\b|\bmakers?[’']s? own\b/i;
const HTTPS = /^https:\/\//;
const filled = (v) => typeof v === 'string' && v.trim() !== '';

const strings = (v) => typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : [];

// One line per broken rule, [] when clean.
function problems(data, t, entryIds, uiTexts = ui) {
  const out = [];
  const need = (item, fields, where) => fields.forEach((f) => { if (!filled(item[f])) out.push(`${where}: no ${f}`); });
  const source = (key, where) => { if (!Object.hasOwn(data.sources, key)) out.push(`${where}: unknown source ${key}`); };
  const tools = (list, where) => list.flatMap((id) => {
    const found = data.tools.filter((x) => x.id === id);
    if (found.length !== 1) out.push(`${where}: unknown tool ${id}`);
    return found;
  });
  // The short texts of the panel. Each may be missing: the panel then shows the full one.
  const short = (text, most, sentence, where) => {
    if (text === undefined) return;
    if (!filled(text) || text.split(/\s+/).length > most || /[.]$/.test(text) !== sentence || /^(This|A|The) (paper|preprint)\b/.test(text)) out.push(`${where}: the short text is not ${sentence ? 'a sentence' : 'a few words'} of at most ${most} words: ${text}`);
  };
  const example = (e, where) => {
    source(e.source, where);
    short(e.short, 20, true, where);
    if (!filled(e.text) || !filled(e.form)) out.push(`${where}: example without text or sample form`);
    if (e.loop !== undefined && typeof e.loop !== 'boolean') out.push(`${where}: closed loop is true, false or absent`);
  };
  // A form is named beside its domain only where it says more than the domain does.
  const narrower = (e, domain, where) => { if (e.form !== domain && t.en.domains[domain]?.toLowerCase().split(/\W+/).includes(e.form)) out.push(`${where}: form ${e.form} repeats the domain`); };
  // A second source beside the first: what it is to the first, or what it is about. Only computation shows it.
  const second = (x, where) => x.also?.forEach((a) => {
    source(a.source, `${where} also`);
    if (a.source === x.source || (a.as ? !['criticism', 'correction'].includes(a.as) : !filled(a.name))) out.push(`${where}: a second source without a word that tells it apart`);
  });
  const option = (o, where, part) => {
    need(o, ['text'], where);
    short(o.short, 5, false, where);
    if (!o.examples.length) out.push(`${where}: no example`);
    if (o.examples.length > 3) out.push(`${where}: more than three examples`);
    if (!DATE.test(o.checked ?? '')) out.push(`${where}: no check date`);
    o.examples.forEach((e) => example(e, where));
    // The page says "named in these papers", so one of the papers must be a source of the tool.
    tools(o.tools, where).forEach((x) => {
      if (!x.parts.includes(part)) out.push(`${where}: ${x.id} is not listed under ${part}`);
      if (!x.uses.some((u) => o.examples.some((e) => e.source === u.source))) out.push(`${where}: no paper here names ${x.id}`);
    });
  };
  // The sample forms that the options give to a paper: its own form, or the domain where the form is narrower.
  const formsOf = (key, from = data) => [...new Set(Object.entries(from.lab).flatMap(([domain, parts]) => parts.flatMap((p) => p.options.flatMap((o) => o.examples))
    .filter((e) => e.source === key).map((e) => [...DOMAINS, ...OTHER_FORMS].includes(e.form) ? e.form : domain)))];
  const named = (n, where) => {
    need(n, ['name', 'text'], `${where} ${n.name}`);
    source(n.source, `${where} ${n.name}`);
  };

  // Equipment: one part, one kind of work, its maker, and for each use whether it ran in the automated workflow.
  const makers = new Map();
  const equipment = (x, where) => {
    if (x.parts.length !== 1 || !KITS[x.parts[0]]?.includes(x.kit)) out.push(`${where}: ${x.kit} is no kind of equipment of ${x.parts}`);
    if (!x.uses.length) out.push(`${where}: no paper names it`);
    if (x.official !== undefined) out.push(`${where}: equipment has a maker, not an official page`);
    const m = x.maker;
    if (x.page !== undefined && (!PAGE_KINDS.includes(x.page?.kind) || !HTTPS.test(x.page?.url) || !filled(m?.name) || !filled(m?.url))) out.push(`${where}: a product page is an https link beside a maker with a link`);
    if (m !== 'authors' && m !== 'custom') {
      if (!filled(m?.name)) out.push(`${where}: no maker`);
      else {
        if (m.url === null ? !NO_LINK.includes(m.name) : !HTTPS.test(m.url) && !(HTTP_ONLY.includes(m.name) && /^http:/.test(m.url))) out.push(`${where}: no link to ${m.name}`);
        for (const [a, b] of [[`name ${m.name}`, m.url], [`link ${m.url}`, m.name]]) {
          if (m.url && makers.has(a) && makers.get(a) !== b) out.push(`${where}: one maker, one link: ${m.name}`);
          makers.set(a, b);
        }
      }
    }
    for (const u of x.uses) {
      if (!PLACES.includes(u.place)) out.push(`${where}: in the automated workflow or not is not said`);
    }
    for (const text of [x.name, x.what, m?.name ?? '', ...x.uses.map((u) => u.text)]) if (NOT_FOR_EQUIPMENT.test(text)) out.push(`${where}: wording that does not belong on equipment: ${text}`);
  };

  // A paper is matched to the map once, at its source; the page links it wherever the paper stands.
  if (/"entry":/.test(JSON.stringify(data))) out.push('a map entry stands outside the sources');
  for (const [key, s] of Object.entries(data.sources)) {
    if (s.read !== undefined && s.read !== 'abstract') out.push(`source ${key}: read is "abstract" or absent`);
    if (s.entries !== undefined && (!Array.isArray(s.entries) || !s.entries.length || new Set(s.entries).size !== s.entries.length)) out.push(`source ${key}: entries is no list of different ids`);
    for (const id of [s.entries ?? []].flat()) if (!entryIds.has(id)) out.push(`source ${key}: unknown entry ${id}`);
    if (!DATE.test(s.checked ?? '')) out.push(`source ${key}: no check date`);
    if (!HTTPS.test(s.url)) out.push(`source ${key}: no address`);
    if (!s.label || !Number.isInteger(s.year) || !KINDS.includes(s.kind)) out.push(`source ${key}: label, year or kind missing`);
  }
  for (const [domain, parts] of Object.entries(data.lab)) {
    if (!DOMAINS.includes(domain)) out.push(`lab: unknown domain ${domain}`);
    if (parts.map((p) => p.id).join() !== PARTS.join()) out.push(`${domain}: not the eight parts in loop order`);
    for (const p of parts) {
      const where = `${domain}-${p.id}`;
      need(p, ['text'], where);
      if (p.question !== undefined && (!/\?$/.test(p.question) || p.question.split(/\s+/).length > 8)) out.push(`${where}: no question of at most 8 words: ${p.question}`);
      if (p.step !== STEPS[p.id]) out.push(`${where}: wrong loop step`);
      if (!p.options.length) out.push(`${where}: no option`);
      // The option that the whole room shows, and on which the part opens. Without a mark that is the first.
      if (p.options.filter((o) => o.shown).length > 1) out.push(`${where}: more than one option is shown`);
      for (const o of p.options) if ('shown' in o && o.shown !== true) out.push(`${where}-${o.id}: shown is only ever true`);
      p.options.forEach((o) => { option(o, `${where}-${o.id}`, p.id); o.examples.forEach((e) => narrower(e, domain, `${where}-${o.id}`)); });
    }
  }
  if (data.computation.map((d) => d.id).join() !== DOMAINS.join()) out.push('computation: not the seven domains in order');
  for (const d of data.computation) {
    const where = `${d.id}-computation`;
    if (!DATE.test(d.checked ?? '')) out.push(`${where}: no check date`);
    // `unchecked`: papers may exist, but none has been checked, so the page does not say that none was found.
    if (d.unchecked !== undefined && (d.unchecked !== true || d.used.length)) out.push(`${where}: unchecked is true, and only without papers`);
    for (const e of d.used) {
      example(e, where);
      narrower(e, d.id, where);
      second(e, where);
      if (!['electrons', 'phases', 'motion', 'metabolism', 'kinetics', 'binding', 'delivery'].includes(e.method)) out.push(`${where}: unknown method ${e.method}`);
      // `unstated`: the paper does not say when. It has to be said, never left out.
      if (!['before', 'during', 'shared', 'unstated'].includes(e.when)) out.push(`${where}: calculated neither before nor during, nor shared as data`);
      if (!Array.isArray(e.software) || !e.software.every(filled)) out.push(`${where}: software is not a list of names`);
    }
    if (d.layers.map((l) => l.id).join() !== LAYERS.join()) out.push(`${where}: not the seven layers in order`);
    for (const l of d.layers) for (const i of l.items) {
      named(i, `${where} ${l.id}`);
      second(i, `${where} ${l.id} ${i.name}`);
      if (i.learned !== undefined && i.learned !== true) out.push(`${where} ${l.id} ${i.name}: learned is true or absent`);
      // Labs that reported it: what the item did there, in a sentence of its own.
      if (i.lab !== undefined) {
        const at = `${where} ${l.id} ${i.name}`;
        if (!SPLIT.includes(l.id)) out.push(`${at}: no lab papers on this layer`);
        if (!Array.isArray(i.lab) || !i.lab.length) out.push(`${at}: lab is a list of papers, or absent`);
        else i.lab.forEach((u, n) => {
          source(u.source, `${at} lab`);
          if (data.sources[u.source]?.kind === 'maker') out.push(`${at}: a maker's statement is not a use`);
          if (!DOMAINS.includes(u.form)) out.push(`${at}: lab paper of an unknown sample form ${u.form}`);
          if (typeof u.loop !== 'boolean') out.push(`${at}: closed loop or not is not said`);
          if (!/^\p{Lu}.*\.$/u.test(u.text ?? '') || u.text.split(/\s+/).length > 25) out.push(`${at}: the use is no sentence of at most 25 words`);
          if (i.lab.findIndex((x) => x.source === u.source && x.form === u.form) !== n) out.push(`${at}: ${u.source} is listed twice`);
          if (u.loop === true && !REVIEWED_COMPUTATION_LOOPS.includes(computationLine(d.id, l.id, i, u))) out.push(`${at}: closed loop for ${u.source} was not reviewed`);
        });
      }
      // The sentence on this layer promises it for every item.
      if (l.id === 'lab-link' && !LAB_USED.test(i.text)) out.push(`${where} ${l.id} ${i.name}: does not say whether a lab used it`);
      if (l.id === 'learned' && !i.learned) out.push(`${where} ${l.id} ${i.name}: not marked as learned`);
    }
  }
  for (const c of data.crossings) {
    need(c, ['text'], c.id);
    c.today.forEach((n) => { named(n, c.id); if (!filled(n.short)) out.push(`${c.id} ${n.name}: no short line`); short(n.short, 8, false, `${c.id} ${n.name}`); });
    c.runs.forEach((e) => example(e, c.id));
    tools(namedIn(c), c.id).forEach((x) => { if (!x.parts.includes('between')) out.push(`${c.id}: ${x.id} is not listed between labs`); });
  }
  for (const x of data.tools) {
    const where = `tool ${x.id}`;
    need(x, ['name', 'what'], where);
    if (!/^[a-z0-9-]+$/.test(x.id) || data.tools.filter((y) => y.id === x.id).length > 1) out.push(`${where}: repeated or unfit id`);
    if (!TOOL_KINDS.includes(x.kind)) out.push(`${where}: unknown kind ${x.kind}`);
    if (!x.parts.length || !x.parts.every((p) => [...PARTS, 'between'].includes(p))) out.push(`${where}: no part, or an unknown one`);
    if (x.parts.includes('between') && !data.crossings.some((c) => namedIn(c).includes(x.id))) out.push(`${where}: no crossing names it`);
    if (x.kind === 'equipment' ? !Array.isArray(x.usual) : x.usual !== undefined && !x.usual.length) out.push(`${where}: "usual" does not say what people call it (usual-names.js)`);
    for (const kind of x.usual ?? []) if (!USUAL[kind]) out.push(`${where}: no usual names for ${kind}`);
    if (x.kind === 'equipment') equipment(x, where);
    else {
      if (!HTTPS.test(x.official)) out.push(`${where}: no official link`);
      for (const f of ['maker', 'kit', 'page']) if (x[f] !== undefined) out.push(`${where}: ${f} is for equipment only`);
    }
    if (!DATE.test(x.checked ?? '')) out.push(`${where}: no check date`);
    if (x.general !== undefined && (x.kind === 'equipment' || !HTTPS.test(x.general.url) || !filled(x.general.quote))) out.push(`${where}: general purpose without the page and the words it rests on`);
    if (x.computation !== undefined && !DOMAINS.includes(x.computation)) out.push(`${where}: computation of an unknown domain ${x.computation}`);
    // "We found no use" stands on the page only through a recorded search, never as free text.
    for (const text of [x.what, ...x.uses.map((u) => u.text)]) if (FOUND_NONE.test(text)) out.push(`${where}: says that no use was found without a search record`);
    if (!x.uses.length && !x.claim && !x.searched?.some((r) => r.scope === 'sdl')) out.push(`${where}: neither a use, nor a recorded search, nor words of its maker`);
    if (x.claim) {
      source(x.claim.source, where);
      if (data.sources[x.claim.source]?.kind !== 'maker') out.push(`${where}: what the maker says is not from its own page`);
      if (!/^The maker says /.test(x.claim.text ?? '')) out.push(`${where}: does not say that the maker says it`);
    }
    for (const r of x.searched ?? []) {
      if (!SEARCHED.includes(searchLine(x.id, r))) out.push(`${where}: SEARCHED holds no search of ${r.scope}, ${r.from} to ${r.to}`);
      if (r.of !== undefined && r.of !== 'loop') out.push(`${where}: search of an unknown kind ${r.of}`);
      if (!['sdl', ...DOMAINS].includes(r.scope) || !DATE.test(r.date ?? '')) out.push(`${where}: search without scope or date`);
      if (x.uses.some((u) => r.scope === 'sdl' ? u.loop : u.domain === r.scope)) out.push(`${where}: a use contradicts the search of ${r.scope}`);
    }
    for (const u of x.uses) {
      need(u, ['text'], where);
      source(u.source, where);
      if (![...DOMAINS, ...OTHER_FORMS].includes(u.domain)) out.push(`${where}: unknown sample form ${u.domain}`);
      if (typeof u.loop !== 'boolean') out.push(`${where}: closed loop or not is not said`);
      if (u.by !== undefined && u.by !== 'makers') out.push(`${where}: written by the makers or not`);
      if (x.kind !== 'equipment' && u.place !== undefined) out.push(`${where}: place is for equipment only`);
      const tag = reviewedTag(x, u);
      if (tag && tag !== loopTag(u)) out.push(`${where}: closed loop is ${u.loop} for ${u.source}, not what the check of that paper says`);
      if (u.loop && BESIDE_LOOP.includes(`${x.id} ${u.source}`)) out.push(`${where}: was beside the loop of ${u.source}, not part of it`);
      const inOptions = formsOf(u.source), forms = [...(inOptions.length ? inOptions : FORMS[u.source] ?? formsOf(u.source, stacks)), ...(ALSO_FORMS[u.source] ?? [])];
      if (!forms.includes(u.domain)) out.push(`${where}: ${u.source} is ${forms.join(' and ') || 'nothing'} in the ${inOptions.length ? 'options' : 'reviewed list'}, not ${u.domain}`);
      if (data.sources[u.source]?.kind === 'maker') out.push(`${where}: a maker's statement is not a use`);
    }
  }
  const shown = data.tools.filter((x) => x.kind === 'equipment');
  const compare = (what, found, reviewed) => {
    for (const [list, place] of [[found, 'data'], [reviewed, 'reviewed list']])
      for (const line of new Set(list.filter((x, i) => list.indexOf(x) !== i))) out.push(`${what} is repeated in the ${place}: ${line}`);
    for (const line of reviewed) if (!found.includes(line)) out.push(`reviewed ${what} is not in the data: ${line}`);
    for (const line of found) if (!reviewed.includes(line)) out.push(`${what} was not reviewed: ${line}`);
  };
  // One paper may hold two uses of the same equipment, in two sample forms; the list names it once.
  const once = (x) => x.uses.filter((u, i) => !x.uses.slice(0, i).some((y) => y.domain !== u.domain && useLine(x, y) + loopTag(y) === useLine(x, u) + loopTag(u)));
  compare('use', shown.flatMap((x) => once(x).map((u) => useLine(x, u) + loopTag(u))), REVIEWED_USES);
  // A mark needs a source that was read for this question.
  JSON.stringify({ ...data, sources: null }, (key, value) => { if (value?.loop === true && !LOOP_SOURCES.includes(value.source)) out.push(`closed loop from a source that was not read for it: ${value.source}`); return value; });
  compare('tool use', data.tools.filter((x) => x.kind !== 'equipment').flatMap((x) => x.uses.map((u) => useLine(x, u) + loopTag(u))), REVIEWED_TOOL_USES);
  compare('product page', data.tools.filter((x) => x.page !== undefined).map((x) => `${x.id} | ${x.page?.kind} | ${x.page?.url}`), REVIEWED_PAGES);
  compare('maker of', shown.map((x) => `${x.id} | ${x.maker?.name ?? x.maker}`), REVIEWED_MAKER_OF);
  compare('maker', [...new Set(shown.filter((x) => x.maker?.name).map((x) => `${x.maker.name} | ${x.maker.url ?? 'no link'}`))], REVIEWED_MAKERS);
  for (const text of [...strings({ ...data, sources: null }), ...strings(t.en)]) if (FRAME.test(text)) out.push(`frame in a sentence: ${text}`);
  source(data.networkSource, 'networkSource');
  data.announced.forEach((n) => named(n, 'announced'));
  const navTexts = LOCALES.flatMap((l) => UI_KEYS.map((k) => uiTexts[l]?.[k]));
  const used = new Set([data.networkSource]);
  JSON.stringify({ ...data, sources: null }, (key, value) => { if (key === 'source') used.add(value); return value; });
  for (const key of Object.keys(data.sources)) if (!used.has(key)) out.push(`source ${key}: used nowhere`);
  for (const text of strings([data, t, navTexts])) {
    if (PRIVATE.test(text)) out.push(`private text: ${text}`);
    if (BANNED.test(text)) out.push(`banned wording: ${text}`);
  }

  const wanted = {
    domains: DOMAINS,
    layers: LAYERS,
    layerTexts: LAYERS,
    parts: PARTS,
    options: Object.entries(data.lab).flatMap(([domain, parts]) => parts.flatMap((p) => p.options.map((o) => `${domain}-${p.id}-${o.id}`))),
    crossings: data.crossings.map((c) => c.id),
    kits: Object.values(KITS).flat(),
    noUseIn: DOMAINS,
    notListedIn: DOMAINS,
    ui: Object.keys(t.en?.ui ?? {}),
  };
  for (const locale of LOCALES) {
    // Questions and short texts are written in English in the data; the other languages stand here.
    const short = locale === 'en' ? {} : {
      questions: Object.entries(data.lab).flatMap(([domain, parts]) => parts.filter((p) => p.question).map((p) => `${domain}-${p.id}`)),
      shorts: Object.entries(data.lab).flatMap(([domain, parts]) => parts.flatMap((p) => p.options.filter((o) => o.short).map((o) => `${domain}-${p.id}-${o.id}`))),
    };
    for (const [group, keys] of Object.entries({ ...wanted, ...short })) {
      for (const key of keys) if (!t[locale]?.[group]?.[key]) out.push(`${locale}: missing ${group}.${key}`);
      for (const key of Object.keys(t[locale]?.[group] ?? {})) if (!keys.includes(key)) out.push(`${locale}: unused ${group}.${key}`);
    }
  }
  return out;
}

test('the published file is clean', () => assert.deepEqual(problems(stacks, i18n, ids), []));

// The panel reads every sample form in the same layers, so none may miss a text that another has.
test('every sample form is complete', () => {
  const out = [], words = (text) => text.split(/\s+/).length;
  assert.deepEqual(Object.keys(stacks.lab), DOMAINS);
  for (const [domain, parts] of Object.entries(stacks.lab)) {
    assert.deepEqual(parts.map((p) => p.id), PARTS, domain);
    for (const p of parts) {
      const at = `${domain}-${p.id}`;
      if (!filled(p.question)) out.push(`${at}: no question`);
      if (p.options.filter((o) => o.shown).length !== 1) out.push(`${at}: not exactly one option is shown`);
      for (const o of p.options) {
        const here = `${at}-${o.id}`;
        if (!filled(o.short) || words(o.short) > 5) out.push(`${here}: no explainer of at most 5 words`);
        for (const e of o.examples) if (!filled(e.short) || words(e.short) > 20) out.push(`${here}: ${e.source} has no sentence of at most 20 words`);
        for (const locale of LOCALES.slice(1)) if (!filled(i18n[locale].shorts?.[here])) out.push(`${here}: no explainer in ${locale}`);
      }
      for (const locale of LOCALES.slice(1)) if (!filled(i18n[locale].questions?.[at])) out.push(`${at}: no question in ${locale}`);
    }
  }
  assert.deepEqual(out, []);
});

test('options for films and crossings carry the agreed ids', () => {
  for (const p of stacks.lab.films) assert.deepEqual(p.options.map((o) => o.id), OPTIONS[p.id], p.id);
  assert.deepEqual(stacks.crossings.map((c) => c.id), CROSSINGS);
});

test('calculated and measured data in one system is a relation of its own', () => {
  const shared = stacks.computation.flatMap((d) => d.used).filter((e) => e.when === 'shared');
  assert.ok(shared.length > 0);
  for (const e of shared) assert.match(e.text, /not describe a closed loop/);
});

// The sentences on the layers stand above the items of every domain, so they must hold for all.
const LAB_LINK = {
  en: 'Every item says whether a lab used it.', zh: '每个条目都说明是否有实验室使用过。', 'zh-Hant': '每個條目都說明是否有實驗室使用過。',
  ja: '実験室で使われたかどうかを、項目ごとに記しています。', ko: '실험실에서 쓰였는지를 항목마다 밝힙니다.',
};
test('the sentences on the layers hold for every domain', () => {
  const measured = { en: 'measured', zh: '测量', 'zh-Hant': '量測', ja: '測定', ko: '측정' };
  for (const locale of LOCALES) {
    const { layers, layerTexts, ui } = i18n[locale];
    assert.match(layerTexts.data, new RegExp(measured[locale]), `${locale}: data can be measured`);
    assert.doesNotMatch(layers.learned, /potential|势|勢|ポテンシャル|퍼텐셜/i, `${locale}: learned models are more than potentials`);
    assert.equal(layerTexts['lab-link'].match(/[^.。]+[.。]/g).at(-1).trim(), LAB_LINK[locale], `${locale}: the layer does not say what each item tells`);
    assert.ok(ui.fieldNote.toLowerCase().includes(layers['lab-link'].toLowerCase()), `${locale}: the note leaves out the link to the lab`);
  }
});

// Living systems use models of metabolism and growth, so physics alone and "two ways" are too narrow.
test('what computation is holds for every domain', () => {
  const cell = { en: /cell/, zh: /细胞/, 'zh-Hant': /細胞/, ja: /細胞/, ko: /세포/ };
  const device = { en: /device/, zh: /器件/, 'zh-Hant': /元件/, ja: /デバイス/, ko: /소자/ };
  const tooNarrow = { en: /The physics used|two ways/, zh: /物理方法|两种方式/, 'zh-Hant': /物理方法|兩種方式/, ja: /物理の手法|二つの形/, ko: /물리 방법|두 가지 방식/ };
  for (const locale of LOCALES) {
    const { layerTexts, ui: texts } = i18n[locale];
    assert.match(texts.computationMeans, cell[locale], `${locale}: computation is more than physics`);
    assert.match(texts.computationMeans, device[locale], `${locale}: computation covers devices too`);
    assert.match(layerTexts.questions, cell[locale], `${locale}: questions are about more than materials`);
    assert.doesNotMatch(layerTexts.methods + texts.computationWays, tooNarrow[locale], locale);
  }
});

test('a layer is split into what labs reported and the rest, and nothing is lost', () => {
  for (const d of stacks.computation) for (const l of d.layers) {
    const at = `${d.id} ${l.id}`, split = splitLayer(l, d.id);
    if (['questions', 'lab-link'].includes(l.id)) { assert.equal(split, null, at); continue; }
    assert.deepEqual(split.reported.map((i) => i.name), l.items.filter((i) => i.lab?.some((u) => u.form === d.id)).map((i) => i.name), at);
    assert.deepEqual([...split.reported, ...split.field].map((i) => i.name).toSorted(), l.items.map((i) => i.name).toSorted(), at);
    for (const i of l.items) assert.equal((i.lab ?? []).filter((u) => u.form === d.id).length + otherForms(i, d.id).flatMap((x) => x.uses).length, i.lab?.length ?? 0, `${at} ${i.name}`);
  }
});

test('a lab paper for another sample form leaves the item in the second group', () => {
  const l = { id: 'engines', items: [{ name: 'a', lab: [{ form: 'solids', source: 's' }, { form: 'solids', source: 't' }] }, { name: 'b', lab: [{ form: 'films', source: 's' }] }, { name: 'c' }] };
  assert.deepEqual(splitLayer(l, 'films'), { reported: [l.items[1]], field: [l.items[0], l.items[2]] });
  assert.deepEqual(otherForms(l.items[0], 'films'), [{ form: 'solids', uses: l.items[0].lab }]);
  assert.deepEqual(otherForms(l.items[2], 'films'), []);
});

test('a source is named once: with the lab paper, or under "Named in"', () => {
  assert.equal(namedByLab({ source: 's', lab: [{ source: 's' }] }), true);
  assert.equal(namedByLab({ source: 's', lab: [{ source: 't' }] }), false);
  assert.equal(namedByLab({ source: 's' }), false);
});

test('the reviewed closed loops in computation are all in the data', () => {
  const loops = stacks.computation.flatMap((d) => d.layers.flatMap((l) => l.items.flatMap((i) => (i.lab ?? []).filter((u) => u.loop).map((u) => computationLine(d.id, l.id, i, u)))));
  assert.deepEqual(loops.toSorted(), REVIEWED_COMPUTATION_LOOPS.toSorted());
});

test('the note above the layers says what the two groups are', () => {
  const says = { en: /not always with a closed loop.*left out.*only to explain results afterwards.*Labs may use these tools too/, zh: /并非.*闭环.*仅在事后.*未列入.*不表示没有实验室/, 'zh-Hant': /並非.*閉環.*僅在事後.*未列入.*不表示沒有實驗室/, ja: /閉ループとは限りません.*後から説明するためだけ.*含めていません.*使っていないという意味ではありません/, ko: /폐루프는 아닙니다.*설명하는 데에만.*제외했습니다.*쓰지 않는다는 뜻은 아닙니다/ };
  for (const locale of LOCALES) {
    const t = i18n[locale].ui;
    assert.match(`${t.availableNote} ${t.fieldNote}`, says[locale], locale);
    assert.ok(t.availableNote.includes(t.reportedLab), `${locale}: ${t.reportedLab}`);
    assert.ok(t.fieldNote.includes(t.usedField), `${locale}: ${t.usedField}`);
  }
});

test('the key paper is the first closed loop, otherwise the newest, and the others follow by year', () => {
  const ids = (list) => inReadingOrder(list.map(([id, year, loop]) => ({ id, year, loop }))).map((p) => p.id).join('');
  assert.equal(ids([['a', 2020, false], ['b', 2021, true], ['c', 2025, true], ['d', 2026, false]]), 'bdca');
  assert.equal(ids([['a', 2020, false], ['b', 2026, false], ['c', 2023, false]]), 'bca');
  assert.equal(ids([]), '');
});

test('the tools of an option are those of the part that its papers name, by where they were used', () => {
  const measure = stacks.lab.films.find((p) => p.id === 'measure'), { named, inside, apart } = namedInPapers(stacks, 'measure', measure.options.find((o) => o.id === 'apart'));
  assert.deepEqual(named, []);
  assert.ok(inside.includes('uv-2600i') && apart.includes('keithley-2400') && !inside.includes('keithley-2400'));
  const connect = stacks.lab.films.find((p) => p.id === 'connect');
  assert.ok(namedInPapers(stacks, 'connect', connect.options.find((o) => o.id === 'industrial-standards')).named.includes('opc-ua'));
  assert.ok(loopPapers(stacks).has('nishio2025') && !loopPapers(stacks).has('cakan2024'));
});

// "Theory" is the word of the researched texts only. The page itself says computation; a learned model may be said to be no physical theory.
test('no interface text calls the computation view theory', () => {
  const old = /theor|理论|理論|이론/i;
  for (const locale of LOCALES) {
    const { layerTexts: { learned, ...layerTexts }, ...rest } = i18n[locale];
    assert.deepEqual(Object.values({ ...rest, layerTexts }).flatMap(Object.entries).filter((x) => old.test(x.join(' '))), [], locale);
    assert.doesNotMatch(locale === 'en' ? learned : ui[locale].stacksIntro, old, locale);
    assert.ok(i18n[locale].ui.computationMeans.includes(i18n[locale].ui.viewLab), `${locale}: does not say where the software that runs the lab is`);
    assert.ok(i18n[locale].ui.stackTitle, locale);
  }
});

// The names of the views (owner, 24 Dec 2026), and no text that still points to a view by an earlier name.
test('the views are called lab, computation and connected labs', () => {
  const names = { en: ['Lab', 'Computation', 'Connected labs'], zh: ['实验室', '计算', '互联实验室'], 'zh-Hant': ['實驗室', '計算', '互聯實驗室'], ja: ['研究室', '計算', 'つながる研究室'], ko: ['연구실', '계산', '연결된 연구실'] };
  const old = /one lab\b|with computation|between labs is|view between labs|单个实验室|“实验室之间”|结合计算|單一實驗室|「實驗室之間」|結合計算|一つの研究室|「研究室の間」|計算を加えて|단일 연구실|‘연구실 간’|계산과 함께/i;
  for (const locale of LOCALES) {
    const { ui: t } = i18n[locale];
    assert.deepEqual([t.viewLab, t.viewComputation, t.viewNetwork], names[locale], locale);
    assert.deepEqual(Object.entries(t).filter(([, text]) => old.test(text)), [], locale);
  }
});

// In the researched sentences the word is left for theories, never for a calculation.
test('researched sentences say calculation where they mean one', () => {
  const texts = stacks.computation.flatMap((d) => [...d.used, ...d.layers.flatMap((l) => l.items)]).map((x) => x.text);
  assert.deepEqual(texts.filter((x) => /theor/i.test(x.replace('quantum theory', ''))), []);
});

test('nothing is left of the earlier simulation view', () => {
  assert.equal(stacks.simulation, undefined);
  for (const locale of LOCALES) assert.deepEqual(Object.values(i18n[locale]).flatMap(Object.keys).filter((k) => /simulation/i.test(k)), [], locale);
});

test('Traditional Chinese writes superintelligence in one way', () => {
  assert.match(i18n['zh-Hant'].ui.networkHeading, /超級智能/);
  assert.doesNotMatch(JSON.stringify([i18n['zh-Hant'], ui['zh-Hant']]), /超級智慧/);
});

test('navigation and intro texts exist in five languages', () => {
  for (const locale of LOCALES)
    for (const key of UI_KEYS) assert.ok(ui[locale]?.[key], `${locale} ${key}`);
});

const broken = (fn) => { const d = structuredClone(stacks); fn(d); return problems(d, i18n, ids).join('\n'); };
const first = (d) => d.lab.films[0].options[0];
const films = (d) => d.computation[0];
const vasp = (d) => films(d).layers[2].items.find((i) => i.name === 'VASP');
const tool = (d, id) => d.tools.find((x) => x.id === id);
const use = (d, id, source) => tool(d, id).uses.find((u) => u.source === source);
const item = (d, more) => ({ name: 'n', text: 't', source: first(d).examples[0].source, ...more });

test('option without an example', () => assert.match(broken((d) => { first(d).examples = []; }), /no example/));
test('example with an unknown source', () => assert.match(broken((d) => { first(d).examples[0].source = 'x'; }), /unknown source/));
test('unknown map entry', () => assert.match(broken((d) => { d.sources.szymanski2023.entries = ['alab', 'x']; }), /source szymanski2023: unknown entry x/));
test('map entry at a single example', () => assert.match(broken((d) => { first(d).examples[0].entry = 'alab'; }), /outside the sources/));
test('map entries that are no list, empty or double', () => { for (const entries of ['alab', [], ['alab', 'alab']]) assert.match(broken((d) => { d.sources.szymanski2023.entries = entries; }), /szymanski2023: entries is no list/); });
test('a short text that is too long, or says less than nothing', () => {
  assert.match(broken((d) => { first(d).short = 'Many more words than there is room for'; }), /bayesian: the short text/);
  assert.match(broken((d) => { first(d).examples[0].short = 'This paper reports a loop.'; }), /bayesian: the short text/);
  assert.match(broken((d) => { d.lab.films[0].question = 'Chooses what to try next.'; }), /films-decide: no question/);
});
test('missing check date', () => assert.match(broken((d) => { delete Object.values(d.sources)[0].checked; }), /no check date/));
test('private text', () => assert.match(broken((d) => { d.lab.films[0].text = 'see /Users/a/[[Note]]'; }), /private text/));
test('closed loop from a source that nobody read for it', () => assert.match(broken((d) => { first(d).examples.at(-1).source = 'tom2024x'; first(d).examples.at(-1).loop = true; }), /not read for it: tom2024x/));
test('second sources, general purpose and abstracts are held to their rules', () => {
  const alab = (d) => d.computation.find((x) => x.id === 'solids').used.find((e) => e.also);
  assert.match(broken((d) => { alab(d).also[0].source = 'x'; }), /also: unknown source x/);
  assert.match(broken((d) => { delete alab(d).also[0].as; }), /second source without a word/);
  assert.match(broken((d) => { delete tool(d, 'sila-2').general.quote; }), /tool sila-2: general purpose without/);
  assert.match(broken((d) => { d.sources.leeman2024.read = 'partly'; }), /source leeman2024: read is/);
});
test('banned wording', () => assert.match(broken((d) => { d.lab.films[0].text = 'state of the art'; }), /wording/));
test('more than three examples', () => assert.match(broken((d) => { const e = first(d).examples; e.push(e[0], e[0], e[0]); }), /more than three/));
test('unknown tool in an option', () => assert.match(broken((d) => { first(d).tools.push('x'); }), /films-decide-bayesian: unknown tool x/));
test('unknown standard between labs', () => assert.match(broken((d) => { d.crossings[0].standards.push('x'); }), /request: unknown tool x/));

test('SiLA 2 and NOMAD Oasis have their place', () => {
  const [sila, nomad] = ['sila-2', 'nomad-oasis'].map((id) => stacks.tools.find((x) => x.id === id));
  assert.ok(toolsOf(stacks, 'connect').includes(sila) && toolsOf(stacks, 'record').includes(nomad));
  assert.ok(sila.uses.some((u) => u.domain === 'solution' && u.loop));
  assert.ok(!sila.uses.some((u) => u.domain === 'films'));
  assert.equal(nomad.computation, 'films');
});

test('standards stand first, then formats, then the rest, each by name', () => {
  for (const part of [...PARTS, 'between']) {
    const kinds = toolsOf(stacks, part).map((x) => ['standard', 'format'].includes(x.kind) ? x.kind : 'rest');
    assert.deepEqual(kinds, kinds.toSorted((a, b) => ['standard', 'format', 'rest'].indexOf(a) - ['standard', 'format', 'rest'].indexOf(b)), part);
  }
  assert.deepEqual(toolsOf(stacks, 'connect').filter((x) => x.kind === 'standard').map((x) => x.name), ['ANSI/SLAS microplates', 'Modbus', 'Model Context Protocol', 'MQTT', 'OPC UA', 'SiLA 2']);
});
test('missing translation', () => {
  const t = structuredClone(i18n);
  delete t.ja.parts.decide;
  assert.match(problems(stacks, t, ids).join('\n'), /ja.*decide/);
});

const cases = {
  'empty part text': [(d) => { d.lab.films[0].text = ''; }, /films-decide: no text/],
  'missing part text': [(d) => { delete d.lab.films[0].text; }, /films-decide: no text/],
  'empty option text': [(d) => { first(d).text = ''; }, /films-decide-bayesian: no text/],
  'part missing in a domain': [(d) => { d.lab.films.pop(); }, /films: not the eight parts/],
  'wrong loop step': [(d) => { d.lab.films[0].step = 'make'; }, /films-decide: wrong loop step/],
  'unknown domain': [(d) => { d.lab.x = structuredClone(d.lab.films); }, /unknown domain x/],
  'domain missing': [(d) => { d.computation.pop(); }, /seven domains/],
  'domains in another order': [(d) => { d.computation.reverse(); }, /seven domains/],
  'layer missing': [(d) => { films(d).layers.pop(); }, /films-computation: not the seven layers/],
  'layers in another order': [(d) => { films(d).layers.reverse(); }, /films-computation: not the seven layers/],
  'layer item without a source': [(d) => { films(d).layers[0].items = [item(d, { source: undefined })]; }, /questions n: unknown source/],
  'layer item without text': [(d) => { films(d).layers[0].items = [item(d, { text: '' })]; }, /questions n: no text/],
  'learned item without its mark': [(d) => { films(d).layers[5].items = [item(d)]; }, /not marked as learned/],
  'lab paper from an unknown source': [(d) => { vasp(d).lab[0].source = 'x'; }, /engines VASP lab: unknown source x/],
  'lab paper of an unknown sample form': [(d) => { vasp(d).lab[0].form = 'perovskites'; }, /VASP: lab paper of an unknown sample form/],
  'lab paper without closed loop or not': [(d) => { delete vasp(d).lab[0].loop; }, /VASP: closed loop or not is not said/],
  'lab use without a full stop': [(d) => { vasp(d).lab[0].text = 'Calculated energies'; }, /VASP: the use is no sentence/],
  'lab use without a capital': [(d) => { vasp(d).lab[0].text = 'calculated energies.'; }, /VASP: the use is no sentence/],
  'lab use that is too long': [(d) => { vasp(d).lab[0].text = `Many ${'words '.repeat(25)}here.`; }, /VASP: the use is no sentence of at most 25 words/],
  'lab paper listed twice': [(d) => { vasp(d).lab.push({ ...vasp(d).lab[0] }); }, /VASP: sun2021 is listed twice/],
  'empty list of lab papers': [(d) => { vasp(d).lab = []; }, /VASP: lab is a list of papers, or absent/],
  'lab paper on a research question': [(d) => { films(d).layers[0].items[0].lab = vasp(d).lab; }, /questions .*: no lab papers on this layer/],
  'lab paper on a link to experiments': [(d) => { films(d).layers[6].items[0].lab = vasp(d).lab; }, /lab-link .*: no lab papers on this layer/],
  'closed loop in computation that nobody reviewed': [(d) => { vasp(d).lab[0].loop = true; }, /VASP: closed loop for sun2021 was not reviewed/],
  'unchecked beside papers': [(d) => { films(d).unchecked = true; }, /films-computation: unchecked/],
  'sentence that talks about its source': [(d) => { first(d).examples[0].text = 'This preprint reports a loop.'; }, /frame.*This preprint reports a loop/],
  'tool use that talks about its source': [(d) => { d.tools[0].uses[0].text = 'A paper reports a loop.'; }, /frame.*A paper reports a loop/],
  'text with the maker’s own': [(d) => { first(d).text = 'Uses the maker’s own program.'; }, /frame.*maker’s own/],
  'computation use without a source': [(d) => { delete films(d).used[0].source; }, /films-computation: unknown source/],
  'form that repeats its domain': [(d) => { d.computation[3].used[0].form = 'powders'; }, /solids-computation: form powders repeats/],
  'computation use of an unknown kind': [(d) => { films(d).used[0].method = 'x'; }, /unknown method/],
  'computation use without a time': [(d) => { delete films(d).used[0].when; }, /neither before nor during/],
  'computation use at an unknown time': [(d) => { films(d).used[0].when = 'after'; }, /neither before nor during/],
  'tool that points to an unknown domain': [(d) => { d.tools[0].computation = 'x'; }, /computation of an unknown domain/],
  'computation use without software list': [(d) => { delete films(d).used[0].software; }, /software/],
  'domain without check date': [(d) => { delete films(d).checked; }, /films-computation: no check date/],
  'source that nothing uses': [(d) => { d.sources.extra = Object.values(d.sources)[0]; }, /extra: used nowhere/],
  'source that only shares its name with a tool': [(d) => { d.sources.nexus = Object.values(d.sources)[0]; }, /nexus: used nowhere/],
  'two options shown in the whole room': [(d) => { d.lab.films[0].options.slice(0, 2).forEach((o) => { o.shown = true; }); }, /films-decide: more than one option is shown/],
  'option shown or not in other words': [(d) => { first(d).shown = 'yes'; }, /films-decide-bayesian: shown is only ever true/],
  'example without text': [(d) => { first(d).examples[0].text = ''; }, /without text/],
  'missing crossing text': [(d) => { delete d.crossings[0].text; }, /request: no text/],
  'today item without text': [(d) => { d.crossings[0].today[0].text = ''; }, /request .*: no text/],
  'today item without name': [(d) => { delete d.crossings[0].today[0].name; }, /request.*: no name/],
  'run without text': [(d) => { d.crossings[0].runs[0].text = ''; }, /request: example without text/],
  'announced item without name': [(d) => { d.announced[0].name = ''; }, /announced.*: no name/],
  'announced item without text': [(d) => { delete d.announced[0].text; }, /announced .*: no text/],
  'tool without text': [(d) => { delete d.tools[0].what; }, /tool sila-2: no what/],
  'tool without a part': [(d) => { d.tools[0].parts = []; }, /tool sila-2: no part/],
  'tool of an unknown part': [(d) => { d.tools[0].parts = ['x']; }, /tool sila-2: no part/],
  'equipment without its usual names': [(d) => { delete tool(d, 'd8').usual; }, /tool d8: "usual" does not say what people call it/],
  'usual names that nobody wrote down': [(d) => { tool(d, 'd8').usual = ['xrdd']; }, /tool d8: no usual names for xrdd/],
  'tool of an unknown kind': [(d) => { d.tools[0].kind = 'x'; }, /tool sila-2: unknown kind/],
  'tool without check date': [(d) => { delete d.tools[0].checked; }, /tool sila-2: no check date/],
  'tool use without a source': [(d) => { delete d.tools[0].uses[0].source; }, /tool sila-2: unknown source/],
  'tool use without text': [(d) => { d.tools[0].uses[0].text = ''; }, /tool sila-2: no text/],
  'tool use of an unknown sample form': [(d) => { d.tools[0].uses[0].domain = 'film'; }, /tool sila-2: unknown sample form/],
  'tool use without loop or not': [(d) => { delete d.tools[0].uses[0].loop; }, /tool sila-2: closed loop or not/],
  "tool use from a maker's page": [(d) => { d.sources[d.tools[0].uses[0].source].kind = 'maker'; }, /maker's statement/],
  'use moved to another sample form than the paper has in the options': [(d) => { use(d, 'opc-ua', 'febba2023').domain = 'solution'; }, /tool opc-ua: febba2023 is films in the options, not solution/],
  'use moved to another sample form than the reviewed list has for its paper': [(d) => { use(d, 'opc-ua', 'sagmeister2022').domain = 'living'; }, /tool opc-ua: sagmeister2022 is solution in the options, not living/],
  'use of a paper that nobody gave a sample form': [(d) => { use(d, 'opc-ua', 'sagmeister2022').source = 'canty2026'; }, /tool opc-ua: canty2026 is nothing in the reviewed list/],
  'search for closed loops shown as a search for any use': [(d) => { delete tool(d, 'allotrope').searched[0].of; }, /tool allotrope: SEARCHED holds no search of sdl/],
  'use turned into a closed loop': [(d) => { use(d, 'opc-ua', 'planchestainer2026').loop = true; }, /tool opc-ua: closed loop is true for planchestainer2026/],
  'closed loop tag missing on a program': [(d) => { use(d, 'nimo', 'toyama2025').loop = false; }, /tool nimo: closed loop is false for toyama2025/],
  'closed loop tag missing on equipment': [(d) => { use(d, 'srl-12-wt', 'dahms2025').loop = false; }, /tool srl-12-wt: closed loop is false for dahms2025/],
  'closed loop tag that the source does not carry': [(d) => { use(d, 'intersect', 'intersectreport').loop = true; }, /tool intersect: closed loop is true for intersectreport/],
  'safety system shown as part of the loop': [(d) => { use(d, 'pilz-safety', 'dahms2025').loop = true; }, /tool pilz-safety: closed loop is true[\s\S]*beside the loop/],
  'use of a program that nobody reviewed': [(d) => { tool(d, 'ax').uses[0].domain = 'solids'; }, /tool use was not reviewed: ax zhang2025 \| solids \| loop/],
  'product page without https': [(d) => { tool(d, 'vitrobot').page.url = 'http://example.org/'; }, /tool vitrobot: a product page is an https link/],
  'product page of an unknown kind': [(d) => { tool(d, 'vitrobot').page.kind = 'leaflet'; }, /tool vitrobot: a product page is an https link/],
  'product page beside equipment of the authors': [(d) => { tool(d, 'inline-optics').page = tool(d, 'vitrobot').page; }, /tool inline-optics: a product page is an https link beside a maker/],
  'product page beside a maker without a link': [(d) => { tool(d, 'vitrobot').maker.url = null; }, /tool vitrobot: a product page is an https link beside a maker with a link/],
  'use of a program listed twice': [(d) => { tool(d, 'ax').uses.push({ ...tool(d, 'ax').uses[0] }); }, /tool use is repeated in the data: ax zhang2025/],
  'use of equipment listed twice': [(d) => { tool(d, 'vitrobot').uses.push({ ...tool(d, 'vitrobot').uses[0] }); }, /use is repeated in the data: vitrobot wang2025/],
  'product page replaced': [(d) => { tool(d, 'vitrobot').page.url = 'https://example.org/'; }, /product page was not reviewed: vitrobot/],
  'closed loop under one tool of a paper only': [(d) => { use(d, 'labview', 'nishio2025').loop = false; }, /tool labview: closed loop is false for nishio2025/],
  'equipment lost': [(d) => { d.tools = d.tools.filter((x) => x.id !== 'asi294mc'); }, /reviewed use is not in the data: asi294mc halder2025 inside loop/],
  'equipment moved out of the workflow': [(d) => { Object.assign(tool(d, 'gp7').uses[0], { place: 'unstated', loop: false }); }, /use was not reviewed: gp7 dahms2025 unstated no-loop/],
  'maker link replaced': [(d) => { tool(d, 'gp7').maker.url = 'https://example.org/'; }, /maker was not reviewed: Yaskawa \| https:\/\/example.org/],
  'makers swapped between two pieces of equipment': [(d) => { const [a, b] = [tool(d, 'gp7'), tool(d, 'n9')]; [a.maker, b.maker] = [b.maker, a.maker]; }, /maker of was not reviewed: gp7 \| North Robotics/],
  'equipment of the authors given to a maker': [(d) => { tool(d, 'substrate-wheel').maker = 'custom'; }, /maker of was not reviewed: substrate-wheel \| custom/],
  'link to the lab that does not say whether a lab used it': [(d) => { films(d).layers[6].items[0].text = 'Each measurement updates the map.'; }, /lab-link .*: does not say whether a lab used it/],
  'tool beside the loop shown as part of it': [(d) => { use(d, 'battinfo', 'vogler2024').loop = true; }, /tool battinfo: closed loop is true/],
  'equipment without a maker': [(d) => { delete tool(d, 'n9').maker; }, /tool n9: no maker/],
  'equipment without a paper': [(d) => { tool(d, 'n9').uses = []; }, /tool n9: no paper names it/],
  'equipment without a place': [(d) => { delete tool(d, 'n9').uses[0].place; }, /tool n9: in the automated workflow or not/],
  'equipment of an unknown kind': [(d) => { tool(d, 'n9').kit = 'coating'; }, /tool n9: coating is no kind of equipment of move/],
  'maker without a link that nobody reviewed': [(d) => { tool(d, 'n9').maker.url = null; }, /tool n9: no link to North Robotics/],
  'maker link over http that nobody reviewed': [(d) => { tool(d, 'gp7').maker.url = 'http://example.org/'; }, /tool gp7: no link to Yaskawa/],
  'one link for two makers': [(d) => { tool(d, 'gp7').maker.url = tool(d, 'n9').maker.url; }, /one maker, one link/],
  'two links for one maker': [(d) => { tool(d, 'isoplane-pixis').maker.url = 'https://example.org/'; }, /one maker, one link/],
  'maker of a program': [(d) => { tool(d, 'opencv').maker = 'authors'; }, /tool opencv: maker is for equipment only/],
  'equipment said to belong to a lab': [(d) => { tool(d, 'n9').uses[0].text = 'A paper reports that the lab owns it.'; }, /tool n9: wording/],
  'equipment apart from the workflow in a closed loop': [(d) => { tool(d, 'talos-f200x').uses[0].loop = true; }, /tool talos-f200x: closed loop is true/],
  'equipment beside the loop shown as part of it': [(d) => { tool(d, 'fp-01').uses[0].loop = true; }, /tool fp-01: closed loop is true/],
  'paper on two sample forms, use in a third': [(d) => { use(d, 'finales2', 'vogler2024').domain = 'films'; }, /vogler2024 is formulations and devices in the options, not films/],
  'tool without a use or a search': [(d) => { delete tool(d, 'pidinst').searched; }, /tool pidinst: neither a use, nor a recorded search/],
  'search that is not in the list': [(d) => { tool(d, 'mcp').searched = [{ scope: 'films', from: 2024, to: 2026, date: '2026-12-23' }]; }, /tool mcp: SEARCHED holds no search of films/],
  'search without its years': [(d) => { delete tool(d, 'autoprotocol').searched[0].from; }, /tool autoprotocol: SEARCHED holds no search/],
  'search without a date': [(d) => { delete tool(d, 'sila-2').searched[0].date; }, /tool sila-2: search without scope or date/],
  'search that a use contradicts': [(d) => { tool(d, 'sila-2').uses[0].domain = 'films'; }, /tool sila-2: a use contradicts the search of films/],
  'no use found, as free text': [(d) => { tool(d, 'mcp').uses[0].text += ' We found no use in a film lab.'; }, /tool mcp: says that no use was found/],
  'tool that no paper of its option names': [(d) => { first(d).tools = ['cameo']; }, /no paper here names cameo/],
  'tool under an option of a part it is not listed in': [(d) => { first(d).tools = ['spec']; }, /spec is not listed under decide/],
  'crossing that names a tool not listed between labs': [(d) => { d.crossings[0].standards.push('spec'); }, /spec is not listed between labs/],
  'tool between labs that no crossing names': [(d) => { d.tools.find((x) => x.id === 'spec').parts.push('between'); }, /spec: no crossing names it/],
  'maker’s words shown as a paper': [(d) => { tool(d, 'chemify').claim.source = 'burger2020'; }, /tool chemify: what the maker says is not from its own page/],
  'maker’s words without the maker': [(d) => { tool(d, 'chemify').claim.text = 'Finds materials.'; }, /tool chemify: does not say that the maker says it/],
  'use by an unknown writer': [(d) => { tool(d, 'nimo').uses[0].by = 'x'; }, /tool nimo: written by the makers or not/],
  'tool without name': [(d) => { d.tools[0].name = ''; }, /tool sila-2: no name/],
  'tool address over http': [(d) => { d.tools[0].official = 'http://example.org/'; }, /tool sila-2: no official link/],
  'source address over http': [(d) => { Object.values(d.sources)[0].url = 'http://example.org/'; }, /no address/],
  'network view without its source': [(d) => { delete d.networkSource; }, /networkSource: unknown source/],
  'repeated tool id': [(d) => { d.tools.push(structuredClone(d.tools[0])); }, /tool sila-2: repeated/],
};
for (const [name, [fn, expected]] of Object.entries(cases)) test(name, () => assert.match(broken(fn), expected));

// What the page once said in a list of its own, "Offered for several sample forms", now stands on the cards:
// card, source, who says it, and the uses it named, each found in the texts or sample forms of that source.
const SEVERAL = [
  ['ax', 'zhang2025', 'paper', ['perovskite solar cells']], ['big-kahuna', 'ruan2024', 'paper', ['solution']], ['botorch', 'macleod2022', 'paper', ['films']],
  ['cellario', 'gotz2025', 'paper', ['made compounds', 'Not a closed loop']], ['kuka-mobile', 'burger2020', 'paper', ['formulations']], ['opc-ua', 'sagmeister2022', 'paper', ['flow chemistry']],
  ['ot-2', 'dankloff2025', 'paper', ['formulations']], ['sila-2', 'sim2024', 'paper', ['solution']],
  ['ares-os', 'sloan2026', 'makers', ['carbon nanotube', '3D printing']], ['finales2', 'vogler2024', 'makers', ['battery electrolytes', 'coin cells']],
  ['nimo', 'tamura2026', 'makers', ['electrolytes', 'organic synthesis', 'thin films']], ['uni-lab-os', 'unilabos2025', 'makers', ['organic synthesis', 'electrolytes']],
  ['atinary-sdlabs', 'atinary', 'maker', ['life, chemical and materials sciences']], ['chemify', 'chemify', 'maker', ['materials and formulations']],
  ['chemspeed-software', 'chemspeed', 'maker', ['life science, materials science and consumer goods']], ['emerald-cloud-lab', 'emerald', 'maker', ['biology and chemistry']],
  ['uncountable', 'uncountable', 'maker', ['chemicals, materials, food, cosmetics and life sciences']], ['xtalpi', 'xtalpi', 'maker', ['molecules and materials']],
];
test('nothing is lost of the tools offered for several sample forms', () => {
  assert.equal(SEVERAL.length, 18);
  for (const [id, source, by, facts] of SEVERAL) {
    const card = tool(stacks, id), said = by === 'maker' ? [card.claim].filter((c) => c?.source === source) : card.uses.filter((u) => u.source === source && (by === 'makers') === (u.by === 'makers'));
    const text = said.map((x) => `${x.domain ?? ''} ${x.text}`).join(' ');
    for (const fact of facts) assert.ok(text.includes(fact), `${id}: "${fact}" by ${by} is not in "${text}"`);
    if (by !== 'maker') continue;
    assert.equal(stacks.sources[source].kind, 'maker', id);
  }
  // The map entries that the sources led to.
  assert.deepEqual(['atinary', 'chemify', 'chemspeed', 'emerald', 'uncountable', 'xtalpi'].map((key) => stacks.sources[key].entries?.join() ?? ''), ['atinary', 'cronin', 'chemspeed', 'ecl', '', 'xtalpi']);
});

test('the search finds a tool by its name, other names, maker and kind', () => {
  const kinds = i18n.en.ui, items = stacks.tools.map((x) => ({ id: x.id, name: x.name, more: [x.aka ?? '', x.maker?.name ?? '', kinds[`kind${x.kind[0].toUpperCase()}${x.kind.slice(1)}`]] }));
  const ids = (query) => find(items, query).map((x) => x.id);
  for (const x of items) assert.ok(ids(x.name).includes(x.id), x.name);
  for (const [query, id] of [['ot2', 'ot-2'], ['OT-2', 'ot-2'], ['opentrons ot-2', 'ot-2'], ['  sila ', 'sila-2'], ['standardization in lab', 'sila-2'], ['LADS', 'opc-ua'], ['xdl', 'xdl'], ['oasis', 'nomad-oasis']]) assert.equal(ids(query)[0], id, query);
  assert.ok(ids('Chemspeed').includes('isynth'), 'by its maker');
  assert.ok(ids('standard').every((id) => tool(stacks, id).kind === 'standard'), 'by its kind');
  for (const letter of 'abcdefghijklmnopqrstuvwxyz') { const n = ids(letter).length; assert.ok(n > 0, letter); }
  assert.ok(ids('a').length > 8, 'all of them: the list scrolls');
  for (const none of ['', '   ', '-', 'zzqq']) assert.deepEqual(ids(none), []);
});

test('the usual names of an instrument, in both languages, find every one of its kind', () => {
  const items = stacks.tools.map((x) => ({ id: x.id, name: x.name, more: [x.aka ?? '', ...usualNames(x), x.maker?.name ?? ''], what: x.what })), ids = (query) => find(items, query).map((x) => x.id);
  const missed = HAS_TO_FIND.flatMap(({ queries, ids: wanted }) => queries.flatMap((query) => { const found = ids(query); return wanted.filter((id) => !found.includes(id)).map((id) => `${query}: ${id}`); }));
  assert.deepEqual(missed, []);
  for (const [query, id] of NOT_TO_FIND) { assert.ok(tool(stacks, id), id); assert.ok(!ids(query).includes(id), `${query}: ${id}`); }
  // A word of a kind that no tool has any more, or that is written in Latin letters twice, says nothing.
  for (const [kind, names] of Object.entries(USUAL)) assert.ok(/\p{Script=Han}/u.test(names) && /[A-Za-z]/.test(names) && new Set(names.toLowerCase().split(', ')).size === names.split(', ').length, kind);
  assert.throws(() => usualNames({ name: 'X', usual: ['nothing'] }), /X: no usual names for nothing/);
});

test('the papers read only as an abstract are those of the reviewed list', () => assert.deepEqual(abstractOnly(stacks.sources).toSorted(), ABSTRACT_ONLY.toSorted()));

test('the search looks into the descriptions last, in the language of the page', () => {
  const tools = [
    { id: 'jaka', name: 'JAKA \u673a\u68b0\u81c2', what: '\u516d\u8f74\u7684\u534f\u4f5c\u673a\u68b0\u81c2', more: ['JAKA robot arm', '\u8282\u5361\u673a\u5668\u4eba', 'JAKA'] },
    { id: 'aubo', name: 'AUBO i5', what: '\u534f\u4f5c\u673a\u68b0\u81c2', more: ['\u9068\u535a\u667a\u80fd', 'AUBO'] },
    { id: 'chi', name: 'CHI660E', what: '\u7535\u5316\u5b66\u5de5\u4f5c\u7ad9', more: ['CH Instruments'] },
    { id: 'pump', name: 'KFS', what: '\u8815\u52a8\u6cf5', more: ['\u5361\u9ed8\u5c14'] },
  ];
  const ids = (query) => find(tools, query).map((x) => x.id);
  assert.deepEqual(ids('\u673a\u68b0\u81c2'), ['jaka', 'aubo'], 'the name before the description');
  assert.deepEqual([ids('\u7535\u5316\u5b66\u5de5\u4f5c\u7ad9'), ids('\u9068\u535a'), ids('\u8282\u5361'), ids('\u6cf5')], [['chi'], ['aubo'], ['jaka'], ['pump']]);
  assert.deepEqual(ids('\u663e\u5fae\u955c'), []);
  // In English the descriptions only add to what the names give, and only for whole beginnings of words.
  const items = stacks.tools.map((x) => ({ id: x.id, name: x.name, more: [x.aka ?? '', x.maker?.name ?? ''], what: x.what })), named = items.map(({ what, ...x }) => x);
  for (const query of ['ot2', 'robot', 'robot arm', 'camera', 'tecan', 'standard', 'an', 'the', 'laser', 'nmr']) {
    const before = find(named, query).map((x) => x.id), now = find(items, query).map((x) => x.id);
    assert.deepEqual(now.slice(0, before.length), before, query);
  }
  assert.ok(find(items, 'electrochemical').length > find(named, 'electrochemical').length);
  assert.equal(find(items, 'lectrochemica').length, find(named, 'lectrochemica').length);
});

// A reader of its own, so that a fault in how the file is written is seen.
function readCSV(text) {
  assert.equal(text[0], '\ufeff');
  const lines = [[]];
  for (const [, quoted, plain, end] of text.slice(1).matchAll(/(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r\n)/g)) {
    lines.at(-1).push(quoted?.replaceAll('""', '"') ?? plain);
    if (end !== ',') lines.push([]);
  }
  assert.deepEqual(lines.pop(), []);
  return lines;
}

test('the file holds a row for every example, item and tool', () => {
  const labs = read('data/sdl_data.json'), table = rows(stacks, i18n.en, labs, entryUrl), count = (list, f) => list.reduce((n, x) => n + f(x), 0);
  const wanted = count(Object.values(stacks.lab).flat().flatMap((p) => p.options), (o) => o.examples.length)
    + count(stacks.computation, (d) => d.used.length + count(d.layers.flatMap((l) => l.items), (i) => 1 + (i.lab?.length ?? 0)))
    + 1 + count(stacks.crossings, (c) => c.today.length + c.runs.length) + stacks.announced.length
    + count(stacks.tools, (x) => Math.max(1, x.uses.length + (x.claim ? 1 : 0)));
  assert.equal(table.length, wanted);
  for (const row of table) assert.deepEqual(Object.keys(row).filter((k) => !COLUMNS.includes(k)), []);
  // Read back, nothing is lost.
  const [head, ...lines] = readCSV(toCSV(table));
  assert.deepEqual(head, COLUMNS);
  assert.deepEqual(lines, table.map((row) => COLUMNS.map((name) => String(row[name] ?? ''))));
  assert.ok(lines.some((line) => line.includes('\u03c7DL')));
  // Every researched sentence, name and source of the page is in it.
  const all = new Set(lines.flat()), { sources, networkSource, updated, ...data } = stacks, lost = [];
  JSON.stringify(data, (key, value) => {
    if (key === 'source') { if (!all.has(sources[value].url) && ![...all].some((x) => [')', ', abstract only)'].some((end) => x.includes(`(${sources[value].url}${end}`)))) lost.push(value); }
    else if (['text', 'what', 'question', 'official'].includes(key) && !all.has(value) && ![...all].some((x) => x.endsWith(`. ${value}`))) lost.push(value);
    return value;
  });
  assert.deepEqual(lost, []);
  // The short line of every example and of what works today stands beside the full sentence.
  const brief = table.map((r) => r['in short']).filter(Boolean).toSorted();
  assert.deepEqual(brief, [...Object.values(stacks.lab).flat().flatMap((p) => p.options).flatMap((o) => o.examples), ...stacks.crossings.flatMap((c) => c.today)].map((x) => x.short).filter(Boolean).toSorted());
});

test('the file links the entries on the map where the site says', () => {
  const labs = read('data/sdl_data.json'), table = rows(stacks, i18n.en, labs, entryUrl);
  const key = Object.keys(stacks.sources).find((k) => stacks.sources[k].entries?.length && table.some((r) => r.link === stacks.sources[k].url));
  const { entries, url } = stacks.sources[key];
  assert.equal(table.find((r) => r.link === url)['on the map'], entries.map((id) => `${labs.find((l) => l.id === id).name} (https://example.org/${id})`).join('; '));
});

test('the file names a lab without an entry too', () => {
  const own = structuredClone(stacks), { source } = own.lab.films[0].options[0].examples[0], labs = read('data/sdl_data.json');
  Object.assign(own.sources[source], { entries: [labs[0].id], labs: [{ zh: '\u793a\u4f8b', en: 'Example Laboratory' }] });
  assert.equal(rows(own, i18n.en, labs, entryUrl).find((r) => r.link === own.sources[source].url)['on the map'], `${labs[0].name} (https://example.org/${labs[0].id}); Example Laboratory (not on the map)`);
});

test('the file tells a preprint by the makers from a paper, and names sample forms as the page does', () => {
  const table = rows(stacks, i18n.en, read('data/sdl_data.json'), entryUrl), t = i18n.en.ui;
  const byMakers = table.filter((r) => r['made or used']?.includes('by the makers'));
  assert.ok(byMakers.some((r) => r['kind of source'] === 'preprint') && byMakers.some((r) => r['kind of source'] !== 'preprint'));
  for (const r of byMakers) assert.ok(r['made or used'].endsWith(r['kind of source'] === 'preprint' ? t.claimMakersPreprint : t.claimMakersPaper), `${r.option}: ${r['made or used']}, ${r['kind of source']}`);
  const inside = [...Object.keys(i18n.en.domains), 'any'];
  assert.deepEqual(table.filter((r) => inside.includes(r.sample) || inside.includes(r['sample form'])).map((r) => `${r.option}: ${r.sample}`), []);
});

test('a row holds other names, general purpose, what was read, and second sources', () => {
  const table = rows(stacks, i18n.en, read('data/sdl_data.json'), entryUrl), of = (key) => table.filter((r) => r.link === stacks.sources[key].url);
  const alab = table.find((r) => r['second source']?.includes('Correction:')), sila = table.find((r) => r.option === 'SiLA 2');
  assert.match(alab['second source'], /^Criticism: Leeman.*\(https:.*\); Correction: Szymanski.*\(https:/);
  assert.equal(sila['other names'], tool(stacks, 'sila-2').aka);
  assert.equal(sila['general purpose'], tool(stacks, 'sila-2').general.url);
  for (const [key, s] of Object.entries(stacks.sources)) for (const r of of(key)) assert.equal(r.read, s.read === 'abstract' ? 'abstract only' : '', key);
});

test('the file names as many papers read only as an abstract as the page counts', () => {
  const seen = new Set();
  for (const r of rows(stacks, i18n.en, read('data/sdl_data.json'), entryUrl)) {
    if (r.read) seen.add(r.link);
    for (const [, url] of (r['second source'] ?? '').matchAll(/\((https:\S+), abstract only\)/g)) seen.add(url);
  }
  assert.deepEqual([...seen].toSorted(), abstractOnly(stacks.sources).map((key) => stacks.sources[key].url).toSorted());
});

test('a full text is left out only where the short one says as much', () => {
  assert.equal(saysMore('The data and code of the campaign are on GitHub.', 'Campaign data and code are on GitHub.'), false);
  assert.equal(saysMore('A line that is not run by a robot.', 'A line run by a robot.'), true);
  assert.equal(saysMore('A robot coats 11 films.', 'A robot coats films.'), true);
  assert.equal(saysMore('A robot coats each of the films.', 'Robots coat films.'), false);
  assert.equal(saysMore('Three robots coat films.', '3 robots coat films.'), false);
  assert.equal(saysMore('Films are coated in Toronto.', 'Films are coated.'), true);
  assert.equal(saysMore('A robot coated films, simulated.', 'A robot coated films.'), true);
  assert.equal(saysMore('A robot coats and anneals clean films.', 'A robot coats films.'), true);
  for (const word of ['manual', 'operator', 'expert']) assert.equal(saysMore(`Films with ${word} loading.`, 'Films with loading.'), true, word);
  assert.equal(saysMore('A model chose the next mixture, for conductivity.', 'A model chose the next mixture.'), true);
  assert.equal(saysMore('Bayesian optimisation chose films to lower resistance.', 'Bayesian optimisation chose films.'), true);
  assert.equal(saysMore('Stands alone, without a short text.', undefined), false);
});

test('no cell of the file is run as a formula, and quotes, commas and line breaks survive', () => {
  const nasty = ['=1+1', '+1', '-1', '@x', 'a "b", c', 'two\nlines', '\u03c7DL'], [, ...lines] = readCSV(toCSV(nasty.map((view) => ({ view }))));
  assert.deepEqual(lines.map(([x]) => x), ["'=1+1", "'+1", "'-1", "'@x", 'a "b", c', 'two\nlines', '\u03c7DL']);
});

test('the list A to Z holds every tool once', () => {
  const groups = byLetter(stacks), names = groups.flatMap((g) => g.tools.map((x) => x.id));
  assert.deepEqual(names.toSorted(), stacks.tools.map((x) => x.id).toSorted());
  assert.ok(groups.every((g, i) => !i || groups[i - 1].letter < g.letter), groups.map((g) => g.letter).join());
  assert.equal(groups.find((g) => g.tools.some((x) => x.id === 'xdl')).letter, 'X');
});

test('an empty layer, a full one, no use and many uses are accepted', () => {
  assert.equal(broken((d) => { d.computation.forEach((x) => { delete x.unchecked; x.used = Array(9).fill(films(stacks).used[0]); x.layers.forEach((l) => { l.items = [item(d, { learned: true, text: 'Used in a lab.' })]; }); }); d.sources = stacks.sources; }).replaceAll(/source .*: used nowhere\n?/g, ''), '');
  assert.equal(broken((d) => { d.computation.forEach((x) => { x.used = []; x.layers.forEach((l) => { l.items = []; }); }); }).replaceAll(/source .*: used nowhere\n?/g, ''), '');
});

test('a second domain needs data only', () => {
  const { data, texts } = withSecondDomain(stacks, i18n);
  // Tools keep their uses in the sample forms that the made-up data leaves out, so that one rule is for the published data only.
  assert.deepEqual(problems(data, texts, ids).filter((x) => !/ in the options, not /.test(x)), []);
  delete texts.ja.options['solids-make-press'];
  assert.match(problems(data, texts, ids).join('\n'), /ja: missing options\.solids-make-press/);
});

for (const [key, value, expected] of [['stacks', 'vault', /private text/], ['navTipStacks', 'state of the art', /wording/], ['stacksIntro', 'see [[Note]]', /private text/]])
  test(`${key} is held to the text rules`, () => {
    const u = structuredClone(ui);
    u.ko[key] = value;
    assert.match(problems(stacks, i18n, ids, u).join('\n'), expected);
  });

const equipmentIn = (part, domain = 'films') => equipmentOf(stacks, part, domain);
const all = stacks.tools.filter((x) => x.kind === 'equipment');

test('make, measure and sample transfer name equipment for films, in the order inside, not stated, apart', () => {
  for (const part of ['make', 'measure', 'move']) {
    const kits = equipmentIn(part);
    assert.ok(kits.some((k) => k.inside.some((x) => x.uses.some((u) => u.domain === 'films'))), part);
    assert.deepEqual(kits.map((k) => k.kit).toSorted(), KITS[part].toSorted(), `${part}: a kind of equipment without an item`);
    // Kinds that only stood apart from the workflow come last.
    const later = kits.map((k) => !k.inside.length);
    assert.deepEqual(later, later.toSorted((a, b) => a - b), part);
  }
  const shown = Object.keys(KITS).flatMap((part) => equipmentIn(part)).flatMap((k) => PLACES.flatMap((p) => k[p].map((x) => [x.id, p])));
  assert.deepEqual(shown.map(([id]) => id).toSorted(), all.map((x) => x.id).toSorted(), 'each piece of equipment stands once');
  for (const [id, place] of shown) {
    const places = tool(stacks, id).uses.map((u) => u.place);
    assert.equal(place, places.includes('inside') ? 'inside' : places.includes('unstated') ? 'unstated' : 'apart', id);
  }
  assert.ok(!Object.keys(KITS).some((part) => toolsOf(stacks, part).some((x) => x.kind === 'equipment')), 'equipment is not among the tools');
});

test('equipment of the chosen sample form comes before that of others', () => {
  for (const d of DOMAINS) for (const part of Object.keys(KITS)) for (const k of equipmentIn(part, d)) for (const p of PLACES) {
    const own = k[p].map((x) => x.uses.some((u) => u.domain === d));
    assert.deepEqual(own, own.toSorted((a, b) => b - a), `${d} ${k.kit} ${p}`);
  }
});

test('the same product in several papers is one piece of equipment', () => {
  const names = all.map((x) => `${x.name} ${x.maker.name}`);
  assert.equal(new Set(names).size, names.length);
  for (const [id, sources] of [['smartlab', 'nishio2025 liang2026films'], ['ot-2', 'cakan2024 boiko2023 dankloff2025 xu2025 martin2025 lee2026b courville2025 gotz2025'], ['big-kahuna', 'ruan2024 noh2024'], ['keithley-2450', 'harris2023 gao2026']])
    assert.equal(tool(stacks, id).uses.map((u) => u.source).join(' '), sources, id);
});

test('the limits that a paper states stand on the card', () => {
  const says = (id, source, pattern) => assert.match(use(stacks, id, source).text, pattern, id);
  says('v-770', 'wakabayashi2026films', /carried there by hand/);
  assert.equal(use(stacks, 'v-770', 'wakabayashi2026films').place, 'inside');
  says('jsm-it700hr', 'nishio2025', /optimiser did not use them/);
  says('ot-2', 'boiko2023', /plates moved by hand.*No closed loop reported.*existing datasets/);
  says('arbin-cycler', 'tosato2026', /people carried to it.*A software error gave the Bayesian optimiser wrong values in batches 11 to 17/);
});

test('the reviewed lists on equipment name nothing that is gone', () => {
  const makers = all.map((x) => x.maker.name), pairs = stacks.tools.flatMap((x) => x.uses.map((u) => `${x.id} ${u.source}`));
  for (const name of [...NO_LINK, ...HTTP_ONLY]) assert.ok(makers.includes(name), name);
  for (const pair of BESIDE_LOOP) assert.ok(pairs.includes(pair), pair);
  for (const locale of LOCALES) for (const key of ['notAdvice', 'placeInside', 'placeApart', 'placeUnstated', 'builtByAuthors', 'customBuilt', 'toolsEquipment']) assert.ok(filled(i18n[locale].ui[key]), `${locale} ${key}`);
});

test('every search in the list is in the data', () =>
  assert.deepEqual(stacks.tools.flatMap((x) => (x.searched ?? []).map((r) => searchLine(x.id, r))).toSorted(), SEARCHED.toSorted()));

// The text on the page ends with the years, in the brackets of its language.
test('the years of a search have the brackets of the language', () => {
  for (const locale of LOCALES) {
    const wide = ['zh', 'zh-Hant', 'ja'].includes(locale);
    assert.equal(i18n[locale].ui.searchYears, wide ? '（{years}）' : ' ({years})', locale);
    for (const text of [i18n[locale].ui.noUseLabs, i18n[locale].ui.noUseLoop, ...Object.values(i18n[locale].noUseIn)]) assert.doesNotMatch(text, /[.。]$/, locale);
  }
});

test('every paper in the list of sample forms has a use and stands under no option', () => {
  const inOptions = new Set(Object.values(stacks.lab).flat().flatMap((p) => p.options).flatMap((o) => o.examples).map((e) => e.source));
  const outside = new Set(stacks.tools.flatMap((x) => x.uses).map((u) => u.source).filter((key) => !inOptions.has(key)));
  assert.deepEqual(Object.keys(FORMS).toSorted(), [...outside].toSorted());
});

test('a card says that no use was found only after a recorded search', () => {
  const says = (id, domain) => emptyUse(tool(stacks, id), domain)?.says ?? '';
  assert.equal(says('sila-2', 'films'), 'none-in-form');
  assert.equal(says('pidinst', 'films'), 'none-in-labs');
  assert.equal(says('optimade', 'films'), 'none-in-labs');
  assert.equal(says('allotrope', 'films'), 'none-in-loop');
  assert.equal(says('sila-2', 'devices'), 'not-listed');
  assert.equal(says('mcp', 'films'), 'not-listed');
  assert.equal(says('opc-ua', 'films'), '');
  assert.equal(says('wei', 'films'), '', 'its use covers several sample forms');
  for (const x of stacks.tools) for (const d of DOMAINS) {
    const found = says(x.id, d), record = x.searched?.map((r) => r.scope) ?? [];
    if (found.startsWith('none')) assert.ok(record.includes(found === 'none-in-form' ? d : 'sdl'), `${x.id} ${d}`);
  }
});

// 170 px is what the field holds on a phone of 320 px. At 15 px a Latin letter is 8 px wide at most on average, any other 15.
test('the text in the search field fits on the smallest phone', () => {
  const all = JSON.parse(readFileSync(new URL('../../src/i18n/stacks.json', import.meta.url), 'utf8'));
  const width = (text) => [...text].reduce((sum, c) => sum + (/[\x20-\x7e]/.test(c) ? 8 : 15), 0);
  for (const [locale, { ui }] of Object.entries(all)) assert.ok(ui.findShort && width(ui.findShort) <= 170, `${locale}: ${ui.findShort}`);
  assert.match(readFileSync(new URL('../../src/components/StacksSearch.astro', import.meta.url), 'utf8'), /data-short=\{t\.findShort\}/);
});

// Data that authors keep or deposit chooses no next experiment, unless the paper makes the store a part of the loop.
test('no public deposit carries a loop mark', () => {
  const examples = Object.values(stacks.lab).flat().flatMap((p) => p.options).filter((o) => o.id === 'public-deposit').flatMap((o) => o.examples);
  assert.ok(examples.length > 5, `${examples.length}`);
  assert.deepEqual(examples.filter((e) => e.loop).map((e) => e.source), []);
});
