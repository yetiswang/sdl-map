// When the visitor's hand is answered with a sound: a highlight, a choice, closing. The sounds are in sound.js; nothing
// here changes the page.

const PLACES = '#stacks-labels [data-part], #stacks-layers [data-layer], #stacks-crossings [data-option], #stacks-panel :is([data-option], [data-item], [data-fold], [data-enter], a[href^="#tool-"]), .sk-menu button:not(:disabled)';
const GAP = 100, AFTER = 250; // in ms: between two ticks, and after a choice, when other things come under the pointer

/** @param {(kind: string) => void} touch */
export function createHand(touch, signal) {
  let at = null, ticked = -Infinity, answered = -Infinity, byKey = false;

  // A part and its name are one highlight.
  function over(place) {
    if (place === at) return;
    at = place;
    const now = performance.now();
    if (!place || now - ticked < GAP || now - answered < AFTER) return;
    ticked = now;
    touch('hover');
  }
  function answer(kind) {
    answered = performance.now();
    touch(kind);
  }
  function placeOf(target) {
    const place = target.closest?.(PLACES);
    return !place || place.getAttribute('aria-current') === 'true' || place.matches('.sk-choice[aria-pressed="true"]') ? null : place.dataset.part ?? place.dataset.layer ?? (place.closest('#stacks-crossings') ? place.dataset.option : place);
  }

  const on = (name, listener, capture = false) => document.addEventListener(name, listener, { signal, capture });
  // The room itself says what lies under the pointer on its canvas.
  on('pointerover', (e) => { if (e.pointerType !== 'touch' && e.target.id !== 'stacks-canvas') over(placeOf(e.target)); });
  // The focus counts when a key moves it, not when the page does.
  on('keydown', (e) => {
    if (!/^(Tab|Arrow.*|Home|End)$/.test(e.key)) return;
    byKey = true;
    setTimeout(() => { byKey = false; });
  }, true);
  on('focusin', (e) => { if (byKey) over(placeOf(e.target)); });
  // A layer of computation, and what folds in the panel, open and close without a new state of the page.
  const layer = (id) => answer(document.querySelector(`#stacks-layers [data-layer="${id}"]`).getAttribute('aria-expanded') === 'true' ? 'select' : 'close');
  // A view or a sample form, asked before the page follows the click: the one that is there already gives no sound.
  // The option that the room shows already only folds, and opens again.
  let own = null;
  on('click', (e) => {
    if (e.target.closest('.sk-choice[aria-pressed="false"]')) answer('select');
    own = e.target.closest('#stacks-stage:not([data-showing="between"]) #stacks-panel [data-option][aria-current="true"]');
  }, true);
  on('click', (e) => {
    const name = e.target.closest('#stacks-layers [data-layer]');
    if (name) layer(name.dataset.layer);
    if (e.target.closest('[data-enter]')) answer('select');
    const folds = own ?? e.target.closest('#stacks-panel :is([data-fold], [data-item])');
    if (folds) answer(folds.getAttribute('aria-expanded') === 'true' ? 'select' : 'close');
  });

  return {
    over,
    /** After a click on a plate: its layer has been opened or folded. */
    layer,
    /** From one state of the page to the next (state.js). */
    went(before, next) {
      if (before.view !== next.view || before.domain !== next.domain) return; // answered above
      if (next.view === 'between' && !next.tool && !before.tool) { if (next.option !== before.option) answer(next.option ? 'select' : 'close'); return; }
      if (next.tool ? next.tool !== before.tool : next.part && !before.tool && (next.part !== before.part || next.option !== before.option)) answer('select');
      else if (before.tool ? !next.tool : before.part && !next.part) answer('close');
    },
  };
}
