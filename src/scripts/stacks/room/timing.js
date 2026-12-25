// Where the parts of the lab stand, when each does its work in a round, and small helpers.
// Plain numbers: nothing here draws.

import { ROOMS, VARIETIES, INSIDE, BY_TUBE, POURED, isFilm, given, byTube } from './looks.js';

// ---- Where and when ----------------------------------------------------------------
export const TOP = 0.8; // height of a station
export const PLACES = { decide: [-4.2, -3.2], make: [1.9, -3.2], measure: [1.9, 3.2], analyse: [-4.2, 3.2], run: [-2.7, 0], record: [-0.7, 0], connect: [1.3, 0], move: [4.95, 0] };
export const INLINE = [5.5, -3.2]; // where Measure stands when it is in line with Make
// The arrows from Analyse to Decide make room here for the line of Orchestration (kit.js, names.js).
export const PASSAGE = [-4.9, -1.05];
export const STEPS = ['decide', 'make', 'measure', 'analyse'];
export const RAIL = PLACES.move[0];

// One round of the loop, in seconds.
export const ROUND = 17, STARTS = [0, 3.9, 10.3, 13.5];
// The visitor comes in while a round ends: a result appears, and within five seconds the first parts change (CHANGES).
export const START = 14.4;
export const SCAN = 10.4, STEP = 0.34, POINTS = 9;
// What plays while a part is open: from, to.
export const PLAYS = { decide: [0, 3.9], make: [3.7, 8.3], measure: [9, 14], analyse: [9.3, 15.9], move: [7.2, 10.9] };
export const PLAYS_INLINE = { measure: [7.4, 14] };
export const PLAYS_INSIDE = { measure: [3.9, 8.4], move: [3.9, 8.9] };
// A moment that explains an open part in a still room.
export const STILLS = {
  decide: { bayesian: 2.6, 'active-learning': 2.62, 'language-models': 2.42 }, make: { solution: 5.75, vacuum: 6, gas: 6.69 }, measure: { during: 6.2, inline: 12, apart: 12 },
  move: { arm: 9.05, vacuum: 9, mobile: 9, track: 9, none: 7 },
};
// The other sample forms: the moment at which each part has something to show.
export const STILLS_OTHER = { decide: 2.6, make: 6.9, measure: 12, move: 9.05 };
export const STILL = 15.35; // the whole room, and every way to analyse
export const HOLD = 0.9; // between two plays

// The film lab, before anything is chosen, and what its rounds show. The other sample forms have theirs in looks.js.
export const ROOM = ROOMS.films, VARIETY = VARIETIES.films;
const roomOf = ({ form = 'films' }) => ROOMS[form], varietyOf = ({ form = 'films' }) => VARIETIES[form];

// When, in seconds of a round: each part while nothing happens at it. Make changes between two samples, so that a film
// keeps its look, and while no transfer is connected to it. Decide is ready before its round begins.
export const CHANGES = [[0.8, 'move out'], [1.2, 'make'], [1.6, 'move in'], [9.9, 'analyse'], [12.4, 'decide']];
const following = (list, option) => list[(list.indexOf(option) + 1) % list.length];

/** The room after one of the CHANGES. Pure: the same room gives the same next one. */
export function vary(room, what) {
  if (what === 'decide' || what === 'analyse') return { ...room, [what]: following(varietyOf(room)[what], room[what]) };
  if (what === 'move out') {
    // `lately` is the last one that was not under vacuum, so that those take turns too.
    const lately = room.move === 'vacuum' ? room.lately : room.move, { make: makes, move: ways } = varietyOf(room), make = following(makes, room.make);
    const coming = { make, move: make === 'vacuum' && ways.includes('vacuum') ? 'vacuum' : following(ways.filter((way) => way !== 'vacuum'), lately) };
    // A way that comes back as it was stays: a cover, or the only one there is while Make does not change either.
    const stays = coming.move === room.move && (room.move === 'covered' || make === room.make);
    return { ...room, move: stays ? room.move : null, lately, coming };
  }
  if (!room.coming) return room;
  if (what === 'make') return { ...room, make: room.coming.make };
  const { coming, ...rest } = room;
  return { ...rest, move: coming.move };
}

/** The room after so many seconds from a moment. */
export function varied(room, time, seconds) {
  // Counted from both ends of the step, so that no change falls between two steps or into both.
  const passed = (at, now) => Math.floor((now - at) / ROUND);
  return CHANGES.filter(([at]) => passed(at, time + seconds) > passed(at, time)).reduce((now, [, what]) => vary(now, what), room);
}

/** What stays of an arrangement once its part is closed: every station at its place again. */
export function standing(room) {
  const { form, decide, make: made, analyse, move, lately = roomOf(room).move, coming, instead } = room, way = instead ?? move ?? coming?.move;
  const make = varietyOf(room).make.includes(made) ? made : roomOf(room).make;
  return { ...(form && { form }), decide, make, analyse, measure: roomOf(room).measure, move: varietyOf(room).move.includes(way) && (way !== 'vacuum' || make === 'vacuum') ? way : lately, lately };
}

/** What the room looks like for a choice in a room that shows `base`. Some options rearrange more than their own part. */
export function arrangement(part, option, base = ROOM) {
  const room = { ...base, ...(part in ROOM && option ? { [part]: option } : {}), open: part }, [within, vessel, alone] = INSIDE[base.form ?? 'films'] ?? [];
  if (part === 'make' && option !== 'vacuum' && room.move === 'vacuum') room.move = room.lately ?? ROOM.move;
  // `instead`: the way that comes back when the part is closed.
  if (part === 'measure' && room.move === 'tubing' && !byTube(room.measure) && room.measure !== within) Object.assign(room, { move: varietyOf(room).move.find((way) => !POURED.includes(way)) ?? 'covered', instead: 'tubing' });
  if (part === 'move' && !isFilm(room) && room.move === 'tubing' && !byTube(room.measure)) room.measure = BY_TUBE.find((o) => given(room, 'measure', o) === o) ?? 'covered';
  const still = room.move === 'none';
  // Without a transfer it is measured in Make, but where the data has no way to do so Measure stays covered at its place.
  if (still && (within || room.measure !== 'covered')) room.measure = within ? given(room, 'measure', within) : within;
  room.inside = room.measure === within; // made and measured in one place
  room.kept = room.inside || still; // the sample stays in Make
  if (room.inside || (isFilm(room) && room.measure === 'inline')) room.move = 'none';
  room.mask = isFilm(room) && still;
  if (room.kept || (part === 'move' && option === 'vacuum')) room.make = (still && alone) || given(room, 'make', vessel);
  return room;
}

/** The choice as the camera knows it from a film: inside Make, or each part at its own station. */
export const framed = ({ domain, part, option }) => domain === 'films' || part !== 'measure' ? option : option && option === INSIDE[domain]?.[0] ? 'during' : null;

/** The option on which a click opens a part: what it shows, or null for the marked one. Always at the part's own station. */
export function shownIn(room, part) {
  const option = part in ROOM ? standsIn(room, part) : null;
  return option === 'covered' ? null : option;
}
function standsIn(room, part) {
  // Measured inside Make, or without a transfer, there is nothing to see at the part's own place.
  if (part === 'measure') return isFilm(room) && room.measure === 'inline' ? 'inline' : roomOf(room).measure;
  if (room[part] === 'none') return null;
  return varietyOf(room)[part].includes(room[part]) ? room[part] : standing(room)[part];
}

// From a gas: so many layers, one every so many seconds, from this moment.
export const LAYERS = 6, TURN = 0.52, GAS = 4.35;

// ---- Moments that are seen, and heard when sound is on (sound.js): from, to -------------
// Decide: columns rise one after another, the marker goes to its choice; or words appear, and some are collected.
export const riseAt = (wave) => 0.05 + wave * 0.6, CHOICE = { bayesian: [1.1, 2.1], 'active-learning': [1, 2] };
export const WORDS = 16, wordAt = (k) => 0.1 + k * 0.095, collectedAt = (k) => 1.75 + k * 0.22;
// Make: drops fall and the plate turns, or a source works.
export const DROPS = [0, 1, 2].map((k) => 4.35 + k * 0.28), FALL = 0.26, SPIN = [4.9, 7.4], SOURCE = [4.4, 7.5];
// Sample transfer: onto the way, along it, and off it; the carrier comes and goes; the arm goes down, up, across, down and up.
export const ONTO = [7.55, 8.3], ALONG = [8.35, 9.7], OFF = [9.72, 10.35], COMES = [5.6, 7], GOES = [10.6, 11.8], INTO_LINE = [7.9, 9.9];
export const ARM = { reach: [7.25, 7.8], lift: [7.85, 8.35], across: [8.1, 9.7], lower: [9.5, 10], leave: [10.05, 10.5] };
export const MASK = 4.2; // a slit moves on every second from here
// Measure inside Make: a beam on the film.
export const BEAM = [4.5, 8.3];
// Analyse: what was measured arrives, and becomes a result.
export const arrivesAt = (k) => SCAN + k * STEP + 0.95, RESULT = 15;
export const grainAt = (k) => SCAN + 0.9 + k * 0.11, outlineAt = (k) => 13.6 + k * 0.4;
export const signalAt = (k) => SCAN + 1 + k * 0.9, SIGNAL = 0.8, joinAt = (k) => 13.7 + k * 0.45;
export const PAST = 6, pastAt = (k) => SCAN + k * 0.45 + 0.95, aheadAt = (k) => 13.9 + k * 0.1, AHEAD = 11;
export const LANDED = 0.7; // Data management: an entry has landed so long after the start of a step

// ---- The computational stack beside the lab ------------------------------------------------
// Its plates from the bottom up (the layers in sdl_stacks.json), and how they stand: behind Decide, each a step further
// forward than the one above it, so that every plate has a ledge in view.
export const PLATES = ['questions', 'methods', 'engines', 'data', 'workflow', 'learned', 'lab-link'];
export const STACK = { x: -4.45, front: -6.8, width: 3.9, top: 1.5, ledge: 0.5, rise: 0.72, thick: 0.17, foot: 0.12 };
export const plateAt = (i) => ({ y: STACK.foot + i * STACK.rise + STACK.thick, front: STACK.front - i * STACK.ledge });
// What computation sends: from which plate, to which part, and when it arrives in a round. The way takes TRAVEL seconds.
// Each arrives while nothing else lands there; the first at Decide just before the choice is made.
export const FEEDS = { decide: { from: 'lab-link', arrives: [0.85, 11.2] }, record: { from: 'data', arrives: [7.4, 15.9] } }, TRAVEL = 3.1;
/** How far a parcel is on its way to a part, from 0 to 1, or null when none is on its way. */
export function onItsWay(part, t) {
  for (const at of FEEDS[part].arrives) {
    const left = (at - t + ROUND) % ROUND;
    if (left < TRAVEL) return 1 - left / TRAVEL;
  }
  return null;
}
/** How strongly a part answers what has just arrived, from 0 to 1. */
export function answerOf(part, t) {
  return Math.max(...FEEDS[part].arrives.map((at) => { const since = (t - at + ROUND) % ROUND; return smooth(since, 0, 0.25) * (1 - smooth(since, 0.7, 1.9)); }));
}
// What lands in Data management in a round: an entry for each step, and with computation what it calculated.
export const LANDS = STARTS.map((at, k) => [at, STEPS[k]]);
export const LANDS_FED = [...LANDS, ...FEEDS.record.arrives.map((at) => [at, 'calc'])].sort(([a], [b]) => a - b);

// ---- Small helpers ----------------------------------------------------------------
export const clamp = (x) => Math.min(1, Math.max(0, x));
export const share = (t, from, to) => clamp((t - from) / (to - from));
export const mix = (a, b, p) => a + (b - a) * p;
export const ease = (x) => { const p = clamp(x); return p * p * p * (p * (6 * p - 15) + 10); };
export const smooth = (t, from, to) => ease(share(t, from, to));
export const bell = (x, middle, width) => Math.exp(-((x - middle) ** 2) / (2 * width * width));
export const size = (object, s) => { object.visible = s > 0.01; object.scale.setScalar(Math.max(s, 0.001)); };
// The same numbers for the same seed, so that a round looks the same whenever it is drawn.
export function random(seed) {
  let s = seed | 0;
  return () => {
    s = s + 0x6D2B79F5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// The nine points that Measure visits on the film, row by row.
export const SPOTS = Array.from({ length: POINTS }, (_, k) => {
  const row = Math.floor(k / 3), column = row % 2 ? 2 - k % 3 : k % 3;
  return [(column - 1) * 0.36, (row - 1) * 0.28];
});
// Where the film stands under a mask with a slit, strip by strip.
export const STRIPS = [-0.45, -0.15, 0.15, 0.45];
export const stripAt = (t) => Math.min(3, Math.max(0, Math.floor(t - MASK)));

// The curves on the screen of Analyse: what is measured in a round, and what is predicted from it.
export function spectrum(round) {
  const r = random(round * 131 + 7), middle = -0.55 + r() * 1.1, width = 0.26 + r() * 0.16;
  return { middle, at: (x) => 0.34 + 0.85 * bell(x, middle, width) + 0.1 * Math.exp(-((x + middle + 0.7) ** 2) / 0.2) };
}
export const pointX = (k) => -1.05 + 2.1 * k / (POINTS - 1);
export const LIMIT = -0.12, trend = (x) => 0.36 + 0.92 * bell(x, 0.72, 0.62), pastX = (k) => mix(-1.13, LIMIT - 0.06, k / (PAST - 1)), aheadX = (k) => mix(LIMIT + 0.1, 1.2, k / (AHEAD - 1));
