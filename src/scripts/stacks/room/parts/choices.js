// Decide, for what only some sample forms have. Each choice falls at about two seconds of a round, as in decide.js.
import { shapes } from '../stage.js';
import { share, mix, smooth, clamp, ease, random } from '../timing.js';

const { box, cylinder, ball, ring, turned, tube, place, span, live } = shapes;

export function choices(kit) {
  const { three, v, of, glow, crowd } = kit, dark = of('decide', 'dark'), shell = of('decide', 'shell'), metal = of('decide', 'metal'), line = of('decide', 'line'), tint = of('decide', 'decide');
  const base = (g) => place(g, box(2.3, 0.07, 1.9, dark, 0.035), 0, 0.02, 0);
  const pin = (g, size = 1) => { const mesh = place(g, live(turned([[0, 0], [0.1, 0.17], [0.115, 0.24], [0.09, 0.3], [0, 0.32]].map(([r, y]) => [r * size, y * size]), glow('decide', 'decide', 1.3)))); return mesh; };
  const rod = (g, a, b, r, material) => span(place(g, cylinder(r, r, 1, material, 12)), a, b);

  return {
    // Calculated energies: atoms on their places, one is exchanged, and the most stable arrangement is taken.
    physics(g) {
      base(g);
      const X = -0.45, STEPS = 6, at = (i, j, k) => v(X - 0.42 + i * 0.42, 0.24 + j * 0.42, -0.34 + k * 0.42), sites = [];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) {
        const here = at(i, j, k);
        for (const [di, dj, dk] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) if (i + di < 3 && j + dj < 3 && k + dk < 3) rod(g, here, at(i + di, j + dj, k + dk), 0.017, metal);
        if ((i + j + k) % 2) place(g, ball(0.085, line), ...here.toArray()); else sites.push(here);
      }
      const light = glow('decide', 'decide', 1.2), atoms = sites.map((here, k) => ({ k, plain: place(g, live(ball(0.13, shell)), ...here.toArray()), other: place(g, live(ball(0.13, k % 2 ? light : tint)), ...here.toArray()) }));
      // The energy of each arrangement as a step; the lowest one is marked.
      const steps = Array.from({ length: STEPS }, (_, k) => place(g, live(box(0.13, 1, 0.5, k % 2 ? shell : metal, 0.02)), 0.42 + k * 0.145, 0, 0.1)), mark = pin(g, 0.75);
      const heights = (round) => { const next = random(round * 41 + 3); return steps.map(() => 0.3 + 0.75 * next()); };
      return (round, t) => {
        const a = heights(round - 1), b = heights(round), low = b.indexOf(Math.min(...b)), was = a.indexOf(Math.min(...a)), p = smooth(t, 1.2, 2.1);
        const heightOf = (k) => mix(a[k], b[k], smooth(t, 0.1 + k * 0.12, 0.7 + k * 0.12));
        steps.forEach((step, k) => { const h = heightOf(k); step.scale.y = h; step.position.y = 0.055 + h / 2; });
        mark.position.set(mix(0.42 + was * 0.145, 0.42 + low * 0.145, p), mix(heightOf(was), heightOf(low), p) + 0.13 + 0.3 * Math.sin(Math.PI * p) + 0.02 * Math.sin(t * 2.2), 0.1);
        mark.rotation.y = t;
        atoms.forEach(({ k, plain, other }) => {
          const on = (r) => (k * 5 + r * 3) % 7 < 3 ? 1 : 0, s = mix(on(round - 1), on(round), smooth(t, 0.2 + k * 0.08, 0.6 + k * 0.08));
          plain.visible = s < 0.99; other.visible = s > 0.01; plain.scale.setScalar(Math.max(1 - s, 0.01)); other.scale.setScalar(Math.max(s, 0.01));
        });
        light.userData.glow = 0.6 + 0.9 * smooth(t, 1.8, 2.2);
      };
    },
    // Rules set beforehand: at every fork a question sends the marker one way.
    rules(g) {
      base(g);
      const board = place(g, new three.Group(), 0, 0.12, -0.35);
      board.rotation.x = -0.3;
      const nodes = [[0, 1.42], [-0.5, 0.92], [0.5, 0.92], [-0.8, 0.36], [-0.27, 0.36], [0.27, 0.36], [0.8, 0.36]], kids = [[1, 2], [3, 4], [5, 6]];
      place(board, box(2.1, 1.66, 0.07, shell, 0.05), 0, 0.84, 0);
      const z = 0.075, spots = nodes.map(([x, y]) => v(x, y, z));
      kids.forEach((pair, i) => pair.forEach((k) => rod(board, spots[i], spots[k], 0.018, line)));
      const lights = nodes.map(([x, y], k) => { const light = glow('decide', 'decide', 0.2), mesh = place(board, k < 3 ? box(0.23, 0.23, 0.08, line, 0.02) : box(0.36, 0.2, 0.08, line, 0.04), x, y, z); if (k < 3) mesh.rotation.z = Math.PI / 4; const cap = place(board, live(k < 3 ? box(0.17, 0.17, 0.02, light, 0.01) : box(0.29, 0.13, 0.02, light, 0.02)), x, y, z + 0.045); if (k < 3) cap.rotation.z = Math.PI / 4; cap.castShadow = false; return { light, cap }; });
      const token = place(board, live(ball(0.075, glow('decide', 'decide', 1.6))));
      return (round, t) => {
        const first = round % 2, second = Math.floor(round / 2) % 2, way = [0, kids[0][first], kids[1 + first][second]], a = smooth(t, 0.5, 1.1), b = smooth(t, 1.4, 2);
        token.position.lerpVectors(spots[way[0]], spots[way[1]], a);
        if (b > 0) token.position.lerpVectors(spots[way[1]], spots[way[2]], b);
        token.position.z = z + 0.12 + 0.1 * Math.sin(Math.PI * (b > 0 ? b : a));
        lights.forEach(({ light, cap }, k) => { const i = way.indexOf(k), on = i < 0 ? 0 : smooth(t, [0.1, 1, 1.9][i], [0.3, 1.2, 2.1][i]); cap.visible = on > 0.01; light.userData.glow = 0.2 + 1.2 * on; });
      };
    },
    // Learning from rewards: step by step over a board, and the steps that paid light up.
    'reinforcement-learning'(g) {
      base(g);
      const N = 5, GAP = 0.36, cell = ([i, j]) => [(i - 2) * GAP, (j - 2) * GAP], WAY = [[0, 4], [0, 3], [1, 3], [1, 2], [2, 2], [3, 2], [3, 1], [4, 1], [4, 0]], paid = glow('decide', 'decide', 0.9);
      const tiles = [];
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const [x, z] = cell([i, j]), wall = (i * 7 + j * 3) % 6 === 0 && !WAY.some(([a, b]) => a === i && b === j);
        place(g, box(0.32, wall ? 0.34 : 0.08, 0.32, wall ? metal : shell, 0.03), x, wall ? 0.22 : 0.09, z);
        const k = WAY.findIndex(([a, b]) => a === i && b === j);
        if (k >= 0) tiles[k] = place(g, live(box(0.32, 0.1, 0.32, paid, 0.03)), x, 0.09, z);
      }
      const [gx, gz] = cell(WAY.at(-1));
      const goal = place(g, live(new three.Group()), gx, 0.16, gz);
      place(goal, cylinder(0.018, 0.018, 0.7, metal, 12), 0, 0.35, 0);
      place(goal, box(0.3, 0.2, 0.03, tint, 0.01), 0.16, 0.6, 0);
      const pawn = place(g, live(turned([[0.001, 0], [0.12, 0], [0.12, 0.04], [0.05, 0.1], [0.04, 0.24], [0.09, 0.27], [0.1, 0.35], [0.06, 0.42], [0.001, 0.44]], glow('decide', 'decide', 0.7))));
      return (round, t) => {
        const p = clamp((t - 0.15) / 2) * (WAY.length - 1), k = Math.min(WAY.length - 2, Math.floor(p)), f = smooth(p - k, 0.1, 0.9), [ax, az] = cell(WAY[k]), [bx, bz] = cell(WAY[k + 1]);
        pawn.position.set(mix(ax, bx, f), 0.14 + 0.16 * Math.sin(Math.PI * f), mix(az, bz, f));
        tiles.forEach((tile, i) => { const s = clamp(p - i + 0.6); tile.visible = s > 0.02; tile.scale.y = 0.2 + s; });
        goal.rotation.y = 0.3 * Math.sin(t * 1.4);
        goal.position.y = 0.16 + 0.12 * smooth(t, 2, 2.2) * (1 - smooth(t, 2.3, 2.7));
      };
    },
    // The best recipes of one round are combined and varied for the next.
    evolution(g) {
      base(g);
      const ROWS = 3, COLUMNS = 4, PARTS = 4, roles = ['decide', 'shell', 'line', 'metal'], material = roles.map((role) => of('decide', role)), next = random(17), spot = (row, k) => v(-0.78 + k * 0.52, 0.16 + (ROWS - 1 - row) * 0.52, -0.55 + row * 0.55);
      const genes = Array.from({ length: ROWS }, () => Array.from({ length: COLUMNS }, () => Array.from({ length: PARTS }, () => Math.floor(next() * 4))));
      // Each child has the upper half of one parent and the lower half of another, and one part of its own.
      const from = (k) => [[0, 2], [2, 0], [0, 2], [2, 1]][k];
      for (let row = 1; row < ROWS; row++) for (let k = 0; k < COLUMNS; k++) { const [a, b] = from(k); genes[row][k] = [genes[row - 1][a][0], genes[row - 1][a][1], genes[row - 1][b][2], genes[row - 1][b][3]]; genes[row][k][(k + row) % 4] = (genes[row][k][(k + row) % 4] + 1) % 4; }
      for (let row = 0; row < ROWS; row++) place(g, box(2.1, 0.05 + (ROWS - 1 - row) * 0.52, 0.5, dark, 0.03), 0, 0.05 + (ROWS - 1 - row) * 0.26, -0.55 + row * 0.55);
      const people = genes.map((list, row) => list.map((own, k) => { const body = place(g, live(new three.Group()), ...spot(row, k).toArray()); own.forEach((gene, i) => place(body, box(0.27, 0.1, 0.2, material[gene], 0.025), 0, 0.34 - i * 0.102, 0)); return body; }));
      const light = glow('decide', 'decide', 1.5), chosen = [0, 1].map(() => place(g, live(ring(0.21, 0.02, light)))), best = pin(g, 0.7);
      return (round, t) => {
        people.forEach((list, row) => list.forEach((body, k) => { const s = row ? smooth(t, 0.35 + (row - 1) * 0.8 + k * 0.1, 0.75 + (row - 1) * 0.8 + k * 0.1) : 1; body.visible = s > 0.01; body.scale.setScalar(Math.max(s, 0.01)); }));
        const row = t < 1.1 ? 0 : 1, parents = [0, 2];
        chosen.forEach((mark, k) => { mark.position.copy(spot(row, parents[k])); mark.visible = t < 2; });
        const at = spot(2, round % COLUMNS); best.position.set(at.x, at.y + 0.42 + 0.03 * Math.sin(t * 2.2), at.z); best.rotation.y = t; best.visible = t > 1.9; best.scale.setScalar(Math.max(0.01, smooth(t, 1.9, 2.2)));
      };
    },
    // Control while it runs: the value is held between two lines by opening and closing a valve.
    'live-control'(g) {
      base(g);
      const board = place(g, new three.Group(), -0.2, 0.12, -0.35), COUNT = 28, bright = glow('decide', 'decide', 1.5);
      board.rotation.x = -0.3;
      place(board, box(1.75, 1.3, 0.07, shell, 0.05), 0, 0.68, 0);
      for (const y of [0.52, 0.92]) place(board, box(1.55, 0.02, 0.02, line, 0.005), 0, y, 0.05);
      const points = kit.swarm(COUNT, bright, board), spot = v(0, 0, 0), value = (x) => 0.72 + 0.17 * Math.sin(x * 2.1) + 0.05 * Math.sin(x * 5.3);
      place(g, cylinder(0.2, 0.22, 0.5, metal), 0.92, 0.3, 0.3);
      const wheel = place(g, live(new three.Group()), 0.92, 0.66, 0.3);
      place(wheel, ring(0.24, 0.035, tint)); place(wheel, cylinder(0.05, 0.05, 0.2, dark, 20), 0, -0.05, 0);
      for (const a of [0, Math.PI / 2]) { const spoke = place(wheel, box(0.46, 0.03, 0.04, tint, 0.01)); spoke.rotation.y = a; }
      const curve = new three.CatmullRomCurve3([v(0.62, 0.3, -0.4), v(0.92, 0.18, -0.35), v(0.95, 0.14, 0), v(0.92, 0.14, 0.15)]);
      place(g, tube(curve, 0.028, line, 40));
      return (round, t) => {
        const now = round * 3 + t * 0.9;
        for (let k = 0; k < COUNT; k++) points.set(k, spot.set(-0.76 + k / (COUNT - 1) * 1.52, value(now - (COUNT - 1 - k) * 0.12), 0.07), k === COUNT - 1 ? 0.055 : 0.026);
        points.show(COUNT);
        wheel.rotation.y = 5 * (value(now) - 0.72) + 0.4 * t;
      };
    },
    // A model draws molecules, and keeps the one for which a route of synthesis exists.
    'generative-synthesis'(g) {
      base(g);
      const FULL = [[0, 0, 0], [0.26, 0.15, 0], [0.52, 0, 0], [0.52, -0.3, 0], [0.26, -0.45, 0], [0, -0.3, 0], [0.78, 0.15, 0.05], [-0.26, 0.15, 0.05], [1.02, -0.02, 0.1]], BONDS = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [2, 6], [0, 7], [6, 8]];
      const molecule = place(g, live(new three.Group()), -0.28, 1.12, -0.35), at = FULL.map((p) => v(...p).sub(v(0.3, -0.12, 0))), light = glow('decide', 'decide', 1);
      const atoms = at.map((p, k) => place(molecule, live(ball(k > 5 ? 0.115 : 0.095, k > 5 ? light : shell)), ...p.toArray())), bonds = BONDS.map(([a, b]) => live(rod(molecule, at[a], at[b], 0.032, metal)));
      place(g, cylinder(0.02, 0.03, 0.62, metal, 12), -0.28, 0.36, -0.35);
      // The route: three parts become two, and two become one.
      const nodes = [[-0.75, 0.55], [0, 0.55], [0.75, 0.55], [-0.38, 0.2], [0.75, 0.2]].map(([x, z]) => v(x, 0.12, z)), way = [[0, 3], [1, 3], [2, 4], [3, 4]];
      const roads = way.map(([a, b]) => { rod(g, nodes[a], nodes[b], 0.016, line); return live(rod(g, nodes[a], nodes[b], 0.026, light)); });
      const blocks = nodes.map((p, k) => place(g, live(k < 3 ? box(0.2, 0.16, 0.2, k === 1 ? shell : tint, 0.03) : k === 3 ? box(0.24, 0.22, 0.24, metal, 0.04) : ball(0.15, light)), p.x, p.y + 0.04, p.z));
      return (round, t) => {
        atoms.forEach((atom, k) => { const s = smooth(t, 0.1 + k * 0.11, 0.35 + k * 0.11); atom.visible = s > 0.01; atom.scale.setScalar(Math.max(s, 0.01)); });
        bonds.forEach((bond, k) => { bond.visible = t > 0.3 + k * 0.11; });
        molecule.rotation.y = 0.5 * Math.sin(t * 0.8 + round);
        roads.forEach((road, k) => { road.visible = t > 1.2 + (k > 1 ? 0.5 : 0) + k * 0.08; });
        blocks.forEach((block, k) => { const s = smooth(t, 1 + (k > 2 ? 0.45 * (k - 2) : 0), 1.25 + (k > 2 ? 0.45 * (k - 2) : 0)); block.scale.setScalar(Math.max(s, 0.01)); });
      };
    },
  };
}
