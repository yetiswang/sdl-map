// The sample forms grow under the pointer, like the Dock of macOS: the nearest most, those beside it less. Only pictures
// and words are moved. The buttons and the bar keep their places, so nothing runs away from the pointer.
const MOST = 0.8, IN_GRID = 0.3; // how much larger the nearest gets; less in two columns, where a name stands beside each
const FOLLOW = 0.04, SETTLE = 0.055; // seconds: how closely it follows the pointer, and how fast it grows and comes back
const TAP = 220; // ms that a tapped one stays large
const ON_BUTTON = 1.4, BEAT = 450; // how large the sample on the closed menu gets after a tap in the menu, and for how long it moves
const GAP = 4; // pixels between a sample and its name that it may fill
const MARGIN = 7; // pixels that stay free at both ends of the bar; where that is too much, both get the same

// The share of the full growth at a distance, in places along the row: 1, then about 0.38, then about 0.11.
const shareAt = (d) => Math.exp(-1.3 * (Math.hypot(d, 0.3) - 0.3));
// In the row a sample left of the pointer grows to the left and one right of it to the right, so what is under it stays there.
const rightwards = (d) => { const t = Math.min(1, Math.max(0, (d + 1) / 2)); return t * t * (3 - 2 * t); };

export function createDock(menu, frame) {
  const choices = menu.querySelector('.sk-choices'), still = matchMedia('(prefers-reduced-motion: reduce)');
  const items = [...choices.querySelectorAll('.sk-choice')].map((button) => ({ button, sign: button.querySelector('.sk-sign'), name: button.querySelector('[data-name]'), grown: false }));
  const words = [...choices.querySelectorAll('.sk-title')]; // stands before the first sample and makes way to the left
  let place = 0, goal = 0, size = 0, wish = 0, last = 0, request = 0, most = MOST, timer = 0;

  const inOrder = () => items.filter(({ button }) => button.offsetWidth).sort((a, b) => a.button.offsetTop - b.button.offsetTop || a.button.offsetLeft - b.button.offsetLeft);
  const say = () => frame.dispatchEvent(new CustomEvent('stacks:grow')); // the room draws them at their size
  function draw() {
    const row = inOrder(), beside = menu.classList.contains('is-standing'), grid = !beside && getComputedStyle(choices).display === 'grid', base = row[0]?.sign.offsetWidth ?? 0;
    const starts = words.map((word) => word.offsetWidth ? row.findIndex(({ button }) => button.offsetLeft > word.offsetLeft) : -1), ways = words.map(() => 0);
    let changed = false;
    // How far each one is pushed, and by how much the whole row gives way so that the words at its ends stay in the bar.
    const pushed = row.map((item, i) => {
      const away = i - place, more = size * most * (grid ? Number(i === Math.round(place)) : shareAt(away)), extra = base * more;
      const right = extra * (beside ? rightwards(away) : 0.5);
      return { more, extra, right, aside: beside ? Math.max(0, right - GAP) : 0 };
    });
    let back = 0;
    if (beside && row.length) {
      const { button, name } = row.at(-1), first = words.find((word) => word.offsetWidth);
      const after = menu.clientWidth - button.offsetLeft - name.offsetLeft - name.offsetWidth - pushed.at(-1).aside;
      const before = first ? first.offsetLeft - Math.max(0, pushed[0].extra - pushed[0].right - GAP) : Infinity;
      back = before + after < 2 * MARGIN ? (after - before) / 2 : Math.min(Math.max(0, MARGIN - before), after - MARGIN);
    }
    if (!row.length) size = wish = 0;
    // One that is not shown would come back half grown.
    for (const item of items) if (!row.includes(item)) {
      item.sign.style.transform = item.name.style.transform = '';
      changed ||= item.grown;
      item.grown = false;
      item.sign.classList.remove('is-grown');
    }
    row.forEach((item, i) => {
      const { more, extra, right, aside } = pushed[i];
      item.sign.style.transform = more || back ? `translateX(${(back + right - extra / 2).toFixed(2)}px) scale(${(1 + more).toFixed(4)})` : '';
      item.name.style.transform = aside || back ? `translateX(${(back + aside).toFixed(2)}px)` : '';
      const word = starts.indexOf(i);
      if (beside && word >= 0) ways[word] = Math.max(0, extra - right - GAP);
      if (item.grown !== more > 0.01) { item.grown = more > 0.01; item.sign.classList.toggle('is-grown', item.grown); changed = true; }
    });
    words.forEach((word, i) => { word.style.transform = ways[i] || back ? `translateX(${(back - ways[i]).toFixed(2)}px)` : ''; });
    if (changed) say();
  }
  function step(now) {
    request = 0;
    const seconds = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    place += (goal - place) * (1 - Math.exp(-seconds / FOLLOW));
    size += (wish - size) * (1 - Math.exp(-seconds / SETTLE));
    if (Math.abs(goal - place) < 0.002) place = goal;
    if (Math.abs(wish - size) < 0.006) size = wish;
    draw();
    if (place !== goal || size !== wish) wake(); else last = 0;
  }
  const wake = () => { request ||= requestAnimationFrame(step); };
  function to(at, large = MOST) {
    if (still.matches) return;
    if (!size) place = at;
    [goal, wish, most] = [at, 1, large];
    wake();
  }
  function rest() {
    clearTimeout(timer);
    wish = 0;
    if (size || request) wake();
  }
  // Where along the row a place in the window is: near the middle of a button it counts as its middle.
  function along(x) {
    const boxes = inOrder().map(({ button }) => button.getBoundingClientRect()), next = boxes.findIndex((b) => x < b.right);
    const i = next < 0 ? boxes.length - 1 : next, { left, right } = boxes[i], off = Math.min(0.5, Math.max(-0.5, (x - left) / (right - left) - 0.5));
    return i + 4 * off ** 3;
  }
  const focused = () => { const i = inOrder().findIndex(({ button }) => button.matches(':focus-visible')); if (i < 0) rest(); else to(i, growthHere()); };
  const inGrid = () => !menu.classList.contains('is-standing') && getComputedStyle(choices).display === 'grid';
  const growthHere = () => inGrid() ? IN_GRID : MOST;

  menu.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    if (e.target.closest('.sk-head') || !choices.offsetWidth) { rest(); return; }
    const on = inGrid() ? inOrder().findIndex(({ button }) => button === e.target.closest('.sk-choice')) : along(e.clientX);
    if (on < 0 && inGrid()) rest(); else to(on, growthHere());
  });
  menu.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') focused(); });
  choices.addEventListener('focusin', focused);
  choices.addEventListener('focusout', rest);
  // The menu closes with the choice, so the sample that stays, on its button, grows and settles.
  const button = menu.querySelector('.sk-head .sk-sign');
  let beating = null;
  function beat() {
    if (still.matches) return;
    beating?.cancel();
    button.classList.add('is-grown');
    say();
    beating = button.animate([{ transform: 'none' }, { transform: `scale(${ON_BUTTON})`, offset: 0.4 }, { transform: 'none' }], { duration: BEAT, easing: 'ease-in-out' });
    beating.onfinish = () => { button.classList.remove('is-grown'); say(); };
  }
  let finger = false;
  menu.addEventListener('pointerdown', (e) => { finger = e.pointerType === 'touch'; });
  choices.addEventListener('click', (e) => {
    const i = finger ? inOrder().findIndex(({ button }) => button === e.target.closest('.sk-choice')) : -1;
    if (i < 0) return;
    if (!menu.classList.contains('is-standing')) { beat(); return; }
    to(i);
    clearTimeout(timer);
    timer = setTimeout(rest, TAP);
  });
  new ResizeObserver(() => { if (!choices.offsetWidth && size) draw(); }).observe(choices); // closed under a pointer at rest
  still.addEventListener('change', () => { if (still.matches) { [size, wish] = [0, 0]; draw(); } });
}
