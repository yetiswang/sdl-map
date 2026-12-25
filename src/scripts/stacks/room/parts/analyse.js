// Analyse: a screen on which measurements become a result.
import { shapes } from '../stage.js';
import { readings } from './readings.js';
import { POINTS, share, mix, ease, smooth, bell, size, random, spectrum, pointX, arrivesAt, RESULT, grainAt, outlineAt, signalAt, SIGNAL, joinAt, trend, LIMIT, AHEAD, aheadX, aheadAt, PAST, pastAt, pastX } from '../timing.js';

const { box, ball, ring, turned, tube, place, live } = shapes;

export function buildAnalyse(kit) {
  const { three, v, line, of, glow, form, swarm, own, station } = kit;

  const analyseTop = own(station('analyse'), 'analyse');
  const screen = place(analyseTop, live(new three.Group()), 0, 0.14, 0.82);
  screen.rotation.x = -1;
  place(screen, box(3.06, 1.8, 0.12, of('analyse', 'dark'), 0.06), 0, 0.88, -0.02);
  place(screen, box(2.92, 1.66, 0.05, of('analyse', 'screen'), 0.02), 0, 0.88, 0.05);
  place(analyseTop, box(2.2, 0.5, 0.42, of('analyse', 'shell'), 0.12), 0, 0.24, -0.5);
  const DEPTH = 0.095, faint = glow('analyse', 'line', 0.16), bright = glow('analyse', 'analyse', 1.7), white = glow('analyse', 'shell', 0.7);
  const flatBox = (w, h, material) => { const mesh = box(w, h, 0.006, material, 0.002); mesh.castShadow = false; return mesh; };
  const onScreen = (option) => form(screen, (r) => r.analyse === option, { flat: true, part: 'analyse', names: [option] });
  function grid(parent) {
    for (let i = 0; i < 5; i++) place(parent, flatBox(2.5, 0.006, faint), 0, 0.28 + i * 0.3, 0.079);
    for (let i = 0; i < 9; i++) place(parent, flatBox(0.006, 1.2, faint), -1.25 + i * 0.3125, 0.88, 0.079);
  }
  // A curve that can be drawn from its start: draw(0) hides it, draw(1) shows all of it.
  function trace(parent, curve, radius, material, pieces = 100) {
    const mesh = place(parent, live(tube(curve, radius, material, pieces)));
    mesh.castShadow = false;
    return { mesh, draw(p) { mesh.visible = p > 0.005; mesh.geometry.setDrawRange(0, Math.floor(p * mesh.geometry.index.count / 6) * 6); } };
  }
  const graph = (f, from, to, pieces = 60) => line(Array.from({ length: pieces + 1 }, (_, k) => { const x = mix(from, to, k / pieces); return [x, f(x), DEPTH]; }));
  // From the end of the last round to its result: what was found stays until the next measurement begins.
  const found = (t, from, to) => t < 9.9 ? 1 - smooth(t, 9.4, 9.9) : smooth(t, from, to);
  const roundOf = (round, t) => t < 9.9 ? round - 1 : round;

  // Fitting: points become a curve with its peak marked.
  const fitting = onScreen('fitting');
  grid(fitting);
  const dots = swarm(POINTS, white, fitting);
  const peak = place(fitting, live(turned([[0, 0], [0.075, 0.14], [0.08, 0.19], [0.05, 0.23], [0, 0.24]], bright)));
  function pointOf(round, k, target) {
    const x = pointX(k);
    return target.set(x, spectrum(round).at(x) + (random(round * 71 + k)() - 0.5) * 0.1, 0.1);
  }
  let fitted = null, fittedRound = null;
  const spot = v(0, 0, 0);
  function drawFitting(round, t) {
    const shown = roundOf(round, t), { middle, at } = spectrum(shown);
    if (fittedRound !== shown) {
      fitted?.mesh.removeFromParent();
      fitted?.mesh.geometry.dispose();
      fitted = trace(fitting, graph(at, -1.2, 1.2), 0.02, bright, 160);
      fittedRound = shown;
    }
    for (let k = 0; k < POINTS; k++) dots.set(k, pointOf(shown, k, spot), 0.042 * found(t, arrivesAt(k), arrivesAt(k) + 0.2));
    dots.show(POINTS);
    fitted.draw(t < 9.9 ? (found(t) > 0.5 ? 1 : 0) : smooth(t, 14, 15));
    size(peak, found(t, RESULT, RESULT + 0.3));
    peak.position.set(middle, at(middle) + 0.07, 0.1);
  }

  // Images: grains of a film come into view one by one, and some are outlined.
  const images = onScreen('images');
  const W = 1.32, H = 0.7, MIDDLE = 0.88;
  const GRAINS = (() => {
    const r = random(23), seeds = Array.from({ length: 24 }, (_, k) => [-W + (k % 6 + 0.12 + 0.76 * r()) * W / 3, -H + (Math.floor(k / 6) + 0.12 + 0.76 * r()) * H / 2]);
    return seeds.map((s, k) => {
      let shape = [[-W, -H], [W, -H], [W, H], [-W, H]];
      for (const o of seeds) if (o !== s) {
        // Keeps what lies nearer to this seed than to the other.
        const n = [o[0] - s[0], o[1] - s[1]], c = (o[0] ** 2 + o[1] ** 2 - s[0] ** 2 - s[1] ** 2) / 2, side = (p) => p[0] * n[0] + p[1] * n[1] - c;
        shape = shape.flatMap((p, i) => {
          const q = shape[(i + 1) % shape.length], a = side(p), b = side(q), cut = [mix(p[0], q[0], a / (a - b)), mix(p[1], q[1], a / (a - b))];
          return a <= 0 ? (b <= 0 ? [p] : [p, cut]) : b <= 0 ? [cut] : [];
        });
      }
      return { seed: s, shape, tone: Math.floor(r() * 3), k };
    });
  })();
  const tones = [['filmDark', 0.25], ['filmDark', 0.7], ['film', 0.14]].map(([role, strength]) => glow('analyse', role, strength));
  const inner = GRAINS.filter((g) => g.shape.every(([x, y]) => Math.abs(x) < W - 0.01 && Math.abs(y) < H - 0.01));
  const outlined = inner.filter((_, k) => k % 2 === 0).slice(0, 4);
  const grains = GRAINS.map(({ seed, shape, tone, k }) => {
    const outline = new three.Shape(shape.map(([x, y]) => new three.Vector2((x - seed[0]) * 0.95, (y - seed[1]) * 0.95)));
    const mesh = place(images, live(new three.Mesh(new three.ShapeGeometry(outline), tones[tone])), seed[0], MIDDLE + seed[1], 0.081);
    return { mesh, k };
  });
  const outlines = outlined.map(({ shape }) => {
    const path = new three.CurvePath();
    shape.forEach((p, i) => { const q = shape[(i + 1) % shape.length]; path.add(new three.LineCurve3(v(p[0], MIDDLE + p[1], DEPTH), v(q[0], MIDDLE + q[1], DEPTH))); });
    return trace(images, path, 0.021, bright, 120);
  });
  place(images, flatBox(0.5, 0.035, white), -W + 0.36, MIDDLE - H + 0.09, 0.09); // a scale bar, as on an image from a microscope
  const centres = outlined.map(({ seed }) => place(images, live(ball(0.045, white)), seed[0], MIDDLE + seed[1], 0.1));
  function drawImages(t) {
    for (const { mesh, k } of grains) size(mesh, found(t, grainAt(k), grainAt(k) + 0.25));
    outlines.forEach((o, k) => o.draw(t < 9.9 ? (found(t) > 0.5 ? 1 : 0) : smooth(t, outlineAt(k), outlineAt(k) + 0.7)));
    centres.forEach((c, k) => size(c, found(t, 14.2 + k * 0.4, 14.4 + k * 0.4)));
  }

  // One score: three signals of different kinds flow together into one bar.
  const score = onScreen('one-score');
  const SIGNALS = [(x) => 0.3 * bell(x, -0.78, 0.09), (x) => 0.15 + 0.13 * Math.sin(x * 17), (x) => 0.3 / (1 + Math.exp(-(x + 0.72) * 16))].map((f, k) => {
    const base = 1.24 - k * 0.47;
    place(score, flatBox(1.02, 0.01, faint), -0.78, base - 0.03, 0.079);
    const join = new three.CubicBezierCurve3(v(-0.18, base + 0.1, 0.085), v(0.22, base + 0.1, 0.085), v(0.2, MIDDLE, 0.085), v(0.62, MIDDLE, 0.085));
    return { curve: trace(score, graph((x) => base + f(x), -1.28, -0.28), 0.019, bright), join, way: trace(score, join, 0.011, glow('analyse', 'line', 0.7), 60), from: signalAt(k) };
  });
  const FULL = 1.2, BASE = 0.28;
  for (const x of [0.66, 1.12]) place(score, flatBox(0.014, FULL + 0.04, faint), x, BASE + FULL / 2, 0.079);
  place(score, flatBox(0.62, 0.02, white), 0.89, BASE - 0.02, 0.079);
  const bar = place(score, live(box(0.38, 1, 0.07, glow('analyse', 'analyse', 0.5), 0.03)), 0.89, 0, 0.1), beads = swarm(12, bright, score);
  function drawScore(t) {
    let level = 0, n = 0;
    SIGNALS.forEach(({ curve, way, join, from }, k) => {
      const read = t < 9.9 ? (found(t) > 0.5 ? 1 : 0) : smooth(t, from, from + SIGNAL);
      curve.draw(read);
      way.draw(read);
      level += [0.36, 0.2, 0.3][k] * found(t, joinAt(k), joinAt(k) + 0.8);
      for (let i = 0; i < 4; i++) {
        const f = share(t, 13.3 + k * 0.45 + i * 0.09, 14.1 + k * 0.45 + i * 0.09);
        if (f > 0 && f < 1) beads.set(n++, join.getPoint(ease(f)), 0.036);
      }
    });
    beads.show(n);
    bar.visible = level > 0.01;
    bar.scale.y = Math.max(level * FULL, 0.001);
    bar.position.y = BASE + level * FULL / 2;
  }

  // Prediction: a dotted curve goes on beyond the measured points.
  const prediction = onScreen('prediction');
  grid(prediction);
  const past = trace(prediction, graph(trend, -1.2, LIMIT), 0.02, bright, 80), points = swarm(PAST, white, prediction), ahead = swarm(AHEAD, bright, prediction);
  place(prediction, flatBox(0.014, 1.2, glow('analyse', 'line', 0.6)), LIMIT, MIDDLE, 0.082);
  const goal = place(prediction, live(ring(0.085, 0.018, bright)), 0.72, trend(0.72), DEPTH);
  goal.rotation.x = 0;
  function drawPrediction(t) {
    for (let k = 0; k < PAST; k++) {
      const x = pastX(k);
      points.set(k, spot.set(x, trend(x) + (random(k * 17 + 5)() - 0.5) * 0.08, 0.1), 0.042 * found(t, pastAt(k), pastAt(k) + 0.2));
    }
    points.show(PAST);
    past.draw(t < 9.9 ? (found(t) > 0.5 ? 1 : 0) : smooth(t, 13.3, 14));
    for (let k = 0; k < AHEAD; k++) {
      const x = aheadX(k);
      ahead.set(k, spot.set(x, trend(x), DEPTH), 0.034 * found(t, aheadAt(k), aheadAt(k) + 0.2));
    }
    ahead.show(AHEAD);
    size(goal, found(t, RESULT, RESULT + 0.3));
  }
  const others = readings({ kit, screen, flatBox, grid, trace, graph, found, faint, bright, white, DEPTH });
  // Where the measured points land on the screen, and where the result leaves it.
  const LANDINGS = {
    fitting: (round, k) => pointOf(round, k, spot),
    images: (_, k) => spot.set(GRAINS[(k * 5) % 24].seed[0], MIDDLE + GRAINS[(k * 5) % 24].seed[1], 0.1),
    'one-score': (_, k) => spot.set(-1.2 + 0.42 * (k % 3), 1.3 - 0.47 * Math.floor(k / 3), 0.1),
    prediction: (_, k) => spot.set(mix(-1.13, LIMIT, k / 8), trend(mix(-1.13, LIMIT, k / 8)), 0.1),
    ...others.landings,
  };

  const draws = { fitting: drawFitting, images: (_, t) => drawImages(t), 'one-score': (_, t) => drawScore(t), prediction: (_, t) => drawPrediction(t), ...others.draws };
  return {
    draw(round, t) { draws[kit.room.analyse]?.(round, t); },
    // In the room: where measurement k arrives on the screen, and where the result leaves it.
    landing: (round, k, target) => screen.localToWorld(target.copy(LANDINGS[kit.room.analyse](round, k))),
    outcome: (target) => screen.localToWorld(target.copy(kit.room.analyse === 'fitting' ? peak.position : spot.set(0.7, 1.1, 0.1))),
  };
}
