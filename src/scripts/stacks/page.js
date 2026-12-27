// The Stacks page: one state (state.js), shown in the address, the drawing and
// the panel (panel.js), which is built from the list of everything, so each text exists once.
// The 3D room is fetched afterwards; the page is complete without it.
import { initial, setDomain, setView, openPart, openTool, choose, unchoose, close, toHash, fromHash } from './state.js';
import { showFlat, showLayers } from './flat.js';
import { createMenus } from './menus.js';
import { createDock } from './dock.js';
import { createPanel, inView } from './panel.js';
import { webglOf, renewWebgl, freeWebgl } from './webgl.js';

const $ = (sel, root = document) => root.querySelector(sel);
const stage = $('#stacks-stage'), panelElement = $('#stacks-panel'), list = $('#stacks-list');
const cat = JSON.parse(stage.dataset.catalogue);
// Marks the history steps this page made, and keeps what the address does not name: the domain, and what lies under a card.
const ours = (s) => ({ stacks: true, domain: s.domain, from: s.tool ? toHash({ ...s, tool: null }, cat) : '' });
const menus = createMenus($('.sk-frame'));
createDock($('.sk-forms'), $('.sk-frame'));
let state = initial(cat);
let room = null;
let half = 'used'; // of computation: how it is used, or what is available
let layer = null; // the open layer of computation
let finger = false, early = false, pressed = null, settled = 0; // whether the last press was that of a finger, whether it came before the picture had `settled`, and on which name it went down
let crossedAt = null; // the name that the open crossing was chosen on: over the room, or in the panel
let inPicture = false; // while a press in the picture is being answered: what it closes never moves the page

// The section of that list that a state opens in the panel.
const sectionOf = ({ domain, view, part, tool }) => tool ? `tool-${tool}` : ({ lab: part && `${domain}-${part}`, computation: `${domain}-computation`, between: 'between' })[view];
const listItem = (address) => $(`[data-address="${address}"]`, list);
const openerOf = ({ view, part }) => part ? $(`#stacks-labels [data-part="${part}"]`) : menus.seat($(`button[data-view="${view}"]`));
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const panel = createPanel(panelElement, list, { opened: dress });

// ---- The panel ------------------------------------------------------------
// What a section needs once it is in the panel.
function dress(id) {
  // Between labs no sample form is chosen, so nothing is said about one.
  panelElement.querySelectorAll('[data-no-use]').forEach((n) => { n.hidden = state.view !== 'lab' || n.dataset.noUse !== state.domain; });
  panelElement.querySelectorAll('[data-unlisted]').forEach((n) => {
    n.hidden = state.view !== 'lab' || !n.dataset.unlisted.split(' ').includes(state.domain);
    n.textContent = n.hidden ? '' : $(`#stacks-words [data-word="notListed-${state.domain}"]`).textContent;
  });
  // What a tool did for the chosen sample form comes first, then what it did for the others.
  const uses = $('.sk-uses', panelElement), own = (n) => n.dataset.form === state.domain;
  if (uses && state.view === 'lab') {
    const [mine, others] = [[...uses.children].filter(own), [...uses.children].filter((n) => !own(n))];
    if (mine.length && others.length) {
      const also = Object.assign(document.createElement('li'), { className: 'sk-also', textContent: $('#stacks-words [data-word="alsoUsed"]').textContent });
      uses.replaceChildren(...mine, also, ...others);
    }
  }
  if (id.endsWith('-computation') && !layer) showHalf(half);
}
function fillPanel(before) {
  if (state.view !== 'computation') layer = null;
  if (before.view !== 'computation') half = 'used';
  const closed = before.view === 'between' && before.option && state.view === 'between' && !state.option;
  panel.show(sectionOf(state), { within: state.tool ? null : layer, option: state.option, tool: state.tool, keeps: closed && !inPicture && inPanel(before.option) });
}

// ---- The two halves of computation, as tabs -------------------------------------
const tabs = () => [...panelElement.querySelectorAll('[role="tab"]')];

function showHalf(id) {
  half = id;
  for (const node of panelElement.querySelectorAll('[data-half]')) node.hidden = node.dataset.half !== id;
  for (const tab of tabs()) {
    tab.setAttribute('aria-selected', tab.dataset.tab === id);
    tab.tabIndex = tab.dataset.tab === id ? 0 : -1;
  }
}

panelElement.addEventListener('keydown', (e) => {
  const all = tabs(), at = all.indexOf(e.target), last = all.length - 1;
  const to = { ArrowRight: at === last ? 0 : at + 1, ArrowLeft: at === 0 ? last : at - 1, Home: 0, End: last }[e.key];
  if (at < 0 || to === undefined) return;
  e.preventDefault();
  showHalf(all[to].dataset.tab);
  all[to].focus();
});

// ---- The layers of computation --------------------------------------------------
// A plate in the drawing and its layer in the panel are open together. A layer has no address of its own.
function showPlates() {
  const layers = [...listItem(`${state.domain}-computation`).querySelectorAll('[data-layer]')].map((l) => ({ id: l.dataset.layer, open: l.dataset.layer === layer, empty: 'empty' in l.dataset }));
  showLayers(stage, layers);
  room?.layers(layers);
}

const toggleLayer = (id) => openLayer(id === layer ? null : id);
function openLayer(id) {
  const before = layer;
  layer = id;
  half = 'available';
  fillPanel(state);
  showPlates();
  if (id) { reveal(); panelElement.focus({ preventScroll: true }); }
  else $(`[data-enter="${before}"]`, panelElement).focus({ preventScroll: true });
}

// ---- One state, shown everywhere --------------------------------------------
function show(next) {
  const before = state, focused = document.activeElement, hadFocus = panelElement.contains(focused);
  state = next;
  stage.classList.toggle('is-open', !!sectionOf(state));
  fillPanel(before);
  showFlat(stage, state);
  showPlates();
  document.querySelectorAll('button[data-domain]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.domain === state.domain));
  document.querySelectorAll('button[data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === state.view));
  menus.say();
  document.querySelectorAll('#stacks-labels [data-part]').forEach((b) => b.setAttribute('aria-current', b.dataset.part === state.part));
  document.querySelectorAll('[data-form-note]').forEach((n) => { n.hidden = state.view === 'between' || n.dataset.formNote !== state.domain; });
  document.querySelectorAll('[data-room-note]').forEach((n) => { n.hidden = n.dataset.roomNote !== state.view; });
  document.querySelectorAll('.lang-btn').forEach((a) => a.setAttribute('href', a.getAttribute('href').split('#')[0] + toHash(state, cat)));
  // What had the focus may be gone: with the panel, or with the options of another section.
  if (hadFocus && (panelElement.hidden || !panelElement.contains(document.activeElement))) (panelElement.hidden ? openerOf(before) : panelElement).focus({ preventScroll: true });
  // A sample form that this view does not offer cannot keep the focus either.
  else if (focused.closest('.sk-forms') && !focused.checkVisibility()) openerOf({ view: state.view }).focus({ preventScroll: true });
  room?.show(state);
}

// A choice by the visitor: a new step in the history. The panel takes the focus,
// unless the visitor is stepping through the sample forms.
function go(next, { focus = true } = {}) {
  if (toHash(next, cat) === toHash(state, cat)) return;
  history.pushState(ours(next), '', toHash(next, cat) || location.pathname + location.search);
  const newSection = sectionOf(next) !== sectionOf(state);
  // Closing the card of a tool opens nothing new.
  const opens = next.tool ? next.tool !== state.tool : next.option && toHash(next, cat) !== toHash({ ...state, tool: null }, cat);
  show(next);
  // For a counter of visits, where the site has one: an option or a tool was opened.
  if (opens) stage.dispatchEvent(new CustomEvent('stacks:went', { bubbles: true, detail: { hash: toHash(next, cat) } }));
  if (newSection && sectionOf(next)) { reveal(); if (focus) panelElement.focus({ preventScroll: true }); }
}

// A part opens on what it shows at that moment, so that the click never changes what is seen.
const open = (part) => go(openPart(state, part, cat, room?.shown(part)));

// Back to the whole room, or from a layer to the stack, with the focus where the visitor came from.
function leave({ closes = false } = {}) {
  if (!sectionOf(state)) return;
  if (layer && !state.tool) { openLayer(null); return; }
  // From one crossing between labs back to all eight. The close button closes the panel at once.
  if (state.view === 'between' && state.option && !state.tool && !closes) {
    const name = `[data-option="${state.option}"]`, places = [inPanel(state.option) ? $(name, panelElement) : null, $(`#stacks-crossings ${name}`), $(name, panelElement)];
    go(unchoose(state));
    places.find((e) => e?.checkVisibility())?.focus({ preventScroll: true });
    return;
  }
  const before = state;
  go(close(state, cat));
  if (before.tool) focusName(before.tool); else openerOf(before).focus({ preventScroll: true });
}

// Where the focus goes when a crossing closes: to its name in the panel, if it was chosen there, or if on a phone the one in the picture is out of view.
const inPanel = (option) => !!crossedAt?.closest('#stacks-panel') || (innerWidth <= 760 && !inView($(`#stacks-crossings [data-option="${option}"]`)));

// Back on the name that a card was opened from.
function focusName(tool) { (panel.nameOf(tool) ?? panelElement).focus({ preventScroll: true }); }

// Brings the stage up when the panel would start too low to be noticed.
function reveal(behavior = calm() ? 'instant' : 'smooth') {
  const css = getComputedStyle(document.documentElement);
  const top = parseFloat(css.getPropertyValue('--shell-top')) || 0;
  const bottom = innerHeight - (parseFloat(css.getPropertyValue('--shell-bottom')) || 0);
  // On a phone the view stands above the picture and makes way, so that more of the panel is seen.
  const first = innerWidth <= 760 && sectionOf(state) ? $('.sk-scene') : stage;
  if (stage.getBoundingClientRect().top < top || panelElement.getBoundingClientRect().top > bottom - 240) first.scrollIntoView({ block: 'start', behavior });
}

// A press on a sign in the picture, on a name over it or beside them.
function pictured(work) { inPicture = true; try { work(); } finally { inPicture = false; } }

// A finger on a name in the picture, on a phone, where the text stands under the picture. If that text would begin below the
// screen, the page moves until its heading stands in the lower part, with as much of the picture above it as fits.
const LOWER = 200, GENTLY = 450; // px that the heading stands above the lower bar, and ms
function tapped(work) {
  if (!finger || innerWidth > 760) { work(); return; }
  const section = () => `${sectionOf(state)} ${layer}`, was = section(), from = scrollY, to = (top, behavior = 'instant') => scrollTo({ top, behavior });
  work();
  const heading = !sectionOf(state) || (state.view === 'computation' && !layer) ? null : $(state.view === 'between' ? '.sk-opt.is-open .sk-oh' : 'h2', panelElement);
  if (!heading) return; // something was closed
  settled = performance.now() + GENTLY;
  if (section() !== was) reveal('instant'); // where the page goes in any case
  const base = scrollY;
  const lower = innerHeight - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--shell-bottom')) || 0);
  const below = heading.getBoundingClientRect().bottom + 24 > lower;
  // What folds above the heading moves it meanwhile, so its place is asked for again at every picture.
  const goal = () => below ? Math.max(base, scrollY + heading.getBoundingClientRect().top - lower + LOWER) : base;
  if (calm()) { to(goal()); return; }
  to(from);
  const begun = performance.now(), stop = new AbortController();
  for (const kind of ['wheel', 'touchmove', 'keydown']) addEventListener(kind, () => stop.abort(), { signal: stop.signal, passive: true });
  requestAnimationFrame(function next() {
    const p = Math.min(1, (performance.now() - begun) / GENTLY);
    if (stop.signal.aborted) return;
    to(from + (goal() - from) * p * p * (3 - 2 * p));
    if (p < 1) requestAnimationFrame(next); else stop.abort();
  });
}

// The room is fetched once the text is in the page and the stage is in view. Until it is there the stage says that it is
// loading. The flat drawing shows only where the room cannot come, or takes too long (StacksBody.astro).
const showDrawing = () => $('.sk-scene').classList.remove('is-loading');
const letGo = () => { room = stage.room = null; showDrawing(); };
async function fetchRoom() {
  if (!webglOf($('#stacks-canvas'))) { letGo(); return; }
  const { createRoom } = await import('./room/index.js');
  renewWebgl($('#stacks-canvas'));
  stage.room = await createRoom(stage, { onLost: letGo, only: 'gaps' in stage.dataset ? cat : null }); // on the stage for the browser checks
  room = stage.room;
  if (!room) showDrawing();
  room?.show(state);
  showPlates();
}
function awaitRoom() {
  new IntersectionObserver((entries, sight) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    sight.disconnect();
    fetchRoom().catch((e) => { letGo(); freeWebgl($('#stacks-canvas')); console.warn('The 3D room could not be loaded; the flat drawing takes its place.', e); });
  }).observe(stage);
}

// ---- What the visitor does -----------------------------------------------------
const nameAt = (e) => e.target.closest?.('#stacks-labels [data-part], #stacks-layers [data-layer], #stacks-crossings [data-option], #stacks-canvas') ?? null;
addEventListener('pointerdown', (e) => { finger = e.pointerType === 'touch'; early = performance.now() < settled; pressed = nameAt(e); }, true);
// While the picture moves after a tap, a second one would hit what has just come under the finger, so it does not count, on
// a name, a filter or the text. Nor does one that goes down on one name and up on another. A press without a finger's place (`detail` 0) comes from the keyboard or a reader.
addEventListener('click', (e) => { if (finger && e.detail && (early ? stage.contains(e.target) : nameAt(e) && nameAt(e) !== pressed)) { e.preventDefault(); e.stopPropagation(); } }, true);
addEventListener('keydown', () => { finger = false; }, true);
document.addEventListener('click', (e) => {
  const { target } = e;
  const view = target.closest('button[data-view]'), option = target.closest('button[data-option]');
  const part = target.closest('#stacks-stage [data-part]');
  const language = target.closest('.lang-btn'), tab = target.closest('[role="tab"]');
  const name = !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) && target.closest('main a[href^="#tool-"]');
  const domain = target.closest('button[data-domain]'), plate = target.closest('#stacks-layers [data-layer]'), enter = target.closest('[data-enter]');
  if (domain) { go(setDomain(state, domain.dataset.domain, cat), { focus: false }); menus.close(); }
  else if (plate) tapped(() => toggleLayer(plate.dataset.layer));
  else if (enter) openLayer(enter.dataset.enter);
  else if (tab) showHalf(tab.dataset.tab);
  else if (name) {
    e.preventDefault();
    const next = openTool(state, name.hash.slice(6), cat);
    if (toHash(next, cat) === toHash(state, cat)) { reveal(); panelElement.focus({ preventScroll: true }); } else go(next);
  }
  else if (view) { go(setView(state, view.dataset.view, cat)); menus.close(); }
  // The crossing that is chosen already: back to all eight.
  else if (option) {
    const pick = () => go(state.view === 'between' && !state.tool && option.dataset.option === state.option ? unchoose(state) : choose(state, option.dataset.option, cat));
    crossedAt = option;
    if (!option.closest('#stacks-crossings')) pick(); else if (e.detail) pictured(() => tapped(pick)); else tapped(pick); // `detail` 0: a key, whose focus is kept in view
  }
  else if (part) tapped(() => open(part.dataset.part));
  else if (target.closest('[data-close]')) leave({ closes: true });
  // Between labs a click beside the signs, which are small, closes what is chosen and never the view.
  else if (target.closest('.sk-scene') && !target.closest('button') && !menus.spent() && (state.view !== 'between' || state.option || state.tool)) pictured(leave);
  // The current language with an open choice is this very address: following it would jump to the list.
  else if (language && location.hash && language.href === location.href) e.preventDefault();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') leave(); });
stage.addEventListener('stacks:open', (e) => tapped(() => open(e.detail.part)));
stage.addEventListener('stacks:layer', (e) => tapped(() => toggleLayer(e.detail.layer)));
stage.addEventListener('stacks:close', () => leave());
stage.addEventListener('stacks:cross', (e) => { crossedAt = null; pictured(() => tapped(() => go(e.detail.option === state.option ? unchoose(state) : choose(state, e.detail.option, cat)))); });

// ---- The address ----------------------------------------------------------------
// The blocks that fold below the frame have addresses too; the earlier ones of the lists lead to all tools.
const BLOCKS = { '#stacks-tools': '#stacks-tools', '#stacks-equipment': '#stacks-tools', '#stacks-list': '#stacks-tools', '#stacks-check': '#stacks-check' };
function openBlock(hash) {
  const block = BLOCKS[hash] && $(BLOCKS[hash]);
  if (!block) return;
  block.open = true;
  $('summary', block).scrollIntoView({ block: 'start', behavior: 'instant' }); // the block itself may have no box (display: contents)
}
// Without its id an item of the hidden list is no target: on a step through the history the browser would take the focus there.
list.querySelectorAll('[data-address]').forEach((n) => n.removeAttribute('id'));

addEventListener('popstate', (e) => {
  if (!e.state?.stacks) return;
  const { tool } = state;
  show(fromHash(location.hash, cat, e.state.domain, e.state.from));
  if (tool && !state.tool && sectionOf(state)) focusName(tool);
});
addEventListener('hashchange', () => {
  const asked = location.hash;
  if (history.state?.stacks) return;
  // A step without our mark is an address the visitor typed or followed.
  show(fromHash(location.hash, cat, state.domain));
  history.replaceState(ours(state), '');
  if (sectionOf(state)) reveal('instant');
  openBlock(asked);
});

const asked = location.hash;
show(fromHash(location.hash, cat, history.state?.domain, history.state?.from));
history.replaceState(ours(state), '');
const arrived = performance.getEntriesByType('navigation')[0]?.type === 'navigate';
if (sectionOf(state) && arrived) reveal('instant');
if (arrived) openBlock(asked);
stage.dataset.ready = '';
if (document.readyState === 'complete') awaitRoom(); else addEventListener('load', awaitRoom);
