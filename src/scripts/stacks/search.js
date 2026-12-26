// The search below the frame, over the cards of all tools and equipment. A combobox: the focus stays in the field, and
// the arrow keys go through the suggestions. A choice follows the link of that name in the list A to Z, so the card opens
// as it does from every other name (page.js).
const plain = (text) => text.normalize('NFKD').replace(/\p{M}/gu, '').replaceAll('\u03c7', 'x').toLowerCase();
const tight = (text) => plain(text).replace(/[^\p{L}\p{N}+#]/gu, ''); // "OT2" finds OT-2, and "C++" is no C

const HAN = /\p{Script=Han}/u;

/** The items that hold every word of the query in their name, other names, maker or kind; those whose name begins with it come first.
 * A translated tool is also found by its English name and maker, and every tool by the usual names of its kind (usual-names.js):
 * all these stand among the other names. Those that only say it in
 * their description (`what`) come last: many names are codes, and only the description says that it is a robot arm. */
export function find(items, query) {
  const words = plain(query).split(/\s+/).map(tight).filter(Boolean), whole = tight(query);
  if (!whole) return [];
  const rank = ({ name, more, what = '' }) => {
    if (tight(name).startsWith(whole)) return 0;
    const starts = (text) => plain(text).split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(whole));
    if (starts(name)) return 1;
    if (more.some((text) => tight(text).startsWith(whole) || starts(text))) return 2;
    // One letter within a word says nothing, but one Chinese character is a word.
    if (whole.length < 2 && !HAN.test(whole)) return 9;
    const all = [name, ...more].map(tight);
    if (all.some((text) => text.includes(whole)) || words.every((word) => all.some((text) => text.includes(word)))) return 3;
    const says = plain(what), heads = says.split(/[^\p{L}\p{N}]+/u);
    return words.every((word) => HAN.test(word) ? tight(says).includes(word) : word.length > 2 && heads.some((head) => head.startsWith(word))) ? 4 : 9;
  };
  return items.map((item) => ({ item, at: rank(item) })).filter(({ at }) => at < 9)
    .sort((a, b) => a.at - b.at || a.item.name.localeCompare(b.item.name, 'en')).map(({ item }) => item);
}

const root = globalThis.document?.querySelector('#stacks-search');
if (root) {
  const [input, list, none, count, says] = ['input', 'ul', '[data-none]', '[data-count]', '[data-says]'].map((sel) => root.querySelector(sel));
  let items, found = [], at = -1;
  const langOf = (node) => node.lang && { lang: node.lang }; // none on a translated text
  const read = () => [...document.querySelectorAll('#stacks-list .sk-tool')].map((card) => ({
    id: card.dataset.address, name: card.querySelector('[data-title]').textContent, what: card.querySelector('.sk-lead').textContent, nameLang: langOf(card.querySelector('[data-title]')), whatLang: langOf(card.querySelector('.sk-lead p')),
    more: [card.dataset.english ?? '', card.dataset.aka ?? '', ...card.dataset.usual?.split(', ') ?? [], card.dataset.by, card.querySelector('.sk-tool-links .sk-tag').textContent],
  }));
  const mark = (next) => {
    at = next;
    [...list.children].forEach((row, i) => row.setAttribute('aria-selected', i === at));
    if (at < 0) input.removeAttribute('aria-activedescendant'); else input.setAttribute('aria-activedescendant', list.children[at].id);
    // Only the list scrolls, never the page.
    const row = list.children[at], edge = 6;
    if (row) list.scrollTop = Math.min(row.offsetTop - edge, Math.max(list.scrollTop, row.offsetTop + row.offsetHeight + edge - list.clientHeight));
  };
  const row = ({ name, what, nameLang, whatLang }, i) => {
    const li = Object.assign(document.createElement('li'), { id: `stacks-found-${i}`, role: 'option' });
    li.append(Object.assign(document.createElement('b'), { textContent: name, ...nameLang }), ' ', Object.assign(document.createElement('span'), { textContent: what, ...whatLang }));
    return li;
  };
  const show = (next) => {
    found = next;
    list.replaceChildren(...found.map(row));
    list.hidden = !found.length;
    input.ariaExpanded = !!found.length;
    // The first is marked at once, so that Enter takes what is seen and read out.
    mark(found.length ? 0 : -1);
    says.textContent = found.length ? count.textContent.replace('{n}', found.length) : '';
    if (found.length) list.scrollIntoView({ block: 'nearest' });
  };
  const look = () => {
    show(find(items ??= read(), input.value));
    none.hidden = !!found.length || !input.value.trim();
  };
  const choose = ({ id }) => {
    input.value = '';
    show([]);
    document.querySelector(`#stacks-tools a[href="#${id}"]`).click();
  };

  root.hidden = false; // no field without this script
  if (innerWidth < 480) input.placeholder = input.dataset.short; // the whole label would be cut; it stays the name of the field
  input.addEventListener('input', look);
  input.addEventListener('focus', look);
  input.addEventListener('blur', () => show([]));
  input.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return; // Enter ends a word in an input method; Safari tells it by the key code only
    const last = found.length - 1, to = { ArrowDown: at === last ? 0 : at + 1, ArrowUp: at <= 0 ? last : at - 1 }[e.key];
    if (to !== undefined) { e.preventDefault(); if (!found.length) look(); else mark(to); }
    else if (e.key === 'Enter' && found.length) { e.preventDefault(); choose(found[at]); }
    // Escape closes the suggestions, then empties the field; only then it is meant for the panel.
    else if (e.key === 'Escape' && (found.length || input.value)) {
      e.preventDefault(); e.stopPropagation();
      if (found.length) show([]); else { input.value = ''; look(); }
    }
  });
  list.addEventListener('mousedown', (e) => e.preventDefault()); // the focus stays in the field
  list.addEventListener('click', ({ target }) => { const li = target.closest('li'); if (li) choose(found[[...list.children].indexOf(li)]); });
}
