// Make: a film from solution, in vacuum or from a gas. The other sample forms have theirs in make-liquids.js and make-solids.js.
import { shapes } from '../stage.js';
import { liquidMakers } from './make-liquids.js';
import { solidMakers } from './make-solids.js';
import { LAYERS, TURN, GAS, share, mix, smooth, STRIPS, stripAt, DROPS, FALL, SPIN, SOURCE } from '../timing.js';

const { box, cylinder, ball, ring, turned, tube, place, live } = shapes;

export function buildMake(kit) {
  const { three, v, of, glow, glass, form, station, deck, stream } = kit;

  const makeTop = station('make');
  deck(makeTop, 'make');

  // From solution: drops fall from a needle, and the turning plate spreads them.
  const solution = form(makeTop, (r) => r.make === 'solution', { part: 'make', names: ['solution'] });
  for (const x of [-1.16, 1.16]) {
    place(solution, box(0.24, 0.12, 0.32, of('make', 'dark'), 0.05), x, 0.1, -0.66);
    place(solution, box(0.16, 1.24, 0.2, of('make', 'shell'), 0.06), x, 0.7, -0.66);
  }
  place(solution, box(2.5, 0.22, 0.24, of('make', 'shell'), 0.08), 0, 1.36, -0.66);
  place(solution, box(0.2, 0.16, 0.6, of('make', 'dark'), 0.05), 0, 1.36, -0.36);
  place(solution, turned([[0.001, 0.86], [0.05, 0.88], [0.15, 1], [0.15, 1.62], [0.13, 1.66], [0.001, 1.66]], of('make', 'shell')));
  place(solution, turned([[0.001, 0.5], [0.016, 0.5], [0.022, 0.8], [0.055, 0.84], [0.055, 0.9], [0.001, 0.9]], of('make', 'metal')));
  const needleLight = glow('make', 'make', 1.4);
  place(solution, ring(0.153, 0.014, needleLight), 0, 1.08, 0);
  place(solution, ring(0.88, 0.028, of('make', 'metal')), 0, 0.075, 0);
  const turntable = place(solution, live(new three.Group()), 0, 0.072, 0);
  place(turntable, cylinder(0.84, 0.84, 0.02, of('make', 'dark')));
  for (let k = 0; k < 3; k++) place(turntable, ball(0.03, glow('make', 'make', 1)), 0.8 * Math.cos(k * 2.094), 0.01, 0.8 * Math.sin(k * 2.094)).scale.y = 0.4;
  const drops = DROPS.map((from) => ({ mesh: place(solution, live(ball(0.045, glow('make', 'make', 1.5)))), from }));
  // Six half turns, so that the plate leaves as it came.
  const turnOf = (t) => kit.room.make === 'solution' ? Math.PI * 6 * smooth(t, ...SPIN) : 0;
  function drawSolution(t) {
    turntable.rotation.y = turnOf(t);
    needleLight.userData.glow = 0.3 + 1.5 * (share(t, 4.2, 4.4) - share(t, 5, 5.3));
    for (const { mesh, from } of drops) {
      const p = share(t, from, from + FALL);
      mesh.visible = p > 0 && p < 1;
      mesh.position.y = mix(0.49, 0.16, p * p);
      mesh.scale.set(1, 1.35, 1);
    }
  }

  // In vacuum: a closed glass chamber with a source above the sample.
  const vacuum = form(makeTop, (r) => r.make === 'vacuum', { part: 'make', names: ['vacuum'] });
  const chamber = glass('make');
  place(vacuum, live(new three.Mesh(box(3.1, 1.62, 1.96, null, 0.34).geometry, chamber)), 0, 0.87, 0);
  place(vacuum, box(3.16, 0.07, 2.02, of('make', 'metal'), 0.03), 0, 0.075, 0);
  place(vacuum, box(2.9, 0.03, 1.76, of('make', 'deck'), 0.012), 0, 0.105, 0);
  place(vacuum, box(2.3, 0.05, 0.12, of('make', 'metal'), 0.02), 0, 1.5, 0);
  for (const x of [-0.95, 0.95]) {
    place(vacuum, cylinder(0.05, 0.05, 0.3, of('make', 'metal'), 24), x, 1.62, 0);
    place(vacuum, cylinder(0.16, 0.16, 0.07, of('make', 'metal')), x, 1.72, 0);
  }
  const source = place(vacuum, live(new three.Group()));
  place(source, box(0.36, 0.14, 0.3, of('make', 'dark'), 0.04), 0, 1.43, 0);
  place(source, turned([[0.001, 0.86], [0.07, 0.86], [0.1, 0.94], [0.2, 1.06], [0.22, 1.12], [0.22, 1.36], [0.001, 1.36]], of('make', 'shell')));
  const sourceLight = glow('make', 'make', 2);
  place(source, ring(0.085, 0.022, sourceLight), 0, 0.87, 0).castShadow = false;
  place(source, ring(0.222, 0.012, sourceLight), 0, 1.2, 0).castShadow = false;
  const plume = stream(source, 'make', 'make', [0, 0.84, 0], [0, 0.13, 0], { count: 320, wide: 0.42 });
  // The slit of a mask moves over the sample, and the source with it.
  const slitAt = (t) => { const k = stripAt(t); return kit.room.mask ? mix(STRIPS[Math.max(0, k - 1)], STRIPS[k], smooth(t - 4.2 - k, 0, 0.28)) : 0; };
  function drawVacuum(t) {
    const on = kit.room.mask ? share(t, 4.4, 4.6) * (1 - share(t, 8.1, 8.3)) * share(t - 4.2 - stripAt(t), 0.2, 0.34) : share(t, SOURCE[0], SOURCE[0] + 0.3) * (1 - share(t, SOURCE[1] - 0.3, SOURCE[1]));
    source.position.x = slitAt(t);
    plume.material.uniforms.wide.value = kit.room.mask ? 0.12 : 0.42;
    plume.draw(t, on * (kit.room.make === 'vacuum' ? 1 : 0));
    sourceLight.userData.glow = 0.25 + 1.9 * on;
  }

  // From a gas: two inlets take turns, and every turn adds a layer.
  const gas = form(makeTop, (r) => r.make === 'gas', { part: 'make', names: ['gas'] });
  const inlets = [['make', -1], ['plate', 1]].map(([role, side]) => {
    const pipe = new three.CurvePath(), a = v(side * 1.28, 0.05, -0.62), b = v(side * 1.28, 1.02, -0.62), c = v(side * 0.98, 0.62, -0.2);
    pipe.add(new three.LineCurve3(a, v(side * 1.28, 0.8, -0.62)));
    pipe.add(new three.CubicBezierCurve3(v(side * 1.28, 0.8, -0.62), b, v(side * 1.2, 0.98, -0.5), c));
    place(gas, tube(pipe, 0.085, of('make', 'shell'), 60));
    place(gas, cylinder(0.17, 0.17, 0.09, of('make', 'dark')), side * 1.28, 0.12, -0.62);
    const light = glow('make', role, 0.3);
    place(gas, ring(0.09, 0.03, light), side * 1.28, 0.46, -0.62);
    place(gas, ring(0.09, 0.03, light), side * 1.28, 0.6, -0.62);
    const nozzle = place(gas, new three.Group(), c.x, c.y, c.z);
    nozzle.quaternion.setFromUnitVectors(v(0, -1, 0), v(-side * 0.72, -0.5, 0.3).normalize());
    place(nozzle, turned([[0.001, -0.2], [0.17, -0.2], [0.17, -0.15], [0.085, 0], [0.085, 0.06], [0.001, 0.06]], of('make', 'dark')));
    return { light, cloud: stream(gas, 'make', role, [side * 0.86, 0.52, -0.14], [-side * 0.62, 0.2, 0.2], { count: 360, wide: 0.44, narrow: 0.12, dots: 0.07 }) };
  });
  const turnAt = (t) => Math.floor((t - GAS) / TURN);
  function drawGas(t) {
    inlets.forEach(({ light, cloud }, side) => {
      const n = turnAt(t), f = (t - GAS) / TURN - n, on = kit.room.make === 'gas' && n >= 0 && n < LAYERS && n % 2 === side ? share(f, 0, 0.2) * (1 - share(f, 0.75, 1)) : 0;
      cloud.draw(t, on * (side ? 0.45 : 0.9));
      light.userData.glow = 0.05 + (side ? 0.5 : 1.6) * on;
    });
  }

  const drawOthers = kit.looks('make', makeTop, { ...liquidMakers(kit), ...solidMakers(kit) });
  return { top: makeTop, turnOf, slitAt, draw(t) { drawSolution(t); drawVacuum(t); drawGas(t); drawOthers(t); } };
}
