// The names in the room, for all three views: each stands close to what it names, at the end of a fine line that ends in a dot
// on it. The line holds on to that point at every moment; only the text goes to whole pixels. How the lines look stands in
// StacksPlates.astro, how the names look in StacksFlat.astro.
import { PLACES, PASSAGE, SPOTS, TOP } from './timing.js';

// Where the dot sits: at the upper edge of a plinth behind, at the lower edge in front, or at the side of a bench.
const behind = (part) => [PLACES[part][0] - 1.68, 0.8, PLACES[part][1] - 1.02], before = (part) => [PLACES[part][0] - 1.5, 0.22, PLACES[part][1] + 1.16];
// `up` and `down`: a line straight up, past a height in the room, or down by so many pixels, with the name beside its far end.
// `left` and `right`: beside the station; `near`: as close as it goes. `under`: below it, in the middle.
const HOLDS = {
  decide: { at: behind('decide'), side: 'up', to: 3.1 }, make: { at: behind('make'), side: 'up', to: 2.75 },
  measure: { at: before('measure'), side: 'down', to: 36 }, analyse: { at: before('analyse'), side: 'down', to: 36 },
  run: { at: [-3.3, 0.36, -0.55], side: 'left' },
  record: { at: [-0.75, 0.26, 0.59], side: 'under', to: 27 }, // below the cable there
  connect: { at: [1.84, 0.54, -0.42], side: 'near' }, // in the gap between Make, Measure and what carries the sample
  move: { side: 'right' }, // what moves differs, so parts/move.js says where the dot sits
};
// Between Analyse and Measure a long name has no room in a small picture. It then stands in front of both, on a longer line.
const GAP = 2.4, FRONT = [-1.5, 0, 5.7];
const ASIDE = 8, STUB = 8, EDGE = 8;
// The line of Orchestration runs on, straight in the room, from its dot over the gap between the arrows to its name.
const AFTER = HOLDS.run.at.map((from, i) => from + 1.4 * ([PASSAGE[0], 0.01, PASSAGE[1]][i] - from));

/** The line from a name to a dot, for every view: straight, or first level beside the name. */
export const lineTo = ([x1, y1], [x2, y2], stub = 0) => `M${x1.toFixed(1)} ${y1.toFixed(1)}${stub ? `H${(x1 + stub).toFixed(1)}` : ''}L${x2.toFixed(1)} ${y2.toFixed(1)}`;

// On a smaller stage the four helpers stand in a row under the room (StacksFlat.astro has the same width).
export const SMALL = 700;
// With computation and between labs the names stand at their lines from this width on, and below it in rows under the room
// (StacksPlates.astro and StacksCrossings.astro have the same).
export const COLUMN = 480;

/**
 * With computation only the two names stand in the lab at whose stations the lines from the stack end. Gives the place of one
 * of them, w by h large and above `floor`; where on it the line begins; the dot; and for Decide how far right it may reach.
 */
export function labName(name, view, w, h, floor) {
  const x = (...at) => view.onStage(...at)[0];
  if (name === 'decide') {
    const dot = view.onStage(PLACES.decide[0] - 1.5, 0.22, PLACES.decide[1] + 1.16), top = Math.min(dot[1] + 16, floor - h);
    // How far right it may reach when its lower edge is at a height: to the arrows from Analyse, which run aslant, and to the
    // upper left corner of the screen of Analyse.
    const [[x1, y1], [x2, y2]] = [-2, 1].map((z) => view.onStage(PASSAGE[0] - 0.3, 0, z)), screen = view.onStage(-5.9, 1.62, 2.3);
    const until = (y) => Math.min(x1 + (x2 - x1) * (y - y1) / (y2 - y1) - 4, y > screen[1] - 4 ? screen[0] - 5 : Infinity);
    return { dot, left: Math.min(dot[0] - w / 2, until(top + h) - w), top, start: [w / 2, 0], until };
  }
  const dot = view.onStage(...HOLDS.record.at), top = Math.min(dot[1] + 12, floor - h);
  // Where the picture ends just below the station, the name stands left of it.
  if (top < dot[1] + 4) return { dot, left: x(PLACES.record[0] - 0.75, 0.3, 0.59) - 8 - w, top, start: [w + 4, h / 2] };
  // Between the screen of Analyse and the plate of Measure.
  const screen = Math.max(x(-2.5, 1.6, 2.3), x(-2.5, 0.9, 3.9)) + 3, measure = Math.min(x(0.4, 0.8, 2.04), x(0.4, 0.8, 4.36));
  return { dot, left: Math.max(screen, Math.min(dot[0] - w / 2, measure - 5 - w)), top, start: [w / 2, -2] };
}

export function createNames({ row, view, lab }) {
  const names = [...row.querySelectorAll('[data-part]')].map((label) => ({ label, part: label.dataset.part, line: row.querySelector(`[data-line="${label.dataset.part}"]`), text: label.querySelector('span'), step: label.classList.contains('is-step') }));
  const sharp = (at) => Math.round(at * devicePixelRatio) / devicePixelRatio;
  const inside = (at, size, first, last) => sharp(Math.min(last - size, Math.max(first, at)));

  // The lower edge of Make on its front, where it is lowest over a name from `left` to `right`.
  function underMake(left, right) {
    const [[x1, y1], [x2, y2]] = [-1.7, 1.7].map((aside) => view.onStage(PLACES.make[0] + aside, 0, PLACES.make[1] + 1.2));
    return Math.max(...[left, right].map((x) => y1 + (y2 - y1) * (Math.min(x2, Math.max(x1, x)) - x1) / (x2 - x1)));
  }
  // The top of the head that measures a film, on its way along the row of spots at the back, where it stands highest.
  const overMeasure = () => view.onStage(PLACES.measure[0] + SPOTS[1][0], TOP + 1.8, PLACES.measure[1] + SPOTS[1][1])[1];
  // Where a name stands when nothing is in its way, and where its line begins: seen from the middle of its box.
  function wish({ part, text }, dot, w, h) {
    const { side, to, at } = HOLDS[part], [x, y] = dot ?? [];
    if (side === 'up') { const end = view.onStage(at[0], to, at[2])[1] - 18; return [x + ASIDE, end + 9 - h / 2]; }
    if (side === 'down') return [x + ASIDE, y + to - 7 - h / 2];
    // In a low frame Make comes down to this name, which then stands lower, by 10 px at most, and closer to its dot, clear of
    // the ways beside it.
    // Where the view leans, the head of Measure comes up to it from below: it then moves up as far as it must, by the 4 px that
    // a line of text has of its own above its letters, and a little under the corner of Make, by 10 px in all.
    if (side === 'near') {
      const half = text.offsetHeight / 2, clear = underMake(x + 11, x + 11 + w) + half - 5, down = Math.min(10, Math.max(0, clear + 13 - y)), middle = y - 13 + down;
      return [x + 15 - Math.min(8, 1.4 * down), Math.max(Math.min(middle, clear - 10), Math.min(middle, overMeasure() + 2 - half)) - h / 2];
    }
    if (side === 'left') { const [end, middle] = view.onStage(...AFTER); return [end - 5 - w, middle - h / 2]; }
    if (side === 'under') return GAP * view.scale() > w + 12 ? [x - w / 2, y + to] : [x - w / 2, view.onStage(...FRONT)[1]];
    // For Sample transfer the same place for every way, so that the name stays while the way changes.
    const place = view.onStage(...lab.beside());
    return [place[0], place[1] - h / 2];
  }
  function lineOf({ part, text }, dot, [left, top], w, h) {
    const { side } = HOLDS[part], middle = top + h / 2;
    if (side === 'up') return lineTo([left - ASIDE, middle - 9], dot);
    if (side === 'down') return lineTo([left - ASIDE, middle + 7], dot);
    if (side === 'under') return lineTo([left + w / 2, top + (h - text.offsetHeight) / 2 - 3], dot);
    if (side === 'left') return lineTo(view.onStage(...AFTER), dot);
    return lineTo([left - 4, middle], dot, side === 'near' ? 0 : -STUB);
  }

  return {
    /** Puts every name where it belongs in this picture. `rows`: what the filters take; `switches`: left, right and lower edge of each. */
    place({ width, height, rows, switches }) {
      for (const name of names) {
        const { label, part, line } = name;
        if (width < SMALL && !name.step) continue;
        const own = HOLDS[part].at ?? lab.holds(), dot = own && view.onStage(...own), w = label.offsetWidth, h = label.offsetHeight;
        line.classList.toggle('is-loose', !dot); // nothing stands there at this moment
        let [left, top] = wish(name, dot, w, h);
        left = inside(left, w, EDGE, width - EDGE);
        top = inside(top, h, rows.top || EDGE, height - (rows.bottom || EDGE));
        // Below a switch that stands in the way, on a small screen.
        top = Math.max(top, ...switches.filter(([from, to]) => left < to && left + w > from).map(([, , bottom]) => bottom));
        label.style.setProperty('--at', `${left}px ${top}px`);
        if (dot) line.setAttribute('d', lineOf(name, dot, [left, top], w, h));
      }
    },
    /** Lights a name and its line, with the part under the pointer. */
    light(part) { for (const { label, line, part: own } of names) for (const e of [label, line]) e.classList.toggle('is-over', own === part); },
    /** The first time: each line grows from its dot, and its name fades in. */
    arrive() {
      row.classList.add('is-arriving');
      setTimeout(() => row.classList.remove('is-arriving'), 400);
    },
  };
}

// ---- Connected labs -------------------------------------------------------------------
// Each name stands close to its sign, with the dot on the sign, or on the way while the sign travels. The place beside the
// sign is chosen once for a picture, so that a name follows its sign without jumping when the view turns with the mouse.
const APART = 8, SIDE = 10, LINE = 14, NEAR = 10; // px: between two names, to the edge of the stage, the shortest line, and to the sign of another
const LONG = 95; // px: a line longer than this only where there is nothing else
const SAME = 0.88; // the cosine within which a name still stands on the same side of its sign

const overlap = (a, b, by = 0) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + by) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + by);
const clampTo = (value, low, high) => Math.min(high, Math.max(low, value));
// Whether a point lies in a figure with straight sides, given as its corners in order.
const inside = (x, y, corners) => corners.reduce((is, [ax, ay], i) => { const [bx, by] = corners.at(i - 1); return ay > y !== by > y && x < ax + (y - ay) / (by - ay) * (bx - ax) ? !is : is; }, false);
// From the middle of a sign towards a point: where its edge is.
function edgeOf({ x, y, w, h }, tx, ty) {
  const dx = tx - x, dy = ty - y, share = Math.min(1, 1 / Math.max(1e-6, Math.abs(dx) / Math.max(w, 1e-6), Math.abs(dy) / Math.max(h, 1e-6)));
  return [x + dx * share, y + dy * share];
}
// How far a box of half this size reaches in a direction.
const reaches = (dx, dy, w, h) => Math.min(w / Math.max(1e-6, Math.abs(dx)), h / Math.max(1e-6, Math.abs(dy)));
// The direction from a sign to the middle of its name.
function wayTo({ x, y, w, h }, tx, ty) { const way = [x + w / 2 - tx, y + h / 2 - ty], long = Math.hypot(...way) || 1; return way.map((d) => d / long); }
// Where a line meets the text: at the middle of its near side, or under its nearest letters.
function meets({ x, y, w, h }, tx, ty) {
  const aside = tx < x || tx > x + w;
  return aside && ty > y - 4 && ty < y + h + 4 ? [tx < x ? x - 5 : x + w + 5, y + h / 2] : [clampTo(tx, x + 8, x + w - 8), ty < y ? y : y + h];
}

export function createCrossingNames(row) {
  const names = [...row.querySelectorAll('[data-option]')], ties = Object.fromEntries([...row.querySelectorAll('[data-tie]')].map((path) => [path.dataset.tie, path]));
  let places = null, sides = {}, sized = '', seen = {}, reach = {}; // for each name its middle, as seen from its sign: where it belongs, and where it is on its way there; and how far the sign reaches

  /** `spots`: of each sign its middle and half its size, in pixels; `trails`: boxes that its name keeps clear of, because the sign passes there, `pass` how much; `taken`: boxes
      that no name may touch; `rooms` and `ways`: the outlines and points that a name covers only if it must. */
  function choose({ spots, trails, pass, taken, rooms, ways }, { width, top, bottom }, chosen) {
    places = {};
    // On which side of its sign a name stands is decided once for a size of the stage. Only the chosen one, which grows, is free.
    const size = [width, top, bottom].map(Math.round).join();
    if (size !== sized) [sides, sized] = [{}, size];
    const boxes = names.map((name) => ({ id: name.dataset.option, w: name.offsetWidth, h: name.offsetHeight })), signs = Object.entries(spots).map(([id, { x, y, w, h }]) => ({ id, x: x - w, y: y - h, w: 2 * w, h: 2 * h }));
    const options = boxes.map(({ id, w, h }) => {
      const { x, y, w: sw, h: sh } = spots[id], list = [];
      // The chosen name stands a little closer, because its sign is large.
      for (const far of [...(id === chosen ? [-4] : []), 0, 8, 18, 30, 45, 65, 90, 120]) for (const [dx, dy, cost, straight] of [[0, -1, 0], [0, 1, 0], [1, 0, 2], [-1, 0, 2], [0.7, -1, 3], [-0.7, -1, 3], [0.7, 1, 3], [-0.7, 1, 3], [1, -0.6, 5], [-1, -0.6, 5], [1, 0.6, 5], [-1, 0.6, 5], ...(id !== chosen && sides[id] ? [[...sides[id], 1, true]] : [])]) {
        const box = { w, h, x: x + dx * (sw + LINE + far + w / 2) - w / 2, y: y + dy * (sh + LINE + far + h / 2) - h / 2 };
        // The very direction it has had: as far out as the sign and the name reach that way.
        if (straight) { const out = reaches(dx, dy, sw, sh) + LINE + far + reaches(dx, dy, w / 2, h / 2); [box.x, box.y] = [x + dx * out - w / 2, y + dy * out - h / 2]; }
        else if (Math.abs(dx) < 1) box.x = x + dx * (w / 2 + far / 2) - w / 2;
        box.x = clampTo(box.x, SIDE, width - SIDE - w);
        box.y = clampTo(box.y, top + SIDE, bottom - SIDE - h);
        // Rather outwards than towards the middle, where most of the signs are.
        const grid = [0, 0.25, 0.5, 0.75, 1].flatMap((fx) => [0, 0.5, 1].map((fy) => [box.x + fx * w, box.y + fy * h]));
        box.cost = cost + far * 0.9 + (dy * (y - (top + bottom) / 2) < 0 ? 10 : 0) + signs.reduce((sum, sign) => sum + 0.15 * overlap(box, sign, NEAR), 0) + trails[id].reduce((sum, b) => sum + pass * overlap(box, b, APART), 0)
          + (id === chosen ? 20 : 5) * grid.filter(([px, py]) => rooms.some((outline) => inside(px, py, outline))).length + 22 * ways.filter(([px, py]) => px > box.x - 4 && px < box.x + w + 4 && py > box.y - 3 && py < box.y + h + 3).length
          + taken.reduce((sum, b) => sum + 50 * overlap(box, b, APART), 0);
        const [fx, fy] = meets(box, x, y), [tx, ty] = edgeOf(spots[id], fx, fy);
        box.line = [0.1, 0.3, 0.5, 0.7, 0.9].map((p) => [fx + (tx - fx) * p, fy + (ty - fy) * p]);
        box.cost += 12 * Math.max(0, Math.hypot(tx - fx, ty - fy) - LONG); // the line would no longer tie them together
        box.way = wayTo(box, x, y);
        // On its side, and not on the sign itself, where the edge of the stage has pushed it.
        box.stays = id === chosen || !sides[id] || (box.way[0] * sides[id][0] + box.way[1] * sides[id][1] > SAME && !overlap(box, { x: x - sw, y: y - sh, w: 2 * sw, h: 2 * sh }) && !taken.some((b) => overlap(box, b, APART)));
        list.push(box);
      }
      return list;
    });
    let now = settle(options.map((list) => { const own = list.filter((box) => box.stays); return own.length ? own : list; }));
    // Where names cover each other so, those take any side.
    const covered = now.map((a, i) => now.some((b, j) => i !== j && overlap(a, b, APART)));
    if (covered.some(Boolean)) now = settle(options.map((list, i) => { const own = covered[i] ? [] : list.filter((box) => box.stays); return own.length ? own : list; }));
    boxes.forEach(({ id, w, h }, i) => {
      places[id] = { dx: now[i].x + w / 2 - spots[id].x, dy: now[i].y + h / 2 - spots[id].y, w, h };
      if (id !== chosen) sides[id] ??= now[i].way;
    });
  }
  // The best place for each among those it may take.
  function settle(options) {
    // One name after another takes its best place among the others, until none moves.
    const now = options.map((list) => list.reduce((a, b) => b.cost < a.cost ? b : a)), through = (a, b) => a.line.filter(([x, y]) => x > b.x - 3 && x < b.x + b.w + 3 && y > b.y - 2 && y < b.y + b.h + 2).length, pair = (a, b) => 20 * overlap(a, b, APART) + 200 * (through(a, b) + through(b, a));
    for (let round = 0; round < 12; round++) {
      let moved = false;
      options.forEach((list, i) => {
        const total = (box) => box.cost + now.reduce((sum, other, j) => j === i ? sum : sum + pair(box, other), 0), best = list.reduce((a, b) => total(b) < total(a) - 0.01 ? b : a, now[i]);
        if (best !== now[i]) { now[i] = best; moved = true; }
      });
      if (!moved) break;
    }
    // Two that still touch look for a new place together, where one alone finds none.
    for (let i = 0; i < now.length; i++) for (let j = i + 1; j < now.length; j++) if (pair(now[i], now[j])) {
      const others = now.filter((_, k) => k !== i && k !== j), alone = (box) => box.cost + others.reduce((sum, b) => sum + pair(box, b), 0);
      const [first, second] = [options[i], options[j]].map((list) => list.map((box) => [box, alone(box)]));
      let best = alone(now[i]) + alone(now[j]) + pair(now[i], now[j]);
      for (const [a, one] of first) for (const [b, two] of second) if (one + two < best && one + two + pair(a, b) < best) [best, now[i], now[j]] = [one + two + pair(a, b), a, b];
    }
    return now;
  }

  return {
    free: (width) => width >= COLUMN,
    /** The next picture chooses the places again. */
    renew() { places = null; },
    /** `ahead` gives the same spots, and all else that counts, as they will be when the camera has arrived. */
    place(spots, ahead, stage, sharp, atOnce, chosen) {
      if (!places) choose(ahead(), stage, chosen);
      const glide = (from, to, by) => atOnce || from === undefined || Math.abs(to - from) < 0.4 ? to : from + (to - from) * by;
      for (const name of names) {
        const id = name.dataset.option, spot = spots[id], { w, h, ...to } = places[id];
        const { dx, dy } = seen[id] = { dx: glide(seen[id]?.dx, to.dx, 0.12), dy: glide(seen[id]?.dy, to.dy, 0.12) };
        reach[id] = { x: spot.x, y: spot.y, w: glide(reach[id]?.w, spot.w, 0.2), h: glide(reach[id]?.h, spot.h, 0.2) };
        const box = { w, h, x: clampTo(spot.x + dx - w / 2, SIDE, stage.width - SIDE - w), y: clampTo(spot.y + dy - h / 2, stage.top + SIDE, stage.bottom - SIDE - h) };
        name.style.setProperty('--at', `${sharp(box.x)}px ${sharp(box.y)}px`);
        const from = meets(box, spot.x, spot.y), end = edgeOf(reach[id], ...from);
        ties[id].setAttribute('d', lineTo(from, end));
      }
    },
    /** Which one plays, which one is chosen, and which one the pointer is on. */
    mark({ playing, chosen, over }) {
      row.classList.toggle('has-chosen', !!chosen);
      for (const name of names) {
        const id = name.dataset.option;
        for (const node of [name, ties[id]]) { node.classList.toggle('is-playing', id === playing); node.classList.toggle('is-over', id === over); }
        name.setAttribute('aria-current', id === chosen);
      }
    },
  };
}
