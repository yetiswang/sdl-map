// Measure: a head above the film, or a beam inside the chamber while the film grows. The other sample forms have theirs
// in instruments.js.
import { shapes } from '../stage.js';
import { isFilm, isCovered } from '../looks.js';
import { instruments, buildProbe } from './instruments.js';
import { PLACES, INLINE, SCAN, STEP, POINTS, share, mix, smooth, SPOTS, BEAM } from '../timing.js';

const { box, cylinder, ball, ring, turned, place, span, live } = shapes;

export function buildMeasure(kit, { top: makeTop, slitAt }) {
  const { three, v, of, glow, form, stations, station, deck, ray } = kit;

  const measureTop = station('measure');
  kit.forms.push({ object: stations.measure, when: (r) => !r.inside, part: 'measure', names: [], grown: 1 });
  deck(measureTop, 'measure');
  const tool = form(measureTop, (r) => isFilm(r) && !isCovered(r, 'measure'), { part: 'measure', names: ['apart', 'inline'] });
  const column = place(tool, live(new three.Group()));
  place(column, cylinder(0.24, 0.27, 0.1, of('measure', 'dark')), 0, 0.1, 0);
  place(column, cylinder(0.13, 0.15, 1.6, of('measure', 'shell')), 0, 0.88, 0);
  place(column, cylinder(0.2, 0.2, 0.3, of('measure', 'dark')), 0, 1.62, 0);
  const boom = place(tool, live(box(1, 0.17, 0.19, of('measure', 'shell'), 0.07)), 0, 1.62, 0);
  const head = place(tool, live(new three.Group()));
  place(head, turned([[0.001, 1.36], [0.2, 1.36], [0.23, 1.4], [0.23, 1.76], [0.2, 1.8], [0.001, 1.8]], of('measure', 'shell')));
  place(head, turned([[0.001, 1], [0.095, 1], [0.13, 1.06], [0.13, 1.18], [0.175, 1.22], [0.175, 1.37], [0.001, 1.37]], of('measure', 'metal')));
  place(head, ring(0.232, 0.013, glow('measure', 'measure', 1.7)), 0, 1.48, 0).castShadow = false;
  place(head, ball(0.08, of('measure', 'screen')), 0, 1, 0).scale.y = 0.35;
  const lamp = ray(head, 'measure', 0.075, 0.03);
  lamp.mesh.scale.y = 0.82;
  lamp.mesh.position.y = 0.59;
  const pulse = place(head, live(ring(0.13, 0.008, glow('measure', 'measure', 2.4))), 0, 0.2, 0);
  pulse.castShadow = false;
  function drawMeasure(t) {
    const on = t >= SCAN && t < SCAN + POINTS * STEP, k = Math.min(POINTS - 1, Math.max(0, Math.floor((t - SCAN) / STEP))), f = on ? (t - SCAN) / STEP - k : 0;
    const a = t < SCAN ? SPOTS[0] : SPOTS[k], b = SPOTS[Math.min(POINTS - 1, k + 1)], moved = on ? smooth(f, 0.6, 1) : 0, x = mix(a[0], b[0], moved), z = mix(a[1], b[1], moved);
    head.position.set(x, 0, z);
    column.position.set(1.28, 0, z);
    boom.position.set((1.28 + x) / 2, 1.62, z);
    boom.scale.x = 1.28 - x;
    const flash = on ? share(f, 0, 0.12) * (1 - share(f, 0.55, 0.66)) : 0;
    lamp.draw(flash * 0.9);
    pulse.visible = flash > 0.01;
    pulse.scale.setScalar(0.5 + f * 1.8);
  }

  // Before and during growth: a beam grazes the film inside the chamber and ends on a screen.
  const probe = form(makeTop, (r) => r.inside && isFilm(r), { part: 'measure', names: ['inside'] });
  const gun = place(probe, new three.Group(), -1.62, 0.68, 0);
  gun.rotation.z = Math.PI / 2 - 0.27;
  place(gun, turned([[0.001, -0.3], [0.06, -0.3], [0.075, -0.2], [0.14, -0.14], [0.15, 0.24], [0.12, 0.3], [0.001, 0.3]], of('measure', 'shell')));
  place(gun, ring(0.152, 0.018, of('measure', 'metal')), 0, 0.06, 0);
  place(gun, ring(0.07, 0.012, glow('measure', 'measure', 2)), 0, -0.27, 0);
  place(probe, box(0.12, 0.6, 0.16, of('measure', 'dark'), 0.05), -1.66, 0.3, 0);
  const catcher = place(probe, new three.Group(), 1.62, 0.56, 0);
  for (const [r, role, x] of [[0.44, 'shell', 0.06], [0.375, 'screen', 0.035]]) place(catcher, cylinder(r, r, 0.1 + 0.01 * (role === 'screen'), of('measure', role)), x, 0, 0).rotation.z = Math.PI / 2;
  place(probe, box(0.16, 0.2, 0.5, of('measure', 'dark'), 0.05), 1.7, 0.1, 0);
  const spotMaterial = glow('measure', 'measure', 2.4);
  const spots = [[0.14, 0], [0, 0.17], [0, -0.17], [-0.14, 0.09], [-0.14, -0.09], [0.06, 0.09], [0.06, -0.09]].map(([y, z]) => place(catcher, live(ball(0.032, spotMaterial)), -0.03, y, z));
  const rayIn = ray(probe, 'measure', 0.026, 0.03, false), rayOut = ray(probe, 'measure', 0.15, 0.03, false);
  const FROM = v(-1.36, 0.6, 0), HIT = v(0, 0.2, 0), TO = v(1.6, 0.52, 0);
  function drawProbe(t) {
    const on = kit.room.inside ? share(t, BEAM[0], BEAM[0] + 0.3) * (1 - share(t, BEAM[1] - 0.3, BEAM[1])) : 0;
    HIT.x = slitAt(t);
    span(rayIn.mesh, FROM, HIT);
    span(rayOut.mesh, HIT, TO);
    rayIn.draw(on);
    rayOut.draw(on * 0.5);
    spots.forEach((spot, k) => { const s = on * (0.8 + 0.35 * Math.sin(t * 3 + k * 2.1)) + 0.001; spot.scale.set(0.3 * s, s, s); });
  }

  // In line, Measure stands beside Make.
  const stand = v(0, 0, 0);
  function moveMeasure(seconds) {
    const [x, z] = isFilm(kit.room) && kit.room.measure === 'inline' ? INLINE : PLACES.measure, { position } = stations.measure;
    stand.set(x, 0, z);
    if (position.distanceTo(stand) < 0.004) { position.copy(stand); return false; }
    position.lerp(stand, 1 - Math.exp(-seconds * 5));
    return true;
  }

  const drawOthers = kit.looks('measure', measureTop, instruments(kit)), drawInside = buildProbe(kit, makeTop);
  return { draw(t) { drawMeasure(t); drawOthers(t); }, drawProbe(t) { drawProbe(t); drawInside(t); }, move: moveMeasure };
}
