// The sounds of the 3D room, made with Web Audio. They hang on the moments in timing.js on which the motion hangs too,
// and are asked for with every picture, so there is no second clock. Fetched when a visitor switches sound on.
import { isFilm, isCovered } from './looks.js';
import { LIGHTS, LAYOUTS } from './crossings.js';
import { PLACES, STARTS, SCAN, STEP, POINTS, STRIPS, FEEDS, LAYERS, TURN, GAS, riseAt, CHOICE, WORDS, wordAt, collectedAt, DROPS, FALL, SPIN, SOURCE, ONTO, ALONG, OFF, COMES, GOES, INTO_LINE, ARM, MASK, BEAM, arrivesAt, RESULT, grainAt, outlineAt, signalAt, SIGNAL, joinAt, PAST, pastAt, pastX, aheadAt, AHEAD, aheadX, LANDED, spectrum, trend, pointX, smooth, random } from './timing.js';

// ---- What sounds when: plain numbers ----------------------------------------------------
// One key, D with five tones, so that whatever sounds together stays pleasant. note(0) is the D above middle C.
const SCALE = [0, 2, 4, 7, 9];
export const note = (i) => 293.66 * 2 ** (Math.floor(i / 5) + SCALE[(i % 5 + 5) % 5] / 12);

const times = (n, f) => Array.from({ length: n }, (_, k) => f(k)).flat();
// A cue: when, how long and how loud, a tone or a breath of air, and the frequencies it goes through.
// Struck: it begins at once and fades. Held: it swells and goes, with these shares of its length.
const struck = (at, hz, length, level) => ({ at, length, level, air: false, hz: [hz].flat(), swell: null });
const held = (at, length, level, hz, swell = [0.3, 0.4]) => ({ at, length, level, air: false, hz: [hz].flat(), swell });
const tick = (at, hz, length, level) => ({ at, length, level, air: true, hz: [hz], swell: null, narrow: 2 });
const breath = ([from, to], level, hz, narrow = 0.8, swell = [0.4, 0.45]) => ({ at: from, length: to - from, level, air: true, hz: [hz].flat(), swell, narrow });
// When a motion has gone this share of its way.
function reached([from, to], part) {
  let a = from, b = to;
  for (let i = 0; i < 20; i++) { const middle = (a + b) / 2; if (smooth(middle, from, to) < part) a = middle; else b = middle; }
  return a;
}
const heightNote = (h) => Math.round((h - 0.34) / 0.95 * 8); // the height of a point on the screen as a tone

const HEATED = ['powder', 'melting', 'heat-treatment', 'melt', 'crystals'];

const SOUNDS = {
  // Soft ticks as the columns rise or the words appear, and a clear note for the choice.
  decide(room, next) {
    const { decide } = room, choice = (at) => struck(at, note([0, 2, 3, 5, 1][next.round % 5]), 1.2, 0.4);
    if (decide === 'language-models') return [
      ...times(WORDS, (k) => tick(wordAt(k) + 0.04, 2300 + 900 * next(), 0.045, 0.2)),
      ...times(3, (k) => struck(collectedAt(k) + 0.3, note(4 + k), 0.35, 0.16)), choice(collectedAt(2) + 0.42),
    ];
    // Ticks while something is weighed, then the choice.
    if (!CHOICE[decide]) return [...times(9, (k) => tick(0.2 + k * 0.19, 1300 + 120 * (k % 4) + 200 * next(), 0.06, 0.24)), choice(2.1)];
    const [, arrived] = CHOICE[decide], fills = decide === 'active-learning';
    return [...times(8, (k) => tick(fills ? arrived + 0.2 + k * 0.1 : riseAt(k / 7) + 0.3, 1500 + 90 * k + 200 * next(), 0.06, 0.26)), choice(arrived)];
  },
  make(room, next) {
    const { make } = room;
    if (!isFilm(room)) return HEATED.includes(make) ? [
      // Heat comes and goes as a low hum; everything else drips and clicks.
      ...[[-10, 0.12], [-5, 0.1]].map(([i, level]) => held(4.2, 3.2, level, note(i), [0.35, 0.4])), struck(6.9, note(2), 0.5, 0.16),
    ] : [...times(10, (k) => struck(4.2 + k * 0.28, note(4 + (k * 2 + Math.floor(next() * 2)) % 5), 0.16, 0.2)), breath([4.1, 7.2], 0.22, [380, 520, 380], 0.8)];
    // Drops fall, and the plate turns faster and slower.
    if (make === 'solution') return [
      ...DROPS.map((from, k) => struck(from + FALL, [note(-1 + k), note(5 + k), note(4 + k)], 0.2, 0.34)),
      breath(SPIN, 0.6, [240, 700, 240]), held(SPIN[0], SPIN[1] - SPIN[0], 0.07, [note(-5), note(-3), note(-5)], [0.45, 0.5]),
    ];
    // A low hum while the source works, with fine grains that land.
    if (make === 'vacuum') return [
      ...[[-10, 0.12], [-5, 0.11], [-2, 0.035]].map(([i, level]) => held(SOURCE[0], SOURCE[1] - SOURCE[0], level, note(i), [0.2, 0.25])),
      ...times(14, (k) => struck(SOURCE[0] + 0.4 + (k + 0.8 * next()) * 0.16, note(8 + Math.floor(next() * 6)), 0.12, 0.06)),
    ];
    // Two gases by turns, like breathing in and out.
    return times(LAYERS, (k) => breath([GAS + k * TURN, GAS + (k + 0.96) * TURN], 0.6, k % 2 ? [980, 640] : [420, 680], 1.4, [0.45, 0.5]));
  },
  move(room, next) {
    const { move, mask } = room;
    const slides = (level) => [ONTO, OFF].map((way) => breath(way, level, [620, 820, 620], 1.2));
    if (move === 'arm') return [
      ...[['reach', -3, -5, 0.5], ['lift', -5, -3, 0.5], ['across', -2, -2, 1], ['lower', -3, -5, 0.5], ['leave', -5, -3, 0.4]].flatMap(([name, a, b, level]) => {
        const [from, to] = ARM[name];
        return [held(from, to - from, 0.11 * level, [note(a), note(b)], [0.25, 0.35]), breath([from, to], 0.2 * level, [1300, 1700, 1300], 3)];
      }),
    ];
    if (move === 'track') return [
      ...[COMES, ALONG, GOES].map((way, k) => breath(way, k === 1 ? 0.95 : 0.6, [170, 330, 170], 0.7)),
      ...times(7, (k) => tick(reached(ALONG, (k + 0.5) / 7), 300 + 60 * next(), 0.07, 0.42)), ...slides(0.3),
    ];
    if (move === 'mobile') return [...[COMES, ALONG, GOES].map((way, k) => breath(way, k === 1 ? 0.6 : 0.4, [300, 520, 300], 0.6)), ...slides(0.24)];
    if (move === 'vacuum') return [ONTO, ALONG, OFF].map((way, k) => breath(way, k === 1 ? 0.42 : 0.28, [1100, 2200, 1100], 1.2));
    if (move === 'tubing' || move === 'pipette') return times(7, (k) => struck(7.7 + k * 0.33, [note(1 + k % 2), note(3 + k % 2)], 0.14, 0.16));
    if (move === 'between-sites') return [breath([8.2, 9.85], 0.5, [300, 700, 300], 0.8)];
    if (move === 'compound-store' || move === 'by-hand') return [...[COMES, ALONG, GOES].map((way) => breath(way, 0.4, [220, 360, 220], 0.7)), ...times(5, (k) => tick(ALONG[0] + 0.15 + k * 0.25, 500 + 60 * next(), 0.06, 0.24)), ...slides(0.24)];
    return mask ? times(STRIPS.length - 1, (k) => breath([MASK + k + 1, MASK + k + 1.28], 0.55, [560, 800], 1.2)) : []; // the slit moves on
  },
  // A light touch for every point that is read.
  measure(room, next) {
    const { measure, inside } = room;
    if (inside) return times(9, (k) => struck(BEAM[0] + 0.35 + k * 0.37, note(7 + (k * 2 + Math.floor(next() * 2)) % 5), 0.3, 0.12));
    const touches = times(POINTS, (k) => struck(SCAN + k * STEP + 0.04, note(9 + (k * 2 + next.round) % 4), 0.2, 0.2));
    return isFilm(room) && measure === 'inline' ? [breath(INTO_LINE, 0.42, [420, 640, 420], 1), ...touches] : touches;
  },
  // What was measured becomes tones, and these become a result.
  analyse({ analyse }, next) {
    const result = [struck(RESULT + 0.08, note(0), 1.3, 0.22), struck(RESULT + 0.08, note(3), 1.3, 0.14)];
    const curve = (n, at, height, level) => times(n, (k) => struck(at(k) + 0.08, note(heightNote(height(k))), 0.4, level));
    if (analyse === 'fitting') { const { at } = spectrum(next.round); return [...curve(POINTS, arrivesAt, (k) => at(pointX(k)), 0.24), ...result]; }
    if (analyse === 'prediction') return [...curve(PAST, pastAt, (k) => trend(pastX(k)), 0.24), ...curve(AHEAD, aheadAt, (k) => trend(aheadX(k)), 0.13), ...result];
    if (analyse === 'images') return [
      ...times(24, (k) => struck(grainAt(k) + 0.08, note(3 + Math.floor(next() * 7)), 0.14, 0.15)),
      ...times(4, (k) => held(outlineAt(k), 0.7, 0.09, note([0, 2, 3, 5][k]), [0.2, 0.6])),
    ];
    // What only some sample forms have: a soft touch for each point that lands, then the result.
    if (analyse !== 'one-score') return [...times(POINTS, (k) => struck(arrivesAt(k) + 0.08, note(2 + (k * 2) % 6), 0.3, 0.2)), ...result];
    // Three voices, one after another, that meet on one tone.
    return [
      ...times(3, (k) => held(signalAt(k), SIGNAL + 0.2, 0.1, note([-2, 2, 4][k]), [0.25, 0.4])),
      ...times(3, (k) => held(joinAt(k), 0.85, 0.09, [note([-2, 2, 4][k]), note(0)], [0.2, 0.4])), struck(joinAt(2) + 0.78, note(0), 1.2, 0.34),
    ];
  },
  // An entry has landed in the databases: hardly more than a hint.
  record: () => STARTS.map((start) => struck(start + LANDED - 0.1, note(-5), 0.45, 0.1)),
};

// Something from computation has arrived: a quiet tone, higher at Decide than in Data management.
const ARRIVAL = { decide: (at) => struck(at, note(7), 0.5, 0.1), record: (at) => struck(at + LANDED - 0.1, note(2), 0.5, 0.1) };

// Between labs: one soft tone where something arrives, higher from room to room when it goes on, from the side of that room.
function crossed(id) {
  const moments = [...new Map(LIGHTS[id].map(([where, at]) => [at, where]))];
  return moments.map(([at, where], k) => ({ ...struck(at, note([5, 7, 8, 10, 12][k + (moments.length > 1 ? 0 : 1)]), 0.9, 0.11), pan: LAYOUTS.wide[where][0] / 30 }));
}

/** The answers to the visitor's hand, in the same key: hardly there for a highlight, fuller for a choice, lower for closing. */
export const TOUCHES = {
  hover: [struck(0, note(10), 0.05, 0.075), tick(0, 2600, 0.025, 0.075)],
  select: [struck(0, note(5), 0.13, 0.28), tick(0, 1700, 0.03, 0.3)],
  close: [struck(0, note(0), 0.14, 0.3), tick(0, 900, 0.035, 0.3)],
};

/** Every sound of one round in a room, in the order of time. With a part open, only that part. Pure. */
export function cues(room, round) {
  if (room.crossing) return crossed(room.crossing);
  const heard = Object.keys(SOUNDS).filter((part) => (!room.open || room.open === part) && !isCovered(room, part));
  const fed = room.fed ? Object.entries(FEEDS).filter(([part]) => !isCovered(room, part)).flatMap(([part, { arrives }]) => arrives.map((at) => ({ ...ARRIVAL[part](at), part }))) : [];
  return fed.concat(heard.flatMap((part, i) => {
    // The same small differences for the same round, so that repeated rounds do not tire.
    const next = Object.assign(random(round * 613 + i * 89), { round });
    return SOUNDS[part](room, next).map((cue) => ({ ...cue, part, level: cue.level * (0.86 + 0.24 * next()) }));
  })).sort((a, b) => a.at - b.at);
}

// ---- Sounding ----------------------------------------------------------------------
const EDGE = 0.008, FADE = 0.05; // the shortest way in and out, and how fast everything goes when it has to
export const LOUDEST = 0.24; // -12.4 dB below full scale
const SOFTER = 0.13; // the steps, which nobody asked for, stay softer than a click of the visitor

/** Plays what a step of the room went through, in any audio context. */
export function createSound(context, { most = 40 } = {}) {
  // A limiter for when many sounds meet, and behind it a ceiling that nothing passes. A limiter in Web Audio lifts
  // everything (here by 7.7 dB); `level` takes that back.
  const input = new GainNode(context, { gain: 0.45 }), limiter = new DynamicsCompressorNode(context, { threshold: -14, knee: 4, ratio: 12, attack: 0.002, release: 0.15 });
  const level = new GainNode(context, { gain: 0.41 }), ceiling = new WaveShaperNode(context, {
    curve: Float32Array.from({ length: 1025 }, (_, i) => { const x = (i - 512) / 512, a = Math.abs(x), knee = LOUDEST * 0.7; return Math.sign(x) * (a < knee ? a : knee + (LOUDEST - knee) * Math.tanh((a - knee) / (LOUDEST - knee))); }),
  });
  input.connect(limiter).connect(level).connect(ceiling).connect(context.destination);
  const steps = new GainNode(context, { gain: SOFTER });
  steps.connect(input);
  const noise = new AudioBuffer({ length: context.sampleRate * 2, sampleRate: context.sampleRate }), next = random(11);
  noise.getChannelData(0).forEach((_, i, all) => { all[i] = next() * 2 - 1; });
  const wave = new PeriodicWave(context, { real: [0, 0, 0, 0], imag: [0, 1, 0.16, 0.05] });
  let group = null, last = null; // the sounds that end together: { bus, voices }
  const hand = { bus: input, voices: new Set() }, touches = { hover: 0, select: 0, close: 0 }; // these end by themselves

  function voice({ bus, voices }, cue, when, length) {
    const frequencies = Float32Array.from(cue.hz), nodes = [];
    const source = cue.air ? new AudioBufferSourceNode(context, { buffer: noise, loop: true }) : new OscillatorNode(context, { type: 'custom', periodicWave: wave });
    nodes.push(source);
    if (cue.air) nodes.push(new BiquadFilterNode(context, { type: 'bandpass', Q: cue.narrow }));
    const { frequency } = nodes.at(-1);
    if (cue.hz.length > 1) frequency.setValueCurveAtTime(frequencies, when, length); else frequency.value = cue.hz[0];
    const loud = new GainNode(context, { gain: 0 }), { gain } = loud;
    const [rise, fall] = cue.swell ? cue.swell.map((share) => Math.max(EDGE, share * length)) : [cue.air ? 0.004 : EDGE, 0];
    gain.setValueAtTime(0, when);
    gain.linearRampToValueAtTime(cue.level, when + rise);
    if (cue.swell) gain.setValueAtTime(cue.level, when + length - fall); else gain.exponentialRampToValueAtTime(cue.level * 0.003, when + length - EDGE);
    gain.linearRampToValueAtTime(0, when + length);
    // Where the part stands in the room; in the middle when it is open.
    nodes.push(loud, new StereoPannerNode(context, { pan: cue.pan ?? (cue.open ? 0 : PLACES[cue.part][0] / 12) }));
    nodes.reduce((from, to) => from.connect(to)).connect(bus);
    source.start(when, cue.air ? (cue.at * 0.37) % 1.5 : 0);
    source.stop(when + length + 0.01);
    voices.add(source);
    source.onended = () => { voices.delete(source); nodes.forEach((node) => node.disconnect()); };
  }

  return {
    /** A step from one moment of a round to another; `end` is where the play of an open part ends. */
    play({ room, round, from, to, end }) {
      if (context.state !== 'running' && !(context instanceof OfflineAudioContext)) return; // nothing is saved up for later
      if (last?.room !== room || last.round !== round) last = { room, round, cues: cues(room, round) };
      for (const cue of last.cues) {
        if (cue.at < from || cue.at >= to) continue;
        if (!group) { group = { bus: new GainNode(context), voices: new Set() }; group.bus.connect(steps); }
        const length = Math.min(cue.length, (end ?? Infinity) + 0.3 - cue.at);
        if (length > 0.03 && group.voices.size < most) voice(group, { ...cue, open: !!room.open }, context.currentTime + cue.at - from, length);
      }
    },
    /** Everything ends now. What comes next sounds again. */
    hush() {
      if (!group) return;
      const { bus, voices } = group, now = context.currentTime;
      group = null;
      bus.gain.setValueAtTime(1, now);
      bus.gain.linearRampToValueAtTime(0, now + FADE);
      for (const source of voices) source.stop(now + FADE + 0.01);
      setTimeout(() => bus.disconnect(), 200);
    },
    /** An answer to the visitor's hand, whatever the room does. Audio that rests is woken by the caller (switch.js). */
    touch(kind) {
      for (const cue of TOUCHES[kind]) voice(hand, { ...cue, open: true }, context.currentTime + 0.005, cue.length);
      touches[kind]++;
    },
    touches: () => ({ ...touches }),
    voices: () => group?.voices.size ?? 0,
  };
}
