// The 3D room of the Stacks page. It shows the same state as the flat drawing
// (state.js), over which it lies, and uses the names that are already in the page.
// The page says that the lab is loading until the first picture is there. The flat drawing shows when WebGL is lost or drawing fails.
import { three, createStage } from './stage.js';
import { createCamera } from './camera.js';
import { buildLab } from './lab.js';
import { restrictTo } from './looks.js';
import { framed } from './timing.js';
import { buildLayers } from './layers.js';
import { buildNetwork } from './network.js';
import { layoutFor } from './crossings.js';
import { createSwitch } from './switch.js';
import { createHand } from './hand.js';
import { createSigns } from './signs.js';
import { inTurns } from './turns.js';
import { SMALL, COLUMN, createNames, createCrossingNames, labName, lineTo } from './names.js';

// A picture that comes later than this, in seconds, is a late one; after so many of them the stage gets lighter.
const LATE = 0.023, MANY = 45;

// The views the room can draw.
const DRAWN = ['lab', 'computation', 'between'];

// On a stage of at least COLUMN pixels the names of the plates stand in a column left of them, with a line to each (LINE pixels
// at least). On a smaller one they stand in rows under the room (StacksPlates.astro has the same width).
const LINE = 24;
const EDGE = 8;

// The lab is built first. What else a view needs is built when that view is asked for, or while the page has nothing to do.
const MORE = { computation: buildLayers, between: buildNetwork };

const turn = () => new Promise((done) => { setTimeout(done); });
const quiet = () => new Promise((done) => { if (window.requestIdleCallback) requestIdleCallback(done, { timeout: 500 }); else setTimeout(done, 50); });

/**
 * @returns the room, or null when WebGL is not available. `onLost` is called when a room that ran is gone for good.
 * `only`: the catalogue (state.js) whose options alone the room may show, for a site whose data has gaps (looks.js).
 */
export async function createRoom(stageElement, { onLost, only }) {
  const canvas = stageElement.querySelector('#stacks-canvas'), scene = canvas.parentElement, frame = scene.parentElement, pauseButton = stageElement.querySelector('#stacks-pause'), soundButton = stageElement.querySelector('#stacks-sound'), row = stageElement.querySelector('#stacks-labels');
  const labels = [...row.querySelectorAll('[data-part]')];
  const stack = stageElement.querySelector('#stacks-layers'), title = stack.querySelector('#stacks-stack-title'), steps = [...stack.querySelectorAll('[data-name]')].filter((step) => ['decide', 'record'].includes(step.dataset.name));
  const layerNames = [...stack.querySelectorAll('[data-layer]')], leaders = Object.fromEntries([...stack.querySelectorAll('[data-leader]')].map((path) => [path.dataset.leader, path]));
  const crossings = stageElement.querySelector('#stacks-crossings'), crossingNames = createCrossingNames(crossings);
  const note = scene.querySelector('.sk-scene-note');
  const stage = createStage(canvas);
  if (!stage) return null;
  const view = createCamera();
  const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');
  if (only) restrictTo(only);
  let reducedMotion, lab, layers, network, signs, names; // `layers` and `network` come later than the lab
  try {
    lab = await inTurns(buildLab(three, stage.materials, [...frame.querySelectorAll('[data-domain]')].map((b) => b.dataset.domain)), turn);
    if (stage.lost()) throw new Error('WebGL was lost');
    reducedMotion = lessMotion.matches; // it may have changed meanwhile, and so may the theme, which is read from here on
    stage.scene.add(lab.group);
    stage.begin(view.camera);
    signs = createSigns(stage, frame);
    names = createNames({ row, view, lab });
  } catch (error) {
    stage.destroy();
    throw error;
  }

  let arrived = false; // whether the names have been seen
  let state = null, time = 0, paused = false, inView = false, proven = false, lost = false, request = 0, last = 0, rate = 0, width = 0, height = 0, whole = 0; // the picture is `whole` wide, and `width` of it is free beside the panel
  // Whatever fails while drawing ends the room, and the flat drawing takes over.
  function safely(work) {
    return (...all) => {
      if (lost) return;
      try { work(...all); } catch (error) {
        console.warn('The 3D room stopped; the flat drawing takes over.', error);
        room.destroy();
        onLost?.();
      }
    };
  }
  // ---- What is built later ----------------------------------------------------
  const built = {}; // for each view a promise, from the moment its building begins
  let next = null, hurry = null; // the state that waits for its view, and the view that nothing may hold up
  let plates = { open: [], empty: [] };
  const has = (name) => name === 'lab' || !!{ computation: layers, between: network }[name];
  function build(name) {
    const pause = async () => { await (hurry === name ? turn() : quiet()); if (lost) throw new Error('The room has gone'); };
    return built[name] ??= (async () => {
      const made = await inTurns(MORE[name](three, stage.materials), pause);
      await pause();
      stage.scene.add(made.group);
      stage.prepare(made.group);
      await pause();
      if (name === 'computation') { layers = made; layers.show(plates); } else network = made;
    })();
  }
  const gone = (error) => { if (!lost) safely(() => { throw error; })(); };
  // A view that is not built yet: what is on the stage stays, without names, until the new one can be shown whole.
  function wait(wish) {
    [next, hurry] = [wish, wish.view];
    if (proven) scene.classList.add('is-travelling');
    build(wish.view).then(() => { if (next === wish) room.show(wish); }).catch(gone);
  }

  const drawn = () => !lost && DRAWN.includes(state?.view);
  const playing = () => !reducedMotion && !paused;
  const awake = () => drawn() && proven && inView && !document.hidden;
  const sound = createSwitch(soundButton, () => awake() && playing());

  // ---- Names ----------------------------------------------------------------
  // In the whole room the names stand by their parts. With a part open they stand in a row under it (StacksFlat.astro).
  // To whole points of the screen, so that a name follows its part closely and its letters stay sharp.
  const sharp = (at) => Math.round(at * devicePixelRatio) / devicePixelRatio;
  const inside = (at, size, all, first = 0, last = 0) => sharp(Math.min(all - size - (last || EDGE), Math.max(first || EDGE, at)));
  // The filters lie over the picture at its upper and lower edge, or beside it on a small screen. The names keep clear of them.
  const rows = { top: 0, bottom: 0 };
  function measureRows() {
    const [above, below] = frame.querySelectorAll('.sk-slot'), start = scene.offsetTop;
    rows.top = Math.max(0, above.offsetTop + above.offsetHeight - start);
    rows.bottom = below.offsetHeight ? Math.max(0, start + scene.offsetHeight - below.offsetTop) : note.offsetHeight && note.offsetHeight + EDGE; // between labs a line of text stands there instead
    scene.style.setProperty('--note', `${note.offsetHeight}px`);
  }
  const upright = (at, size, bottom = rows.bottom) => inside(at, size, height, rows.top, bottom);
  const inColumn = () => width >= COLUMN;
  const widest = () => Math.max(...layerNames.map((name) => name.offsetWidth));
  function placeLayers() {
    const floor = inColumn() ? height : stack.offsetTop - EDGE, placed = steps.filter((step) => step.offsetWidth).map((step) => ({ step, name: step.dataset.name, w: step.offsetWidth, h: step.offsetHeight }));
    for (const one of placed) Object.assign(one, labName(one.name, view, one.w, one.h, Math.min(floor, height - EDGE)));
    const column = inColumn() ? placeColumn(placed.find((one) => one.name === 'decide')) : 0;
    for (const { step, name, w, h, start, dot, ...at } of placed) {
      let { left, top } = at;
      left = inside(left, w, width);
      if (name === 'decide' && column) {
        if (top < columnEnd) left = Math.max(left, column);
        top = upright(Math.max(top, underLeaders(left, left + w, top)), h);
      }
      step.style.setProperty('--at', `${left}px ${sharp(top)}px`);
      stack.querySelector(`[data-line="${name}"]`).setAttribute('d', lineTo([left + start[0], top + start[1]], dot));
    }
  }
  // How far down a name goes to stay under the line from the lowest plate, by degrees where it only begins to reach it.
  function underLeaders(from, to, own) {
    const { start: [x1, y1], end: [x2, y2] } = lowest, reach = Math.min(1, Math.max(0, Math.min(to - x1, x2 - from) / 12));
    const y = (x) => y1 + (y2 - y1) * Math.min(1, Math.max(0, (x - x1) / (x2 - x1)));
    return own + Math.max(0, Math.max(y(from), y(to)) + 5 - own) * reach;
  }
  // The names of the plates; gives where the column ends. In a low frame it reaches down beside the name of Decide, `below`.
  // It then stands further left, so that this name has its place left of the arrows and of the screen of Analyse.
  let lowest = null, columnEnd = 0; // the last of their lines, and the lower edge of the last name
  function placeColumn(below) {
    const edges = layerNames.map((name) => view.onStage(...layers.edgeOf(name.dataset.layer))), high = layerNames[0].offsetHeight, over = title.offsetHeight;
    let right = Math.min(...edges.map(([x]) => x)) - LINE;
    const middle = edges.reduce((sum, [, y]) => sum + y, 0) / edges.length;
    const first = upright(middle - high * layerNames.length / 2 - over, over + high * layerNames.length) + over;
    columnEnd = first + layerNames.length * high;
    if (below) {
      const share = (px) => Math.min(1, Math.max(0, px / 12)), beside = share(columnEnd - below.top + 12), end = Math.max(below.top, columnEnd - high / 2 + 5) + below.h;
      below.left -= beside * Math.max(0, below.left + below.w - below.until(end));
      right -= beside * Math.max(0, right + 8 - below.left);
    }
    right = Math.max(widest() + EDGE, right);
    title.style.setProperty('--at', `${sharp(Math.max(EDGE, right - title.offsetWidth))}px ${first - over}px`);
    layerNames.forEach((name, k) => {
      const [x, y] = edges[k], from = first + (k + 0.5) * high;
      name.style.setProperty('--at', `${sharp(right - name.offsetWidth)}px ${first + k * high}px`);
      lowest = { start: [right + 6, from], end: [x, y] };
      leaders[name.dataset.layer].setAttribute('d', lineTo([right - 2, from], [x, y], 8));
    });
    return right + 4;
  }
  // Between labs each name stands at its sign. While that travels the line ends on its way.
  let spotsNow = {}; // the signs in the last picture, in pixels
  function placeCrossings() {
    if (!crossingNames.free(width)) return;
    const at = (point) => view.onStage(...point);
    const spots = () => Object.fromEntries(Object.entries(network.marks()).map(([id, { home, half: [w, h] }]) => { const [x, y] = at(home); return [id, { x, y, w: view.pixels(w, ...home), h: view.pixels(h, ...home) }]; }));
    const trail = (id) => network.trail(id).map(({ point, half }) => { const [x, y] = at(point), [w, h] = half.map((s) => view.pixels(s, ...point)); return { x: x - w, y: y - h, w: 2 * w, h: 2 * h }; });
    const { x: left, y: top } = scene.getBoundingClientRect();
    const taken = () => [soundButton, pauseButton].filter((b) => !b.hidden).map((b) => { const own = b.getBoundingClientRect(); return { x: own.x - left, y: own.y - top, w: own.width, h: own.height }; });
    const ahead = () => view.ahead(() => ({ spots: spots(), trails: Object.fromEntries(Object.keys(network.marks()).map((id) => [id, [...trail(id), ...(state.option && state.option !== id ? trail(state.option) : [])]])), pass: state.option ? 0.3 : 0.04, taken: taken(), rooms: network.floors().map((corners) => corners.map(at)), ways: network.lines().map(at) }));
    crossingNames.place(spotsNow = spots(), ahead, { width, top: rows.top, bottom: height - rows.bottom }, sharp, reducedMotion || scene.classList.contains('is-travelling'), state.option);
  }
  function placeNames() {
    lab.passage(state.view === 'lab' && !state.part && width >= SMALL);
    if (state.view === 'between') { placeCrossings(); return; }
    if (state.view === 'computation') { placeLayers(); return; }
    if (state.part) return;
    const switches = [soundButton, pauseButton].filter((b) => !b.hidden).map((b) => [b.offsetLeft, b.offsetLeft + b.offsetWidth, b.offsetHeight + 2 * EDGE]);
    names.place({ width, height, rows, switches });
  }

  // ---- Pictures ----------------------------------------------------------------
  function picture(seconds, settling = seconds) {
    const passed = playing() ? seconds : 0;
    time += passed;
    const settles = [view.step(settling), lab.step(passed, settling), layers?.step(passed, settling, lab.now()), network?.step(passed, settling, view.camera)].some(Boolean);
    reach();
    if (state.view === 'between') tell();
    const heard = state.view === 'between' ? network.passed() : lab.passed(); // nothing while the rooms are still coming
    if (passed && heard) sound.play(heard);
    stage.render(seconds);
    signs.step(passed, state.domain);
    placeNames();
    // On the way to the stack and back the names would run after the camera, so they come when it arrives.
    if (!next && view.arrives() && scene.classList.contains('is-travelling')) scene.classList.remove('is-travelling');
    return settles;
  }
  // The light reaches as far as what stands there.
  let reaches = 'lab';
  function reach() {
    const far = network?.here() ? 'network' : layers?.here() ? 'stack' : 'lab';
    stage.shine(1 - (network?.grown() ?? 0));
    if (far === reaches) return;
    reaches = far;
    stage.reach(reaches);
  }
  // The name of what plays now is marked. Only when that changes, because the page is not touched for every picture.
  let told = '';
  function tell() {
    const now = { playing: reducedMotion && !state.option ? null : network.playing(), chosen: state.option, over: lit }, key = Object.values(now).join();
    if (key === told) return;
    told = key;
    crossingNames.mark(now);
  }
  // Too slow for smooth motion for a while: the stage gives something up. When nothing is left and the pictures come as
  // late as at first, the screen itself is slow, and the stage gets everything back.
  const pace = { late: 0, count: 0, sum: 0, first: 0, settled: false };
  function watchPace(gap) {
    if (pace.settled) return;
    if (gap <= LATE) { pace.late = Math.max(0, pace.late - 0.34); return; }
    pace.late++;
    pace.count++;
    pace.sum += gap;
    if (pace.late < MANY) return;
    const usual = pace.sum / pace.count;
    pace.first ||= usual;
    Object.assign(pace, { late: 0, count: 0, sum: 0 });
    if (stage.ease()) return;
    pace.settled = true;
    if (usual > 0.9 * pace.first) stage.restore();
  }
  const tick = safely((now) => {
    request = 0;
    if (!awake()) { last = 0; return; }
    const gap = last ? (now - last) / 1000 : 0, seconds = Math.min(0.05, gap);
    last = now;
    if (gap) rate = rate ? rate * 0.95 + 0.05 / gap : 1 / gap;
    const settles = picture(seconds);
    watchPace(gap);
    if (settles || playing()) wake(); else last = 0;
  });
  // One request at a time: a second one would draw every picture twice.
  function wake() { if (!request && awake()) request = requestAnimationFrame(tick); }
  // The row of names under an open part takes room from the picture.
  // So do the names of the plates, beside the stack or in rows under it.
  function aim(atOnce) {
    if (state.view === 'between') {
      const under = proven && !crossingNames.free(width) ? crossings.offsetHeight : 0, layout = layoutFor(width, height - rows.top - rows.bottom - under);
      network.layout(layout);
      crossingNames.renew();
      view.aim({ ...state, layout }, atOnce, under);
      return;
    }
    if (state.view !== 'computation') { view.aim({ ...state, option: framed(state) }, atOnce, state.part && proven ? row.offsetHeight : 0); return; }
    const aside = proven && inColumn() ? widest() + LINE + 2 * EDGE : 0;
    view.aim({ ...state, open: plates.open, aside }, atOnce, proven && !inColumn() ? stack.offsetHeight : 0);
  }
  // For a room that stands still: everything at its place, in one picture.
  function still() {
    lab.rest();
    network?.rest();
    view.lean([0, 0]);
    aim(true);
    stage.reach(reaches); // shadows and reflection of this picture, not of the last one
    picture(0, Infinity);
  }
  function refresh() {
    if (!drawn() || !proven || !width) return;
    if (reducedMotion) { still(); return; }
    picture(0);
    wake();
  }

  // ---- What happens around it ----------------------------------------------------
  let sized = null;
  function resize() {
    const all = scene.clientWidth, w = all - parseFloat(getComputedStyle(scene).paddingInlineEnd), h = scene.clientHeight;
    if (!drawn() || !w || !h || (all === whole && w === width && h === height && sized === state.view)) return;
    const first = !width;
    sized = state.view; // the filters of a view take their own room
    if (all !== whole || h !== height) stage.size(all, h);
    [whole, width, height] = [all, w, h];
    measureRows();
    view.size(w, h, rows, all);
    aim(first || reducedMotion);
    if (proven) refresh(); // now, because a canvas is empty after a change of size
    else if (first) prove().catch(gone);
  }
  // The first pictures, which nobody sees, hold the shapes of all options, a few at a time, so that each is ready.
  async function prove() {
    const all = lab.group.children.slice(), FEW = Math.ceil(all.length / 6);
    lab.step(0);
    for (let from = -FEW; from < all.length; from += FEW) { // the first one is empty: light, shadows and effects
      const others = all.filter((o, i) => o.visible && (i < from || i >= from + FEW));
      for (const o of others) o.visible = false;
      try { stage.render(0); } finally { for (const o of others) o.visible = true; }
      await turn();
      if (lost) return;
    }
    safely(() => {
      proven = true;
      if (next) scene.classList.add('is-travelling'); // another view was asked for meanwhile: its names wait for it
      lab.step(0, Infinity); // what is seen begins with the shapes of this room
      dress();
      aim(true);
      layers?.step(0, Infinity, lab.now()); // opened by its address the stack is there already, and so are the five rooms
      network?.step(0, Infinity, view.camera);
      refresh();
    })();
    for (const name of Object.keys(MORE)) if (!lost) await build(name);
  }
  const pointer = new three.Vector2(), ray = new three.Raycaster();
  // The part, or the plate, at a place in the window.
  function under(event) {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(pointer.set((event.clientX - box.left) / box.width * 2 - 1, 1 - (event.clientY - box.top) / box.height * 2), view.camera);
    return ray.intersectObjects(state.view === 'between' ? network.targets() : [...lab.targets(), ...(layers?.targets() ?? [])], false)[0]?.object.userData.part ?? null;
  }
  const isLayer = (id) => id in leaders;
  // What answers the pointer: with computation the plates only, because the lab stands there as an example.
  const partAt = (event) => { const id = under(event); return state.view === 'computation' && !isLayer(id) ? null : id; };
  let lit = null; // the part or plate under the pointer
  function hover(part) {
    if (part === lit || !state) return;
    lit = part;
    const other = part === state.part ? null : part;
    canvas.style.cursor = other ? 'pointer' : '';
    names.light(part);
    for (const name of layerNames) name.classList.toggle('is-over', name.dataset.layer === part);
    for (const [id, path] of Object.entries(leaders)) path.classList.toggle('is-over', id === part);
    network?.hover(part);
    stage.materials.hover(other);
    if (!reducedMotion) wake(); else if (drawn() && proven && width) picture(0, Infinity);
  }

  const events = new AbortController(), hand = createHand(sound.touch, events.signal), on = (target, name, listener) => target.addEventListener(name, safely(listener), { signal: events.signal });
  on(canvas, 'pointermove', (e) => { if (e.pointerType === 'touch') return; const part = partAt(e); hover(part); hand.over(part === state.part ? null : part); });
  on(canvas, 'pointerleave', () => hover(null));
  // A plate and its name stand apart, so the name lights the plate.
  on(stack, 'pointerover', (e) => { if (e.pointerType !== 'touch') hover(e.target.closest('[data-layer]')?.dataset.layer ?? null); });
  on(stack, 'pointerleave', () => hover(null));
  // So does the name of a part, under the pointer or with the focus of a key.
  on(row, 'pointerover', (e) => { if (e.pointerType !== 'touch') hover(e.target.closest('[data-part]')?.dataset.part ?? null); });
  on(row, 'pointerleave', () => hover(null));
  on(row, 'focusin', (e) => { if (e.target.matches(':focus-visible')) hover(e.target.dataset.part); });
  on(row, 'focusout', () => hover(null));
  on(stack, 'focusin', (e) => hover(e.target.closest('[data-layer]').dataset.layer));
  on(stack, 'focusout', () => hover(null));
  const crossingOf = (e) => e.target.closest('[data-option]')?.dataset.option ?? null;
  on(crossings, 'pointerover', (e) => { if (e.pointerType !== 'touch') hover(crossingOf(e)); });
  on(crossings, 'pointerleave', () => hover(null));
  on(crossings, 'focusin', (e) => hover(crossingOf(e)));
  on(crossings, 'focusout', () => hover(null));
  // The view turns a little with the mouse, also while the room is paused. On a name or a button it holds still.
  function lean(to) {
    if (reducedMotion || !drawn() || !width) return;
    view.lean(to);
    wake();
  }
  on(frame, 'pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const box = canvas.getBoundingClientRect();
    lean(e.target === canvas ? [(e.clientX - box.left) / box.width * 2 - 1, (e.clientY - box.top) / box.height * 2 - 1] : undefined);
  });
  on(frame, 'pointerleave', () => lean([0, 0]));
  on(frame, 'stacks:grow', () => refresh()); // also while the room is paused
  on(canvas, 'click', (e) => {
    const part = partAt(e);
    if (!part || part === state.part) { if (part) e.stopPropagation(); return; }
    e.stopPropagation(); // otherwise the page takes it for a click beside the parts, which closes
    if (state.view === 'between') { stageElement.dispatchEvent(new CustomEvent('stacks:cross', { detail: { option: part } })); return; }
    if (isLayer(part)) {
      stageElement.dispatchEvent(new CustomEvent('stacks:layer', { detail: { layer: part } }));
      hand.layer(part);
      return;
    }
    stageElement.dispatchEvent(new CustomEvent('stacks:open', { detail: { part } }));
  });
  on(canvas, 'webglcontextlost', () => { throw new Error('WebGL was lost'); });
  on(pauseButton, 'click', () => room.pause(!paused));
  on(soundButton, 'click', () => sound.toggle());
  on(document, 'visibilitychange', () => { sound.update(); wake(); });
  for (const press of ['pointerdown', 'pointerup', 'keydown', 'click']) document.addEventListener(press, sound.pressed, { signal: events.signal, capture: true }); // before the page answers it
  on(window, 'pagehide', () => sound.end());
  on(lessMotion, 'change', () => {
    reducedMotion = lessMotion.matches;
    if (!drawn()) return;
    dress();
    arrange();
    last = 0;
    if (width) refresh();
  });
  const sizes = new ResizeObserver(safely(resize)), sight = new IntersectionObserver((entries) => { inView = entries.at(-1).isIntersecting; sound.update(); wake(); });
  const themes = new MutationObserver(safely(() => { stage.theme(); signs.renew(); refresh(); }));
  sizes.observe(scene);
  sight.observe(scene);
  themes.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  // Puts the room over the flat drawing, or takes it away.
  function dress() {
    const here = drawn() && proven;
    if (here && !arrived && !reducedMotion) names.arrive();
    arrived ||= here;
    scene.classList.toggle('has-room', here);
    scene.classList.toggle('is-near', here && !!state.part);
    canvas.hidden = !here;
    pauseButton.hidden = !here || reducedMotion;
    soundButton.hidden = pauseButton.hidden || !sound.possible;
    sound.update();
  }

  // What the lab and the stack show for the state.
  function arrange() {
    const fed = state.view === 'computation';
    const among = state.view === 'between'; // one of five: as the data has it, because small and from afar more would only hide it
    lab.show(state.part, among ? null : state.option, reducedMotion || among, { fed, form: state.domain, stays: among });
    layers?.show({ on: fed, covered: ['decide', 'record'].filter(lab.covered) });
    network?.show({ on: among, option: state.option, form: state.domain, still: reducedMotion });
  }

  // What is drawn at a place in the window: the part whose surface is seen there, 'arrows' on the floor, or null. Not what
  // answers a click, which is larger. The cables on the floor and clear glass do not count.
  function seen(clientX, clientY) {
    under({ clientX, clientY });
    ray.layers.enable(1); // the arrows are not mirrored, so they lie there
    const hits = ray.intersectObject(lab.group, true);
    ray.layers.disable(1);
    for (const { object, point, uv } of hits) {
      const { part, role } = object.material?.userData ?? {}, arrows = object.userData.arrows?.some(([from, to]) => uv.x > from && uv.x < to);
      if (!arrows && (!object.isMesh || !part || role === 'glass' || object.material.isShaderMaterial || point.y < 0.1)) continue;
      let drawn = object.material.visible;
      object.traverseAncestors((o) => { drawn &&= o.visible; });
      if (drawn && object.visible) return arrows ? 'arrows' : part;
    }
    return null;
  }

  const room = {
    show: safely((wish) => {
      if (!has(wish.view)) { wait(wish); return; }
      const before = state, waited = next;
      [state, next, hurry] = [wish, null, null];
      dress();
      if (!drawn()) return;
      arrange();
      if (!playing()) { lab.rest(); network?.rest(); }
      resize();
      const same = before && before.view === state.view && before.part === state.part && before.option === state.option && before.domain === state.domain && !waited;
      if (before && proven) hand.went(before, state);
      if (!width || same) return;
      if (before && before.view !== state.view && !reducedMotion) scene.classList.add('is-travelling');
      sound.hush();
      hover(null);
      aim(reducedMotion);
      refresh();
    }),
    /** Which layers of computation are open, and which have no source: their plates come forward, or stand empty. */
    layers: safely((list) => {
      const ids = (which) => list.filter((l) => l[which]).map((l) => l.id), open = ids('open');
      const same = open.join() === plates.open.join();
      plates = { open, empty: ids('empty') };
      layers?.show(plates);
      if (same || next || state?.view !== 'computation' || !proven || !width) return;
      aim(reducedMotion);
      refresh();
    }),
    /** The option that a part shows, so that a click opens what is seen; null when the marked one is right. */
    shown: (part) => drawn() && proven && !reducedMotion ? lab.shown(part) : null,
    pause(on) {
      paused = on;
      sound.update();
      pauseButton.setAttribute('aria-pressed', on);
      for (const text of pauseButton.querySelectorAll('[data-when]')) text.hidden = text.dataset.when !== (on ? 'paused' : 'playing');
      wake();
    },
    destroy() {
      if (lost) return;
      lost = true;
      sound.off();
      cancelAnimationFrame(request);
      events.abort();
      for (const observer of [sizes, sight, themes]) observer.disconnect();
      dress();
      signs.destroy();
      stage.destroy();
    },
    info: () => ({ state, shown: Object.fromEntries(labels.map(({ dataset: { part } }) => [part, lab.shown(part)])), fps: Math.round(rate), moving: awake() && playing(), time, sound: sound.info(), now: lab.now(), looks: lab.looks(), strays: lab.strays(), signs: signs.info(), sample: lab.sample(), eye: view.eye(), whole: proven && has('computation') && has('between'), open: plates.open, network: network?.info(), spots: spotsNow, plates: layers?.come(), ends: Object.fromEntries(Object.entries(layers?.ends() ?? {}).map(([part, { from, begin, end, last }]) => [part, { from, begin: view.onStage(...begin), end: view.onStage(...end), last: last.map((p) => view.onStage(...p)) }])) }),
    seen: (x, y) => seen(x, y), // for the checks
    /** The part or plate at a place in the window, for the checks. */
    under: (clientX, clientY) => under({ clientX, clientY }),
  };
  return room;
}
