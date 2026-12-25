// The computational stack: seven plates behind the lab, one for each layer, and the two lines from it into the lab.
// Every plate has a ledge with a sign of what its layer is. What travels on the lines keeps the time of the lab's round,
// because Decide (parts/decide.js) and Data management (parts/centre.js) answer it.
import { shapes, fusing } from './stage.js';
import { PLATES, STACK, FEEDS, PLACES, TOP, plateAt, onItsWay, answerOf, mix, ease, smooth, size } from './timing.js';
import { createKit } from './kit.js';

const { solid, box, cylinder, ball, ring, turned, tube, place, live, span } = shapes;
const { x: X, width: W, ledge: LEDGE, rise: RISE, thick: THICK, front: FRONT } = STACK, BACK = plateAt(PLATES.length - 1).front - STACK.top;
const OUT = 0.75; // how far the plate of an open layer comes forward

/** Work in parts (turns.js). */
export function* buildLayers(three, materials) {
  const kit = createKit(three, materials), { group, v, of, glow, swarm, target } = kit;
  materials.focus(null, PLATES); // makes the plates known, so that they light up under the pointer

  // ---- Signs: what a layer is, standing on its ledge. About half a unit high, in the middle of the ledge ---------------
  const light = (part, strength) => glow(part, 'calc', strength), rod = (parent, a, b, r, material) => { const mesh = span(cylinder(r, r, 1, material, 8), v(...a), v(...b)); parent.add(mesh); return mesh; };
  const SIGNS = {
    // Questions: three question marks.
    questions(on) {
      const mark = light('questions', 0.35);
      for (const x of [-1.05, 0, 1.05]) {
        const curve = kit.line([[-0.13, 0.42, 0], [-0.07, 0.53, 0], [0.06, 0.54, 0], [0.13, 0.44, 0], [0.09, 0.33, 0], [0.01, 0.26, 0], [0, 0.17, 0]]);
        const sign = place(on, new three.Group(), x, 0, 0);
        place(sign, tube(curve, 0.042, mark, 40));
        place(sign, ball(0.052, mark), 0, 0.055, 0);
      }
    },
    // Methods: atoms held together, each trembling a little.
    methods(on) {
      const atoms = Array.from({ length: 9 }, (_, k) => [-1.4 + k * 0.35, k % 2 ? 0.4 : 0.14, 0]);
      atoms.slice(1).forEach((b, k) => rod(on, atoms[k], b, 0.026, of('methods', 'metal')));
      const large = swarm(5, of('methods', 'shell'), on), small = swarm(4, of('methods', 'line'), on), at = v(0, 0, 0);
      return (t) => {
        atoms.forEach(([x, y], k) => (k % 2 ? small : large).set(k >> 1, at.set(x + 0.012 * Math.sin(t * 5 + k * 2), y + 0.02 * Math.sin(t * 6 + k * 1.7), 0), k % 2 ? 0.085 : 0.13));
        large.show(5);
        small.show(4);
      };
    },
    // Software: windows with lines of code.
    engines(on) {
      const text = glow('engines', 'shell', 0.5);
      for (const [x, lines] of [[-1.05, [0.3, 0.42, 0.2]], [0, [0.44, 0.24, 0.34]], [1.05, [0.22, 0.38, 0.44]]]) {
        const pane = place(on, new three.Group(), x, 0.01, 0);
        pane.rotation.x = -0.22;
        place(pane, box(0.82, 0.54, 0.05, of('engines', 'shell'), 0.03), 0, 0.27, 0);
        place(pane, box(0.75, 0.4, 0.02, of('engines', 'screen'), 0.01), 0, 0.225, 0.024);
        lines.forEach((w, k) => place(pane, box(w, 0.035, 0.012, k ? text : of('engines', 'metal'), 0.005), -0.3 + w / 2 + (k ? 0.08 : 0), 0.35 - k * 0.11, 0.04));
      }
    },
    // Databases: drums of three discs, the usual sign.
    data(on) {
      for (const x of [-1.05, 0, 1.05]) for (let k = 0; k < 3; k++) {
        place(on, cylinder(0.27, 0.27, 0.14, of('data', 'shell')), x, 0.08 + k * 0.17, 0);
        place(on, cylinder(0.245, 0.245, 0.04, of('data', 'dark')), x, 0.165 + k * 0.17, 0);
      }
    },
    // Workflow: tasks in their order, with a branch, and a light that goes through them.
    workflow(on) {
      const NODES = [[-1.4, 0.27], [-0.5, 0.27], [0.45, 0.46], [0.45, 0.1], [1.4, 0.27]], WAYS = [[0, 1], [1, 2], [1, 3], [2, 4], [3, 4]];
      for (const [x, y] of NODES) place(on, box(0.4, 0.2, 0.2, of('workflow', 'shell'), 0.05), x, y, 0);
      const wire = of('workflow', 'line');
      for (const [a, b] of WAYS) {
        const from = v(NODES[a][0] + 0.2, NODES[a][1], 0), to = v(NODES[b][0] - 0.2, NODES[b][1], 0), tip = place(on, solid(new three.ConeGeometry(0.055, 0.12, 16), wire));
        rod(on, from.toArray(), to.toArray(), 0.018, wire);
        const way = to.clone().sub(from).normalize();
        tip.position.copy(to).addScaledVector(way, -0.06);
        tip.quaternion.setFromUnitVectors(v(0, 1, 0), way);
      }
      const token = swarm(2, light('workflow', 1.6), on), at = v(0, 0, 0);
      return (t) => {
        const p = (t % 5.6) / 5.6 * 3.6, k = Math.floor(p);
        if (k > 2) { token.show(0); return; }
        const f = ease(p - k), paths = k === 1 ? [2, 3] : [0];
        paths.forEach((to, i) => {
          const [a, b] = k === 0 ? [0, 1] : k === 1 ? [1, to] : [2, 4];
          token.set(i, at.set(mix(NODES[a][0], NODES[b][0], f), mix(NODES[a][1], NODES[b][1], f), 0.13), 0.06);
        });
        if (k === 2) token.set(1, at.setY(mix(NODES[3][1], NODES[4][1], f)), 0.06);
        token.show(k ? 2 : 1);
      };
    },
    // Learned models: a network of nodes, all joined from row to row, through which a signal goes. Nothing else here has this shape.
    learned(on) {
      const ROWS = [3, 4, 4, 2], x = (row) => -1.35 + row * 0.9, y = (row, k) => 0.29 + (k - (ROWS[row] - 1) / 2) * 0.165;
      const wire = of('learned', 'line'), nodes = [];
      ROWS.forEach((count, row) => {
        for (let k = 0; k < count; k++) {
          nodes.push([row, v(x(row), y(row, k), 0)]);
          place(on, ball(0.066, of('learned', 'shell')), x(row), y(row, k), 0);
          if (row) for (let j = 0; j < ROWS[row - 1]; j++) rod(on, [x(row - 1), y(row - 1, j), 0], [x(row), y(row, k), 0], 0.009, wire);
        }
      });
      // Row after row the nodes change to ink, so that the signal is seen in both themes.
      const signal = swarm(nodes.length, light('learned', 1.4), on);
      return (t) => {
        nodes.forEach(([row, at], i) => signal.set(i, at, 0.09 * Math.exp(-(((t - row * 0.45 + 3.4) % 3.4 - 0.6) ** 2) / 0.12)));
        signal.show(nodes.length);
      };
    },
    // Link to experiments: a small lab, its four steps in a ring, on the whole of the top plate.
    'lab-link'(on) {
      const STEPS = [['decide', -0.62, -0.42], ['make', 0.62, -0.42], ['measure', 0.62, 0.42], ['analyse', -0.62, 0.42]], floor = place(on, new three.Group(), -0.35, 0, -STACK.top / 2 + LEDGE / 2 - 0.02);
      for (const [step, x, z] of STEPS) {
        place(floor, box(0.62, 0.24, 0.42, of('lab-link', 'plinth'), 0.05), x, 0.12, z);
        place(floor, box(0.44, 0.06, 0.26, glow('lab-link', step, 0.5), 0.025), x, 0.26, z);
      }
      for (const [x, z, turn] of [[0, -0.42, 0], [0.62, 0, -Math.PI / 2], [0, 0.42, Math.PI], [-0.62, 0, Math.PI / 2]]) {
        const arrow = place(floor, solid(new three.ConeGeometry(0.09, 0.18, 3), of('lab-link', 'metal')), x, 0.06, z);
        arrow.rotation.set(0, turn, -Math.PI / 2, 'YXZ');
      }
    },
  };

  // ---- Plates ------------------------------------------------------------------------------------
  const CENTRE = X, top = PLATES.length - 1;
  const slab = place(group, live(box(W + 0.9, 0.34, FRONT - BACK + 0.9, of(null, 'floor'), 0.16)), CENTRE, -0.17, (FRONT + BACK) / 2);
  const plates = [];
  for (const [i, id] of PLATES.entries()) {
    const { y, front } = plateAt(i), deep = front - BACK, plate = place(group, live(new three.Group()), CENTRE, y, front);
    place(plate, box(W, THICK, deep, of(id, 'plinth'), 0.07), 0, -THICK / 2, -deep / 2);
    place(plate, box(W - 0.18, 0.02, deep - 0.16, of(id, 'deck'), 0.01), 0, 0.004, -deep / 2);
    // It stands on the plate below.
    if (i) for (const x of [-1, 1]) for (const z of [-0.16, -deep + 0.2]) place(plate, cylinder(0.05, 0.05, RISE - THICK, of(id, 'metal'), 20), x * (W / 2 - 0.16), -THICK - (RISE - THICK) / 2, z);
    const sign = place(plate, live(new three.Group()), -0.12, 0.015, -LEDGE / 2 + 0.01), play = SIGNS[id](sign);
    const edge = place(plate, live(box(W - 0.3, 0.05, 0.02, light(id, 1.1), 0.008)), 0, -THICK / 2, 0.006);
    edge.castShadow = false;
    target(id, W, RISE, i === top ? deep : LEDGE + 0.1, place(plate, live(new three.Group()), 0, -THICK, i === top ? -deep / 2 : -LEDGE / 2 + 0.05));
    plates.push({ id, i, plate, sign, play, edge, front, out: 0, here: 1 });
    yield;
  }

  // ---- Lines -------------------------------------------------------------------------------------
  // Straight ways with round corners.
  function bent(points, radius) {
    const path = new three.CurvePath(), all = points.map((p) => v(...p));
    let from = all[0];
    for (let i = 1; i < all.length - 1; i++) {
      const before = all[i].clone().sub(all[i - 1]).normalize(), after = all[i + 1].clone().sub(all[i]).normalize();
      const start = all[i].clone().addScaledVector(before, -radius), end = all[i].clone().addScaledVector(after, radius);
      path.add(new three.LineCurve3(from, start));
      path.add(new three.QuadraticBezierCurve3(start, all[i], end));
      from = end;
    }
    path.add(new three.LineCurve3(from, all.at(-1)));
    return Object.assign(path, { points: path.getSpacedPoints(200) });
  }
  const [linkY, dataY] = ['lab-link', 'data'].map((id) => plateAt(PLATES.indexOf(id)).y), topFront = plateAt(top).front, dataFront = plateAt(PLATES.indexOf('data')).front;
  // To Data management it runs low, between Decide and Make, and ends beside the pile: higher up it would seem to end at Make.
  // The other one comes down at the stack, so that on the screen neither runs along the other.
  const right = X + W / 2, [recordX, recordZ] = PLACES.record, besideX = recordX - 0.55, port = [right - 0.22, TOP, PLACES.decide[1] - 0.55];
  const WAYS = {
    decide: bent([[right - 0.05, linkY - THICK / 2, topFront - 0.15], [right + 0.55, linkY - THICK / 2, topFront - 0.15], [right + 0.55, 1.7, topFront - 0.15], [port[0], 1.7, port[2]], [port[0], port[1] + 0.42, port[2]]], 0.24),
    record: bent([[right - 0.05, dataY - THICK / 2, dataFront - 0.9], [besideX, dataY - THICK / 2, dataFront - 0.9], [besideX, 1.05, dataFront - 0.9], [besideX, 1.05, recordZ], [besideX, 0.86, recordZ]], 0.18),
  };
  const lineMaterial = of(null, 'line'), parcelMaterial = light(null, 1.7);
  const feeds = Object.entries(WAYS).map(([part, way]) => {
    const parent = place(group, live(new three.Group())), tip = turned(part === 'record' ? [[0.001, 0], [0.12, 0.2], [0.001, 0.2]] : [[0.001, 0], [0.15, 0.27], [0.001, 0.27]], lineMaterial), begin = way.getPoint(0), end = way.getPoint(1);
    place(parent, tube(way, 0.06, lineMaterial, 200));
    place(parent, tip, end.x, end.y - 0.24, end.z);
    const socket = place(parent, ring(0.1, 0.035, lineMaterial), begin.x, begin.y, begin.z);
    socket.rotation.set(0, Math.PI / 2, 0);
    // The rim of the station lights up when something has arrived.
    const [x, z] = PLACES[part], [w, d, h] = part === 'decide' ? [3.62, 2.32, TOP] : [1.38, 1.18, 0.545], rim = place(parent, live(new three.Group()), x, h, z), rimLight = glow(null, part === 'decide' ? 'decide' : 'calc', 1);
    for (const s of [-1, 1]) {
      place(rim, box(w - 0.2, 0.03, 0.075, rimLight, 0.01), 0, 0, s * (d / 2 - 0.06)).castShadow = false;
      place(rim, box(0.075, 0.03, d - 0.2, rimLight, 0.01), s * (w / 2 - 0.06), 0, 0).castShadow = false;
    }
    return { part, way, parent, rim, rimLight, parcel: swarm(6, parcelMaterial, parent) };
  });

  yield;

  // ---- Time --------------------------------------------------------------------------------------
  let on = false, grown = 0, open = [], empty = [], covered = [], clock = 0;
  const spot = v(0, 0, 0);
  function along({ points }, f) {
    const at = Math.min(f, 1) * (points.length - 1), k = Math.min(Math.floor(at), points.length - 2);
    return spot.lerpVectors(points[k], points[k + 1], at - k);
  }
  function draw(t) {
    for (const { play, sign } of plates) if (play && sign.visible) play(clock);
    for (const { part, way, rim, rimLight, parcel } of feeds) {
      const p = covered.includes(part) ? null : onItsWay(part, t), answer = covered.includes(part) ? 0 : answerOf(part, t);
      let n = 0;
      if (p !== null) for (let i = 0; i < 6; i++) {
        const f = ease(p) - i * 0.016;
        if (f > 0) parcel.set(n++, along(way, f), (0.16 - i * 0.02) * Math.min(1, f * 14));
      }
      parcel.show(n);
      rim.visible = answer > 0.01;
      rim.scale.y = 0.2 + answer;
      rimLight.userData.glow = 1.6 * answer;
    }
  }
  yield* fusing(group);
  group.visible = false;

  return {
    group,
    targets: () => on && group.visible ? kit.targets : [],
    /** Whether the stack stands there, also while it comes and goes. */
    here: () => on || grown > 0,
    show(next) { ({ on, open, empty, covered } = { on, open, empty, covered, ...next }); },
    /** Lets time pass; `t` is the moment of the lab's round. Says whether plates still come, go or move. */
    step(seconds, settling, t) {
      const to = on ? 1 : 0;
      if (to > grown) grown = Math.min(1, grown + settling / 1.3);
      else if (to < grown) grown = Math.max(0, grown - settling / 0.45);
      group.visible = grown > 0;
      if (!group.visible) return false;
      clock += seconds;
      let moving = grown !== to;
      for (const p of plates) {
        // From the bottom up, one plate after another.
        const s = smooth(grown, p.i * 0.09, p.i * 0.09 + 0.36), wish = open.includes(p.id) ? 1 : 0, bare = empty.includes(p.id) ? 0 : 1;
        p.out = Math.abs(wish - p.out) < 0.004 ? wish : mix(p.out, wish, 1 - Math.exp(-settling * 7));
        p.here = Math.abs(bare - p.here) < 0.004 ? bare : mix(p.here, bare, 1 - Math.exp(-settling * 7));
        moving ||= p.out !== wish || p.here !== bare;
        size(p.plate, s);
        p.plate.position.z = p.front + OUT * p.out;
        size(p.sign, p.here);
        p.edge.visible = p.out > 0.01;
        p.edge.scale.x = Math.max(p.out, 0.001);
      }
      size(slab, smooth(grown, 0, 0.3));
      const line = smooth(grown, 0.75, 1);
      for (const { parent } of feeds) parent.visible = line > 0.01;
      parcelMaterial.userData.glow = 1.7 * line;
      if (line > 0.01) draw(t); else for (const { play } of plates) play?.(clock);
      return moving;
    },
    // Where the line to the name of a plate begins: its front edge on the left.
    edgeOf: (id) => { const p = plates.find((q) => q.id === id); return [X - W / 2 + 0.05, plateAt(p.i).y - THICK / 2, p.front + OUT * p.out]; },
    /** For the checks: where each line begins and ends. */
    ends: () => Object.fromEntries(feeds.map(({ part, way }) => [part, { from: FEEDS[part].from, begin: way.getPoint(0).toArray(), end: way.getPoint(1).setY(way.getPoint(1).y - 0.2).toArray(), last: way.points.slice(-70).filter((_, i) => i % 5 === 0).map((p) => p.toArray()) }])),
    open: () => open,
    /** For the checks: how far each plate has come, from the lowest up. */
    come: () => plates.map((p) => group.visible ? p.plate.scale.x : 0),
  };
}
