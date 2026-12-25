// The filters in the frame of the drawing (StacksMenus.astro): closed they show what is chosen, and they open to all
// choices by pointer, focus, click or tap. The layout changes at once; what is seen grows by clipping and fading, and
// can turn round halfway.
const INTENT = 120, LINGER = 260; // ms: until a menu opens under the pointer, and closes after the pointer has left
const APART = 25; // ms from one choice to the next
const STANDING = 1090; // from this width beside the panel on the sample forms stand open beside each other, if they fit

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function createMenu(menu) {
  const head = menu.querySelector('.sk-head'), pane = menu.querySelector('.sk-pane'), choices = menu.querySelector('.sk-choices');
  const buttons = [...choices.querySelectorAll('button')], enabled = () => buttons.filter((b) => !b.disabled);
  let open = false, standing = false, timer = 0, moving = [], byTab = false, entered = -Infinity;

  // The clip that leaves only the closed menu in view, measured now because the chosen name may have changed.
  function closedClip() {
    const look = (on) => { menu.classList.toggle('is-open', on); return menu.getBoundingClientRect(); };
    const small = look(false), large = look(true);
    return `inset(${small.top - large.top}px ${large.right - small.right}px ${large.bottom - small.bottom}px ${small.left - large.left}px round 12px)`;
  }
  // Where the row has to scroll, it ends in the middle of a choice, so that one sees that there is more.
  function endHalfway() {
    choices.style.maxWidth = '';
    choices.scrollLeft = 0;
    if (choices.scrollWidth <= choices.clientWidth + 1) return;
    const { left, right } = choices.getBoundingClientRect();
    const middles = buttons.map((b) => b.getBoundingClientRect()).map((b) => (b.left + b.right) / 2).filter((x) => x <= right);
    choices.style.maxWidth = `${Math.max(...middles) - left}px`;
    const chosen = buttons.find((b) => b.getAttribute('aria-pressed') === 'true');
    if (chosen) choices.scrollLeft = chosen.offsetLeft + chosen.offsetWidth - choices.clientWidth + 8; // no less than 0
  }
  function settle() {
    for (const animation of moving) animation.cancel();
    moving = [];
    menu.classList.toggle('is-open', open || standing);
  }
  function start() {
    const closed = closedClip(), duration = parseFloat(token('--t-slow')), easing = token('--ease-standard');
    // First as large as the menu, then as far as its shadow.
    const clip = [{ clipPath: closed }, { clipPath: 'inset(0px 0px 0px 0px round 12px)', offset: 0.85 }, { clipPath: 'inset(-60px -60px -60px -60px round 12px)' }], up = menu.classList.contains('sk-forms') ? 8 : -8;
    const shown = [...choices.children].filter((c) => c.checkVisibility()).sort((a, b) => a.offsetLeft - b.offsetLeft || a.offsetTop - b.offsetTop);
    const each = duration - APART * (shown.length - 1);
    moving = [
      pane.animate(clip, { duration, easing, fill: 'both' }),
      // All end together, so that all turn round together.
      ...shown.map((choice, i) => choice.animate([{ opacity: 0, transform: `translateY(${up}px)` }, { opacity: 1, transform: 'none' }], { duration: each, delay: i * APART, endDelay: duration - each - i * APART, easing, fill: 'both' })),
    ];
    moving[0].onfinish = settle;
  }
  function turn(to) {
    clearTimeout(timer);
    if (to === open || standing) return;
    open = to;
    pane.classList.toggle('is-read', open); // the choices are there to be read
    head.setAttribute('aria-expanded', open);
    if (moving.length) { for (const animation of moving) animation.reverse(); return; }
    if (open) { menu.classList.add('is-open'); endHalfway(); }
    if (calm()) settle(); else start();
    if (!open) for (const animation of moving) animation.reverse();
  }
  function focusChoice() {
    turn(true);
    (enabled().find((b) => b.getAttribute('aria-pressed') === 'true') ?? enabled()[0]).focus({ preventScroll: true });
  }

  menu.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'touch') return;
    clearTimeout(timer);
    timer = setTimeout(() => { entered = performance.now(); turn(true); }, INTENT);
  });
  menu.addEventListener('pointerleave', (e) => {
    clearTimeout(timer);
    if (e.pointerType !== 'touch') timer = setTimeout(() => { if (!menu.querySelector(':focus-visible')) turn(false); }, LINGER);
  });
  head.addEventListener('click', (e) => {
    if (!e.detail) focusChoice(); // by key
    else if (!open || performance.now() - entered > 400) turn(!open); // a click just after the pointer opened it does not close it
  });
  menu.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], all = enabled(), at = all.indexOf(e.target);
    if (!step && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    if (at < 0) { focusChoice(); return; }
    all[e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : (at + step + all.length) % all.length].focus();
  });
  document.addEventListener('keydown', (e) => { byTab = e.key === 'Tab'; if (byTab) setTimeout(() => { byTab = false; }); }, true);
  menu.addEventListener('focusin', (e) => { if (byTab && e.target === head) turn(true); });
  menu.addEventListener('focusout', (e) => { if (e.relatedTarget && !menu.contains(e.relatedTarget)) turn(false); });
  document.addEventListener('pointerdown', (e) => { if (!menu.contains(e.target)) turn(false); });

  return {
    buttons,
    isOpen: () => open,
    seat: (button) => open || standing ? button : head,
    /** Closes, with the focus back on the button when it was on a choice. */
    close() {
      if (!open) return;
      if (choices.contains(document.activeElement)) head.focus({ preventScroll: true });
      turn(false);
    },
    /** Whether all choices fit beside each other, with less space between them if need be. */
    fits(room) {
      menu.classList.add('is-standing', 'is-measured');
      const fit = [false, true].some((tight) => { menu.classList.toggle('is-tight', tight); return menu.getBoundingClientRect().width <= room; });
      menu.classList.remove('is-measured');
      menu.classList.toggle('is-standing', standing);
      return fit;
    },
    /** The closed button says what it is only where its longest name leaves room for that. A screen reader hears it anyway. */
    brief(room) {
      const said = head.querySelector('[data-chosen]'), now = said.textContent, was = menu.classList.contains('is-open');
      menu.classList.remove('is-brief', 'is-open', 'is-standing');
      menu.classList.add('is-measured');
      const wide = Math.max(...buttons.map((b) => { said.textContent = b.querySelector('[data-name]').textContent; return head.offsetWidth; }));
      said.textContent = now;
      menu.classList.remove('is-measured');
      menu.classList.toggle('is-standing', standing);
      menu.classList.toggle('is-open', was);
      menu.classList.toggle('is-brief', wide > room);
    },
    stand(to) {
      if (to === standing) return;
      choices.style.maxWidth = '';
      const focused = menu.contains(document.activeElement);
      clearTimeout(timer);
      [standing, open] = [to, false];
      pane.classList.remove('is-read');
      menu.classList.toggle('is-standing', to);
      head.setAttribute('aria-expanded', false);
      settle();
      if (focused) (to ? buttons.find((b) => b.getAttribute('aria-pressed') === 'true') : head).focus({ preventScroll: true });
    },
    /** What is chosen now stands on the closed menu. */
    say() {
      const chosen = buttons.find((b) => b.getAttribute('aria-pressed') === 'true'), sign = head.querySelector('.sk-sign');
      if (!chosen) return;
      head.querySelector('[data-chosen]').textContent = chosen.querySelector('[data-name]').textContent;
      if (!sign) return;
      sign.dataset.sign = chosen.dataset.domain;
      sign.querySelector('svg').replaceWith(chosen.querySelector('.sk-sign svg').cloneNode(true));
    },
  };
}

export function createMenus(frame) {
  const menus = [...frame.querySelectorAll('.sk-menu')].map(createMenu), [, forms] = menus;
  // An open panel floats over the right side, so the slot of the filters is what is left of the frame.
  const slot = frame.querySelector('.sk-slot'), fit = () => {
    menus.forEach((m) => m.brief(slot.clientWidth - 20));
    forms.stand(slot.clientWidth >= STANDING && forms.fits(slot.clientWidth - 20));
  };
  const sizes = new ResizeObserver(fit);
  for (const each of frame.querySelectorAll('.sk-slot')) sizes.observe(each); // that of the sample forms comes back from Between labs
  document.fonts.ready.then(fit);
  fit();
  // A press beside an open menu closes it (createMenu), and the page asks whether that is what the click was for.
  let spent = false;
  document.addEventListener('pointerdown', (e) => { spent = menus.some((m) => m.isOpen()) && !e.target.closest('.sk-menu'); }, true);
  // Escape closes an open menu first, and only then what is open on the page.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !menus.some((m) => m.isOpen())) return;
    e.stopImmediatePropagation();
    menus.forEach((m) => m.close());
  }, true);
  return {
    say: () => menus.forEach((m) => m.say()),
    /** Whether the last press closed a menu. */
    spent: () => spent,
    close: () => menus.forEach((m) => m.close()),
    /** Where the focus goes for a choice: to it, or to the button of its closed menu. */
    seat(button) { return menus.find((m) => m.buttons.includes(button)).seat(button); },
  };
}
