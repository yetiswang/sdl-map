// Make for solids and devices: furnaces, printers, presses and coaters, each as a kind of work.
// Each shape works from 4.2 to 7.2 seconds of a round and leaves the right front free, where the product appears.
import { shapes } from '../stage.js';
import { share, mix, smooth, clamp } from '../timing.js';
import { createWare, inMake } from './ware.js';

const { solid, box, cylinder, ball, ring, turned, tube, place, live } = shapes;
const back = (t) => 1 - smooth(inMake(t), 10, 10.6);

export function solidMakers(kit) {
  const { three, v, of, glow, crowd, ray } = kit, ware = createWare(kit, 'make'), dark = of('make', 'dark'), shell = of('make', 'shell'), metal = of('make', 'metal'), film = of('make', 'film');
  const spiral = (r, length, turns, pieces = 14) => new three.CatmullRomCurve3(Array.from({ length: turns * pieces + 1 }, (_, k) => { const a = k / pieces * 2 * Math.PI; return v((k / (turns * pieces) - 0.5) * length, r * Math.cos(a), r * Math.sin(a)); }));
  const heat = (t, from = 4.2, to = 5.6) => smooth(inMake(t), from, to) * (1 - smooth(inMake(t), 6.6, 8.4));

  return {
    // Two screws turn in a heated barrel, and a strand comes out.
    melt(g) {
      const Y = 0.62, Z = -0.12;
      place(g, box(0.52, 0.66, 0.62, shell, 0.08), -1.12, 0.4, Z);
      for (const x of [-0.6, 0.35]) place(g, box(0.1, 0.42, 0.4, dark, 0.03), x, 0.27, Z);
      const barrel = place(g, cylinder(0.25, 0.25, 1.3, ware.clear, 40), -0.18, Y, Z);
      barrel.rotation.z = Math.PI / 2;
      const heaters = glow('make', 'make', 0.5), screws = [-0.09, 0.09].map((z) => {
        const screw = place(g, live(new three.Group()), -0.2, Y, Z + z);
        place(screw, cylinder(0.035, 0.035, 1.3, metal, 16)).rotation.z = Math.PI / 2;
        place(screw, tube(spiral(0.075, 1.24, 9), 0.03, metal, 260));
        return screw;
      });
      for (const x of [-0.5, -0.1, 0.3]) place(g, ring(0.262, 0.026, heaters), x, Y, Z).rotation.set(0, Math.PI / 2, 0);
      place(g, turned([[0.07, 0], [0.09, 0.12], [0.26, 0.42], [0.26, 0.5]], shell), -0.62, Y + 0.2, Z);
      place(g, turned([[0.001, 0.2], [0.13, 0.22], [0.235, 0.42], [0.001, 0.47]], film), -0.62, Y + 0.2, Z);
      place(g, cylinder(0.13, 0.25, 0.14, dark, 36), 0.53, Y, Z).rotation.z = -Math.PI / 2;
      const way = new three.CatmullRomCurve3([v(0.6, Y, Z), v(0.8, Y - 0.05, 0.02), v(0.98, Y - 0.25, 0.3), v(0.98, 0.35, 0.42)]), strand = place(g, live(tube(way, 0.045, film, 60)));
      return (t) => {
        const on = share(inMake(t), 3.9, 4.4) * (1 - share(inMake(t), 7, 7.6));
        screws.forEach((screw, k) => { screw.rotation.x = (k ? 1 : -1) * t * 3; });
        heaters.userData.glow = 0.3 + 1.2 * on;
        const p = smooth(inMake(t), 4.6, 6.4);
        strand.visible = p > 0.01 && t < 7.4;
        strand.geometry.setDrawRange(0, Math.floor(p * strand.geometry.index.count / 6) * 6);
      };
    },
    // A crucible with powders glows in a furnace until they have reacted.
    powder(g) {
      const X = -0.42, Z = -0.12, hot = glow('make', 'make', 0.2), body = of('make', 'stand');
      for (const dx of [-0.62, 0.62]) place(g, box(0.26, 1.18, 0.98, body, 0.08), X + dx, 0.66, Z);
      place(g, box(1.5, 0.26, 0.98, body, 0.08), X, 1.16, Z);
      place(g, box(1.5, 0.2, 0.98, body, 0.08), X, 0.17, Z);
      place(g, box(1.1, 0.9, 0.12, dark, 0.03), X, 0.68, Z - 0.4);
      for (const y of [0.42, 0.6, 0.78, 0.96]) place(g, box(0.96, 0.05, 0.05, hot, 0.02), X, y, Z - 0.31).castShadow = false;
      place(g, turned([[0.001, 0], [0.15, 0], [0.24, 0.3], [0.21, 0.3], [0.18, 0.22], [0.001, 0.22]], of('make', 'plate')), X, 0.27, Z + 0.1);
      const inside = glow('make', 'make', 0), heap = place(g, live(ball(0.19, inside)), X, 0.49, Z + 0.1), grains = crowd(26, new three.DodecahedronGeometry(1), of('make', 'filmDark', { flatShading: true }), g);
      place(g, box(0.5, 0.16, 0.02, of('make', 'screen'), 0.01), X, 1.17, Z + 0.495);
      const gauge = place(g, live(box(1, 0.04, 0.02, glow('make', 'make', 1.4), 0.01)), X, 1.17, Z + 0.507);
      return (t) => {
        const h = heat(t);
        hot.userData.glow = 0.12 + 2.1 * h;
        inside.userData.glow = 1.1 * h;
        const one = smooth(inMake(t), 5, 6.6) * back(t);
        heap.scale.set(Math.max(one, 0.01), 0.55 * Math.max(one, 0.01), Math.max(one, 0.01));
        for (let k = 0; k < 26; k++) { const r = 0.17 * Math.sqrt((k + 0.5) / 26), a = k * 2.4, s = 0.045 * (1 - 0.95 * one); grains.set(k, [X + r * Math.cos(a), 0.5 + 0.06 * (1 - r / 0.17), Z + 0.1 + r * Math.sin(a)], [s, s, s]); }
        grains.show(26);
        gauge.scale.x = 0.03 + 0.42 * h;
      };
    },
    // An arc melts pieces of metal into one button.
    melting(g) {
      const X = -0.4, Z = 0, bright = glow('make', 'make', 0);
      place(g, cylinder(0.6, 0.64, 0.2, dark), X, 0.17, Z);
      place(g, cylinder(0.5, 0.5, 0.05, of('make', 'deck')), X, 0.29, Z);
      place(g, turned([[0.6, 0], [0.6, 0.72], [0.5, 0.92], [0.12, 1.04]], ware.clear), X, 0.28, Z);
      place(g, ring(0.6, 0.032, metal), X, 0.29, Z);
      place(g, turned([[0.001, 0], [0.018, 0.02], [0.05, 0.16], [0.05, 0.5], [0.09, 0.52], [0.09, 0.74], [0.17, 0.76], [0.17, 0.98], [0.001, 0.98]], metal), X, 0.6, Z);
      const arc = ray(g, 'make', 0.02, 0.17);
      arc.mesh.position.set(X, 0.48, Z);
      arc.mesh.scale.y = 0.26;
      const button = place(g, live(ball(0.25, bright)), X, 0.33, Z), pieces = [[0.24, 0.3], [-0.24, 0.16], [0.02, -0.28], [-0.1, 0.32]].map(([x, z], k) => ({ x, z, mesh: place(g, live(box(0.13, 0.12, 0.13, of('make', k % 2 ? 'stand' : 'filmDark'), 0.03))) }));
      return (t) => {
        const p = smooth(inMake(t), 4.4, 5.8), h = share(inMake(t), 4.2, 4.4) * (1 - share(inMake(t), 6.4, 6.6));
        arc.draw(h * (0.75 + 0.25 * Math.sin(t * 31)));
        pieces.forEach(({ x, z, mesh }, k) => { const q = smooth(inMake(t), 4.4 + k * 0.2, 5.2 + k * 0.2) * back(t); mesh.position.set(X + x * (1 - q), 0.37, Z + z * (1 - q)); mesh.rotation.y = k + q; mesh.scale.setScalar(Math.max(1 - q, 0.01)); });
        const s = Math.max(p * back(t), 0.01);
        button.scale.set(s, 0.62 * s, s);
        bright.userData.glow = 2 * heat(t, 4.4, 5.2);
      };
    },
    // A nozzle builds a part layer by layer.
    printing(g) {
      const X = -0.4, Z = 0.08, LAYERS = 12, HIGH = 0.055;
      place(g, box(1.2, 0.07, 0.96, metal, 0.03), X, 0.13, Z);
      place(g, box(1.1, 0.02, 0.86, dark, 0.01), X, 0.175, Z);
      const layers = crowd(LAYERS, new three.CylinderGeometry(1, 1, 1, 6).translate(0, 0.5, 0), film, g), wide = (k) => 0.27 + 0.09 * Math.sin(k * 0.62 + 0.6), hot = glow('make', 'make', 1);
      const move = ware.bridge(g, (hand) => {
        place(hand, turned([[0.001, 0], [0.02, 0], [0.09, 0.12], [0.09, 0.34], [0.001, 0.34]], metal));
        place(hand, ring(0.092, 0.014, hot), 0, 0.17, 0).castShadow = false;
      }, { wide: 1.5, high: 1.36 });
      return (t) => {
        const p = share(inMake(t), 4.1, 7.1) * LAYERS, k = Math.min(LAYERS - 1, Math.floor(p)), a = t * 9, on = t > 4.1 && t < 7.1, r = wide(k) * 0.85, gone = back(t);
        for (let i = 0; i < LAYERS; i++) layers.set(i, [X, 0.185 + i * HIGH, Z], p > i && gone > 0.02 ? [wide(i) * gone, HIGH * 0.94 * clamp(p - i), wide(i) * gone] : [0, 0, 0]);
        layers.show(LAYERS);
        hot.userData.glow = on ? 1.6 : 0.25;
        move(X + (on ? r * Math.cos(a) : 0), 0.2 + HIGH * (on ? p : LAYERS + 1.5), Z + (on ? r * Math.sin(a) : 0));
      };
    },
    // Crystals grow from a liquid in a warm vessel.
    crystals(g) {
      const X = -0.4, Z = 0, warm = glow('make', 'make', 0.8), COUNT = 17;
      place(g, cylinder(0.6, 0.64, 0.17, dark), X, 0.155, Z);
      place(g, ring(0.56, 0.03, warm), X, 0.25, Z).castShadow = false;
      place(g, cylinder(0.5, 0.5, 0.92, ware.clear, 56), X, 0.72, Z);
      for (const y of [0.27, 1.18]) place(g, ring(0.5, 0.026, metal), X, y, Z);
      place(g, cylinder(0.47, 0.47, 0.68, of('make', 'film', { transparent: true, opacity: 0.16, depthWrite: false }), 48), X, 0.62, Z).castShadow = false;
      const seeds = Array.from({ length: COUNT }, (_, k) => { const r = 0.4 * Math.sqrt((k + 0.4) / COUNT), a = k * 2.4; return { size: 0.13 + 0.11 * ((k * 0.618) % 1), at: [X + r * Math.cos(a), 0, Z + r * Math.sin(a)], mesh: null }; });
      const grown = seeds.map((seed, k) => { const mesh = place(g, live(solid(new three.OctahedronGeometry(1), of('make', k % 2 ? 'filmDark' : 'film', { flatShading: true })))); mesh.rotation.set(0.2 * Math.sin(k), k, 0.2 * Math.cos(k * 2)); return { ...seed, mesh, k }; });
      return (t) => {
        warm.userData.glow = 0.4 + 0.9 * share(inMake(t), 4, 4.6) * (1 - share(inMake(t), 7, 7.8));
        for (const { size, at, mesh, k } of grown) { const s = Math.max(size * (0.12 + 0.88 * smooth(inMake(t), 4.2 + 0.08 * k, 6 + 0.08 * k)) * Math.max(back(t), 0.12), 0.001); mesh.scale.setScalar(s); mesh.position.set(at[0], 0.29 + s * 0.8, at[2]); }
      };
    },
    // A coil heats a finished bar, which then cools.
    'heat-treatment'(g) {
      const X = -0.35, Y = 0.72, Z = -0.05, hot = of('make', 'metal', {}), light = glow('make', 'make', 0);
      for (const x of [-0.78, 0.78]) { place(g, box(0.2, 0.74, 0.36, shell, 0.06), X + x, 0.42, Z); place(g, box(0.24, 0.24, 0.42, dark, 0.05), X + x, Y, Z); }
      place(g, cylinder(0.11, 0.11, 1.5, hot, 32), X, Y, Z).rotation.z = Math.PI / 2;
      const core = place(g, live(cylinder(0.114, 0.114, 0.86, light, 32)), X, Y, Z);
      core.rotation.z = Math.PI / 2;
      place(g, tube(spiral(0.24, 0.8, 5), 0.036, of('make', 'film'), 200), X, Y, Z);
      ware.pipe(g, [[X - 0.4, Y + 0.24, Z], [X - 0.42, Y + 0.44, Z - 0.3], [X - 0.2, 0.3, Z - 0.52]], { r: 0.036, material: film, pieces: 40 });
      ware.pipe(g, [[X + 0.4, Y + 0.24, Z], [X + 0.42, Y + 0.44, Z - 0.3], [X + 0.2, 0.3, Z - 0.52]], { r: 0.036, material: film, pieces: 40 });
      place(g, box(0.8, 0.4, 0.3, shell, 0.07), X, 0.27, Z - 0.56);
      return (t) => { const h = heat(t, 4.1, 5.4); light.userData.glow = 2.2 * h; core.visible = h > 0.02; };
    },
    // A catalyst grows on a conducting piece that hangs in a bath.
    'catalyst-on-electrode'(g) {
      const X = -0.35, Z = -0.05;
      place(g, box(1.24, 0.1, 0.82, dark, 0.04), X, 0.12, Z);
      place(g, live(new three.Mesh(box(1.1, 0.72, 0.68, null, 0.05).geometry, ware.clear)), X, 0.53, Z);
      place(g, box(1.02, 0.5, 0.6, ware.thin, 0.04), X, 0.44, Z).castShadow = false;
      place(g, box(1.3, 0.07, 0.1, metal, 0.02), X, 1.02, Z);
      for (const x of [-0.62, 0.62]) place(g, cylinder(0.028, 0.028, 0.92, metal, 12), X + x, 0.56, Z);
      place(g, box(0.05, 0.8, 0.44, metal, 0.015), X - 0.32, 0.62, Z);
      place(g, box(0.05, 0.8, 0.44, of('make', 'stand'), 0.015), X + 0.12, 0.62, Z);
      const coat = place(g, live(box(0.09, 0.42, 0.46, film, 0.02)), X + 0.12, 0.42, Z), rough = crowd(40, new three.SphereGeometry(1, 10, 8), film, g), bubbles = ware.bubbles(g, 12, 0.12, 0.4, X - 0.26, 0.24, Z), light = glow('make', 'make', 0.4);
      place(g, box(0.34, 0.24, 0.26, shell, 0.06), X - 0.1, 1.17, Z);
      place(g, ball(0.03, light), X - 0.1, 1.17, Z + 0.14);
      return (t) => {
        const p = smooth(inMake(t), 4.2, 6.9) * back(t);
        coat.visible = p > 0.02; coat.scale.set(0.6 + 0.4 * p, 1, 1);
        for (let k = 0; k < 40; k++) { const s = 0.034 * p * (0.5 + (k * 0.618) % 1); rough.set(k, [X + 0.12 + (k % 2 ? 0.045 : -0.045), 0.24 + 0.36 * ((k * 0.382) % 1), Z - 0.2 + 0.4 * ((k * 0.271) % 1)], [s, s, s]); }
        rough.show(p > 0.02 ? 40 : 0);
        bubbles(t, t > 4.2 && t < 7.2);
        light.userData.glow = t > 4.2 && t < 7.2 ? 1.8 : 0.3;
      };
    },
    // A finished cell stays in its test station, while what flows through it changes.
    'cell-in-test'(g) {
      const draw = ware.electrolyser(g, -0.3, 0.1);
      return (t) => { draw(t, share(t, 4.2, 4.6) * (1 - share(t, 7.8, 8.2))); };
    },
    // The parts of a cell go onto a stack, and a press shuts it.
    'cell-assembly'(g) {
      const X = -0.3, Z = 0.12, PARTS = [['metal', 0.3, 0.07], ['filmDark', 0.23, 0.05], ['shell', 0.26, 0.035], ['film', 0.23, 0.05], ['metal', 0.3, 0.07]], bright = glow('make', 'make', 0.4);
      place(g, cylinder(0.44, 0.46, 0.14, dark), X, 0.14, Z);
      for (const x of [-0.56, 0.56]) place(g, cylinder(0.05, 0.05, 1.3, metal, 20), X + x, 0.72, Z - 0.1);
      place(g, box(1.32, 0.18, 0.36, shell, 0.07), X, 1.42, Z - 0.05);
      const ram = place(g, live(new three.Group()), X, 0, Z);
      place(ram, cylinder(0.075, 0.075, 0.62, metal, 24), 0, 0.42, 0);
      place(ram, cylinder(0.3, 0.3, 0.1, shell), 0, 0.06, 0);
      place(ram, ring(0.302, 0.014, bright), 0, 0.06, 0).castShadow = false;
      const feed = PARTS.map(([role, r], k) => { const x = -1.2 + k * 0.46; for (let i = 0; i < 4; i++) place(g, cylinder(r * 0.6, r * 0.6, 0.04, of('make', role), 28), x, 0.1 + i * 0.055, -0.58); return [x, 0.34, -0.58]; });
      const discs = PARTS.map(([role, r, h]) => place(g, live(cylinder(r, r, h, of('make', role)))));
      return (t) => {
        let y = 0.21;
        const shut = smooth(inMake(t), 6.3, 6.7) * (1 - smooth(inMake(t), 6.9, 7.3)), press = smooth(inMake(t), 6.6, 6.7);
        PARTS.forEach(([, , h], k) => {
          const p = smooth(inMake(t), 4 + k * 0.42, 4.5 + k * 0.42), gone = smooth(inMake(t), 7.1, 7.4), [fx, fy, fz] = feed[k], rest = y + h / 2 + 0.03 * (1 - press) * k;
          discs[k].position.set(mix(fx, X, p), mix(fy, rest, p) + 0.35 * Math.sin(Math.PI * p), mix(fz, Z, p));
          discs[k].scale.setScalar(Math.max(share(inMake(t), 3.9 + k * 0.42, 4.05 + k * 0.42) * (1 - gone) * (0.6 + 0.4 * p), 0.001));
          y += h;
        });
        ram.position.y = mix(0.86, 0.5, shut);
        bright.userData.glow = 0.3 + 1.8 * shut;
      };
    },
    // A coating head goes over a plate again and again, and leaves a layer each time.
    'layers-on-substrate'(g) {
      const X = -0.35, Z = 0.05, LAYERS = [['filmDark', 0.05], ['film', 0.09], ['shell', 0.05], ['film', 0.05], ['metal', 0.03]], light = glow('make', 'make', 1);
      place(g, box(1.5, 0.12, 1.06, shell, 0.05), X, 0.14, Z);
      place(g, box(1.2, 0.05, 0.84, of('make', 'plate'), 0.02), X, 0.225, Z);
      for (const z of [-0.6, 0.6]) place(g, box(1.72, 0.06, 0.07, metal, 0.02), X, 0.24, Z + z);
      const head = place(g, live(new three.Group()), X, 0, Z);
      for (const z of [-0.6, 0.6]) place(head, box(0.16, 0.62, 0.09, dark, 0.03), 0, 0.56, z);
      place(head, box(0.3, 0.26, 1.3, shell, 0.08), 0, 0.88, 0);
      place(head, box(0.09, 0.2, 0.86, metal, 0.03), 0, 0.68, 0);
      place(head, box(0.05, 0.03, 0.82, light, 0.01), 0, 0.565, 0).castShadow = false;
      const sheets = LAYERS.map(([role, h]) => place(g, live(box(1, h, 0.74 - 0.02 * h, of('make', role), 0.01))));
      const pass = (t) => clamp((inMake(t) - 4.1) / 3) * LAYERS.length * back(t);
      return (t) => {
        const p = pass(t), k = Math.min(LAYERS.length - 1, Math.floor(p)), f = smooth(p - k, 0.05, 0.95), side = k % 2 ? -1 : 1, x = side * mix(-0.62, 0.62, p >= LAYERS.length ? 1 : f);
        let y = 0.25;
        head.position.x = X + x;
        light.userData.glow = t > 4.1 && t < 7.1 ? 1.7 : 0.2;
        LAYERS.forEach(([, h], i) => {
          const done = (i < k ? 1 : i === k ? f : 0), s = i % 2 ? -1 : 1, wide = (1.06 - i * 0.1) * done;
          sheets[i].visible = done > 0.01;
          sheets[i].scale.x = Math.max(wide, 0.001);
          sheets[i].position.set(X + s * ((wide - (1.06 - i * 0.1)) / 2), y + h / 2, Z);
          y += h;
        });
      };
    },
    // Strips are printed on a web that runs from one roll to another.
    'roll-to-roll'(g) {
      const A = -1.08, B = 0.36, Y = 0.62, Z = -0.12, R = 0.3, STRIPS = 9, web = of('make', 'plate'), wheels = [];
      const roll = (x, y, r, material, wide = 0.8) => { const wheel = place(g, live(new three.Group()), x, y, Z); place(wheel, cylinder(r, r, wide, material, 40)).rotation.x = Math.PI / 2; place(wheel, cylinder(r * 0.3, r * 0.3, wide + 0.14, dark, 20)).rotation.x = Math.PI / 2; for (const z of [-1, 1]) place(wheel, ball(0.03, dark), r * 0.65, 0, z * wide / 2); wheels.push([wheel, r]); };
      for (const x of [A, B]) { roll(x, Y, x === A ? R : R * 0.92, web); for (const z of [-0.5, 0.5]) place(g, box(0.12, 0.62, 0.07, shell, 0.03), x, 0.36, Z + z); }
      place(g, box(B - A, 0.018, 0.76, web, 0.006), (A + B) / 2, Y + R - 0.01, Z);
      roll(-0.36, Y + R + 0.2, 0.18, film, 0.7);
      for (const z of [-0.5, 0.5]) place(g, box(0.1, 1.1, 0.07, shell, 0.03), -0.36, 0.6, Z + z);
      place(g, box(0.5, 0.12, 0.8, shell, 0.05), 0.1, Y + R + 0.28, Z);
      const dry = glow('make', 'make', 1), strips = crowd(STRIPS, box(1, 1, 1, null, 0.02).geometry, film, g);
      place(g, box(0.4, 0.02, 0.6, dry, 0.01), 0.1, Y + R + 0.215, Z).castShadow = false;
      return (t) => {
        const on = t * 0.28;
        wheels.forEach(([wheel, r], k) => { wheel.rotation.z = (k === 2 ? 1 : -1) * on / r; });
        for (let k = 0; k < STRIPS; k++) { const x = -0.36 + ((k * 0.09 + on) % (STRIPS * 0.09)); strips.set(k, [Math.min(x, B), Y + R + 0.006, Z], x < B + 0.05 ? [0.05, 0.016, 0.6] : [0, 0, 0]); }
        strips.show(STRIPS);
        dry.userData.glow = 0.3 + 1.1 * share(inMake(t), 4, 4.4) * (1 - share(inMake(t), 7, 7.4));
      };
    },
  };
}
