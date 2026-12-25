// The camera of the 3D room: it finds the place from which a choice can be seen
// whole, at any size of the stage, and glides there.
import { three } from './stage.js';
import { PLACES, INLINE, TOP, STACK, PLATES, plateAt, arrangement, mix } from './timing.js';
import { inView } from './crossings.js';

// How far the view turns with the mouse, in radians: sideways, and up or down. With a part open, and before the stack, it turns less.
const LEAN = [0.07, 0.04], NEAR = 0.45;

const CENTRE = ['run', 'record', 'connect'];
const v = (x, y, z) => new three.Vector3(x, y, z);

// The eight corners of a box on the floor.
const corners = ([x, z], w, h, d) => [-w, w].flatMap((dx) => [0, h].flatMap((y) => [-d, d].map((dz) => v(x + dx, y, z + dz))));
const between = ([x1, z1], [x2, z2], low, high) => [v(x1, low, z1), v(x2, low, z1), v(x1, high, z2), v(x2, high, z2)];

// What has to be in view, from which side, and how much of the stage it may fill: across, upwards, downwards.
function frame({ view, part, option, open = [], aside = 0, layout }, narrow, free) {
  if (view === 'between') {
    // On a phone the two switches stand above the rooms, elsewhere beside them.
    const tall = layout === 'tall', full = option ? 0.95 : 0.91;
    return { points: inView(option, layout).map((p) => v(...p)), from: v(-0.17, tall ? 1.25 : 1, 1), fill: [option ? 0.98 : 0.93, tall ? 0.86 : full, Math.min(full, free - (tall ? 0.04 : 0))] };
  }
  if (view === 'computation') return computation(narrow, free, open.length > 0, aside);
  if (!part) {
    const floor = [v(-7.6, 0, -6), v(-7.6, 1.2, -6), v(7.5, 1.2, -6), v(7.6, 0, 6), v(-7.6, 0, 6)];
    return { points: floor, from: v(-0.26, narrow ? 1.2 : 0.8, 1), fill: narrow ? [0.96, 0.68, 0.5] : [0.95, 0.86, 0.9] };
  }
  const fill = [0.9, 0.86, Math.min(0.86, free)], room = arrangement(part, option);
  if (CENTRE.includes(part)) return { points: corners(PLACES[part], 1.7, 1.3, 1.35), from: v(-0.2, 1.1, 1), fill };
  if (part === 'analyse') return { points: corners(PLACES.analyse, 1.95, 1.9, 1.3), from: v(-0.2, 0.95, 1), fill };
  if (part === 'decide') return { points: corners(PLACES.decide, 1.95, 2.2, 1.2), from: v(-0.34, 0.66, 1), fill };
  if (part === 'make') return { points: corners(PLACES.make, 1.95, TOP + 1.8, 1.2), from: v(-0.34, 0.6, 1), fill };
  if (room.inside) return { points: corners(PLACES.make, 1.95, TOP + 1.7, 1.2), from: v(-0.26, 0.5, 1), fill };
  if (room.measure === 'inline') return { points: between([0, -2], [INLINE[0] + 1.8, -4.4], 0, 2.5), from: v(-0.22, 0.55, 1), fill };
  if (part === 'measure') return { points: corners(PLACES.measure, 1.95, TOP + 1.8, 1.2), from: v(-0.34, 0.66, 1), fill };
  // Sample transfer from the other side, where the station does not stand before it.
  return { points: between([-0.1, 4.4], [6.7, -4.4], 0, 2.4), from: v(0.62, 0.8, 1), fill };
}

// The stack large in the middle, with the lab around its foot: from the right, where neither hides the other and the two
// lines are seen to their ends. The names stand left of the stack and take `aside` pixels there. With a layer open the view
// comes a little nearer.
function computation(narrow, free, near, aside) {
  const left = STACK.x - STACK.width / 2, right = STACK.x + STACK.width / 2, last = plateAt(PLATES.length - 1), first = plateAt(0);
  const stack = [v(left, first.y, first.front + 0.75), v(left, last.y, last.front), v(left, last.y + 0.5, last.front - STACK.top), v(right, last.y + 0.5, last.front - STACK.top)];
  for (const p of stack.slice(0, 3)) p.aside = aside;
  // Of Make, Measure and Analyse only so much that they are known: the lab may go on beyond the frame.
  const lab = near ? [v(-3, 0.8, 1.3), v(1, 0.8, 0.9), v(1.1, 1, -3)] : [v(-3.2, 0.8, 2.2), v(1.2, 0.8, 1.6), v(1.6, 1, -3)];
  return { points: [...stack, ...lab], from: v(0.27, narrow ? 0.8 : 0.66, 1), fill: [0.97, 0.95, narrow ? free - 0.1 : Math.min(0.94, free)] };
}

// A way to a goal that begins with the speed the camera has, and comes to rest: slowly away, fast between, slowly there.
// At the share p of the time: how much of the distance is left, and what the speed at the start adds; then the same for the speed.
const wayAt = (p) => [1 - p ** 3 * (10 - 15 * p + 6 * p * p), p - p ** 3 * (6 - 8 * p + 3 * p * p)];
const speedAt = (p) => [-30 * p * p * (1 - p) ** 2, 1 - p * p * (18 - 32 * p + 15 * p * p)];
const FAR = 1.2, FARTHEST = 1.4, SHORT = 0.9; // seconds, to or from the stack, to or from the five rooms, and within a view

export function createCamera() {
  const camera = new three.PerspectiveCamera(24, 2, 1, 90), trial = new three.PerspectiveCamera(24, 2, 0.5, 200);
  camera.layers.enable(1); // light that the floor does not reflect
  const lean = [0, 0], wish = [0, 0]; // where the mouse has turned the view, and where it asks for: from -1 to 1
  // The place of the camera as numbers: the point it looks at, from where, and how many pixels the picture lies aside.
  let now = null, goal = null, way = null, seen = null, width = 0, height = 0, whole = 0, rows = { top: 0, bottom: 0 };

  // Moves nearer or further, and sideways, until the points fill the stage as asked.
  function fit({ points, from, fill: [across, ...reach] }) {
    // Upwards and downwards count within what the filters leave free.
    const free = 1 - (rows.top + rows.bottom) / height, shift = (rows.bottom - rows.top) / height, upwards = reach[0] * free + shift, downwards = reach[1] * free - shift;
    const direction = from.clone().normalize(), look = points.reduce((sum, p) => sum.add(p), v(0, 0, 0)).divideScalar(points.length);
    const right = v(0, 0, 0), up = v(0, 0, 0), p = v(0, 0, 0), tan = Math.tan(trial.fov * Math.PI / 360);
    let distance = 30;
    trial.aspect = width / height;
    trial.updateProjectionMatrix();
    for (let i = 0; i < 26; i++) {
      trial.position.copy(look).addScaledVector(direction, distance);
      trial.lookAt(look);
      trial.updateMatrixWorld();
      const seen = points.map((point) => { const at = p.copy(point).project(trial).toArray(); at[0] -= 2 * (point.aside ?? 0) / width; return at; });
      const [left, bottom] = [0, 1].map((axis) => Math.min(...seen.map((s) => s[axis]))), [far, top] = [0, 1].map((axis) => Math.max(...seen.map((s) => s[axis])));
      right.setFromMatrixColumn(trial.matrixWorld, 0);
      up.setFromMatrixColumn(trial.matrixWorld, 1);
      look.addScaledVector(right, (left + far) / 2 * distance * tan * trial.aspect).addScaledVector(up, ((bottom + top) / 2 - (upwards - downwards) / 2) * distance * tan);
      distance *= Math.max((far - left) / 2 / across, (top - bottom) / (upwards + downwards));
    }
    return { x: look.x, y: look.y, z: look.z, turn: Math.atan2(direction.x, direction.z), rise: Math.asin(direction.y), distance, aside: 0 };
  }
  function stand() {
    const { distance } = now, look = v(now.x, now.y, now.z), turn = now.turn + lean[0] * LEAN[0] * now.give, rise = now.rise + lean[1] * LEAN[1] * now.give;
    camera.position.set(Math.sin(turn) * Math.cos(rise), Math.sin(rise), Math.cos(turn) * Math.cos(rise)).multiplyScalar(distance).add(look);
    // From far away there is more before and behind the middle.
    camera.near = Math.max(0.5, distance - 18 - 0.12 * Math.max(0, distance - 40));
    camera.far = distance + 30;
    camera.aspect = width / height;
    camera.lookAt(look);
    camera.setViewOffset(width, height, now.aside, 0, whole, height); // also updates the projection
    camera.updateMatrixWorld();
  }

  // Sets out from where the camera is, with the speed of now.
  function start(long) {
    const speed = {}, [a, b] = way ? speedAt(way.time / way.long) : [0, 0];
    for (const key in now) speed[key] = way ? (way.from[key] - goal[key]) * a / way.long + way.speed[key] * b : 0;
    way = { from: { ...now }, speed, time: 0, long };
  }

  return {
    camera,
    eye: () => camera.position.toArray(),
    /** Pixels for one unit in the middle of the room. The mouse does not change it. */
    scale: () => height / (2 * goal.distance * Math.tan(camera.fov * Math.PI / 360)),
    // `w` is what the panel leaves free. A choice is framed in there, and the picture goes on under the panel, `all` wide.
    // When the panel opens the picture first stays where it was. `taken`: the pixels that the filters take above and below.
    size(w, h, taken, all) {
      rows = taken;
      if (now && w !== width) {
        start(way?.long ?? SHORT);
        way.from.aside = now.aside += (w - width) / 2;
      }
      [width, height, whole] = [w, h, all];
    },
    /** Turns to a choice: at once, or gliding with step. The names cover this many pixels at the lower edge. */
    aim(state, atOnce, covered = 0) {
      const next = fit(frame(state, width < 640, 0.97 - 2 * covered / (height - rows.top - rows.bottom)));
      next.give = state.part || state.view === 'computation' ? NEAR : 1;
      if (now && !atOnce) {
        const long = seen !== state.view ? (seen === 'between' || state.view === 'between' ? FARTHEST : FAR) : Math.max(SHORT, way ? way.long - way.time : 0);
        if (Object.keys(next).some((key) => Math.abs(next[key] - goal[key]) > 0.001)) start(long);
      } else [now, way] = [{ ...next }, null];
      [goal, seen] = [next, state.view];
      stand();
    },
    step(seconds) {
      const glides = !!way, leans = lean.some((at, i) => at !== wish[i]);
      if (way) {
        way.time = Math.min(way.long, way.time + seconds);
        const [left, more] = wayAt(way.time / way.long);
        for (const key in now) now[key] = goal[key] + (way.from[key] - goal[key]) * left + way.speed[key] * way.long * more;
        if (way.time === way.long) way = null;
      }
      if (leans) for (const i of [0, 1]) lean[i] = Math.abs(wish[i] - lean[i]) < 0.004 ? wish[i] : mix(lean[i], wish[i], 1 - Math.exp(-seconds * 3));
      if (glides || leans) stand();
      return glides || leans;
    },
    /** Whether it is there, or almost. */
    arrives: () => !way || way.time > 0.8 * way.long,
    /** The mouse asks for a turn around the point in view, from -1 to 1 each way. Without numbers the view holds still. */
    lean([across, down] = lean) { [wish[0], wish[1]] = [across, down]; },
    /** Looks from where the camera will come to rest, for as long as `work` takes. */
    ahead(work) {
      const here = now, turned = [...lean];
      now = goal;
      lean.fill(0);
      stand();
      const result = work();
      now = here;
      lean.splice(0, 2, ...turned);
      stand();
      return result;
    },
    /** How many pixels a length has at a point of the room. */
    pixels: (length, x, y, z) => length * height / 2 / Math.tan(camera.fov * Math.PI / 360) / camera.position.distanceTo(v(x, y, z)),
    // Where a point of the room stands on the stage, in pixels.
    onStage(x, y, z) {
      const p = v(x, y, z).project(camera);
      return [(p.x + 1) / 2 * whole, (1 - p.y) / 2 * height];
    },
  };
}
