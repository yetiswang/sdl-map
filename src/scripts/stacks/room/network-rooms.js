// The small rooms around the lab in "Connected labs", one for each kind, known by what stands on the bench: larger than
// life and with little detail. Shapes stand for the kind of work, never for a real instrument.
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { shapes } from './stage.js';
import { ROOM } from './crossings.js';

const { solid, place, live, turned, span } = shapes;
const [WIDE, DEEP] = ROOM, BENCH = 0.72;
export const partOf = (kind) => `room-${kind}`;

/** Work in parts (turns.js). Gives one group for each kind, with the light of its edge. */
export function* buildRooms(kit) {
  const { three, v, of, glow, glass, line } = kit;
  // Rounder than a plain box and lighter than the boxes of the lab, which are seen from nearby.
  const block = (w, h, d, material, radius = 0.08) => solid(new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, w / 2.01, h / 2.01, d / 2.01)), material);
  const drum = (top, bottom, h, material, sides = 32) => solid(new three.CylinderGeometry(top, bottom, h, sides), material);
  const bead = (r, material) => solid(new three.SphereGeometry(r, 18, 12), material);
  const hoop = (r, thick, material, arc = Math.PI * 2) => { const mesh = solid(new three.TorusGeometry(r, thick, 8, 48, arc), material); mesh.rotation.x = Math.PI / 2; return mesh; };
  const pipe = (points, r, material) => solid(new three.TubeGeometry(line(points), 28, r, 8, false), material);
  const rod = (parent, a, b, r, material) => { const mesh = span(drum(r, r, 1, material, 12), v(...a), v(...b)); parent.add(mesh); return mesh; };

  function bench(on, part, w = 8.6, d = 5.6) {
    place(on, block(w - 0.3, 0.16, d - 0.3, of(part, 'rubber')), 0, 0.08, 0);
    place(on, block(w, BENCH - 0.1, d, of(part, 'plinth'), 0.18), 0, 0.1 + (BENCH - 0.1) / 2, 0);
    place(on, block(w - 0.7, 0.06, d - 0.7, of(part, 'deck'), 0.03), 0, BENCH + 0.02, 0);
    return place(on, new three.Group(), 0, BENCH + 0.05, 0);
  }
  // The same small arm in every room: these labs run by themselves.
  function arm(top, part, x, z, turn) {
    const base = place(top, new three.Group(), x, 0, z);
    base.rotation.y = turn;
    place(base, drum(0.42, 0.5, 0.3, of(part, 'dark')), 0, 0.15, 0);
    rod(base, [0, 0.3, 0], [0, 1.5, 0], 0.2, of(part, 'shell'));
    place(base, bead(0.28, of(part, 'dark')), 0, 1.55, 0);
    rod(base, [0, 1.55, 0], [1.25, 2.15, 0], 0.16, of(part, 'shell'));
    place(base, bead(0.22, of(part, 'dark')), 1.25, 2.15, 0);
    rod(base, [1.25, 2.15, 0], [1.75, 1.25, 0], 0.12, of(part, 'shell'));
    place(base, drum(0.13, 0.2, 0.22, of(part, 'metal')), 1.78, 1.12, 0);
  }

  const KINDS = {
    // Chemistry in solution: a large flask on a stand, fed from bottles.
    solution(on, part) {
      const top = bench(on, part), liquid = of(part, 'film'), clear = glass(part);
      const flask = place(top, new three.Group(), -0.7, 0, 0.1);
      place(flask, drum(0.95, 1.05, 0.32, of(part, 'dark')), 0, 0.16, 0);
      place(flask, turned([[0, 0.42], [0.7, 0.55], [1.17, 1.05], [1.27, 1.55], [1.24, 1.8], [0, 1.8]], liquid));
      const wall = place(flask, turned([[0, 0.34], [0.75, 0.47], [1.25, 1], [1.38, 1.6], [1.22, 2.2], [0.75, 2.68], [0.36, 2.95], [0.34, 3.95], [0.46, 4.02]], clear));
      wall.castShadow = false;
      place(flask, hoop(0.42, 0.06, of(part, 'metal')), 0, 3.98, 0);
      for (const [x, z, h] of [[2.1, -1.2, 1.5], [3.1, -1.2, 1.5], [2.6, 0, 1.15]]) {
        place(top, drum(0.4, 0.4, h, of(part, 'shell')), x, h / 2, z);
        place(top, drum(0.2, 0.36, 0.22, of(part, 'shell')), x, h + 0.1, z);
        place(top, drum(0.22, 0.22, 0.24, of(part, 'dark')), x, h + 0.3, z);
      }
      place(top, pipe([[2.1, 1.85, -1.2], [1.9, 3.4, -1], [0.6, 4.7, -0.3], [-0.55, 4.6, 0.05], [-0.7, 3.4, 0.1]], 0.055, of(part, 'line')));
      const rack = place(top, new three.Group(), 2, 0, 1.55);
      place(rack, block(3, 0.34, 0.7, of(part, 'dark')), 0, 0.17, 0);
      for (let k = 0; k < 5; k++) { place(rack, drum(0.17, 0.17, 0.75, k % 2 ? liquid : of(part, 'shell'), 20), -1.16 + k * 0.58, 0.6, 0); place(rack, drum(0.19, 0.19, 0.14, of(part, 'metal'), 20), -1.16 + k * 0.58, 1.02, 0); }
      arm(top, part, -3.3, -1.3, -0.5);
    },
    // Batteries: round cells standing in a tray, with their poles, and a large one in the test clamp.
    batteries(on, part) {
      const top = bench(on, part);
      const cell = (parent, x, z, r, h, band) => {
        const one = place(parent, new three.Group(), x, 0, z);
        place(one, drum(r, r, h * 0.72, of(part, band)), 0, h * 0.36, 0);
        place(one, drum(r, r, h * 0.24, of(part, 'metal')), 0, h * 0.84, 0);
        place(one, drum(r * 0.98, r * 0.98, h * 0.03, of(part, 'dark')), 0, h * 0.725, 0);
        place(one, drum(r * 0.42, r * 0.42, h * 0.09, of(part, 'metal')), 0, h * 1.0, 0);
        return one;
      };
      const big = cell(top, -1.35, 0.35, 0.92, 3.3, 'film');
      for (const [w, h] of [[0.62, 0.17], [0.17, 0.62]]) place(big, block(w, h, 0.08, of(part, 'shell'), 0.03), 0, 1.45, 0.9);
      place(top, block(2.5, 0.2, 2.3, of(part, 'dark')), -1.35, 0.1, 0.35);
      const tray = place(top, new three.Group(), 2.05, 0, 0.3);
      place(tray, block(3.1, 0.36, 3.3, of(part, 'dark'), 0.1), 0, 0.18, 0);
      for (let x = 0; x < 3; x++) for (let z = 0; z < 3; z++) cell(tray, -0.95 + x * 0.95, -1 + z * 1, 0.36, 1.55, (x + z) % 3 ? 'shell' : 'film');
      place(top, pipe([[-1.35, 3.4, 0.35], [-1.35, 4.1, 0.2], [-0.3, 4.1, -1.2], [0.1, 2.2, -2]], 0.05, of(part, 'line')));
      const meter = place(top, new three.Group(), 0.1, 0, -1.95);
      place(meter, block(1.7, 2, 0.7, of(part, 'shell'), 0.1), 0, 1, 0);
      place(meter, block(1.36, 0.9, 0.06, of(part, 'screen'), 0.04), 0, 1.35, 0.35);
      place(meter, block(0.95, 0.09, 0.04, glow(part, 'measure', 0.8), 0.02), -0.08, 1.35, 0.39);
      arm(top, part, -3.4, -1.3, -0.35);
    },
    // Living cells: a large dish with cells in it, and a microscope.
    cells(on, part) {
      const top = bench(on, part), body = of(part, 'film'), core = of(part, 'filmDark'), dish = place(top, new three.Group(), -1.05, 0, 0.35);
      place(dish, drum(2.02, 2.02, 0.16, of(part, 'shell'), 48), 0, 0.1, 0);
      const wall = place(dish, solid(new three.CylinderGeometry(2.12, 2.12, 0.62, 48, 1, true), glass(part)), 0, 0.33, 0);
      wall.castShadow = false;
      place(dish, hoop(2.12, 0.05, of(part, 'metal')), 0, 0.64, 0);
      for (const [x, z, r] of [[-0.95, -0.75, 0.55], [0.35, -1.05, 0.48], [1.2, -0.15, 0.52], [-0.05, 0.1, 0.62], [-1.2, 0.55, 0.46], [0.75, 1.02, 0.56], [-0.35, 1.3, 0.42]]) {
        const cell = place(dish, bead(r, body), x, 0.22, z);
        cell.scale.set(1.12, 0.52, 0.95);
        place(dish, bead(r * 0.4, core), x + r * 0.12, 0.22 + r * 0.42, z + r * 0.08).scale.y = 0.6;
      }
      const scope = place(top, new three.Group(), 2.55, 0, -0.35);
      scope.rotation.y = -0.35;
      place(scope, block(1.9, 0.3, 2.1, of(part, 'dark'), 0.12), 0, 0.15, 0);
      place(scope, block(0.55, 2.9, 0.6, of(part, 'shell'), 0.16), 0, 1.6, -0.75);
      place(scope, block(0.62, 0.6, 1.9, of(part, 'shell'), 0.2), 0, 2.95, -0.1);
      place(scope, block(1.4, 0.14, 1.2, of(part, 'metal'), 0.05), 0, 1.05, 0.25);
      rod(scope, [0, 1.75, 0.45], [0, 2.8, 0.45], 0.21, of(part, 'metal'));
      place(scope, drum(0.12, 0.2, 0.42, of(part, 'dark'), 20), 0, 1.6, 0.45);
      rod(scope, [0, 3.05, 0.35], [0, 4, 0.95], 0.24, of(part, 'dark'));
      arm(top, part, -3.55, -1.5, -0.45);
    },
    // A large shared instrument: a ring of magnets, and beams that leave it for their stations.
    instrument(on, part) {
      const ring = place(on, new three.Group(), -1.35, 0, -0.35), R = 2.75;
      place(ring, drum(R + 0.85, R + 0.95, 0.3, of(part, 'plinth'), 56), 0, 0.15, 0);
      place(ring, drum(R - 0.8, R - 0.8, 0.06, of(part, 'dark'), 48), 0, 0.31, 0);
      place(ring, hoop(R, 0.13, of(part, 'metal'))).position.y = 0.85;
      for (let k = 0; k < 16; k++) {
        const a = (k + 0.5) / 16 * Math.PI * 2, magnet = place(ring, block(0.5, 0.86, 0.62, of(part, k % 4 ? 'shell' : 'dark'), 0.1), Math.cos(a) * R, 0.74, Math.sin(a) * R);
        magnet.rotation.y = -a;
      }
      place(ring, drum(0.8, 0.95, 0.9, of(part, 'shell'), 32), 0, 0.75, 0);
      place(ring, drum(0.45, 0.8, 0.3, of(part, 'metal'), 32), 0, 1.35, 0);
      // Beams leave along the tangent.
      for (const [a, length] of [[-0.95, 2.6], [-0.2, 3.35], [0.52, 3.1]]) {
        const from = [Math.cos(a) * R, 0.85, Math.sin(a) * R], way = [-Math.sin(a), Math.cos(a)], to = [from[0] + way[0] * length, 0.85, from[2] + way[1] * length];
        const beam = rod(ring, from, to, 0.05, glow(part, 'measure', 1.5));
        beam.castShadow = false;
        const hut = place(ring, new three.Group(), to[0] + way[0] * 0.6, 0, to[2] + way[1] * 0.6);
        hut.rotation.y = -a;
        place(hut, block(1.35, 1.5, 1.5, of(part, 'plinth'), 0.12), 0, 0.75, 0);
        place(hut, block(1.1, 0.1, 1.24, of(part, 'metal'), 0.04), 0, 1.53, 0);
        place(hut, block(0.55, 0.42, 0.06, glow(part, 'measure', 0.35), 0.03), 0, 0.9, 0.76);
      }
    },
    // Films: a coated round plate on a stage, under a gantry.
    films(on, part) {
      const top = bench(on, part), stage = place(top, new three.Group(), -0.2, 0, 0.35);
      place(stage, drum(1.9, 2.05, 0.4, of(part, 'dark'), 48), 0, 0.2, 0);
      place(stage, drum(1.75, 1.75, 0.09, of(part, 'shell'), 56), 0, 0.45, 0);
      place(stage, drum(1.62, 1.62, 0.05, of(part, 'film'), 56), 0, 0.52, 0);
      for (const x of [-2.6, 2.6]) place(stage, block(0.42, 3.1, 0.6, of(part, 'shell'), 0.12), x, 1.55, -0.3);
      place(stage, block(5.7, 0.42, 0.6, of(part, 'shell'), 0.14), 0, 3.1, -0.3);
      place(stage, block(0.9, 0.85, 0.75, of(part, 'dark'), 0.12), 0.35, 2.7, -0.1);
      place(stage, drum(0.3, 0.1, 0.95, of(part, 'metal'), 24), 0.35, 1.85, -0.1);
    },
  };

  /** The edge of a floor, which lights up when something arrives. */
  function edge(parent, w, d, y = 0.02) {
    const light = glow(null, 'calc', 0), rim = place(parent, live(new three.Group()), 0, y, 0);
    for (const s of [-1, 1]) {
      place(rim, solid(new three.BoxGeometry(w, 0.05, 0.12), light), 0, 0, s * d / 2).castShadow = false;
      place(rim, solid(new three.BoxGeometry(0.12, 0.05, d), light), s * w / 2, 0, 0).castShadow = false;
    }
    rim.visible = false;
    return { draw(on) { rim.visible = on > 0.01; light.userData.glow = 0.36 * on; } };
  }

  const rooms = [];
  for (const [kind, build] of Object.entries(KINDS)) {
    const group = place(kit.group, live(new three.Group())), part = partOf(kind);
    place(group, block(WIDE, 0.34, DEEP, of(part, 'floor'), 0.16), 0, -0.17, 0);
    build(group, part);
    rooms.push({ kind, part, group, rim: edge(group, WIDE - 0.5, DEEP - 0.5), come: 0 });
    yield;
  }
  return { rooms, edge };
}
