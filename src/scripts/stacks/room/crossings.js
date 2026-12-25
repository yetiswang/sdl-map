// What passes between the five example rooms of "Connected labs": which rooms stand there and where, the way each of the
// eight takes, and what happens when. Plain numbers: nothing here draws.
import { smooth, ease, mix } from './timing.js';

// ---- Rooms --------------------------------------------------------------------------
// The lab the visitor comes from stands in the middle and goes on working. Around it stand four other kinds. Where the lab in
// the middle is itself one of these kinds, films take its place, so that five different kinds are always seen.
export const PLACED = { solution: 'back-left', cells: 'back-right', batteries: 'front-left', instrument: 'front-right' };
const SAME = { solution: 'solution', formulations: 'solution', devices: 'batteries', living: 'cells' };
/** The kind of room at each place around the lab of this sample form. */
export function around(form) {
  return Object.fromEntries(Object.entries(PLACED).map(([kind, place]) => [place, SAME[form] === kind ? 'films' : kind]));
}
export const ROOM = [11, 8.6]; // the floor of a room around the lab: across, deep
// Where the rooms stand on a wide stage, on one about as high as wide (beside the panel), and on a phone.
const SPREAD = { wide: [14.5, 11.6], square: [12.4, 12.8], tall: [6.4, 14.4] };
export const layoutFor = (width, height) => width > 1.42 * height ? 'wide' : width > 0.92 * height && width > 440 ? 'square' : 'tall';
export const LAYOUTS = Object.fromEntries(Object.entries(SPREAD).map(([layout, [x, z]]) => [layout, { centre: [0, 0], 'back-left': [-x, -z], 'back-right': [x, -z], 'front-left': [-x, z], 'front-right': [x, z] }]));
export const PLACES_AROUND = Object.values(PLACED);

// ---- Ways ---------------------------------------------------------------------------
// From which place to which, how high over the floor, and where on the way the sign stands while something else plays (share).
export const WAYS = {
  request: { stops: ['front-left', 'front-right'], high: 4.2 },
  sample: { stops: ['back-right', 'front-right'], high: 3.6 },
  'raw-data': { stops: ['front-right', 'centre'], high: 5 },
  result: { stops: ['back-left', 'front-left'], high: 4 },
  coordination: { stops: ['centre', ...PLACES_AROUND], high: 7.6, hub: 'centre' },
  'identity-and-words': { stops: ['front-left', 'centre', 'back-left', 'back-right', 'front-right'], high: 4.4, stays: true },
  access: { stops: ['centre', 'back-right'], high: 4.6 },
  'shared-models': { stops: ['back-left', 'back-right', 'front-left', 'front-right'], high: 7, hub: 'back' },
};
export const CROSSINGS = Object.keys(WAYS);
// The one tag that all rooms copy has a place of its own, on the free floor in front. On a phone there is none, so there it hangs near a room.
export const tagHome = (layout) => layout === 'tall' ? null : [-0.5, 1.4, LAYOUTS[layout]['front-left'][1] + 4];
// The lock hangs at the edge of its room, on the side the key comes from, so that what stands in the room stays in view.
export const gateHome = (layout) => { const [x, z] = LAYOUTS[layout]['back-right']; return [x - 0.53 * ROOM[0], 3.2, z + 2.8]; };
// How far a sign reaches from its middle, across and upwards, in its own size.
export const HALF = { request: [0.75, 1.05], sample: [0.8, 1.1], 'raw-data': [1.1, 0.4], result: [1.3, 0.95], coordination: [1.4, 1], 'identity-and-words': [1.3, 0.68], access: [1.35, 0.3], 'shared-models': [1.4, 0.7] };

// ---- Time ---------------------------------------------------------------------------
export const TURN = 4.4; // seconds that each of them plays, the same for all eight
// Within a turn: it comes out of a room, travels, and is taken in.
export const OUT = [0, 0.4], GOES = [0.3, 2.6], IN = [2.5, 2.8], ARRIVES = 2.6;
// The plan on the board of Coordination: a row for each room around, in the order of PLACES_AROUND, and blocks on one line of
// time from 0 to 1, no two of the same length. A block begins where one in another row ends; `begins` and `ends` say when it fills within the turn.
const FILLS = [0.55, 2.95];
export const PLAN = [[0, 0.15], [1, 0.45], [2, 0.57], [0, 0.76], [3, 1]].map(([row, to], k, all) => ({ row, from: k ? all[k - 1][1] : 0, to })).map((b) => ({ ...b, begins: mix(...FILLS, b.from), ends: mix(...FILLS, b.to) }));
/** When the rooms of a crossing light up: the place and the moment. */
export const LIGHTS = {
  ...Object.fromEntries(['request', 'sample', 'raw-data', 'result'].map((id) => [id, [[WAYS[id].stops.at(-1), ARRIVES]]])),
  // A room lights up when its first block begins to fill, and stays lit until the plan is full.
  coordination: PLAN.filter((b, k) => PLAN.findIndex((one) => one.row === b.row) === k).map((b) => [PLACES_AROUND[b.row], b.begins]),
  'identity-and-words': WAYS['identity-and-words'].stops.map((place, k) => [place, 0.35 + k * 0.62]),
  access: [['back-right', 3]],
  'shared-models': ['centre', ...PLACES_AROUND].map((place) => [place, 3.3]),
};
/** A moment of the turn that explains a crossing in a still picture. */
export const STILLS = { request: 1.45, sample: 1.45, 'raw-data': 1.6, result: 1.45, coordination: 3.1, 'identity-and-words': 3.3, access: 2.35, 'shared-models': 3.2 };
/** How brightly a place answers at a moment of the turn, from 0 to 1. */
export function lightAt(id, place, t) {
  return Math.max(0, ...LIGHTS[id].filter(([where]) => where === place).map(([, at]) => smooth(t, at - 0.05, at + 0.25) * (1 - smooth(t, Math.max(at + 0.8, TURN - 1), TURN - 0.1))));
}
/** How far something is on its way at a moment, and how large it is: it grows out of one room and is taken in by the other. */
export const wayAt = (t) => ease((t - GOES[0]) / (GOES[1] - GOES[0]));
export const sizeAt = (t) => smooth(t, ...OUT) * (1 - smooth(t, ...IN));
/** The next one at rest. */
export const after = (id) => CROSSINGS[(CROSSINGS.indexOf(id) + 1) % CROSSINGS.length];
/** What has to be in view, as points: every room, and with a crossing chosen a little nearer to where it takes place. */
export function inView(option, layout) {
  const [w, d] = ROOM.map((x) => x / 2), places = LAYOUTS[layout], stops = option && WAYS[option].stops;
  const [cx, cz] = option ? [0, 1].map((axis) => stops.reduce((sum, where) => sum + places[where][axis], 0) / stops.length) : [0, 0];
  // The rooms that take part are seen whole; the others may go on beyond the picture a little.
  // What the sign does over them is seen too, such as the lock that opens.
  const tag = tagHome(layout); // and its name below it
  const above = option ? stops.map((where) => [places[where][0], 7.4, places[where][1] + 1.5]) : [[0, 7, places['back-left'][1]]];
  return above.concat(Object.entries(places).flatMap(([where, [x, z]]) => [-w, w].flatMap((dx) => [[x + dx, 0, z - d], [x + dx, 0, z + d], [x + dx, 4, z - d + 2]])
    .map(([px, py, pz]) => !option || stops.includes(where) ? [px, py, pz] : [mix(cx, px, 0.96), py, mix(cz, pz, 0.96)])), tag ? [[tag[0], 0, tag[2] + 1.5]] : []);
}
/** A point on an arch from one point to another. */
export const arch = ([x1, y1, z1], [x2, y2, z2], high, p) => [mix(x1, x2, p), mix(y1, y2, p) + 4 * high * p * (1 - p), mix(z1, z2, p)];
