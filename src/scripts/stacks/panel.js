// The panel over the right side of the room: a head with one question, and under it a list of options of which one is
// open. It is built from the plain list (StacksList.astro), so each text exists once. What is folded away opens in place.
// The focus and the state change at once; only what is seen takes time. What leaves is a copy (a "ghost") that
// fades and goes, so a quick second click never finds a panel that is half open.
import { inReadingOrder, saysMore } from './tools.js';

const COME = 350, GO = 200, FADE = 180; // ms: opening, closing, one text over another
const LATER = 90, APART = 60, MOST = 7; // ms before the first block follows, between two blocks, and how many follow one by one
const OFF = 36; // px that the panel slides
const FOLDS = 340; // ms, as in the style sheet (StacksBody.astro)

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const beside = matchMedia('(min-width: 981px)'); // the panel floats over the room; on a smaller screen it stands under it
const phone = matchMedia('(max-width: 760px)'); // the picture is tall, and the names stand in rows under it

function make(tag, { data = {}, aria = {}, ...props } = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  Object.assign(node.dataset, data);
  for (const [name, value] of Object.entries(aria)) node.setAttribute(`aria-${name}`, value);
  node.append(...children.filter(Boolean));
  return node;
}
const clone = (node) => node?.cloneNode(true);
const clones = (nodes) => [...nodes].map(clone);

// What the two bars of the page leave free, from the upper edge of the window.
function free() {
  const css = getComputedStyle(document.documentElement), bar = (name) => parseFloat(css.getPropertyValue(name)) || 0;
  return [bar('--shell-top'), innerHeight - bar('--shell-bottom')];
}
/** Whether all of it can be seen between the two bars. */
export function inView(node) {
  const { top, bottom } = node.getBoundingClientRect(), [first, last] = free();
  return top >= first && bottom <= last;
}

/** @param opened called with the section when it has been put into the panel */
export function createPanel(panel, list, { opened }) {
  const words = Object.fromEntries([...document.querySelectorAll('#stacks-words [data-word]')].map((n) => [n.dataset.word, n.textContent])), $ = (sel, root = panel) => root.querySelector(sel);
  const title = $('h2'), lead = $('.sk-lead'), closer = $('[data-close]'), body = $('.sk-scroll');
  const listItem = (address) => list.querySelector(`[data-address="${address}"]`);
  let key = null, chosen = null, folds = 0, ghost = null, pressed = null, below = null; // pressed: the option just clicked in the panel; below: the section that lies under a card

  // ---- What folds ----------------------------------------------------------------
  const unfolding = (id, ...content) => make('div', { className: 'sk-unfold', id }, make('div', {}, ...content));
  function fold(label, ...content) {
    const id = `stacks-fold-${++folds}`;
    return [make('button', { type: 'button', className: 'sk-more', data: { fold: '' }, aria: { expanded: false, controls: id } }, make('span', { textContent: label }), make('i', { className: 'sk-turn' })), unfolding(id, ...content)];
  }
  function set(button, open) {
    button.setAttribute('aria-expanded', open);
    const option = button.closest('.sk-opt');
    if (!option || !button.matches('.sk-oh')) return;
    option.classList.toggle('is-open', open);
    if (!open) option.querySelectorAll('[data-fold]').forEach((b) => b.setAttribute('aria-expanded', false));
  }
  // The one that the room shows, open or folded.
  function choose(option) {
    chosen = option;
    body.querySelectorAll('[data-option]').forEach((b) => { if (b.dataset.option === option) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  }
  // Between labs on a phone the chosen crossing stands first, right under the picture; the others follow in their usual order.
  // What has the focus stays in the document and the others move around it, because a node that moves loses the focus.
  let usual = []; // the crossings, as they were built
  function arrange(button) {
    if (!usual[0]?.isConnected) return;
    const first = phone.matches ? button?.closest('.sk-opt') : null, order = first ? [first, ...usual.filter((o) => o !== first)] : usual;
    if (order.every((o, i) => o === o.parentElement.children[i])) return;
    const still = order.find((o) => o.contains(document.activeElement)) ?? first ?? order[0], at = order.indexOf(still);
    still.before(...order.slice(0, at));
    still.after(...order.slice(at + 1));
  }
  phone.addEventListener('change', () => arrange(body.querySelector('.sk-opt.is-open .sk-oh')));
  // One option is open at a time. What folds above the one that was clicked would carry it away, so it is held in its place.
  // One that was chosen in the room, low in a panel beside it, comes up to where it can be read.
  function openOnly(button, comes, keeps) {
    const all = [...panel.querySelectorAll('.sk-oh')], scroller = beside.matches ? body : document.scrollingElement;
    const held = button ?? (key?.startsWith('between') && phone.matches ? body.querySelector('.sk-opt.is-open .sk-oh') : null), at = () => held.getBoundingClientRect().top, from = held ? at() : 0;
    const { top, height } = body.getBoundingClientRect(), begun = performance.now();
    let to = comes && beside.matches && (from > top + height / 2 || from < top) ? top + 8 : from;
    arrange(button);
    all.forEach((b) => set(b, b === button));
    // Between labs the page stays where it is, as long as the rooms are in view or the choice was made there (page.js moves it for a finger).
    // One that closes and keeps the focus is held all the same, and in view, if its usual place lies out of view.
    const away = !button && keeps && held && !inView(held);
    if (away) { const [first, last] = free(); to = Math.max(first + 8, Math.min(from, last - held.offsetHeight - 8)); }
    if (!held || (!away && key.startsWith('between') && !beside.matches && ((button && comes) || document.querySelector('.sk-scene').getBoundingClientRect().bottom > 200))) return;
    const hold = () => { const p = calm() ? 1 : Math.min(1, (performance.now() - begun) / FOLDS); scroller.scrollBy({ top: at() - from - (to - from) * p * p * (3 - 2 * p), behavior: 'instant' }); };
    hold();
    if (calm()) return;
    const until = performance.now() + FOLDS + 60, stop = new AbortController();
    // Not the key that closed it, which is still on its way to the window.
    for (const kind of ['wheel', 'touchmove', 'keydown']) addEventListener(kind, (e) => { if (e.timeStamp > begun) stop.abort(); }, { signal: stop.signal, passive: true });
    (function next() {
      if (!held.isConnected) stop.abort();
      if (stop.signal.aborted) return;
      hold();
      if (performance.now() < until) requestAnimationFrame(next); else stop.abort();
    })();
  }

  // ---- Papers and tools -------------------------------------------------------------
  // A text taken out of the list keeps the mark of a researched text that is still in English; a short one has it unless it is translated.
  const said = (node, textContent = node.textContent) => ({ textContent, ...(node.closest('[lang]').lang === 'en' && { lang: 'en' }) });
  const shortly = ({ dataset }) => ({ textContent: dataset.short, ...(!('translated' in dataset) && { lang: 'en' }) });
  // What was done in one sentence, and small below it where that stands.
  function paper(item, ...tags) {
    const source = $('.sk-source', item), text = item.dataset.short ? make('p', shortly(item)) : clone($('p', item));
    text.querySelectorAll('.sk-tag').forEach((n) => n.remove());
    const places = [...item.querySelectorAll('.sk-map a')].map((a) => {
      const link = clone(a), [before, after] = words.onMap.split('{name}'), name = make('span', { textContent: a.textContent });
      if (link.lang) { name.lang = link.lang; link.removeAttribute('lang'); }
      link.replaceChildren(before, name, after);
      return link;
    }).concat(clones(item.querySelectorAll(':scope > .sk-map [data-lab]')));
    return make('li', { className: 'sk-paper' }, text, make('div', { className: 'sk-src' }, clone(source), clone($('.sk-form', item)), ...clones(item.querySelectorAll(':scope > .sk-also-source')),
      'loop' in item.dataset && make('span', { className: 'sk-loop', textContent: words.closedLoop }), ...tags, places.length && make('span', { className: 'sk-map' }, ...places)));
  }
  const ordered = (items) => inReadingOrder(items.map((item) => ({ item, year: +item.dataset.year, loop: 'loop' in item.dataset }))).map(({ item }) => item);
  // The key paper, and the others folded.
  function papers(items, build = paper) {
    const [first, ...rest] = ordered(items).map((item) => build(item));
    return [make('ul', { className: 'sk-papers' }, first), ...(rest.length ? fold(rest.length === 1 ? words.morePaper : words.morePapers.replace('{n}', rest.length), make('ul', { className: 'sk-papers' }, ...rest)) : [])];
  }
  // The full texts of an option, folded: what it is, and what each paper did, as far as the short texts leave something out.
  // Below them the day of the check; where there is nothing to fold, that day stands by itself.
  function details(article, items) {
    const longer = (item) => item.dataset.saysMore ? item.dataset.saysMore === 'true' : saysMore($('p', item).textContent, item.dataset.short);
    const full = ordered(items).filter(longer).map((item) => make('li', { className: 'sk-paper' }, clone($('p', item)), make('div', { className: 'sk-src' }, clone($('.sk-source', item)))));
    // Whether the description says more is decided against the English explainer, in every language (StacksList.astro).
    const about = 'longer' in article.dataset && make('p', said($('[data-text]', article)));
    return about || full.length ? fold(words.details, make('div', { className: 'sk-details' }, about, full.length > 0 && make('ul', {}, ...full), clone($('.sk-checked', article)))) : [make('div', { className: 'sk-details' }, clone($('.sk-checked', article)))];
  }
  // Beside the name of a tool: its maker, or what it is, and where the maker is from, if the data says so.
  function who({ by, maker, origin }) {
    const name = { textContent: by, ...(maker !== undefined && { lang: 'en' }) };
    return origin ? make('span', {}, make('span', name), `\u00a0\u00b7 ${origin}`) : make('span', name);
  }
  // Names on the left, which lead to the page of the tool; its maker, or what it is, on the right.
  function rows(ids) {
    return ids.length > 0 && make('ul', { className: 'sk-rows' }, ...ids.map((id) => {
      const card = listItem(`tool-${id}`);
      return make('li', {}, make('a', { href: `#tool-${id}`, ...said($('[data-title]', card)) }), who(card.dataset));
    }));
  }
  const placed = (groups) => [['inside'], ['unstated', words.placeUnstated], ['apart', words.placeApart]].filter(([place]) => groups[place]?.length)
    .flatMap(([place, label]) => [label && make('p', { className: 'sk-quiet', textContent: label }), rows(groups[place])]);
  const idsIn = (root) => [...(root?.querySelectorAll('a') ?? [])].map((a) => a.hash.slice(6));

  // Everything the part names that belongs to none of the papers above.
  function moreTools(section, shown) {
    const named = $('.sk-named', section), left = (ids) => ids.filter((id) => !shown.has(id));
    const kits = [...named.querySelectorAll('.sk-kit')].map((kit) => {
      const groups = { inside: left(idsIn($(':scope > .sk-names', kit))), ...Object.fromEntries(['unstated', 'apart'].map((place) => [place, left(idsIn($(`[data-ran="${place}"]`, kit)))])) };
      return Object.values(groups).flat().length ? fold($('h4', kit).textContent, ...placed(groups)) : [];
    }).flat();
    const tools = rows(left(idsIn($(':scope > .sk-names', named))));
    return tools || kits.length ? fold(words.moreTools, tools, ...kits, kits.length > 0 && make('p', { className: 'sk-quiet', textContent: words.notAdvice })) : [];
  }

  // ---- The sections -------------------------------------------------------------------
  function option(name, short, content, data) {
    const id = `stacks-fold-${++folds}`;
    return make('li', { className: 'sk-opt' }, make('button', { type: 'button', className: 'sk-oh', data, aria: { expanded: false, controls: id } }, make('b', {}, name), short), unfolding(id, make('div', { className: 'sk-body' }, ...content)));
  }
  const options = (...items) => make('ul', { className: 'sk-opts' }, ...items);
  const last = (...content) => content.length > 0 && make('div', { className: 'sk-last' }, ...content);
  const explainer = (item, text) => item.dataset.short ? make('span', shortly(item)) : make('span', said(text));
  const asked = (text, lang) => make('p', { textContent: text, ...(lang && { lang }) });

  // What can pass between labs, read like a part: what works today, each with a few words; the full sentences and what was
  // published fold under "Details", the standards under their own name, and the announced programmes at the end.
  // The list leaves out what has nothing in it (StacksList.astro); that nothing is published is said once, in sight where nothing works today either.
  function between(section) {
    const items = [...section.querySelectorAll('article')].map((article) => {
      const today = [...article.querySelectorAll('[data-today] > li')], reported = ordered([...article.querySelectorAll('[data-papers] > li')]), standards = $(':scope > .sk-names', article);
      const none = clone($('h4 ~ .sk-quiet', article)), heading = (text) => make('p', { className: 'sk-quiet', textContent: text }), list = (items) => make('ul', { className: 'sk-papers' }, ...items);
      const brief = (item) => { const link = $('p > a', item), name = said($('b', item)); return make('li', {}, link ? Object.assign(clone(link), name) : make('b', name), make('span', shortly(item))); };
      const full = (item) => { const whole = paper(item); $('p', whole).replaceWith(clone($('p', item))); return whole; };
      return option($('h3', article).textContent, explainer(article), [
        ...(today.length ? [heading(words.usableToday), make('ul', { className: 'sk-rows is-brief' }, ...today.map(brief))] : reported.length ? [] : [none]),
        ...fold(words.details, make('div', { className: 'sk-details' }, make('p', said($('[data-text]', article))),
          ...(today.length ? [list(today.map(full))] : []), ...(today.length || reported.length ? [heading(words.publishedBetween), reported.length ? list(reported.map((item) => paper(item))) : none] : []), clone($('.sk-checked', article)))),
        ...(standards ? fold(words.toolsStandards, rows(idsIn(standards))) : []),
      ], { option: article.dataset.address.slice('between-'.length) });
    });
    const announced = $('.sk-foot details', section);
    usual = items;
    return {
      name: [clone($('[data-title]', section))], lead: [asked(section.dataset.question)],
      blocks: [options(...items), last(...(announced ? fold($('summary', announced).textContent, ...clones(announced.children).slice(1)) : []), ...fold(words.howToRead, make('div', { className: 'sk-reading' }, ...clones($('.sk-lead', section).children))))],
    };
  }

  // A part of the lab.
  function part(section, id) {
    const shown = new Set(), items = [...section.querySelectorAll('article')].map((article) => {
      const items = [...article.querySelectorAll('[data-papers] > li')], content = items.length ? papers(items) : [clone($('h4 ~ .sk-quiet', article))];
      content.push(...details(article, items));
      if (article.dataset.cited) {
        const { named, ...groups } = JSON.parse(article.dataset.cited), equipment = Object.values(groups).flat();
        for (const tool of [...named, ...equipment]) shown.add(tool);
        if (named.length || equipment.length) content.push(...fold(named.length ? words.toolsNamed : words.equipmentHere, rows(named), ...placed(groups)));
      }
      return option($('h3', article).textContent, explainer(article, $('[data-text]', article)), content, { option: article.dataset.address.slice(id.length + 1) });
    });
    const { step, question, translated } = section.dataset, makers = $('[data-makers]', section);
    return {
      name: [step && make('i', { className: `sk-dot is-${step}`, ariaHidden: 'true' }), clone($('[data-title]', section))],
      lead: question ? [asked(question, translated === undefined && 'en')] : clones($('.sk-lead', section).children),
      blocks: [items.length ? options(...items) : clone($('[data-none]', section)), last(...moreTools(section, shown),
        ...(makers ? fold($('summary', makers).textContent, make('ul', { className: 'sk-papers' }, ...[...makers.querySelectorAll('li')].map((item) => paper(item))), clone($('.sk-checked', makers))) : []), ...clones(section.querySelectorAll('[data-worldwide]')))],
    };
  }

  // Computation: the papers that used it, and the seven layers, each of which opens as a section of its own.
  function computation(section) {
    const half = (id) => $(`[data-half="${id}"]`, section), notes = (id) => [...clones(half(id).querySelectorAll(':scope > .sk-quiet')), clone($(':scope > .sk-checked', half(id)))];
    const used = [...half('used').querySelectorAll('.sk-used > li')], tags = (item) => [...clones(item.querySelectorAll('.sk-tag')), clone($(':scope > .sk-quiet', item))];
    const layers = [...half('available').querySelectorAll('[data-layer]')].map((layer) => {
      const [name, names] = $('summary', layer).children;
      return make('li', {}, make('button', { type: 'button', className: 'sk-enter', data: { enter: layer.dataset.layer } }, make('span', {}, clone(name), clone(names)), make('i', { className: 'sk-turn' })));
    });
    const panes = { used: used.length ? papers(used, (item) => paper(item, ...tags(item))) : [clone($('.sk-used-empty', section))], available: [make('ul', { className: 'sk-layer-rows' }, ...layers)] };
    const names = { used: words.howUsed, available: words.available };
    const tabs = Object.keys(panes).map((id) => { const tab = make('button', { type: 'button', className: 'sk-pill', id: `stacks-tab-${id}`, textContent: names[id], data: { tab: id }, aria: { controls: `stacks-half-${id}` } }); tab.setAttribute('role', 'tab'); return tab; });
    const row = make('div', { className: 'sk-tabs', aria: { labelledby: title.id } }, ...tabs);
    row.setAttribute('role', 'tablist');
    const halves = Object.entries(panes).map(([id, content]) => { const pane = make('div', { id: `stacks-half-${id}`, tabIndex: 0, className: 'sk-half', data: { half: id }, aria: { labelledby: `stacks-tab-${id}` } }, ...content); pane.setAttribute('role', 'tabpanel'); return pane; });
    return {
      name: [clone($('[data-title]', section))], lead: [asked(words.computationQuestion)],
      blocks: [row, ...halves, last(...fold(words.howToRead, make('div', { className: 'sk-reading' }, ...clones($('.sk-lead', section).children), ...notes('used'), ...notes('available'))))],
    };
  }
  function layer(section, id) {
    const from = $(`[data-layer="${id}"]`, section), half = from.closest('[data-half]');
    const entry = (item) => {
      const [text, learned] = $('p', item).children, name = $('b', text).textContent.replace(/\.$/, ''), full = text.textContent.slice($('b', text).textContent.length).trim();
      const labs = [...item.querySelectorAll('.sk-lab > li')], own = $(':scope > .sk-source', item);
      const content = [
        item.dataset.short && make('p', said(text, full)),
        ...(labs.length ? papers(labs) : []),
        own && make('div', { className: 'sk-src' }, clone($(':scope > .sk-kind', item)), clone(own), ...clones(item.querySelectorAll(':scope > .sk-map')), ...clones(item.querySelectorAll(':scope > .sk-also-source'))),
        ...clones(item.querySelectorAll('.sk-other')),
      ];
      return option(make('span', said($('b', text), name)), make('span', {}, make('span', item.dataset.short ? shortly(item) : said(text, full)), clone(learned)), content, { item: name });
    };
    const groups = [...from.querySelectorAll('[data-split]')].flatMap((group) => {
      const items = [...group.querySelectorAll('[data-item]')], empty = $('.sk-no-lab', group);
      return [make('div', { className: 'sk-group', data: { split: group.dataset.split ?? '' } }, clone($('h4', group)), clone(empty), items.length > 0 && options(...items.map(entry)))];
    });
    return {
      name: [make('span', { textContent: $('summary b', from).textContent })], lead: [make('p', { textContent: $(':scope > p', from).textContent })],
      blocks: [...(groups.length ? groups : [make('p', { className: 'sk-used-empty', textContent: words.noSource })]), last(...fold(words.howToRead, make('div', { className: 'sk-reading' }, ...clones(half.querySelectorAll(':scope > .sk-quiet')), clone($(':scope > .sk-checked', half)))))],
    };
  }
  const card = (item) => ({ name: [clone($('[data-title]', item))], lead: clones($('.sk-lead', item).children), blocks: [make('div', { className: 'sk-card' }, ...clones($('.sk-card', item).childNodes))] });

  // The address of a section, and of the layer within computation.
  const build = (id, within) => id.startsWith('tool-') ? card(listItem(id)) : within ? layer(listItem(id), within) : id.endsWith('-computation') ? computation(listItem(id)) : id === 'between' ? between(listItem(id)) : part(listItem(id), id);

  // ---- What moves ------------------------------------------------------------------------
  // What is in the panel, as a picture of itself that nobody can reach.
  function leave(ms, frames, whole) {
    ghost?.remove();
    ghost = panel.cloneNode(true);
    ghost.removeAttribute('id');
    ghost.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
    ghost.inert = true;
    ghost.ariaHidden = 'true';
    ghost.className = `sk-panel sk-ghost ${whole ? 'glass' : ''}`;
    const { scrollTop } = body, mine = ghost;
    panel.after(ghost);
    $('.sk-scroll', ghost).scrollTop = scrollTop;
    ghost.animate(frames, { duration: ms, easing: 'ease-in', fill: 'forwards' }).onfinish = () => { mine.remove(); if (ghost === mine) ghost = null; };
  }
  const looks = (node) => { const { opacity, transform } = getComputedStyle(node); return { opacity, transform }; };
  function follow() {
    [...body.querySelectorAll(':scope > :not(.sk-opts, .sk-group), .sk-opt')].filter((n) => !n.closest('[hidden]')).slice(0, MOST)
      .forEach((block, i) => block.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 400, delay: LATER + i * APART, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'backwards' }));
  }
  function come() {
    const from = ghost && beside.matches ? looks(ghost) : { opacity: 0, transform: beside.matches ? `translateX(${OFF}px)` : 'none' };
    ghost?.remove();
    ghost = null;
    if (calm()) return;
    panel.animate([from, { opacity: 1, transform: 'none' }], { duration: COME, easing: 'cubic-bezier(.2, .8, .2, 1)' });
    follow();
  }
  function go() {
    if (!calm()) {
      const now = looks(panel), high = `${panel.offsetHeight}px`;
      leave(GO, beside.matches ? [now, { opacity: 0, transform: `translateX(${OFF}px)` }] : [{ opacity: 1, height: high }, { opacity: 0, height: '0px' }], true);
    }
    panel.getAnimations().forEach((a) => a.cancel());
    panel.hidden = true;
  }
  // Another text in the same panel: the one fades over the other. Under the room the panel also grows or shrinks to its new height.
  function change(high) {
    if (calm()) return;
    for (const node of [$('.sk-panel-text'), body]) node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE, easing: 'ease-out' });
    if (!beside.matches && high !== panel.offsetHeight) panel.animate([{ height: `${high}px`, overflow: 'hidden' }, { height: `${panel.offsetHeight}px`, overflow: 'hidden' }], { duration: FOLDS, easing: 'cubic-bezier(.2, .8, .2, 1)' });
  }

  function put({ nodes, scroll }) {
    title.replaceChildren(...nodes.name);
    lead.replaceChildren(...nodes.lead);
    body.replaceChildren(...nodes.blocks);
    body.scrollTop = scroll;
  }

  panel.addEventListener('click', ({ target }) => {
    const folded = target.closest('[data-fold]'), entry = target.closest('[data-item]'), head = target.closest('[data-option]');
    pressed = head;
    if (folded) set(folded, folded.getAttribute('aria-expanded') !== 'true');
    // The option that is chosen already folds, and opens again; another one is a choice, which the page makes.
    // Between labs folding it goes back to all eight, which is a choice too.
    else if (entry || (head?.dataset.option === chosen && key !== 'between ')) { const button = entry ?? head; if (button.getAttribute('aria-expanded') === 'true') openOnly(null); else openOnly(button); }
  });

  return {
    /** Shows a section by its address, or none. `within` is the layer of computation that is open; `keeps`: what closes keeps the focus on its name here. */
    show(id, { within, option, tool, keeps }) {
      const next = id && `${id} ${within ?? ''}`, was = key;
      if (!next) { if (was) go(); [key, below, chosen] = [null, null, null]; return; }
      if (next !== was) {
        const high = panel.offsetHeight, scroll = body.scrollTop, moves = was && !calm();
        const kept = !tool && below?.key === next ? below : null;
        if (moves && beside.matches) leave(FADE, [{ opacity: 1 }, { opacity: 0 }], false);
        // What the visitor had unfolded under a card stays as it was.
        if (tool && was && !was.startsWith('tool-')) below = { key: was, scroll, chosen, nodes: { name: [...title.childNodes], lead: [...lead.childNodes], blocks: [...body.childNodes] } };
        else if (!tool) below = null;
        key = next;
        panel.hidden = false;
        put(kept ?? { nodes: Object.fromEntries(Object.entries(build(id, within)).map(([name, nodes]) => [name, nodes.filter(Boolean)])), scroll: 0 });
        const back = !!(tool || within);
        closer.classList.toggle('is-back', back);
        closer.ariaLabel = back ? words.back : words.close;
        chosen = kept?.chosen ?? null;
        const heads = [...body.querySelectorAll('.sk-oh')];
        if (!tool && !kept && heads.length) {
          choose(option);
          const first = heads.find((b) => b.dataset.option === option) ?? (id === 'between' ? null : heads[0]);
          if (first && id === 'between') openOnly(first, true); else if (first) set(first, true);
        }
        opened(id);
        if (was) change(high); else come();
      }
      if ((option || id === 'between') && !tool && option !== chosen) { choose(option); const button = option && body.querySelector(`[data-option="${option}"]`); openOnly(button, id === 'between' && button !== pressed, keeps); }
      pressed = null;
    },
    /** The name a card was opened from, with everything open that it stands in. */
    nameOf(tool) {
      const all = [...body.querySelectorAll(`a[href="#tool-${tool}"]`)], open = (n) => !n.closest('.sk-unfold') || n.checkVisibility({ visibilityProperty: true });
      const name = all.find(open) ?? all.find((n) => n.closest('.sk-opt.is-open')) ?? all.find((n) => !n.closest('.sk-opt')) ?? all[0];
      for (let at = name?.closest('.sk-unfold'); at; at = at.parentElement.closest('.sk-unfold')) {
        const button = at.previousElementSibling;
        if (button.matches('.sk-oh')) openOnly(button); else set(button, true);
      }
      return name;
    },
  };
}
