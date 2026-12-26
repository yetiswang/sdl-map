// Make for liquids, cells and molecules: what a bench of a chemist or a biologist does while something is made.
// Each shape works from 4.2 to 7.2 seconds of a round and leaves the right front free, where the product appears.
import { shapes } from '../stage.js';
import { share, mix, smooth, clamp, random } from '../timing.js';
import { createWare, inMake } from './ware.js';

const { box, cylinder, ball, ring, turned, tube, place, live } = shapes;
const work = (t) => smooth(inMake(t), 4.2, 7.2) * (1 - smooth(inMake(t), 10, 10.8));
const rest = (t) => 1 - smooth(inMake(t), 10, 10.7); // everything goes back to its start
const busy = (t) => share(inMake(t), 3.9, 4.3) * (1 - share(inMake(t), 7.1, 7.5));

export function liquidMakers(kit) {
  const { three, v, of, glow, crowd, swarm } = kit, ware = createWare(kit, 'make'), dark = of('make', 'dark'), shell = of('make', 'shell'), metal = of('make', 'metal'), film = of('make', 'film');
  const OUT = [0.98, 0.42]; // where the product stands
  const needle = (hand, y = 0) => { place(hand, turned([[0.001, 0], [0.012, 0], [0.018, 0.2], [0.05, 0.24], [0.05, 0.42], [0.001, 0.42]], metal), 0, y, 0); };

  // The strand of DNA that several shapes have in common.
  function helix(parent, length, turns, r = 0.13) {
    const group = place(parent, live(new three.Group())), rungs = Math.round(turns * 9), one = v(0, 1, 0);
    const strand = (shift) => new three.CatmullRomCurve3(Array.from({ length: turns * 12 + 1 }, (_, k) => { const a = k / 12 * 2 * Math.PI + shift; return v((k / (turns * 12) - 0.5) * length, r * Math.cos(a), r * Math.sin(a)); }));
    for (const [shift, material] of [[0, shell], [2.5, metal]]) place(group, tube(strand(shift), 0.026, material, 120));
    const bars = Array.from({ length: rungs }, (_, k) => {
      const f = (k + 0.5) / rungs, a = strand(0).getPoint(f), b = strand(2.5).getPoint(f), way = b.clone().sub(a), bar = place(group, live(new three.Group()), ...a.clone().add(b).multiplyScalar(0.5).toArray());
      bar.quaternion.setFromUnitVectors(one, way.clone().normalize());
      return { bar, length: way.length() };
    });
    return { group, bars };
  }
  const plainBars = (bars, material) => { for (const { bar, length } of bars) { place(bar, cylinder(0.016, 0.016, length, material, 10)); bar.userData.live = false; } };

  return {
    // Two liquids meet and react on their way through a coil round a lamp.
    'steady-flow'(g) {
      ware.bottle(g, -1.22, -0.5);
      ware.bottle(g, -0.82, -0.5, { material: of('make', 'plate') });
      const X = -0.3, Z = 0, R = 0.4, lamp = glow('make', 'make', 1);
      place(g, cylinder(0.5, 0.52, 0.09, dark), X, 0.115, Z);
      place(g, cylinder(0.5, 0.5, 0.06, dark), X, 1.34, Z);
      place(g, cylinder(0.09, 0.09, 1.16, lamp, 24), X, 0.74, Z).castShadow = false;
      for (const a of [0.8, 2.9, 5]) place(g, cylinder(0.018, 0.018, 1.2, metal, 12), X + 0.47 * Math.cos(a), 0.73, Z + 0.47 * Math.sin(a));
      const coil = Array.from({ length: 61 }, (_, k) => { const a = Math.PI + k / 10 * 2 * Math.PI; return [X + R * Math.cos(a), 0.28 + k / 60 * 0.92, Z + R * Math.sin(a)]; });
      const way = ware.stream(g, [[-1.02, 0.3, -0.2], [-0.86, 0.26, -0.08], ...coil, [0.25, 1.25, 0.2], [0.75, 1.2, 0.4], [OUT[0], 1.02, OUT[1]], [OUT[0], 0.84, OUT[1]]], { r: 0.055, waves: 16, pieces: 260 });
      for (const [x, y] of [[-1.22, 0.62], [-0.82, 0.62]]) ware.pipe(g, [[x, y, -0.5], [x, y + 0.14, -0.38], [-1.02, 0.5, -0.24], [-1.02, 0.3, -0.2]], { r: 0.022, material: metal, pieces: 40 });
      return (t) => { lamp.userData.glow = 0.35 + 1.1 * busy(t); way.run(t * 0.09); };
    },
    // Separate plugs of liquid travel one behind the other through a long thin tube.
    droplets(g) {
      const board = place(g, new three.Group(), -0.4, 0.66, -0.25);
      board.rotation.x = -0.42;
      place(board, box(1.72, 1.12, 0.07, dark, 0.05));
      const rows = 6, points = Array.from({ length: rows }, (_, k) => { const y = 0.42 - k * 0.168, side = k % 2 ? -1 : 1; return [[-0.66 * side, y, 0.09], [0, y, 0.09], [0.66 * side, y, 0.09]]; }).flat();
      const way = ware.pipe(board, [[-0.84, 0.44, 0.09], ...points, [-0.76, -0.5, 0.12]], { r: 0.05, count: 30, bead: 0.044, pieces: 300 });
      for (const x of [-1.05, 0.25]) place(g, box(0.1, 0.5, 0.4, shell, 0.04), x, 0.3, -0.42);
      const lights = [0.2, 0.55, 0.9].map((f) => { const light = glow('make', 'make', 0.4); place(board, ring(0.075, 0.016, light), ...way.curve.getPointAt(f).toArray()).rotation.x = 0; return light; });
      return (t) => { way.run(t * 0.045); lights.forEach((light, k) => { light.userData.glow = 0.3 + 1.6 * busy(t) * Math.max(0, Math.sin(t * 5 - k * 2)); }); };
    },
    // A robot fills one small vessel after another.
    vials(g) {
      const columns = 4, seat = (k) => [-1 + (Math.floor(k / columns) % 2 ? columns - 1 - k % columns : k % columns) * 0.36, -0.24 + Math.floor(k / columns) * 0.33], COUNT = 12;
      place(g, box(1.52, 0.16, 1.06, dark, 0.05), -0.46, 0.15, 0.09);
      const levels = Array.from({ length: COUNT }, (_, k) => {
        const [x, z] = seat(k);
        place(g, cylinder(0.115, 0.115, 0.44, ware.clear, 28), x, 0.42, z);
        place(g, ring(0.115, 0.014, metal), x, 0.64, z);
        return ware.fill(g, 0.1, 0.34, x, 0.22, z);
      });
      const move = ware.bridge(g, (hand) => { needle(hand); }, { wide: 1.9 });
      return (t) => {
        const at = Math.min(COUNT - 0.01, Math.max(0, (inMake(t) - 4.1) / 0.25)) * rest(t), k = Math.floor(at), [x1, z1] = seat(k), [x2, z2] = seat(Math.min(COUNT - 1, k + 1)), p = smooth(at - k, 0.55, 1);
        levels.forEach((level, i) => level((0.25 + 0.6 * ((i * 0.37) % 1)) * share(inMake(t), 4.1 + i * 0.25, 4.25 + i * 0.25) * (1 - smooth(inMake(t), 10, 10.6))));
        move(mix(x1, x2, p), 0.6 + 0.1 * Math.sin(Math.PI * p), mix(z1, z2, p));
      };
    },
    // A row of tips goes over a plate with wells.
    plates(g) {
      const plate = ware.wells(g, -0.46, 0.09, 0.08), X = (k) => plate.seats(k)[0], TIPS = 5;
      place(g, box(0.5, 0.2, 0.36, of('make', 'plate'), 0.04), -1.05, 0.18, -0.52);
      const move = ware.bridge(g, (hand) => {
        place(hand, box(0.16, 0.18, 0.82, shell, 0.05), 0, 0.5, 0);
        for (let k = 0; k < TIPS; k++) place(hand, turned([[0.001, 0], [0.012, 0], [0.04, 0.3], [0.04, 0.42], [0.001, 0.42]], metal), 0, 0, (k - 2) * 0.155);
      }, { wide: 1.9 });
      return (t) => {
        const at = Math.min(7.99, Math.max(0, (inMake(t) - 4.1) / 0.38)) * rest(t), k = Math.floor(at), p = smooth(at - k, 0.5, 1);
        plate.draw((i) => (0.45 + 0.5 * ((i * 0.618) % 1)) * share(inMake(t), 4.15 + (i % 8) * 0.38, 4.32 + (i % 8) * 0.38) * (1 - smooth(inMake(t), 10, 10.6)));
        move(mix(X(k), X(Math.min(7, k + 1)), p), 0.24 + 0.14 * Math.sin(Math.PI * p), 0.08);
      };
    },
    // Fixed vessels, one behind the other: the liquid goes on from step to step.
    'connected-vessels'(g) {
      const X = [-1.1, -0.35, 0.4], Z = -0.15, H = 0.62, Y = 0.36;
      const fills = X.map((x, k) => {
        for (const a of [0.6, 2.7, 4.8]) place(g, cylinder(0.018, 0.018, 0.3, metal, 10), x + 0.22 * Math.cos(a), 0.21, Z + 0.22 * Math.sin(a));
        place(g, cylinder(0.29, 0.29, 0.1, dark), x, 0.12, Z);
        place(g, cylinder(0.27, 0.27, 0.06, metal), x, Y + H + 0.02, Z);
        place(g, ring(0.275, 0.022, glow('make', 'make', [0.3, 1.1, 0.5][k])), x, Y + 0.02, Z).castShadow = false;
        return ware.beaker(g, 0.26, H, x, Y, Z);
      });
      const pipes = [0, 1].map((k) => ware.pipe(g, [[X[k] + 0.1, Y + H, Z], [X[k] + 0.16, Y + H + 0.26, Z], [X[k + 1] - 0.16, Y + H + 0.26, Z], [X[k + 1] - 0.1, Y + H, Z]], { r: 0.034, count: 8, bead: 0.027, pieces: 60 }));
      for (const k of [0, 1]) place(g, box(0.16, 0.14, 0.16, shell, 0.04), (X[k] + X[k + 1]) / 2, Y + H + 0.29, Z);
      const shafts = X.map((x) => ware.stirrer(g, x, Y + 0.08, Z, H, 0.1));
      return (t) => {
        const a = smooth(inMake(t), 4.2, 5.4), b = smooth(inMake(t), 5.6, 7), back = smooth(inMake(t), 10, 11);
        fills[0](mix(0.85 - 0.7 * a, 0.85, back)); fills[1]((0.12 + 0.68 * a - 0.62 * b) * (1 - back) + 0.12 * back); fills[2]((0.1 + 0.66 * b) * (1 - back) + 0.1 * back);
        pipes.forEach((pipe, k) => { const on = k ? t > 5.6 && t < 7 : t > 4.2 && t < 5.4; pipe.run(t * 0.6, 0, on ? 1 : -1); });
        shafts.forEach((shaft, k) => { shaft.rotation.y = t * (2.4 + k); });
      };
    },
    // Measured amounts of several stocks go through tubes into one vessel.
    pumps(g) {
      const X = -0.35, Z = 0.12, stocks = [-1.2, -0.75, -0.3, 0.15], roles = ['film', 'plate', 'filmDark', 'cool'];
      stocks.forEach((x, k) => ware.bottle(g, x, -0.58, { r: 0.15, h: 0.46, level: 0.85 - 0.12 * k, material: of('make', roles[k]) }));
      place(g, cylinder(0.42, 0.44, 0.1, dark), X, 0.12, Z);
      const level = ware.beaker(g, 0.36, 0.62, X, 0.17, Z), shaft = ware.stirrer(g, X, 0.24, Z, 0.95, 0.16);
      place(g, box(0.2, 0.16, 0.2, shell, 0.05), X, 1.2, Z);
      const wheels = [], pipes = stocks.map((x, k) => {
        const mx = mix(x, X, 0.3), mz = -0.3;
        place(g, box(0.24, 0.24, 0.12, shell, 0.04), mx, 0.98, mz);
        const wheel = place(g, live(new three.Group()), mx, 0.98, mz + 0.07);
        for (let i = 0; i < 3; i++) place(wheel, ball(0.03, i ? metal : glow('make', 'make', 1)), 0.065 * Math.cos(i * 2.094), 0.065 * Math.sin(i * 2.094), 0);
        wheels.push(wheel);
        return ware.pipe(g, [[x, 0.55, -0.58], [x, 0.9, -0.52], [mx, 1.13, mz], [mix(mx, X + (k - 1.5) * 0.12, 0.6), 1.05, mix(mz, Z, 0.6)], [X + (k - 1.5) * 0.14, 0.74, Z - 0.06]], { r: 0.026, count: 7, bead: 0.024, inside: of('make', roles[k]), pieces: 60 });
      });
      return (t) => {
        level(0.08 + 0.76 * work(t));
        shaft.rotation.y = t * 4;
        pipes.forEach((pipe, k) => { const on = t > 4.1 + k * 0.6 && t < 5.3 + k * 0.6; pipe.run(t * 0.8, 0, on ? 1 : 0.55); wheels[k].rotation.z = -(on ? t * 6 : 0); });
      };
    },
    // Two streams meet in the narrow channels of a chip.
    microfluidic(g) {
      const chip = place(g, new three.Group(), -0.3, 0.5, 0.02);
      chip.rotation.x = 0.3;
      place(chip, box(1.36, 0.07, 0.94, ware.clear, 0.03));
      place(chip, box(1.4, 0.03, 0.98, dark, 0.01), 0, -0.05, 0);
      for (const x of [-0.6, 0.6]) place(g, box(0.09, 0.4, 0.7, shell, 0.03), -0.3 + x, 0.25, -0.02);
      const Y = 0.045, wave = Array.from({ length: 25 }, (_, k) => [-0.24 + k / 24 * 0.72, Y, 0.24 * Math.sin(k / 24 * Math.PI * 8)]);
      const streams = [['film', 0.34], ['plate', -0.34]].map(([role, z]) => ware.pipe(chip, [[-0.64, Y, z], [-0.5, Y, z], [-0.32, Y, z * 0.3], [-0.26, Y, 0]], { r: 0.03, material: of('make', role), count: 4, bead: 0.034, inside: glow('make', role, 0.8), pieces: 40 }));
      const mixed = ware.pipe(chip, [[-0.26, Y, 0], ...wave.slice(1), [0.6, Y, 0]], { r: 0.034, material: film, count: 12, bead: 0.038, inside: glow('make', 'make', 1.2), pieces: 220 });
      for (const [z, role] of [[0.42, 'film'], [-0.42, 'plate']]) {
        place(g, cylinder(0.075, 0.075, 0.62, ware.clear, 24), -1.24, 0.46, z);
        place(g, cylinder(0.066, 0.066, 0.4, of('make', role), 24), -1.24, 0.36, z);
        place(g, cylinder(0.02, 0.02, 0.36, metal, 10), -1.24, 0.84, z);
        place(g, cylinder(0.08, 0.08, 0.03, metal, 24), -1.24, 1.02, z);
        ware.pipe(g, [[-1.24, 0.15, z], [-1.12, 0.12, z], [-1.02, 0.4, z * 0.8], [-0.92, 0.58 - z * 0.3, z * 0.8]], { r: 0.02, material: metal, pieces: 40 });
      }
      ware.pipe(g, [[0.3, 0.52, 0.02], [0.6, 0.72, 0.2], [OUT[0], 0.92, OUT[1]], [OUT[0], 0.78, OUT[1]]], { r: 0.026, material: film, pieces: 50 });
      return (t) => { for (const s of streams) s.run(t * 0.5); mixed.run(t * 0.14); };
    },
    // Powders and liquids fall by weight into one vial on a balance.
    dosing(g) {
      place(g, box(0.92, 0.2, 0.86, shell, 0.07), -0.45, 0.17, 0.12);
      place(g, cylinder(0.3, 0.3, 0.03, metal), -0.45, 0.285, 0.1);
      place(g, box(0.6, 0.1, 0.02, of('make', 'screen'), 0.01), -0.45, 0.17, 0.55);
      const scale = place(g, live(box(1, 0.05, 0.02, glow('make', 'make', 1.3), 0.008)), -0.45, 0.17, 0.562), level = ware.beaker(g, 0.17, 0.42, -0.45, 0.3, 0.1);
      place(g, cylinder(0.06, 0.08, 1.4, shell, 28), -0.45, 0.77, -0.55);
      const wheel = place(g, live(new three.Group()), -0.45, 1.42, -0.32);
      place(wheel, cylinder(0.54, 0.54, 0.06, dark));
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 2 - k * Math.PI / 2, x = 0.42 * Math.cos(a), z = 0.42 * Math.sin(a);
        place(wheel, turned([[0.001, -0.3], [0.03, -0.3], [0.05, -0.22], [0.14, -0.05], [0.14, 0.2], [0.001, 0.2]], ware.clear), x, 0, z);
        place(wheel, cylinder(0.125, 0.125, 0.16, of('make', ['film', 'plate', 'filmDark', 'stand'][k]), 24), x, 0.08, z);
        place(wheel, turned([[0.001, -0.31], [0.034, -0.31], [0.055, -0.22], [0.13, -0.06], [0.001, -0.06]], metal), x, 0, z);
      }
      const powder = kit.stream(g, 'make', 'make', [-0.45, 1.1, 0.1], [-0.45, 0.42, 0.1], { count: 90, wide: 0.05, narrow: 0.015, dots: 0.04 });
      return (t) => {
        const step = clamp((inMake(t) - 4.2) / 3) * 3.999 * rest(t), k = Math.floor(step), f = step - k, on = t > 4.2 && t < 7.2 ? share(f, 0.25, 0.35) * (1 - share(f, 0.85, 0.95)) : 0, w = (k + share(f, 0.3, 0.9)) / 4 * (1 - smooth(inMake(t), 10, 10.6));
        wheel.rotation.y = -(k + smooth(f, 0, 0.25) - 1) * Math.PI / 2;
        powder.draw(t, on);
        level(0.04 + 0.7 * w);
        scale.scale.x = 0.02 + 0.5 * w;
      };
    },
    // Building blocks join one after another on beads in a column.
    'solid-phase'(g) {
      ['film', 'plate', 'filmDark'].forEach((role, k) => ware.bottle(g, -1.2 + k * 0.42, -0.56, { r: 0.15, h: 0.46, material: of('make', role) }));
      const X = -0.25, Z = 0.12;
      place(g, cylinder(0.42, 0.46, 0.12, dark), X, 0.13, Z);
      place(g, cylinder(0.37, 0.37, 1, ware.clear, 48), X, 0.7, Z);
      for (const y of [0.21, 1.19]) place(g, ring(0.37, 0.028, metal), X, y, Z);
      place(g, turned([[0.38, 0], [0.38, 0.05], [0.1, 0.2], [0.05, 0.34], [0.001, 0.34]], shell), X, 1.2, Z);
      ware.pipe(g, [[-0.78, 0.62, -0.56], [-0.72, 1.2, -0.5], [-0.5, 1.68, -0.1], [X, 1.52, Z]], { r: 0.024, material: metal, pieces: 40 });
      const beads = [[-0.13, 0.4, 0.08], [0.15, 0.62, -0.05], [-0.09, 0.88, -0.06]].map(([x, y, z], k) => {
        const bead = place(g, live(new three.Group()), X + x, y, Z + z);
        place(bead, ball(0.13, shell));
        return { bead, k, blocks: Array.from({ length: 12 }, (_, i) => { const a = Math.floor(i / 4) * 2.094 + k, out = 0.155 + (i % 4) * 0.062; return { i: i % 4, mesh: place(bead, live(ball(0.036, i % 4 === 1 ? of('make', 'filmDark') : i % 4 === 3 ? glow('make', 'make', 0.9) : film)), out * Math.cos(a), 0.05 * Math.sin(i * 1.7), out * Math.sin(a)) }; }) };
      });
      return (t) => {
        for (const { bead, k, blocks } of beads) {
          bead.rotation.y = t * 0.5 + k;
          for (const { i, mesh } of blocks) { const s = share(inMake(t), 4.2 + i * 0.7, 4.5 + i * 0.7) * (1 - smooth(inMake(t), 10, 10.6)); mesh.visible = s > 0.01; mesh.scale.setScalar(Math.max(s, 0.01)); }
        }
      };
    },
    // Small stirred vessels in which cells become more.
    bioreactors(g) {
      const X = [-1.08, -0.35, 0.38], Z = -0.1, H = 0.66, Y = 0.3, CELLS = 26, spot = v(0, 0, 0), next = random(9);
      place(g, box(2.1, 0.2, 0.72, shell, 0.07), -0.35, 0.17, Z);
      const vessels = X.map((x, k) => {
        const level = ware.beaker(g, 0.27, H, x, Y, Z); level(0);
        place(g, cylinder(0.25, 0.25, H * 0.72, ware.thin, 32), x, Y + H * 0.38, Z).castShadow = false;
        place(g, cylinder(0.29, 0.29, 0.07, metal), x, Y + H + 0.03, Z);
        place(g, cylinder(0.09, 0.09, 0.2, dark, 24), x, Y + H + 0.16, Z);
        for (const dx of [-0.17, 0.17]) place(g, cylinder(0.025, 0.025, 0.16, metal, 12), x + dx, Y + H + 0.13, Z);
        place(g, ball(0.028, glow('make', 'make', 1.2)), x, 0.18, Z + 0.365);
        return { x, shaft: ware.stirrer(g, x, Y + 0.12, Z, H, 0.13), cells: swarm(CELLS, film, g), bubbles: ware.bubbles(g, 9, 0.2, H * 0.7, x, Y + 0.05, Z), at: Array.from({ length: CELLS }, () => [0.2 * Math.sqrt(next()), next() * 6.28, next()]), rate: [0.8, 1, 0.55][k] };
      });
      return (t) => vessels.forEach(({ x, shaft, cells, bubbles, at, rate }, k) => {
        const many = Math.round(CELLS * (0.2 + 0.8 * rate * work(t)));
        shaft.rotation.y = t * 5;
        at.slice(0, many).forEach(([r, a, h], i) => cells.set(i, spot.set(x + r * Math.cos(a + t * 1.2), Y + 0.06 + (H * 0.66) * ((h + 0.05 * Math.sin(t + i)) % 1), Z + r * Math.sin(a + t * 1.2)), 0.034));
        cells.show(many);
        bubbles(t + k, true);
      });
    },
    // A piece of the DNA gives way to another one, and cells take up the new version.
    variants(g) {
      const { group, bars } = helix(g, 1.7, 3), changed = bars.filter((_, k) => k >= 10 && k < 17);
      group.position.set(-0.4, 1.12, -0.2);
      plainBars(bars.filter((b) => !changed.includes(b)), metal);
      const old = changed.map(({ bar, length }) => place(bar, live(cylinder(0.018, 0.018, length, metal, 10)))), fresh = changed.map(({ bar, length }) => place(bar, live(ball(0.055, glow('make', 'make', 1.2))))) ;
      for (const x of [-1.32, 0.52]) { place(g, cylinder(0.022, 0.03, 1.05, metal, 12), x, 0.6, -0.2); place(g, cylinder(0.1, 0.12, 0.05, dark, 24), x, 0.1, -0.2); }
      place(g, cylinder(0.5, 0.47, 0.16, ware.clear, 48), -0.4, 0.17, 0.12);
      for (const y of [0.09, 0.25]) place(g, ring(0.49, 0.022, metal), -0.4, y, 0.12);
      const cells = [[-0.2, 0.05, 0.15], [0.17, 0.18, 0.13], [0.1, -0.2, 0.14], [-0.12, -0.24, 0.1], [-0.05, 0.3, 0.11], [0.32, -0.04, 0.1]].map(([x, z, r]) => ({ cell: place(g, live(ball(r, of('make', 'film', { transparent: true, opacity: 0.6, depthWrite: false }))), -0.4 + x, 0.2, 0.12 + z), core: place(g, live(ball(r * 0.42, glow('make', 'make', 0.4))), -0.4 + x, 0.22, 0.12 + z) }));
      return (t) => {
        group.rotation.x = t * 0.6;
        old.forEach((bar, k) => { const p = share(inMake(t), 4.2 + k * 0.14, 4.6 + k * 0.14) * (1 - smooth(inMake(t), 10, 10.6)); bar.visible = p < 0.99; bar.scale.setScalar(Math.max(1 - p, 0.01)); fresh[k].visible = p > 0.01; fresh[k].scale.setScalar(Math.max(p, 0.01)); });
        cells.forEach(({ cell, core }, k) => { cell.scale.set(1, 0.7, 1); const p = smooth(inMake(t), 5.5 + k * 0.2, 6.1 + k * 0.2) * (1 - smooth(inMake(t), 10, 10.6)); core.visible = p > 0.01; core.scale.setScalar(Math.max(p, 0.01)); });
      };
    },
    // DNA goes into tubes with cell extract, and the protein lights them up.
    'cell-free'(g) {
      const { group, bars } = helix(g, 0.8, 2, 0.1), X = [-1.05, -0.4, 0.25];
      plainBars(bars, film);
      place(g, box(1.9, 0.26, 0.62, dark, 0.06), -0.4, 0.2, 0.1);
      const tubes = X.map((x, k) => {
        place(g, turned([[0.001, 0], [0.08, 0.03], [0.19, 0.3], [0.19, 0.72]], ware.clear), x, 0.2, 0.1);
        place(g, ring(0.195, 0.02, metal), x, 0.92, 0.1);
        const light = glow('make', 'make', 0), inside = place(g, live(turned([[0.001, 0.02], [0.07, 0.05], [0.172, 0.31], [0.172, 0.5], [0.001, 0.5]], light)), x, 0.2, 0.1);
        inside.castShadow = false;
        return { light, k };
      });
      return (t) => {
        const p = clamp((inMake(t) - 4.1) / 2.4) * 2.999 * rest(t), k = Math.floor(p), f = p - k;
        group.position.set(mix(X[k], X[Math.min(2, k + 1)], smooth(f, 0.7, 1)), 1.42 - 0.22 * Math.sin(Math.PI * share(f, 0, 0.7)), 0.1);
        group.rotation.set(0, 0, Math.PI / 2);
        tubes.forEach(({ light, k: i }) => { light.userData.glow = 0.05 + [1, 1.5, 0.6][i] * smooth(inMake(t), 4.5 + i * 0.8, 5.9 + i * 0.8) * (1 - smooth(inMake(t), 10, 10.8)); });
      };
    },
    // Designed DNA goes into a culture, and a column keeps the protein that comes out.
    'protein-expression'(g) {
      const { group, bars } = helix(g, 0.7, 2, 0.1);
      plainBars(bars, film);
      place(g, cylinder(0.42, 0.44, 0.1, dark), -0.95, 0.12, 0.05);
      place(g, turned([[0.001, 0.02], [0.36, 0.02], [0.38, 0.1], [0.14, 0.52], [0.13, 0.72], [0.16, 0.75]], ware.clear), -0.95, 0.17, 0.05);
      place(g, turned([[0.001, 0.03], [0.34, 0.03], [0.35, 0.1], [0.26, 0.28], [0.001, 0.28]], film), -0.95, 0.17, 0.05);
      const X = 0.12, Z = -0.1;
      place(g, box(0.5, 0.1, 0.4, dark, 0.04), X, 0.12, Z);
      place(g, cylinder(0.02, 0.02, 1.35, metal, 12), X + 0.2, 0.8, Z - 0.12);
      place(g, cylinder(0.15, 0.15, 0.86, ware.clear, 36), X, 0.86, Z);
      place(g, cylinder(0.135, 0.135, 0.62, of('make', 'plate'), 36), X, 0.78, Z);
      for (const y of [0.42, 1.3]) place(g, cylinder(0.17, 0.17, 0.06, metal, 36), X, y, Z);
      const band = place(g, live(cylinder(0.142, 0.142, 0.09, glow('make', 'make', 1.3), 36)), X, 1, Z), way = ware.pipe(g, [[-0.95, 0.9, 0.05], [-0.9, 1.4, 0], [-0.4, 1.62, -0.08], [X, 1.52, Z], [X, 1.32, Z]], { r: 0.03, count: 14, bead: 0.026, pieces: 70 });
      ware.pipe(g, [[X, 0.4, Z], [X + 0.1, 0.3, 0.1], [0.6, 0.62, 0.36], [OUT[0], 0.86, OUT[1]], [OUT[0], 0.76, OUT[1]]], { r: 0.024, material: metal, pieces: 40 });
      return (t) => {
        group.position.set(-0.95, 1.5 - 0.5 * smooth(inMake(t), 3.9, 4.8), 0.05);
        group.rotation.set(0, t, Math.PI / 2);
        const s = 1 - 0.75 * smooth(inMake(t), 4.3, 4.8) * (1 - smooth(inMake(t), 10, 10.8)); group.scale.setScalar(s);
        way.run(t * 0.5, 0, t > 4.6 && t < 6.2 ? 1 : -1);
        band.position.y = mix(1.05, 0.52, smooth(inMake(t), 5.4, 7.1)); band.visible = t > 5.3;
      };
    },
    // Samples are made ready for a measurement: a row of tips takes them from a rack to small columns, a wash follows, and
    // what comes out clean drips into tubes of its own.
    'sample-preparation'(g) {
      const FOUR = [0, 1, 2, 3], GAP = 0.215, LEFT = -0.98, RIGHT = 0.2, Z = -0.12, SHELF = 0.56, murky = of('make', 'filmDark'), wash = of('make', 'cool');
      const X = (middle, k) => middle + (k - 1.5) * GAP, tubes = [0.12, 0.42];
      // On the left the samples as they come, and a trough for the wash behind them.
      place(g, box(0.96, 0.16, 0.66, dark, 0.05), LEFT, 0.15, tubes[0] + 0.15);
      const samples = tubes.flatMap((z) => FOUR.map((k) => {
        place(g, cylinder(0.075, 0.075, 0.34, ware.clear, 24), X(LEFT, k), 0.37, z);
        place(g, ring(0.076, 0.012, metal), X(LEFT, k), 0.54, z);
        return { level: ware.fill(g, 0.064, 0.3, X(LEFT, k), 0.21, z, murky), taken: z === tubes[0] };
      }));
      place(g, box(0.96, 0.24, 0.26, shell, 0.05), LEFT, 0.19, -0.4);
      place(g, box(0.86, 0.02, 0.17, wash, 0.008), LEFT, 0.312, -0.4);
      // On the right the columns in their stand, and the tubes under them.
      for (const side of [-1, 1]) place(g, box(0.06, SHELF - 0.04, 0.3, shell, 0.025), RIGHT + side * 0.49, 0.07 + (SHELF - 0.04) / 2, Z);
      place(g, box(1.04, 0.05, 0.32, shell, 0.02), RIGHT, SHELF, Z);
      place(g, box(0.86, 0.09, 0.28, dark, 0.03), RIGHT, 0.115, Z);
      const columns = FOUR.map((k) => {
        const x = X(RIGHT, k);
        place(g, turned([[0.02, 0], [0.024, 0.08], [0.08, 0.13], [0.08, 0.42]], ware.clear), x, SHELF - 0.1, Z);
        place(g, ring(0.081, 0.012, metal), x, SHELF + 0.32, Z);
        place(g, cylinder(0.07, 0.07, 0.07, metal, 24), x, SHELF + 0.075, Z);
        place(g, cylinder(0.072, 0.072, 0.24, ware.clear, 24), x, 0.28, Z);
        return { x, sample: ware.fill(g, 0.068, 0.2, x, SHELF + 0.112, Z, murky), rinse: ware.fill(g, 0.068, 0.2, x, SHELF + 0.112, Z, wash), clean: ware.fill(g, 0.062, 0.2, x, 0.17, Z, glow('make', 'make', 0.9)) };
      });
      const drops = swarm(4, glow('make', 'make', 1.2), g), spot = v(0, 0, 0), held = [];
      const move = ware.bridge(g, (hand) => {
        place(hand, box(0.84, 0.12, 0.17, shell, 0.04), 0, 0.34, 0);
        place(hand, cylinder(0.035, 0.035, 0.6, metal, 16), 0, 0.68, 0);
        for (const k of FOUR) {
          place(hand, turned([[0.012, 0], [0.04, 0.22], [0.04, 0.29]], ware.clear), (k - 1.5) * GAP, 0, 0);
          held.push([murky, wash].map((material) => { const inside = place(hand, live(turned([[0.001, 0.01], [0.01, 0.01], [0.031, 0.17], [0.001, 0.17]], material)), (k - 1.5) * GAP, 0, 0); inside.castShadow = false; return inside; }));
        }
      }, { x: -0.42, wide: 2.12, high: 1.42 });
      // Where the tips are: over the rack, into the samples, to the columns, back to the wash, and to the columns again.
      const HIGH = 0.95, REST = [LEFT, 0.72, 0.12], OVER = [RIGHT, HIGH, Z];
      const WAY = [[4, REST], [4.3, [LEFT, 0.28, 0.12]], [4.45, [LEFT, 0.28, 0.12]], [4.75, [LEFT, HIGH, 0]], [5.15, OVER], [5.4, OVER], [5.75, [LEFT, HIGH, -0.4]], [5.95, [LEFT, 0.36, -0.4]], [6.05, [LEFT, 0.36, -0.4]], [6.25, [LEFT, HIGH, -0.4]], [6.6, OVER], [6.8, OVER], [7.3, REST]];
      return (t) => {
        const at = inMake(t), back = smooth(at, 10, 10.6), next = WAY.findIndex(([when]) => when > at), [from, a] = WAY.at(next < 0 ? -1 : Math.max(0, next - 1)), [to, b] = WAY[Math.max(0, next)];
        const p = next > 0 ? smooth(at, from, to) : 0, [x, y, z] = next === 0 || next < 0 ? REST : a.map((from, i) => mix(from, b[i], p));
        move(x, y, z);
        const sample = share(at, 4.3, 4.45) - share(at, 5.15, 5.4), rinse = share(at, 5.95, 6.05) - share(at, 6.6, 6.8);
        for (const [first, second] of held) { first.visible = sample > 0.01; second.visible = rinse > 0.01; }
        for (const { level, taken } of samples) level(0.85 - (taken ? 0.7 * share(at, 4.3, 4.45) * (1 - back) : 0));
        const flows = [[5.45, 6.4], [6.85, 7.4]].some(([begin, end]) => at > begin && at < end);
        columns.forEach((column, k) => {
          column.sample(0.95 * (share(at, 5.15, 5.4) - share(at, 5.45, 6.4)));
          column.rinse(0.95 * (share(at, 6.6, 6.8) - share(at, 6.85, 7.4)));
          column.clean((0.62 * share(at, 5.6, 6.5) + 0.28 * share(at, 6.95, 7.5)) * (1 - back));
          const fall = (at * 3.2 + k * 0.27) % 1;
          drops.set(k, spot.set(column.x, mix(SHELF - 0.11, 0.33, fall * fall), Z), 0.021);
        });
        drops.show(flows ? 4 : 0);
      };
    },
  };
}
