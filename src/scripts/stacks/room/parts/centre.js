// The centre: what starts every step, what keeps the records, and what connects the devices.
import { shapes } from '../stage.js';
import { isCovered } from '../looks.js';
import { STEPS, STARTS, ease, smooth, random, LANDED, LANDS, LANDS_FED } from '../timing.js';

const { solid, box, cylinder, ball, turned, tube, place, live } = shapes;

export function buildCentre(kit) {
  const { three, group, v, of, glow, form, swarm, bench } = kit;

  const runTop = bench('run', 0.75);
  place(runTop, turned([[0.001, 0], [0.47, 0], [0.48, 0.04], [0.44, 0.1], [0.001, 0.1]], of('run', 'dark')));
  place(runTop, cylinder(0.12, 0.14, 0.1, of('run', 'metal')), 0, 0.13, 0);
  const lamps = STEPS.map((step, k) => {
    const material = glow('run', step, 0.1), arc = place(runTop, solid(new three.TorusGeometry(0.31, 0.04, 14, 30, Math.PI / 2 - 0.34), material), 0, 0.13, 0);
    arc.rotation.set(-Math.PI / 2, 0, [Math.PI / 2, 0, -Math.PI / 2, Math.PI][k] + 0.17);
    return material;
  });
  const recordTop = bench('record', 1.25), RECORDS = 9;
  const recordMaterials = Object.fromEntries([...STEPS, 'calc'].map((from) => [from, of('record', from, { roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 })]));
  const records = Array.from({ length: RECORDS }, () => place(recordTop, live(box(0.84, 0.062, 0.64, recordMaterials.decide, 0.025))));
  const connectTop = bench('connect', 0.95);
  place(connectTop, box(0.86, 0.34, 0.66, of('connect', 'shell'), 0.09), 0, 0.17, 0);
  const plugs = STEPS.map((step, k) => {
    const x = -0.27 + k * 0.18, material = glow('connect', step, 0.4);
    place(connectTop, cylinder(0.06, 0.06, 0.05, of('connect', 'metal')), x, 0.35, -0.1);
    place(connectTop, cylinder(0.035, 0.035, 0.06, of('connect', 'dark')), x, 0.353, -0.1);
    place(connectTop, ball(0.026, material), x, 0.345, 0.14).castShadow = false;
    return material;
  });
  const cable = (points) => new three.CatmullRomCurve3(points.map(([x, z]) => v(x, 0.05, z)), false, 'catmullrom', 0.08);
  const CABLES = {
    decide: cable([[1.1, -0.5], [1.1, -1.1], [-3.6, -1.1], [-3.6, -2.05]]), make: cable([[1.5, -0.5], [1.5, -2.05]]), measure: cable([[1.5, 0.5], [1.5, 2.05]]),
    analyse: cable([[1.1, 0.5], [1.1, 1.1], [-3.6, 1.1], [-3.6, 2.05]]), move: cable([[1.9, 0], [4.45, 0]]),
  };
  const wires = form(group, (r) => !isCovered(r, 'connect'), { flat: true, part: 'connect' });
  const cableMeshes = Object.fromEntries(Object.entries(CABLES).map(([part, curve]) => [part, place(wires, tube(curve, 0.042, of('connect', 'dark'), 120))]));
  live(cableMeshes.measure);
  // A message along a cable at the start of each step: [cable, from, step].
  const MESSAGES = [['decide', 0.1, 'decide'], ['make', 3.7, 'make'], ['move', 7.3, 'make'], ['measure', 9.9, 'measure'], ['analyse', 13.4, 'analyse']];
  const messages = Object.fromEntries(STEPS.map((step) => [step, swarm(6, glow(null, step, 2.2))]));
  const spot = v(0, 0, 0);
  function drawCentre(round, t) {
    const step = STARTS.findLastIndex((start) => t >= start), lands = kit.room.fed ? LANDS_FED : LANDS, last = lands.findLastIndex(([at]) => t >= at);
    const entry = round * lands.length + last, landed = smooth(t - lands[last][0], 0, LANDED);
    lamps.forEach((m, k) => { m.userData.glow = k === step ? 1.7 : 0.07; });
    plugs.forEach((m, k) => { m.userData.glow = k === step ? 1.8 : 0.25; });
    // Every step, and what was calculated, adds an entry on top, and the pile moves down.
    records.forEach((record, i) => {
      const id = entry - (RECORDS - 1 - i), y = 0.035 + i * 0.076;
      record.material = recordMaterials[lands.at(id % lands.length)[1]];
      record.position.set((random(id * 17 + 3)() - 0.5) * 0.06, y + (1 - landed) * (i === RECORDS - 1 ? 0.85 : 0.076), 0);
      record.rotation.y = (random(id * 7 + 1)() - 0.5) * 0.1;
      record.scale.setScalar(i ? 1 : Math.max(1 - landed, 0.001));
    });
    const message = !isCovered(kit.room, 'connect') && MESSAGES.find(([to, from]) => !isCovered(kit.room, to) && t > from && t < from + 1.25 && !(to === 'measure' && !cableMeshes.measure.visible));
    for (const name of STEPS) {
      let n = 0;
      if (message && message[2] === name) for (let i = 0; i < 6; i++) {
        const f = (t - message[1]) / 1.05 - i * 0.035;
        if (f > 0 && f < 1) messages[name].set(n++, CABLES[message[0]].getPoint(ease(f), spot).setY(0.1), 0.075 - i * 0.008);
      }
      messages[name].show(n);
    }
  }

  return { draw: drawCentre, joinMeasure(on) { cableMeshes.measure.visible = on; } };
}
