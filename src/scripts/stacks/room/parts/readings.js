// Analyse, for what only some sample forms have, on the same screen as analyse.js. What was measured arrives point by
// point, and becomes a result at RESULT. Every reading gives back what draws it, and where a point lands.
import { shapes } from '../stage.js';
import { POINTS, share, mix, smooth, size, random, bell, pointX, arrivesAt, RESULT } from '../timing.js';

const { ball, ring, place, live } = shapes;

export function readings({ kit, screen, flatBox, grid, trace, graph, found, faint, bright, white, DEPTH }) {
  const { v, form, swarm, crowd } = kit, spot = v(0, 0, 0), on = (option) => form(screen, (r) => r.analyse === option, { flat: true, part: 'analyse', names: [option] });
  const shown = (t, from, to) => t < 9.9 ? (found(t) > 0.5 ? 1 : 0) : smooth(t, from, to);

  // The curve that is wanted as a dotted line, the measured points, and how far they lie from it.
  const target = on('target-match');
  grid(target);
  const wanted = (x) => 0.36 + 0.86 * bell(x, 0.1, 0.34), measured = (k) => 0.36 + 0.7 * bell(pointX(k), -0.12, 0.42) + 0.05 * Math.sin(k * 2.3);
  const line = trace(target, graph(wanted, -1.2, 1.2), 0.018, kit.glow('analyse', 'line', 0.8)), dots = swarm(POINTS, bright, target), gaps = crowd(POINTS, shapes.box(1, 1, 1, null, 0.1).geometry, white, target), goal = place(target, live(ring(0.1, 0.02, bright)), 0.1, wanted(0.1), DEPTH);
  goal.rotation.x = 0;
  function drawTarget(round, t) {
    line.draw(1);
    for (let k = 0; k < POINTS; k++) {
      const y = measured(k), to = wanted(pointX(k)), p = shown(t, 13.4 + k * 0.1, 13.8 + k * 0.1);
      dots.set(k, spot.set(pointX(k), y, 0.1), 0.045 * found(t, arrivesAt(k), arrivesAt(k) + 0.2));
      gaps.set(k, [pointX(k), mix(y, (y + to) / 2, p), 0.092], [0.022, Math.max(0.001, Math.abs(to - y) * p), 0.008]);
    }
    dots.show(POINTS); gaps.show(POINTS);
    size(goal, found(t, RESULT, RESULT + 0.3));
  }

  // A map of mixtures: each measured one is a point, and alike ones get the same label.
  const phases = on('phase-labels'), next = random(31), SPOTS = Array.from({ length: 45 }, (_, k) => [-1.18 + (k % 9) * 0.295 + 0.05 * (next() - 0.5), 0.36 + Math.floor(k / 9) * 0.262 + 0.05 * (next() - 0.5)]);
  const kindOf = ([x, y]) => y > 0.95 + 0.35 * x ? 0 : y > 0.35 + 0.5 * x ? 1 : 2, kinds = SPOTS.map(kindOf), raw = swarm(45, faint, phases), labelled = [bright, white, kit.glow('analyse', 'film', 0.8)].map((material) => swarm(45, material, phases));
  const borders = [[(x) => 0.95 + 0.35 * x, -1.28, 0.95], [(x) => 0.35 + 0.5 * x, 0, 1.28]].map(([f, from, to]) => trace(phases, graph(f, from, to), 0.012, white, 40));
  function drawPhases(round, t) {
    const n = [0, 0, 0], many = SPOTS.length;
    SPOTS.forEach(([x, y], k) => {
      const come = found(t, 11 + (k * 0.618 % 1) * 2.4, 11.2 + (k * 0.618 % 1) * 2.4), label = shown(t, 13.5 + kinds[k] * 0.4, 13.8 + kinds[k] * 0.4);
      raw.set(k, spot.set(x, y, 0.09), 0.05 * come * (1 - label));
      if (label > 0.01) labelled[kinds[k]].set(n[kinds[k]]++, spot.set(x, y, 0.09), 0.062 * come * label);
    });
    raw.show(many);
    labelled.forEach((group, k) => group.show(n[k]));
    borders.forEach((border, k) => border.draw(shown(t, 14.4 + k * 0.2, 15 + k * 0.2)));
  }

  // Many small readings side by side: each is passed, or crossed out and left aside.
  const checks = on('quality-checks'), dim = kit.glow('analyse', 'line', 0.5), TILES = Array.from({ length: 8 }, (_, k) => {
    const x = -0.99 + (k % 4) * 0.66, y = 1.18 - Math.floor(k / 4) * 0.62, bad = k === 2 || k === 5;
    for (const dy of [-0.27, 0.27]) place(checks, flatBox(0.58, 0.01, faint), x, y + dy, 0.079);
    for (const dx of [-0.29, 0.29]) place(checks, flatBox(0.01, 0.54, faint), x + dx, y, 0.079);
    const curve = trace(checks, graph((at) => y - 0.16 + (bad ? 0.13 + 0.11 * Math.sin((at - x) * 34 + k) : 0.3 * bell(at, x - 0.03 + 0.03 * (k % 3), 0.075)), x - 0.23, x + 0.23, 26), 0.013, bad ? dim : bright, 50);
    const mark = place(checks, live(new kit.three.Group()), x + 0.19, y + 0.17, 0.1), strokes = bad ? [[0, 0, 0.17, 0.78], [0, 0, 0.17, -0.78]] : [[-0.045, -0.025, 0.08, -0.78], [0.025, 0.005, 0.15, 0.9]];
    for (const [dx, dy, w, turn] of strokes) place(mark, flatBox(w, 0.03, white), dx, dy, 0).rotation.z = turn;
    return { curve, mark, k };
  });
  function drawChecks(round, t) {
    for (const { curve, mark, k } of TILES) { curve.draw(shown(t, 11 + k * 0.3, 11.6 + k * 0.3)); size(mark, found(t, 13.3 + k * 0.22, 13.5 + k * 0.22)); }
  }

  // A language model writes the analysis: lines of text, a small graph, and the finding below it.
  const words = on('ai-analysts'), TEXT = [[0, 0, 0.34], [0, 0.4, 0.5], [1, 0.12, 0.52], [1, 0.7, 0.3], [2, 0.12, 0.3], [2, 0.48, 0.44], [3, 0, 0.62], [3, 0.68, 0.2], [4, 0.12, 0.7], [5, 0.12, 0.36], [5, 0.54, 0.4]].map(([row, start, length], k) => ({ mesh: place(words, live(flatBox(length, 0.055, k % 4 === 1 ? bright : dim)), 0, 1.42 - row * 0.17, 0.09), left: -1.3 + start, length, k }));
  const small = (x) => 0.8 + 0.55 / (1 + Math.exp(-(x - 0.72) * 9)), curve = trace(words, graph(small, 0.2, 1.24), 0.02, bright, 60), few = swarm(6, white, words);
  place(words, flatBox(1.1, 0.012, faint), 0.72, 0.72, 0.079);
  place(words, flatBox(0.012, 0.76, faint), 0.17, 1.09, 0.079);
  const finding = place(words, live(flatBox(2.5, 0.16, kit.glow('analyse', 'analyse', 0.5)))), wrote = place(words, live(flatBox(1.6, 0.045, white)));
  function drawWords(round, t) {
    for (const { mesh, left, length, k } of TEXT) { const p = shown(t, 11 + k * 0.18, 11.18 + k * 0.18); mesh.visible = p > 0.01; mesh.scale.x = Math.max(p, 0.01); mesh.position.x = left + length * p / 2; }
    curve.draw(shown(t, 13.1, 14));
    for (let k = 0; k < 6; k++) { const x = 0.26 + k * 0.18; few.set(k, spot.set(x, small(x) + 0.05 * Math.sin(k * 2.6), 0.1), 0.034 * found(t, 12.4 + k * 0.1, 12.6 + k * 0.1)); }
    few.show(6);
    const p = shown(t, 14.2, 14.9);
    for (const [mesh, x, z, w] of [[finding, -1.25, 0.082, 2.5], [wrote, -1.13, 0.092, 1.6]]) { mesh.visible = p > 0.01; mesh.scale.x = Math.max(p, 0.01); mesh.position.set(x + w * p / 2, 0.36, z); }
  }

  return {
    draws: { 'target-match': drawTarget, 'phase-labels': drawPhases, 'quality-checks': drawChecks, 'ai-analysts': drawWords },
    landings: {
      'target-match': (_, k) => spot.set(pointX(k), measured(k), 0.1), 'phase-labels': (_, k) => spot.set(...SPOTS[(k * 11 + 4) % 45], 0.1),
      'quality-checks': (_, k) => spot.set(-0.99 + (k % 4) * 0.66, 1.18 - Math.floor((k % 8) / 4) * 0.62, 0.1), 'ai-analysts': (_, k) => spot.set(-1.1 + (k % 3) * 0.4, 1.42 - Math.floor(k / 3) * 0.34, 0.1),
    },
  };
}
