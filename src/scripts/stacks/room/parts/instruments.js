// Measure for the other sample forms: what is read, and how. Each shape reads nine times, when the points fly to Analyse.
import { shapes } from '../stage.js';
import { SCAN, STEP, POINTS, BEAM, share, mix, smooth } from '../timing.js';
import { isFilm } from '../looks.js';
import { createWare } from './ware.js';

const { solid, box, cylinder, ball, ring, turned, tube, place, span, live } = shapes;

/** Where the sample stands at an instrument: x, height, z and size. Beside it, where the instrument has cells of its own. */
export const BESIDE = [1.02, 0.07, 0.46, 0.5];
export const SEATS = { analyser: [-0.1, 0.22, 0.1, 0.6], chromatography: [0.42, 0.07, 0.3, 0.55], camera: [-0.1, 0.14, 0.12, 0.66], diffraction: [-0.1, 0.3, 0.05, 0.5], 'current-voltage': [-0.1, 0.14, 0.1, 0.66], 'light-output': [-0.1, 0.14, 0.1, 0.6] };

// Which of the nine readings is on, how far it is, and how bright.
export function reading(t) {
  const on = t >= SCAN && t < SCAN + POINTS * STEP, k = Math.min(POINTS - 1, Math.max(0, Math.floor((t - SCAN) / STEP))), f = on ? (t - SCAN) / STEP - k : 0;
  return { on, k, f, flash: on ? share(f, 0, 0.15) * (1 - share(f, 0.6, 0.85)) : 0, all: share(t, SCAN, SCAN + POINTS * STEP) };
}

export function instruments(kit) {
  const { three, v, of, glow, crowd, ray } = kit, ware = createWare(kit, 'measure'), dark = of('measure', 'dark'), shell = of('measure', 'shell'), metal = of('measure', 'metal'), film = of('measure', 'film'), screen = of('measure', 'screen');
  const light = (strength = 1) => glow('measure', 'measure', strength);
  const beamAt = (parent, a, b, from, to) => { const beam = ray(parent, 'measure', to, from, false); span(beam.mesh, v(...a), v(...b)); return beam; };

  // Two posts, and a head that comes down on a solid block. With `electrical` on a flat pellet, and both plates are electrodes.
  const press = (electrical) => (g) => {
    const X = -0.1, load = light(0.4), head = place(g, live(new three.Group()), X, 0, 0);
    place(g, box(1.5, 0.12, 1, shell, 0.05), X, 0.13, 0);
    place(g, cylinder(0.36, 0.38, 0.05, metal), X, 0.215, 0);
    for (const x of [-0.62, 0.62]) place(g, cylinder(0.055, 0.055, 1.44, metal, 24), X + x, 0.8, -0.12);
    place(g, box(1.5, 0.2, 0.42, shell, 0.08), X, 1.5, -0.12);
    place(head, box(1.36, 0.14, 0.26, dark, 0.05), 0, 0.34, -0.12);
    place(head, cylinder(0.08, 0.08, 0.3, metal, 24), 0, 0.2, 0);
    place(head, cylinder(0.3, 0.3, 0.07, metal), 0, 0.035, 0);
    place(head, ring(0.302, 0.016, load), 0, 0.05, 0).castShadow = false;
    const bar = place(g, live(box(0.06, 1, 0.03, light(1.6), 0.01)), X + 0.86, 0, 0.3);
    place(g, box(0.14, 0.8, 0.05, dark, 0.03), X + 0.86, 0.5, 0.27);
    if (electrical) for (const [y, side] of [[0.22, 1], [1.42, -1]]) ware.pipe(g, [[X - 0.32, y, 0.1], [X - 0.7, y + 0.12 * side, 0.3], [X - 0.95, 0.5, 0.2], [X - 1.05, 0.3, -0.1]], { r: 0.024, material: film, pieces: 40 });
    if (electrical) { place(g, box(0.4, 0.5, 0.6, shell, 0.07), X - 1.06, 0.32, -0.2); place(g, box(0.02, 0.22, 0.4, screen, 0.01), X - 0.85, 0.4, -0.2); }
    // What is tested stands between the plates: HIGH, and pressed a little flatter and wider.
    const HIGH = electrical ? 0.14 : 0.54, tested = place(g, live(electrical ? cylinder(0.25, 0.25, HIGH, of('measure', 'film')) : box(0.36, HIGH, 0.36, of('measure', 'film'), 0.03)), X, 0, 0);
    return (t) => {
      const { flash, all } = reading(t), down = smooth(t, 10.35, 10.8) * (1 - smooth(t, 14, 14.8)), flat = 1 - (electrical ? 0.1 : 0.14) * all;
      head.position.y = mix(1.05, 0.24 + HIGH * flat, down);
      const there = smooth(t, 10, 10.3) * (1 - smooth(t, 16.3, 16.9)), wide = there * (2 - flat);
      tested.visible = there > 0.01;
      tested.scale.set(Math.max(wide, 0.001), Math.max(there * flat, 0.001), Math.max(wide, 0.001));
      tested.position.y = 0.24 + HIGH * there * flat / 2;
      load.userData.glow = 0.3 + 1.8 * flash;
      const h = 0.04 + 0.64 * (electrical ? 0.4 + 0.4 * flash : all) * down;
      bar.scale.y = h; bar.position.y = 0.16 + h / 2;
    };
  };

  // A camera looks at the sample from above, in the light of a ring.
  const camera = (g) => {
    const X = -0.1, Z = 0.12, seen = light(1);
    place(g, box(1.2, 0.08, 1.1, dark, 0.04), X, 0.11, Z - 0.06);
    place(g, box(0.2, 1.7, 0.2, shell, 0.07), X, 0.9, -0.62);
    place(g, box(0.2, 0.2, 0.7, shell, 0.07), X, 1.62, -0.3);
    place(g, box(0.42, 0.36, 0.42, shell, 0.09), X, 1.62, Z);
    place(g, turned([[0.001, 0], [0.13, 0], [0.15, 0.03], [0.15, 0.2], [0.19, 0.23], [0.19, 0.32], [0.001, 0.32]], metal), X, 1.18, Z);
    place(g, ball(0.115, screen), X, 1.19, Z).scale.y = 0.4;
    place(g, ring(0.3, 0.035, seen), X, 1.16, Z).castShadow = false;
    for (const x of [-0.24, 0.24]) place(g, box(0.09, 0.02, 0.03, metal, 0.01), X + x, 1.17, Z);
    const cone = ray(g, 'measure', 0.12, 0.52);
    cone.mesh.position.set(X, 0.66, Z); cone.mesh.scale.y = 1;
    const frame = place(g, live(new three.Group()), X, 0.155, Z);
    for (const [x, z, w, d] of [[0, -0.46, 0.92, 0.02], [0, 0.46, 0.92, 0.02], [-0.46, 0, 0.02, 0.92], [0.46, 0, 0.02, 0.92]]) place(frame, box(w, 0.012, d, seen, 0.004), x, 0, z).castShadow = false;
    return (t) => { const { flash } = reading(t); cone.draw(flash * 0.6); seen.userData.glow = 0.4 + 1.8 * flash; };
  };

  return {
    // The liquid flows through a clear cell, and light goes across it.
    'flow-cell'(g) {
      const X = -0.15, Z = 0.05;
      place(g, box(1.7, 0.14, 0.7, shell, 0.06), X, 0.14, Z);
      place(g, box(0.34, 0.76, 0.34, ware.clear, 0.03), X, 0.62, Z);
      for (const y of [0.24, 1.02]) place(g, box(0.38, 0.09, 0.38, metal, 0.03), X, y, Z);
      const way = ware.stream(g, [[1.42, 0.35, -0.42], [1.1, 1.05, -0.4], [0.5, 1.42, -0.15], [X, 1.36, Z], [X, 1.05, Z], [X, 0.62, Z], [X, 0.25, Z]], { r: 0.06, drops: true, count: 22, bead: 0.052, waves: 8, pieces: 160 });
      ware.pipe(g, [[X, 0.2, Z], [X + 0.1, 0.24, Z + 0.4], [0.6, 0.5, 0.5], [1.02, 0.9, 0.46], [1.02, 0.72, 0.46]], { r: 0.03, material: film, pieces: 60 });
      place(g, box(0.36, 0.42, 0.42, dark, 0.07), X - 0.62, 0.62, Z);
      place(g, cylinder(0.1, 0.13, 0.12, metal, 28), X - 0.4, 0.62, Z).rotation.z = -Math.PI / 2;
      place(g, box(0.2, 0.52, 0.52, dark, 0.06), X + 0.56, 0.62, Z);
      const seen = light(0.4);
      place(g, box(0.02, 0.32, 0.32, seen, 0.01), X + 0.455, 0.62, Z).castShadow = false;
      const beam = beamAt(g, [X - 0.34, 0.62, Z], [X + 0.45, 0.62, Z], 0.05, 0.13);
      return (t) => { const { flash } = reading(t); way.run(t * 0.16); beam.draw(0.15 + 0.85 * flash); seen.userData.glow = 0.2 + 2 * flash; };
    },
    // Gas passes a bed of catalyst grains in a heated glass tube, and an analyser reads what comes out.
    'fixed-bed'(g) {
      const X = 0.12, Z = -0.05, LOW = 0.36, TOP = 1.5, BED = [0.76, 1.04], spot = v(0, 0, 0);
      place(g, box(1.8, 0.14, 0.8, shell, 0.06), -0.2, 0.14, Z);
      place(g, box(0.1, 1.46, 0.12, shell, 0.04), X, 0.86, Z - 0.34);
      for (const y of [LOW, TOP]) { place(g, cylinder(0.19, 0.19, 0.1, metal, 36), X, y, Z); place(g, box(0.07, 0.07, 0.34, dark, 0.02), X, y, Z - 0.2); }
      place(g, cylinder(0.15, 0.15, TOP - LOW, ware.clear, 40), X, (LOW + TOP) / 2, Z);
      // The bed: grains in layers, packed between two thin plugs.
      const bed = kit.swarm(84, film, g);
      for (let k = 0; k < 84; k++) { const ringed = k % 14, r = ringed < 4 ? 0.045 : 0.108, a = ringed * (ringed < 4 ? 1.571 : 0.628) + Math.floor(k / 14) * 0.5; bed.set(k, spot.set(X + r * Math.cos(a), BED[0] + 0.035 + Math.floor(k / 14) * 0.042, Z + r * Math.sin(a)), 0.031); }
      bed.show(84);
      for (const y of BED) place(g, cylinder(0.14, 0.14, 0.03, of('measure', 'plate'), 32), X, y, Z);
      // The heater: an open coil round the bed, and what feeds it.
      const TURNS = 4, coil = Array.from({ length: TURNS * 12 + 1 }, (_, k) => [X + 0.25 * Math.sin(k * 0.5236), BED[0] - 0.05 + (BED[1] - BED[0] + 0.1) * k / (TURNS * 12), Z + 0.25 * Math.cos(k * 0.5236)]);
      ware.pipe(g, coil, { r: 0.021, material: metal, pieces: 260 });
      place(g, box(0.34, 0.52, 0.1, dark, 0.04), X, 0.9, Z - 0.32);
      // The gas: in at the top from a valve, down through the tube, and out to the analyser.
      place(g, box(0.26, 0.34, 0.26, shell, 0.06), 0.62, 0.36, -0.36);
      place(g, cylinder(0.07, 0.07, 0.08, dark, 24), 0.62, 0.57, -0.36);
      const gasIn = ware.pipe(g, [[0.62, 0.6, -0.36], [0.62, 1.5, -0.36], [0.45, 1.76, -0.2], [X, 1.74, Z], [X, TOP, Z]], { r: 0.036, count: 12, bead: 0.026, inside: of('measure', 'plate'), pieces: 70 });
      const gasOut = ware.pipe(g, [[X, LOW, Z], [X - 0.02, 0.27, Z + 0.12], [X - 0.24, 0.3, Z + 0.22], [-0.46, 0.42, Z + 0.1]], { r: 0.036, count: 6, bead: 0.026, inside: of('measure', 'measure'), pieces: 50 });
      const gas = [of('measure', 'plate'), of('measure', 'measure')].map((material) => kit.swarm(20, material, g));
      place(g, box(0.62, 0.66, 0.66, dark, 0.07), -0.72, 0.52, Z);
      place(g, box(0.5, 0.36, 0.02, screen, 0.01), -0.72, 0.58, Z + 0.335);
      const marks = crowd(9, box(1, 1, 1, null, 0.1).geometry, light(1.7), g), seen = light(0.4);
      place(g, box(0.3, 0.025, 0.02, seen, 0.01), -0.72, 0.33, Z + 0.335).castShadow = false;
      return (t) => {
        const { flash, all } = reading(t);
        gasIn.run(t * 0.22); gasOut.run(t * 0.5);
        // The same gas before and after the bed, in two colours.
        const shown = [0, 0];
        for (let k = 0; k < 20; k++) {
          const f = (t * 0.22 + k * 0.618) % 1, y = mix(TOP - 0.08, LOW + 0.08, f), a = k * 2.4, r = 0.1 * Math.sqrt((k * 0.37) % 1), after = y < BED[0] ? 1 : 0;
          if (y < BED[0] || y > BED[1]) gas[after].set(shown[after]++, spot.set(X + r * Math.cos(a), y, Z + r * Math.sin(a)), 0.022);
        }
        gas.forEach((dots, i) => dots.show(shown[i]));
        for (let i = 0; i < 9; i++) { const h = all > (i + 0.5) / 9 || t < 3 ? 0.05 + 0.2 * (1 - Math.exp(-i * 0.45)) : 0.012; marks.set(i, [-0.92 + i * 0.05, 0.43 + h / 2, Z + 0.35], [0.03, h, 0.012]); }
        marks.show(9);
        seen.userData.glow = 0.3 + 1.8 * flash;
      };
    },
    // A small portion goes through a column, which separates what is in it.
    chromatography(g) {
      const X = -0.62, Z = -0.05, TOP = 1.32, LOW = 0.44;
      place(g, box(0.86, 0.3, 0.8, shell, 0.08), X, 0.22, Z);
      place(g, box(0.1, 1.4, 0.3, shell, 0.04), X - 0.34, 0.8, Z - 0.1);
      place(g, cylinder(0.12, 0.12, TOP - LOW, ware.clear, 40), X, (TOP + LOW) / 2, Z);
      place(g, cylinder(0.105, 0.105, TOP - LOW - 0.04, of('measure', 'plate'), 36), X, (TOP + LOW) / 2, Z);
      for (const y of [LOW, TOP]) place(g, cylinder(0.15, 0.15, 0.08, metal, 36), X, y, Z);
      const bands = [['film', 1], ['filmDark', 0.72], ['cool', 0.46]].map(([role, speed]) => ({ speed, mesh: place(g, live(cylinder(0.113, 0.113, 1, of('measure', role), 36))) })), seen = light(0.4);
      place(g, ring(0.13, 0.03, seen), X, 0.56, Z).castShadow = false;
      place(g, box(0.6, 0.18, 0.02, screen, 0.01), X, 0.23, Z + 0.405);
      const peaks = crowd(9, box(1, 1, 1, null, 0.1).geometry, light(1.7), g);
      const arm = place(g, live(new three.Group()), 0.42, 0, 0.3);
      place(arm, cylinder(0.014, 0.014, 0.5, metal, 12), 0, 0, 0);
      place(arm, box(0.16, 0.2, 0.16, shell, 0.05), 0, 0.3, 0);
      place(g, box(0.09, 1.36, 0.12, shell, 0.04), 0.42, 0.75, -0.55);
      place(g, box(0.09, 0.09, 0.9, dark, 0.03), 0.42, 1.4, -0.14);
      const way = ware.pipe(g, [[0.42, 1.38, 0.2], [0.2, 1.62, 0.1], [-0.35, 1.66, -0.02], [X, 1.52, Z], [X, TOP, Z]], { r: 0.028, count: 9, bead: 0.026, pieces: 60 });
      return (t) => {
        const { flash, k, on, all } = reading(t), dip = smooth(t, 10.3, 10.45) * (1 - smooth(t, 10.7, 10.9));
        arm.position.y = 1.02 - 0.3 * dip;
        way.run(t * 0.8, 0, t > 10.4 && t < 11.4 ? 1 : -1);
        bands.forEach(({ speed, mesh }, i) => { const p = share(t, 10.7, 13.6) * speed; mesh.visible = t > 10.7 && t < 14.6; mesh.position.set(X, mix(TOP - 0.1, LOW + 0.1, p), Z); mesh.scale.y = 0.05 + 0.06 * p + 0.01 * i; });
        for (let i = 0; i < 9; i++) { const h = [0.02, 0.03, 0.13, 0.03, 0.02, 0.08, 0.03, 0.05, 0.02][i] * (all > (i + 0.5) / 9 || t < 3 ? 1 : 0.1); peaks.set(i, [X - 0.24 + i * 0.06, 0.16 + h / 2, Z + 0.418], [0.035, h, 0.012]); }
        peaks.show(9);
        seen.userData.glow = 0.3 + (on ? 1.8 * flash * (k % 3 === 2 ? 1 : 0.5) : 0);
      };
    },
    // An instrument of its own: the sample stands inside, and is looked through.
    analyser(g) {
      const X = -0.1, Z = -0.02, body = of('measure', 'stand');
      for (const x of [-0.72, 0.72]) place(g, box(0.24, 1.36, 1.2, body, 0.09), X + x, 0.76, Z);
      place(g, box(1.66, 0.34, 1.2, body, 0.1), X, 1.44, Z);
      place(g, box(1.4, 0.98, 0.12, dark, 0.03), X, 0.72, Z - 0.5);
      place(g, box(1.4, 0.13, 1.1, dark, 0.04), X, 0.13, Z);
      place(g, cylinder(0.4, 0.42, 0.04, metal), X, 0.205, 0.1);
      const seen = light(0.5), halo = light(1), hoop = place(g, live(ring(0.52, 0.035, halo)), X, 0.5, 0.1);
      hoop.castShadow = false;
      place(g, box(1.1, 0.03, 0.02, seen, 0.01), X, 1.32, Z + 0.605).castShadow = false;
      return (t) => { const { flash, on, all } = reading(t); hoop.position.y = on ? 0.3 + 0.75 * (0.5 - 0.5 * Math.cos(all * Math.PI * 4)) : 1.1; halo.userData.glow = 0.3 + (on ? 0.8 + 1.4 * flash : 0); seen.userData.glow = 0.4 + 1.8 * flash; };
    },
    // Light goes over a plate, well by well.
    'plate-reader'(g) {
      const wells = glow('measure', 'film', 0.55), X = -0.3, Z = -0.02, plate = ware.wells(g, X, 0.16, Z, { material: wells });
      place(g, box(1.56, 0.1, 1.06, dark, 0.04), X, 0.12, Z);
      for (const z of [-0.56, 0.56]) place(g, box(1.7, 0.07, 0.07, metal, 0.02), X, 0.2, Z + z);
      const bridge = place(g, live(new three.Group()));
      for (const z of [-0.56, 0.56]) place(bridge, box(0.24, 0.66, 0.1, shell, 0.04), 0, 0.55, Z + z);
      place(bridge, box(0.34, 0.3, 1.24, shell, 0.1), 0, 0.98, Z);
      const seen = light(1);
      place(bridge, box(0.06, 0.03, 0.86, seen, 0.01), 0, 0.82, Z).castShadow = false;
      const beams = Array.from({ length: 5 }, (_, k) => { const beam = ray(bridge, 'measure', 0.03, 0.06); beam.mesh.position.set(0, 0.56, Z + (k - 2) * 0.155); beam.mesh.scale.y = 0.5; return beam; });
      return (t) => {
        const { on, k, f, flash } = reading(t), at = on ? k + smooth(f, 0.7, 1) : t < SCAN ? 0 : 8;
        bridge.position.x = X + (Math.min(7, at) - 3.5) * 0.155;
        for (const beam of beams) beam.draw(flash);
        seen.userData.glow = 0.3 + 1.6 * flash;
        plate.draw((i) => 0.35 + 0.65 * ((i * 0.618) % 1));
        wells.userData.glow = 0.3 + 0.5 * share(t, SCAN, SCAN + 3) * (1 - share(t, 16, 17));
      };
    },
    camera,
    // The same over living cells in a dish, with the compound beside it.
    'cell-assay'(g) {
      const draw = camera(g);
      place(g, cylinder(0.42, 0.39, 0.16, ware.clear, 48), -0.1, 0.24, 0.12);
      for (const [r, y] of [[0.4, 0.17], [0.42, 0.32]]) place(g, ring(r, 0.022, metal), -0.1, y, 0.12);
      const flesh = of('measure', 'film', { transparent: true, opacity: 0.6, depthWrite: false }), core = light(0.9);
      const cells = [[-0.16, 0.06, 0.14], [0.15, 0.14, 0.12], [0.1, -0.17, 0.13], [-0.1, -0.2, 0.09], [-0.03, 0.27, 0.1], [0.28, -0.03, 0.09]].map(([x, z, r]) => { place(g, ball(r * 0.4, core), -0.1 + x, 0.3, 0.12 + z).castShadow = false; return place(g, live(ball(r, flesh)), -0.1 + x, 0.28, 0.12 + z); });
      return (t) => { draw(t); cells.forEach((cell, k) => { cell.scale.set(1 + 0.06 * Math.sin(t * 1.6 + k), 0.7, 1 + 0.06 * Math.cos(t * 1.4 + k)); }); core.userData.glow = 0.4 + 1.4 * reading(t).all; };
    },
    // A ray meets the sample, and a curved screen catches where it goes.
    diffraction(g) {
      const X = -0.1, Y = 0.62, Z = 0.05, R = 0.86, spot = v(0, 0, 0), MARKS = 9;
      place(g, box(1, 0.1, 0.8, shell, 0.05), X, 0.12, Z);
      place(g, cylinder(0.3, 0.32, 0.14, metal), X, 0.23, Z);
      const at = (a, r = R) => v(X + r * Math.cos(a), Y + r * Math.sin(a), Z);
      const source = place(g, new three.Group(), ...at(2.75, 0.98).toArray());
      source.quaternion.setFromUnitVectors(v(0, 1, 0), at(2.75, 0.98).sub(v(X, Y, Z)).normalize());
      place(source, turned([[0.001, -0.22], [0.05, -0.22], [0.07, -0.1], [0.15, -0.05], [0.15, 0.34], [0.001, 0.34]], shell));
      place(source, ring(0.152, 0.018, light(1.5)), 0, 0.08, 0).castShadow = false;
      place(g, box(0.14, 0.9, 0.2, dark, 0.05), X - 0.95, 0.5, Z - 0.1);
      const from = -0.12, to = 1.62, arc = new three.Shape();
      arc.absarc(0, 0, R + 0.13, from, to, false);
      arc.absarc(0, 0, R + 0.05, to, from, true);
      place(g, solid(new three.ExtrudeGeometry(arc, { depth: 0.5, bevelEnabled: false, curveSegments: 40 }), dark), X, Y, Z - 0.25);
      place(g, box(0.2, 0.5, 0.36, shell, 0.06), X + 0.94, 0.3, Z);
      const marks = kit.swarm(MARKS, light(2), g), into = beamAt(g, at(2.75, 0.8).toArray(), [X, Y - 0.05, Z], 0.02, 0.025), out = ray(g, 'measure', 0.05, 0.02, false);
      return (t) => {
        const { on, k, flash } = reading(t), angle = (i) => from + 0.14 + (to - from - 0.28) * ((i * 0.382 + 0.1) % 1);
        into.draw(on ? 0.9 : 0);
        span(out.mesh, v(X, Y - 0.05, Z), at(angle(k), R + 0.04));
        out.draw(flash);
        let n = 0;
        if (t > SCAN && t < 16.5) for (let i = 0; i <= k; i++) { spot.copy(at(angle(i), R + 0.03)); spot.z += 0.16 * Math.sin(i * 2.4); marks.set(n++, spot, 0.045); }
        marks.show(n);
      };
    },
    mechanical: press(false),
    electrical: press(true),
    // An electrolyser runs: liquid comes out on both sides of its membrane.
    'electrolyser-test'(g) {
      const draw = ware.electrolyser(g, -0.35, 0.1);
      return (t) => { draw(t, reading(t).flash); };
    },
    // Electrodes work in a liquid while current and voltage are read.
    'wet-cell'(g) {
      const X = -0.35, Z = 0.05;
      place(g, cylinder(0.56, 0.58, 0.1, dark), X, 0.12, Z);
      ware.beaker(g, 0.48, 0.74, X, 0.17, Z)(0);
      place(g, cylinder(0.45, 0.45, 0.54, of('measure', 'film', { transparent: true, opacity: 0.42, depthWrite: false }), 48), X, 0.46, Z).castShadow = false;
      place(g, box(1.16, 0.09, 0.3, shell, 0.04), X, 1.02, Z);
      place(g, box(0.3, 0.78, 0.07, of('measure', 'filmDark'), 0.015), X - 0.21, 0.66, Z);
      place(g, box(0.3, 0.78, 0.07, dark, 0.015), X + 0.21, 0.66, Z);
      place(g, cylinder(0.035, 0.035, 0.7, of('measure', 'plate'), 16), X, 0.68, Z - 0.2);
      const both = [-0.2, 0.2].map((x) => ware.bubbles(g, 18, 0.14, 0.46, X + x, 0.22, Z + 0.12)), seen = light(0.5);
      place(g, box(0.72, 0.62, 0.3, shell, 0.08), X, 0.4, -0.62);
      place(g, box(0.4, 0.5, 0.36, shell, 0.08), 0.72, 0.34, -0.5);
      place(g, box(0.3, 0.2, 0.02, screen, 0.01), 0.72, 0.42, -0.315);
      const bar = place(g, live(box(1, 0.04, 0.02, light(1.7), 0.01)), 0.72, 0.42, -0.3);
      for (const [x, z] of [[-0.2, -0.36], [0.2, -0.44]]) ware.pipe(g, [[X + x, 1.06, Z], [X + x + 0.1, 1.36, Z - 0.1], [0.4, 1.2, z], [0.72, 0.6, -0.5]], { r: 0.022, material: x < 0 ? film : dark, pieces: 50 });
      place(g, ring(0.485, 0.02, seen), X, 0.73, Z).castShadow = false;
      return (t) => { const { on, flash } = reading(t); both.forEach((draw, k) => draw(t + k * 3, on || t < 3)); seen.userData.glow = 0.3 + 1.6 * flash; bar.scale.x = 0.04 + (on ? 0.12 + 0.1 * flash : 0); };
    },
    // Many small cells in a rack are charged and discharged.
    cycling(g) {
      const X = -0.2, Z = -0.2, COUNT = 8, bars = crowd(COUNT, box(1, 1, 1, null, 0.1).geometry, light(1.2), g), seat = (k) => [X - 0.6 + (k % 4) * 0.4, 0.42 + Math.floor(k / 4) * 0.56];
      place(g, box(1.8, 1.24, 0.6, shell, 0.1), X, 0.7, Z);
      place(g, box(1.66, 1.1, 0.04, dark, 0.03), X, 0.7, Z + 0.295);
      for (let k = 0; k < COUNT; k++) {
        const [x, y] = seat(k);
        place(g, cylinder(0.12, 0.12, 0.05, metal, 32), x - 0.06, y, Z + 0.35).rotation.x = Math.PI / 2;
        place(g, cylinder(0.085, 0.085, 0.06, film, 32), x - 0.06, y, Z + 0.36).rotation.x = Math.PI / 2;
        place(g, box(0.05, 0.06, 0.12, dark, 0.02), x - 0.06, y + 0.15, Z + 0.36);
        place(g, box(0.05, 0.3, 0.02, screen, 0.01), x + 0.13, y, Z + 0.32);
      }
      return (t) => {
        for (let k = 0; k < COUNT; k++) { const [x, y] = seat(k), level = 0.5 + 0.5 * Math.cos(t * Math.PI * 2 / (STEP * 4) + k * 0.8), h = 0.02 + 0.25 * level; bars.set(k, [x + 0.13, y - 0.14 + h / 2, Z + 0.335], [0.036, h, 0.016]); }
        bars.show(COUNT);
      };
    },
    // Two needles touch the device under a lamp, while the voltage goes up and down.
    'current-voltage'(g) {
      const X = -0.1, Z = 0.1, lamp = light(0.8);
      place(g, box(1.1, 0.08, 1, dark, 0.04), X, 0.11, Z - 0.04);
      place(g, box(0.2, 1.62, 0.2, shell, 0.07), X, 0.86, -0.62);
      place(g, box(0.9, 0.24, 0.8, shell, 0.09), X, 1.62, -0.05);
      place(g, box(0.72, 0.03, 0.6, lamp, 0.01), X, 1.49, -0.03).castShadow = false;
      const cone = ray(g, 'measure', 0.34, 0.5), needles = [-1, 1].map((side) => {
        place(g, box(0.24, 0.3, 0.24, shell, 0.06), X + side * 0.86, 0.22, Z);
        const probe = place(g, live(new three.Group()));
        span(place(probe, cylinder(0.008, 0.026, 1, metal, 14)), v(X + side * 0.8, 0.98, Z), v(X + side * 0.24, 0.83, Z));
        span(place(probe, cylinder(0.035, 0.035, 1, side < 0 ? film : dark, 14)), v(X + side * 0.86, 0.36, Z), v(X + side * 0.8, 0.98, Z));
        place(probe, ball(0.05, metal), X + side * 0.8, 0.98, Z);
        return probe;
      });
      cone.mesh.position.set(X, 0.8, Z - 0.08); cone.mesh.scale.y = 1.3;
      return (t) => { const { on, flash } = reading(t); lamp.userData.glow = on ? 1.6 : 0.4; cone.draw(on ? 0.32 + 0.3 * flash : 0); for (const probe of needles) probe.position.y = 0.12 * (1 - smooth(t, 10.35, 10.5) + smooth(t, 14, 14.6)); };
    },
    // The device shines, and a dome above it gathers the light.
    'light-output'(g) {
      const X = -0.1, Z = 0.1, seen = light(0.5);
      place(g, box(1.1, 0.08, 1, dark, 0.04), X, 0.11, Z - 0.04);
      place(g, box(0.2, 1.4, 0.2, shell, 0.07), X, 0.76, -0.66);
      place(g, turned([[0.52, 0], [0.55, 0], [0.55, 0.06], [0.5, 0.26], [0.36, 0.44], [0.17, 0.54], [0.001, 0.56]], shell), X, 1.16, Z);
      place(g, ring(0.535, 0.03, metal), X, 1.17, Z);
      place(g, ring(0.47, 0.02, seen), X, 1.17, Z).castShadow = false;
      place(g, box(0.4, 0.4, 0.4, shell, 0.08), 0.82, 0.28, -0.5);
      ware.pipe(g, [[X + 0.1, 1.68, Z], [0.4, 1.8, -0.1], [0.82, 1.2, -0.4], [0.82, 0.48, -0.5]], { r: 0.03, material: dark, pieces: 50 });
      const shine = ray(g, 'measure', 0.46, 0.14, false), core = place(g, live(ball(0.13, light(2.4))), X, 0.7, Z);
      core.castShadow = false;
      shine.mesh.position.set(X, 0.93, Z); shine.mesh.scale.y = 0.5;
      return (t) => { const { on, flash, all } = reading(t), s = on ? 0.35 + 0.65 * all : 0; shine.draw(s * (0.7 + 0.3 * flash)); core.scale.setScalar(Math.max(0.01, s * (0.8 + 0.2 * flash))); core.visible = on; seen.userData.glow = 0.3 + 1.6 * s; };
    },
  };
}

/** Measured where it is made: a probe that reaches into Make. */
export function buildProbe(kit, parent) {
  const { v, of, glow } = kit, seen = glow('measure', 'measure', 1), probe = kit.form(parent, (r) => r.inside && !isFilm(r), { part: 'measure', names: ['inside'] }), FROM = v(0.5, 1.72, -0.5), TIP = v(-0.24, 0.62, -0.06);
  place(probe, cylinder(0.05, 0.06, 1.7, of('measure', 'shell'), 28), 0.78, 0.9, -0.62);
  span(place(probe, cylinder(0.035, 0.035, 1, of('measure', 'shell'), 20)), v(0.78, 1.72, -0.62), FROM);
  const way = TIP.clone().sub(FROM), point = (f) => FROM.clone().addScaledVector(way, f);
  span(place(probe, cylinder(0.075, 0.075, 1, of('measure', 'shell'), 28)), point(-0.06), point(0.42));
  span(place(probe, cylinder(0.034, 0.034, 1, of('measure', 'metal'), 20)), point(0.42), TIP);
  const band = place(probe, ring(0.078, 0.02, seen), ...point(0.3).toArray());
  band.quaternion.setFromUnitVectors(v(0, 0, 1), way.clone().normalize());
  const end = place(probe, live(ball(0.055, seen)), ...TIP.toArray()), waves = [0, 1].map(() => { const wave = place(probe, live(ring(0.13, 0.009, seen)), ...TIP.toArray()); wave.castShadow = false; return wave; });
  return (t) => {
    const on = share(t, BEAM[0], BEAM[0] + 0.3) * (1 - share(t, BEAM[1] - 0.3, BEAM[1]));
    seen.userData.glow = 0.4 + 1.8 * on;
    end.scale.setScalar(1 + 0.15 * on * Math.sin(t * 6));
    waves.forEach((wave, k) => { const f = (t * 0.8 + k / 2) % 1; wave.visible = on > 0.1 && f < 0.92; wave.scale.setScalar(0.4 + f * 1.3); });
  };
}
