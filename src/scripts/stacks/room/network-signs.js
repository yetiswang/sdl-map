// The eight signs of "Connected labs": what passes between labs, each a small thing of its own that is known without its name.
// Each stands in a group that faces the visitor, about two units high around its middle, and draws any moment of its turn.
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { shapes } from './stage.js';
import { smooth, clamp, bell, mix, random } from './timing.js';
import { PLAN } from './crossings.js';

const { solid, place, live, turned, span } = shapes;
export const signOf = (id) => `sign-${id}`;

/** Work in parts (turns.js). Gives for each crossing { group, draw(t, …) }: t is the moment of its turn. */
export function* buildSigns(kit) {
  const { three, v, of, glow, glass, crowd, swarm } = kit;
  const block = (w, h, d, material, radius = 0.05) => solid(new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, w / 2.01, h / 2.01, d / 2.01)), material);
  const drum = (top, bottom, h, material, sides = 32) => solid(new three.CylinderGeometry(top, bottom, h, sides), material);
  const ring = (r, thick, material, arc = Math.PI * 2) => solid(new three.TorusGeometry(r, thick, 10, 48, arc), material);
  const pipe = (points, r, material, pieces = 40) => solid(new three.TubeGeometry(kit.line(points), pieces, r, 8, false), material);
  const cut = (outline, holes, deep, material) => {
    const shape = new three.Shape(outline.map(([x, y]) => new three.Vector2(x, y)));
    for (const [x, y, r] of holes) shape.holes.push(new three.Path().absarc(x, y, r, 0, Math.PI * 2));
    return solid(new three.ExtrudeGeometry(shape, { depth: deep, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 20 }).translate(0, 0, -deep / 2), material);
  };

  const SIGNS = {
    // An order slip: paper torn off a roll, with lines and boxes to tick.
    request(on, part) {
      const teeth = Array.from({ length: 11 }, (_, k) => [0.8 - k * 0.16, -1.08 - (k % 2 ? 0.13 : 0)]);
      place(on, cut([[-0.8, 1.15], [0.8, 1.15], ...teeth], [], 0.05, of(part, 'plate')));
      const ink = of(part, 'screen');
      place(on, block(0.95, 0.17, 0.04, ink, 0.02), -0.12, 0.82, 0.07);
      const ticks = [0.32, -0.14, -0.6].map((y, k) => {
        place(on, block(0.27, 0.27, 0.04, ink, 0.03), -0.5, y, 0.07);
        place(on, block(0.17, 0.17, 0.05, of(part, 'plate'), 0.02), -0.5, y, 0.075);
        place(on, block([0.72, 0.52, 0.64][k], 0.1, 0.04, ink, 0.02), -0.15 + [0.36, 0.26, 0.32][k], y, 0.07);
        const tick = place(on, live(new three.Group()), -0.5, y, 0.13), mark = of(part, 'screen');
        for (const [a, b] of [[[-0.11, 0, 0], [-0.03, -0.09, 0]], [[-0.03, -0.09, 0], [0.15, 0.15, 0]]]) tick.add(span(drum(0.032, 0.032, 1, mark, 8), v(...a), v(...b)));
        return tick;
      });
      ticks.forEach((tick, k) => { tick.visible = k === 0; });
    },
    // A sample in a carrier: a vial under a clear cover, on a case with a handle.
    sample(on, part) {
      const clear = glass(part);
      place(on, drum(0.86, 0.92, 0.42, of(part, 'dark')), 0, -0.86, 0);
      place(on, solid(new three.TorusGeometry(0.89, 0.045, 8, 48), of(part, 'metal'))).rotation.x = Math.PI / 2;
      on.children.at(-1).position.y = -0.64;
      place(on, drum(0.42, 0.42, 0.86, glow(part, 'film', 0.35)), 0, -0.2, 0);
      place(on, drum(0.46, 0.46, 0.26, of(part, 'shell')), 0, 0.36, 0);
      const cover = place(on, solid(new three.CylinderGeometry(0.8, 0.8, 1.35, 40, 1, true), clear), 0, 0.03, 0);
      cover.castShadow = false;
      place(on, drum(0.84, 0.84, 0.2, of(part, 'dark')), 0, 0.78, 0);
      place(on, pipe([[-0.5, 0.86, 0], [-0.46, 1.2, 0], [0, 1.32, 0], [0.46, 1.2, 0], [0.5, 0.86, 0]], 0.075, of(part, 'shell')));
    },
    // Raw data: points in a stream, not yet in order. While it travels the stream runs along the way (network.js).
    'raw-data'(on, part) {
      const next = random(3), seeds = Array.from({ length: 46 }, () => [next(), next(), next(), next()]), dots = swarm(46, glow(part, 'measure', 0.8), on), at = v(0, 0, 0);
      return (t) => {
        seeds.forEach(([a, b, c, d], k) => {
          const f = (a + t * (0.1 + 0.05 * d)) % 1, x = -1.5 + 3 * f;
          dots.set(k, at.set(x, 0.75 * (b - 0.5) * (1.1 + 0.5 * Math.sin(6 * f)) + 0.18 * Math.sin(x * 3 + c * 5), 0.6 * (c - 0.5)), (0.07 + 0.08 * d) * smooth(f, 0, 0.12) * (1 - smooth(f, 0.88, 1)));
        });
        dots.show(46);
      };
    },
    // A result: a finished curve on a card, with its best point marked.
    result(on, part) {
      const height = (x) => -0.62 + 1.12 * bell(x, 0.2, 0.34) + 0.22 * bell(x, -0.75, 0.22);
      place(on, block(2.7, 1.95, 0.12, of(part, 'plate'), 0.09));
      place(on, block(2.46, 1.71, 0.06, of(part, 'screen'), 0.05), 0, 0, 0.06);
      place(on, block(2.1, 0.035, 0.03, of(part, 'metal'), 0.01), 0, -0.7, 0.11);
      place(on, block(0.035, 1.4, 0.03, of(part, 'metal'), 0.01), -1.05, 0, 0.11);
      place(on, pipe(Array.from({ length: 28 }, (_, k) => { const x = mix(-1.02, 1.05, k / 27); return [x, height(x), 0.13]; }), 0.05, glow(part, 'measure', 1.2), 72));
      const top = place(on, solid(new three.SphereGeometry(0.13, 18, 12), glow(part, 'calc', 1.3)), 0.2, height(0.2), 0.16);
      top.castShadow = false;
    },
    // Coordination: one plan for several labs. A board with a row for each, and blocks that begin where another row's end.
    coordination(on, part) {
      place(on, block(2.8, 2, 0.12, of(part, 'plate'), 0.09));
      place(on, block(2.6, 1.8, 0.06, of(part, 'screen'), 0.05), 0, 0, 0.06);
      const HIGH = 0.4, left = -0.92, wide = 2.08, y = (row) => 0.63 - row * 0.42, light = glow(part, 'shell', 0); // light on the dark board in both themes
      for (const row of [0, 1, 2, 3]) {
        const mark = place(on, drum(0.08, 0.08, 0.05, of(part, 'metal'), 20), left - 0.2, y(row), 0.1);
        mark.rotation.x = Math.PI / 2;
        place(on, block(wide, 0.03, 0.03, of(part, 'line'), 0.01), left + wide / 2, y(row), 0.09);
      }
      const blocks = PLAN.map(({ row, from, to }) => {
        const long = (to - from) * wide, own = place(on, live(new three.Group()), left + from * wide, y(row), 0.13);
        place(own, block(long, HIGH - 0.08, 0.1, light, 0.05), long / 2, 0, 0).castShadow = false;
        return own;
      });
      // How far each block is filled at a moment of the turn; without one the plan is full.
      return (t = Infinity) => {
        light.userData.glow = t < Infinity ? 0.3 : 0; // waiting it is as quiet as the others
        PLAN.forEach(({ begins, ends }, k) => { const s = clamp((t - begins) / (ends - begins)); blocks[k].visible = s > 0.01; blocks[k].scale.x = Math.max(0.001, s); });
      };
    },
    // Identity and words: a luggage tag with the same mark everywhere.
    'identity-and-words'(on, part) {
      on.add(tag(part));
    },
    // Access: a key.
    access(on, part) {
      const key = place(on, live(new three.Group())), metal = of(part, 'stand');
      place(key, ring(0.52, 0.15, metal), -0.95, 0, 0);
      const shaft = place(key, drum(0.13, 0.13, 1.95, metal, 20), 0.55, 0, 0);
      shaft.rotation.z = Math.PI / 2;
      place(key, block(0.2, 0.52, 0.17, metal, 0.03), 1.33, -0.28, 0);
      place(key, block(0.2, 0.38, 0.17, metal, 0.03), 0.95, -0.22, 0);
      return (t, turn) => { key.rotation.x = turn; };
    },
    // Shared models: a network that is put together from pieces.
    'shared-models'(on, part) {
      const ROWS = [3, 4, 4, 2], x = (row) => -1.35 + row * 0.9, y = (row, k) => (k - (ROWS[row] - 1) / 2) * 0.62, nodes = [], wire = of(part, 'line');
      const rows = ROWS.map((count, row) => {
        const own = place(on, live(new three.Group()));
        for (let k = 0; k < count; k++) {
          nodes.push([row, v(x(row), y(row, k), 0)]);
          place(own, solid(new three.SphereGeometry(0.19, 18, 12), of(part, 'stand')), x(row), y(row, k), 0);
          if (row) for (let j = 0; j < ROWS[row - 1]; j++) own.add(span(drum(0.028, 0.028, 1, wire, 6), v(x(row - 1), y(row - 1, j), 0), v(x(row), y(row, k), 0)));
        }
        return own;
      });
      const signal = swarm(nodes.length, glow(part, 'calc', 0.45), on);
      // `grown`: how many of its rows stand there; `lit`: how far a light has gone through them.
      return (t, grown = 4, lit = -1) => {
        rows.forEach((own, row) => { const s = clamp(grown - row); own.visible = s > 0.01; own.scale.setScalar(Math.max(0.001, s)); own.position.x = x(row) * (1 - s); });
        nodes.forEach(([row, at], k) => signal.set(k, at, 0.27 * bell(lit, row, 0.55)));
        signal.show(lit > -0.9 ? nodes.length : 0);
      };
    },
  };

  /** A tag as `identity-and-words` has it; every room gets one like it. */
  function tag(part) {
    const group = new three.Group(), ink = of(part, 'screen');
    group.add(cut([[-0.95, 0.72], [-1.45, 0.3], [-1.45, -0.3], [-0.95, -0.72], [1.35, -0.72], [1.35, 0.72]], [[-1, 0, 0.19]], 0.09, of(part, 'plate')));
    // The mark: bars of different width, as on a label that a machine reads.
    [[-0.42, 0.1], [-0.2, 0.2], [0.06, 0.07], [0.27, 0.16], [0.52, 0.07], [0.72, 0.22], [0.98, 0.1]].forEach(([x, w]) => place(group, block(w, 0.86, 0.04, ink, 0.01), x, 0, 0.1));
    place(group, pipe([[-1, 0, 0.1], [-1.35, 0.35, 0.2], [-1.75, 0.75, 0.05], [-2.05, 0.62, -0.1], [-1.75, 0.35, -0.2], [-1.2, 0.1, -0.12], [-1, 0, -0.1]], 0.04, of(part, 'metal')));
    return group;
  }
  /** What the key opens: a lock whose bow goes up. */
  function lock(part) {
    const group = new three.Group(), bow = place(group, live(new three.Group()), 0, 0.3, 0);
    place(group, block(1.7, 1.35, 0.6, of(part, 'plate'), 0.16), 0, -0.35, 0);
    place(group, drum(0.2, 0.2, 0.08, of(part, 'screen'), 24), 0, -0.22, 0.31).rotation.x = Math.PI / 2;
    place(group, block(0.15, 0.42, 0.08, of(part, 'screen'), 0.02), 0, -0.46, 0.31);
    place(bow, ring(0.52, 0.12, of(part, 'stand'), Math.PI), 0, 0.42, 0);
    for (const s of [-1, 1]) place(bow, drum(0.12, 0.12, 0.5, of(part, 'stand'), 16), s * 0.52, 0.2, 0);
    return { group, open(p) { bow.position.y = 0.3 + 0.34 * p; } };
  }

  const signs = {};
  for (const [id, build] of Object.entries(SIGNS)) {
    const group = place(kit.group, live(new three.Group()));
    signs[id] = { id, group, draw: build(group, signOf(id)) ?? (() => {}) };
    yield;
  }
  return { signs, tag, lock };
}
