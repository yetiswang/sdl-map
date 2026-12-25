// "Connected labs": the lab turns out to be one of five rooms on one dark floor, and eight things can cross between them.
// At rest one after another plays, all at the same pace; a chosen one plays alone. The rooms are in network-rooms.js, the
// signs in network-signs.js, the ways and the moments in crossings.js.
import { shapes, fusing } from './stage.js';
import { PLACES, ease, smooth, mix, size, random, clamp } from './timing.js';
import { HALF, ROOM, tagHome, gateHome, LAYOUTS, WAYS, CROSSINGS, LIGHTS, STILLS, TURN, PLACES_AROUND, around, after, arch, lightAt, wayAt, sizeAt } from './crossings.js';
import { createKit } from './kit.js';
import { buildRooms, partOf } from './network-rooms.js';
import { buildSigns, signOf } from './network-signs.js';

const { solid, place, live } = shapes;
const QUIET = 0.92, PLAYS = 1.45, CHOSEN = 1.75, BOARD = { wide: 2.3, square: 2.3, tall: 2.1 }; // how large a sign is: waiting, on its way, and chosen; the board has a plan to read, and on a phone less room
const PORT = 1.35; // the height at which a way leaves a room
const STREAMS = ['raw-data', 'shared-models']; // what goes its way as many small pieces
const REACH = 0.3; // how far from the middle of its room a way begins, as a share of the distance to the other room

/** Work in parts (turns.js). */
export function* buildNetwork(three, materials) {
  const kit = createKit(three, materials), { group, v, of, glow, swarm } = kit;
  const { rooms, edge } = yield* buildRooms(kit), { signs, tag, lock } = yield* buildSigns(kit);
  const centre = edge(group, 14.9, 11.7), everySign = CROSSINGS.map(signOf), everyRoom = rooms.map((r) => r.part), lab = Object.keys(PLACES);
  materials.focus(null, [...everySign, ...everyRoom]);

  // ---- Ways -------------------------------------------------------------------------------------
  const at = (layout, where, y = 0) => { const [x, z] = LAYOUTS[layout][where]; return [x, y, z]; };
  // Where a way leaves a room: on the side of the other one, so that ways don't meet in one point.
  function port(layout, from, to) {
    const [a, b] = [at(layout, from), at(layout, to)], far = Math.hypot(b[0] - a[0], b[2] - a[2]), step = Math.min(REACH * far, from === 'centre' ? 5.2 : 3.4) / far;
    return [mix(a[0], b[0], step), PORT, mix(a[2], b[2], step)];
  }
  const hub = (layout, id) => WAYS[id].hub === 'back' ? [0, layout === 'tall' ? 6.4 : 5.2, LAYOUTS[layout]['back-left'][1]] : [0, WAYS[id].high, -1.5];
  // The arches of a crossing: from, to, height, and for which room.
  function arches(layout, id) {
    const { stops, high } = WAYS[id], middle = WAYS[id].hub && hub(layout, id);
    if (id === 'coordination') return stops.slice(1).map((where) => ({ from: middle, to: at(layout, where, PORT + 0.6), high: 0.6, where }));
    if (middle) return stops.map((where) => ({ from: at(layout, where, PORT + 0.8), to: middle, high: 2.2, where }));
    return stops.slice(1).map((where, k) => ({ from: port(layout, stops[k], where), to: port(layout, where, stops[k]), high, where }));
  }
  class Arch extends three.Curve {
    constructor(way) { super(); this.way = way; }
    getPoint(p, target = new three.Vector3()) { return target.set(...arch(this.way.from, this.way.to, this.way.high, p)); }
  }
  const ways = Object.fromEntries(CROSSINGS.map((id) => {
    const light = glow(signOf(id), 'line', 0);
    return [id, { light, ...Object.fromEntries(Object.keys(LAYOUTS).map((layout) => {
      const own = place(group, live(new three.Group())), list = arches(layout, id);
      const tubes = list.map((way) => { const mesh = place(own, live(solid(new three.TubeGeometry(new Arch(way), 40, 0.055, 6, false), light))); mesh.castShadow = false; return mesh; });
      // What streams along its way has no body to click on, so there the way answers while it plays.
      const wide = STREAMS.includes(id) ? list.map((way) => { const mesh = place(own, live(new three.Mesh(new three.TubeGeometry(new Arch(way), 16, 0.8, 6, false), new three.MeshBasicMaterial({ visible: false })))); mesh.userData.part = id; kit.targets.push(mesh); return mesh; }) : [];
      return [layout, { own, list, tubes, wide }];
    })) }];
  }));

  yield;

  // ---- What only a sign on its way needs ----------------------------------------------------------
  const dots = swarm(120, glow(signOf('raw-data'), 'measure', 0.4), group), next = random(8), seeds = Array.from({ length: 120 }, () => [next(), next(), next(), next()]);
  const tags = Object.fromEntries(['centre', ...PLACES_AROUND].map((where) => { const one = place(group, live(new three.Group())); one.add(tag(signOf('identity-and-words'))); return [where, one]; }));
  const copy = place(group, live(new three.Group())); // the one that goes round, while the first tag stays
  copy.add(tag(signOf('identity-and-words')));
  const gate = lock(signOf('access'));
  place(group, live(gate.group));
  const pieces = swarm(12, glow(signOf('shared-models'), 'calc', 0.4), group);

  // ---- State ------------------------------------------------------------------------------------------
  let on = false, still = false, grown = 0, chosen = null, playing = CROSSINGS[0], clock = 0, layout = 'wide', kinds = around('films'), over = null, facing = new three.Quaternion(), idle = 0, front = CROSSINGS, turn = { crossing: playing }, passed = null;
  const state = Object.fromEntries(CROSSINGS.map((id) => [id, { shown: 1, plays: false, large: PLAYS }]));
  const spot = v(0, 0, 0), aside = v(0, 0, 0);

  function arrange() {
    for (const room of rooms) {
      const where = Object.keys(kinds).find((p) => kinds[p] === room.kind);
      room.where = where ?? null;
      if (where) room.group.position.set(...at(layout, where));
    }
    for (const id of CROSSINGS) for (const name of Object.keys(LAYOUTS)) ways[id][name].own.visible = name === layout;
  }
  const largeOf = (id) => !chosen ? PLAYS : id === 'coordination' ? BOARD[layout] : CHOSEN;
  // Where a sign waits.
  function homeOf(id) {
    const [first] = ways[id][layout].list;
    return WAYS[id].hub ? hub(layout, id) : (WAYS[id].stays && tagHome(layout)) || arch(first.from, first.to, first.high, WAYS[id].stays ? 0.32 : 0.5);
  }

  // ---- Drawing -----------------------------------------------------------------------------------------
  // It faces the visitor and stands a little in front of its way.
  function put(object, [x, y, z], s) { object.quaternion.copy(facing); object.position.set(0, 0, 0.7).applyQuaternion(facing).add(spot.set(x, y, z)); size(object, s); }
  // A sign that waits: at its place, moving a little.
  function wait(id, s) {
    const { group: sign, draw } = signs[id], [x, y, z] = homeOf(id), k = CROSSINGS.indexOf(id);
    put(sign, [x, y + 0.12 * Math.sin(idle * 1.1 + k * 1.9), z], s * QUIET);
    if (id === 'coordination') draw();
    else if (id === 'access') draw(idle, 0);
    else draw(idle);
  }
  // A sign that plays: `t` is the moment of its turn, `s` how far it has come out.
  const PLAY = {
    pair(id, t, s) {
      const [way] = ways[id][layout].list;
      put(signs[id].group, arch(way.from, way.to, way.high, wayAt(t)), s * sizeAt(t));
      signs[id].draw(t);
    },
    'raw-data'(id, t, s) {
      const [way] = ways[id][layout].list;
      size(signs[id].group, 0);
      seeds.forEach(([a, b, c, d], k) => {
        const f = (t - 0.1 - a * 2.6) / 1.5, wide = 0.95 * Math.sin(Math.PI * clamp(f)) + 0.12, [x, y, z] = arch(way.from, way.to, way.high, clamp(f));
        dots.set(k, spot.set(x + (b - 0.5) * wide * 1.6, y + (c - 0.5) * wide * 1.6 + 0.2 * Math.sin(f * 14 + a * 6), z + (d - 0.5) * wide), f > 0 && f < 1 ? s * (0.06 + 0.08 * d * d) * smooth(f, 0, 0.1) * (1 - smooth(f, 0.9, 1)) : 0.0001);
      });
      dots.show(seeds.length);
    },
    coordination(id, t, s) {
      put(signs[id].group, homeOf(id), s * mix(0.8, 1, smooth(t, 0, 0.45) * (1 - smooth(t, TURN - 0.45, TURN))));
      signs[id].draw(t);
    },
    'identity-and-words'(id, t, s) {
      const { list } = ways[id][layout], stops = LIGHTS[id], leaves = 1 - smooth(t, TURN - 0.45, TURN - 0.05);
      let k = 0;
      while (k < list.length - 1 && t > stops[k + 1][1]) k++;
      const way = list[k], p = ease((t - stops[k][1] - 0.05) / (stops[k + 1][1] - stops[k][1] - 0.05)), last = t > stops.at(-1)[1];
      put(copy, arch(way.from, way.to, way.high * 0.7, p), last ? 0 : s * 0.85 * smooth(t, 0, 0.3));
      put(signs[id].group, homeOf(id), smooth(grown, 0.55, 1) * QUIET);
      // Everywhere it has been the same tag stays.
      for (const [where, when] of stops) { const [x, , z] = at(layout, where); put(tags[where], [x, 4.6, z + 1], 0.8 * s * smooth(t, when, when + 0.35) * leaves); }
    },
    access(id, t, s) {
      const [way] = ways[id][layout].list, high = gateHome(layout), here = s * smooth(t, 0, 0.4) * (1 - smooth(t, TURN - 0.45, TURN - 0.05));
      put(gate.group, high, here * 1.15);
      gate.open(smooth(t, 2.95, 3.25));
      // The key comes from the left until its end is in the lock, and turns.
      aside.set(-1.12, -0.36, 0.75).applyQuaternion(facing).multiplyScalar(s);
      const end = [high[0] + aside.x, high[1] + aside.y, high[2] + aside.z], p = wayAt(t);
      put(signs[id].group, [mix(way.from[0], end[0], p), mix(way.from[1], end[1], p) + way.high * 2.4 * p * (1 - p), mix(way.from[2], end[2], p)], here * 0.95);
      signs[id].draw(t, Math.PI / 2 * smooth(t, 2.6, 2.95));
    },
    'shared-models'(id, t, s) {
      const { list } = ways[id][layout], came = list.map((_, k) => [0.1 + k * 0.45, 1.2 + k * 0.45]);
      put(signs[id].group, homeOf(id), s * (1 - smooth(t, TURN - 0.4, TURN)) * 1.15);
      signs[id].draw(t, came.reduce((sum, [, to]) => sum + smooth(t, to - 0.15, to + 0.25), 0), mix(-1.2, 4.4, clamp((t - 2.85) / 1.1)));
      list.forEach((way, k) => {
        const p = ease((t - came[k][0]) / (came[k][1] - came[k][0]));
        for (let i = 0; i < 3; i++) {
          const f = p - i * 0.05, [x, y, z] = arch(way.from, way.to, way.high, clamp(f));
          pieces.set(k * 3 + i, spot.set(x, y, z), f > 0 && f < 1 ? s * (0.34 - i * 0.07) * smooth(f, 0, 0.1) : 0.0001);
        }
      });
      pieces.show(12);
    },
  };
  function draw() {
    dots.show(0);
    pieces.show(0);
    size(gate.group, 0);
    size(copy, 0);
    for (const one of Object.values(tags)) size(one, 0);
    const come = smooth(grown, 0.55, 1);
    for (const id of CROSSINGS) {
      const { shown, plays, large } = state[id], { light, [layout]: { tubes, list, wide } } = ways[id], s = ease(shown) * come, many = tubes.length > 1;
      if (plays) (PLAY[id] ?? PLAY.pair)(id, clock, s * large); else wait(id, (WAYS[id].stays ? come : s) * (chosen && !WAYS[id].stays ? 0.8 : 1));
      const strong = plays ? s : 0;
      for (const way of wide) way.visible = strong > 0.02;
      light.userData.glow = 0.55 * strong + (over === id && !plays ? 0.7 : 0);
      // The ways of a crossing that takes in several rooms are seen only with it, one after another.
      tubes.forEach((tube, k) => { tube.visible = come > 0.01 && (!many || strong > 0.02 && (id !== 'coordination' || lightAt(id, list[k].where, clock) > 0.04)); });
    }
    const lightOf = (where) => state[playing].plays ? lightAt(playing, where, clock) * come * ease(state[playing].shown) : 0;
    for (const room of rooms) {
      const s = room.where ? smooth(grown, PLACES_AROUND.indexOf(room.where) * 0.1, PLACES_AROUND.indexOf(room.where) * 0.1 + 0.6) : 0;
      room.group.visible = s > 0.004;
      room.group.scale.setScalar(Math.max(0.001, mix(0.72, 1, s)));
      room.group.position.y = mix(-4.2, 0, s);
      room.come = s;
      room.rim.draw(room.where ? lightOf(room.where) : 0);
    }
    centre.draw(lightOf('centre'));
  }

  // What belongs to a chosen crossing stays in front.
  function focus() {
    const { stops } = WAYS[chosen ?? playing], parts = chosen ? rooms.filter((r) => stops.includes(r.where)).map((r) => r.part) : null;
    materials.focus(parts, everyRoom);
    materials.focus(!chosen || stops.includes('centre') ? null : ['none'], lab);
    // In a picture that stands still none plays, so all eight are equal until one is chosen.
    front = still && !chosen ? CROSSINGS : [playing, ...(over ? [over] : [])];
    materials.focus(front.map(signOf), everySign, ...(chosen ? [0.5, 0.2] : [0.25, 0.1])); // on the light floor grey goes pale sooner
  }
  for (const id of CROSSINGS) kit.target(id, 3, 2.6, 1, signs[id].group, 0);
  for (const one of [copy, ...Object.values(tags)]) kit.target('identity-and-words', 3, 1.8, 1, one, 0);
  kit.target('access', 2, 2.4, 1, gate.group, 0);
  function begin(id) { [playing, clock, turn] = [id, 0, { crossing: id }]; focus(); }

  yield;
  yield* fusing(group);
  // Things in the air throw no shadow: on the dark floor it would lie there as a thing of its own.
  for (const object of [...Object.values(signs).map((sign) => sign.group), ...Object.values(tags), copy, gate.group]) object.traverse((o) => { o.castShadow = false; });
  group.visible = false;
  arrange();

  return {
    group,
    /** Whether the rooms stand there, also while they come and go. */
    here: () => on || grown > 0,
    grown: () => grown,
    /** `form`: the sample form whose lab stands in the middle. `option`: the crossing that is chosen, or null. */
    show(next) {
      const before = on;
      ({ on } = next);
      still = next.still;
      if (!on) return;
      kinds = around(next.form);
      arrange();
      chosen = next.option;
      if (chosen && (playing !== chosen || !before)) begin(chosen);
      else if (!before) begin(CROSSINGS[0]);
      else focus();
    },
    layout(next) { if (next !== layout) { layout = next; arrange(); } },
    hover(id) { over = id in signs ? id : null; if (on) focus(); },
    /** To a moment that explains what plays, for a room that stands still. With nothing chosen all eight wait at their places. */
    rest() { clock = STILLS[playing]; },
    /** Lets time pass. Says whether something still comes, goes or changes. */
    step(seconds, settling, camera) {
      const to = on ? 1 : 0;
      if (to > grown) grown = Math.min(1, grown + settling / 1.25); else if (to < grown) grown = Math.max(0, grown - settling / 0.7);
      group.visible = grown > 0;
      passed = null;
      if (!group.visible) return false;
      facing.copy(camera.quaternion);
      idle += seconds;
      if (grown > 0.8) {
        passed = { room: turn, round: 0, from: clock, to: clock + seconds, end: null };
        clock += seconds;
        if (clock >= TURN) begin(chosen ?? after(playing));
      }
      let moving = grown !== to;
      for (const id of CROSSINGS) {
        const one = state[id], wish = id === playing && !(still && !chosen), large = largeOf(id);
        // Between waiting and playing it goes away in one place and comes back in the other.
        if (one.plays !== wish) { one.shown = Math.max(0, one.shown - settling / 0.22); if (!one.shown) one.plays = wish; moving = true; }
        if (one.plays === wish && one.shown < 1) { one.shown = Math.min(1, one.shown + settling / 0.3); moving = true; }
        one.large = Math.abs(large - one.large) < 0.01 ? large : mix(one.large, large, 1 - Math.exp(-settling * 5));
        moving ||= one.large !== large;
      }
      draw();
      return moving;
    },
    /** What the last step went through, for the sound. */
    passed: () => passed,
    playing: () => playing,
    /** Where every sign has its place, and how far it reaches there. One that is on its way leaves only the point. */
    marks: () => Object.fromEntries(CROSSINGS.map((id) => {
      const away = id === playing && !WAYS[id].stays && !(still && !chosen), s = away ? (WAYS[id].hub ? 0.95 * largeOf(id) : 0) : QUIET * (chosen && !WAYS[id].stays ? 0.8 : 1);
      return [id, { home: homeOf(id), half: HALF[id].map((x) => x * s) }];
    })),
    targets: () => on && group.visible ? kit.targets.filter((t) => t.visible && t.parent.visible) : [],
    /** The way that a sign takes, as points, and how far it reaches there: a name keeps clear of it. */
    trail(id) {
      const [way] = ways[id][layout].list;
      const half = HALF[id].map((s) => 1.08 * s * largeOf(id));
      return (WAYS[id].hub || WAYS[id].stays ? [homeOf(id)] : [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9].map((p) => arch(way.from, way.to, way.high, p))).map((point) => ({ point, half }));
    },
    /** The floors of the rooms, as the corners of each, with a little for what stands on them. */
    floors: () => Object.entries(LAYOUTS[layout]).map(([where, [x, z]]) => { const [w, d] = where === 'centre' ? [7.6, 6] : ROOM.map((s) => s / 2); return [[x - w, 1.2, z - d], [x + w, 1.2, z - d], [x + w, 0, z + d], [x - w, 0, z + d]]; }),
    /** Points along the ways that are always seen. */
    lines: () => CROSSINGS.filter((id) => ways[id][layout].list.length === 1).flatMap((id) => { const [way] = ways[id][layout].list; return Array.from({ length: 25 }, (_, k) => arch(way.from, way.to, way.high, k / 24)); }),
    /** Where every sign waits and is, what plays, and how far the rooms have come. */
    info: () => ({ grown, playing, chosen, front, clock, layout, kinds, come: Object.fromEntries(rooms.filter((r) => r.where).map((r) => [r.where, r.come])), signs: Object.fromEntries(CROSSINGS.map((id) => [id, { home: homeOf(id), at: signs[id].group.position.toArray(), size: signs[id].group.visible ? signs[id].group.scale.x : 0, plays: state[id].plays }])) }),
  };
}
