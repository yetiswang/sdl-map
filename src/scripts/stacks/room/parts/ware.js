// What several shapes of the other sample forms are built with: glassware, wells, tubes and a bridge that carries a tool.
import { shapes } from '../stage.js';
import { mix, share } from '../timing.js';

const { box, cylinder, ring, turned, tube, place, live } = shapes;

/** The time at which Make stands: what is made stays until just before the next round makes something new (from 10 on it goes). */
export const inMake = (t) => t < 3.7 ? 9.9 + 0.9 * share(t, 3, 3.6) : Math.min(t, 9.9);

export function createWare(kit, part) {
  const { three, v, of, crowd } = kit, clear = kit.glass(part);
  const unit = () => new three.CylinderGeometry(1, 1, 1, 28).translate(0, 0.5, 0);
  const liquid = of(part, 'film'), thin = of(part, 'cool', { transparent: true, opacity: 0.3, depthWrite: false });
  // A liquid whose level changes: level(0) is empty, level(1) full.
  function fill(parent, r, h, x, y, z, material = liquid) {
    const mesh = place(parent, live(cylinder(r, r, 1, material, 32)));
    mesh.castShadow = false;
    return (level) => { mesh.visible = level > 0.01; mesh.scale.y = Math.max(level * h, 0.001); mesh.position.set(x, y + level * h / 2, z); };
  }
  const ware = {
    clear, thin, unit, fill,
    // An open glass with a rim.
    beaker(parent, r, h, x, y, z) {
      place(parent, cylinder(r, r, h, clear, 40), x, y + h / 2, z);
      for (const at of [0.01, h]) place(parent, ring(r, 0.018, of(part, 'metal')), x, y + at, z);
      return fill(parent, r * 0.92, h - 0.06, x, y + 0.02, z);
    },
    // A stock bottle with a cap.
    bottle(parent, x, z, { r = 0.16, h = 0.5, level = 0.6, material = liquid } = {}) {
      place(parent, turned([[0.001, 0.01], [r, 0.01], [r, h * 0.68], [r * 0.45, h * 0.86], [r * 0.45, h]], clear), x, 0.07, z);
      place(parent, cylinder(r * 0.52, r * 0.52, 0.08, of(part, 'dark'), 24), x, 0.09 + h, z);
      place(parent, cylinder(r * 0.9, r * 0.9, h * 0.66 * level, material, 28), x, 0.085 + h * 0.33 * level, z);
    },
    // A thin tube through these points, and what goes through it: beads or plugs.
    pipe(parent, points, { r = 0.035, material = clear, count = 0, bead = r * 0.8, inside = liquid, pieces = 140 } = {}) {
      const curve = new three.CatmullRomCurve3(points.map((p) => v(...p)), false, 'catmullrom', 0.3), spot = v(0, 0, 0);
      place(parent, tube(curve, r, material, pieces)).castShadow = false;
      const beads = count ? kit.swarm(count, inside, parent) : null;
      return {
        curve,
        // Beads from one share of the way to another, moved on by `at`.
        run(at, from = 0, to = 1) {
          let n = 0;
          for (let k = 0; k < count; k++) {
            const f = (((k / count + at) % 1) + 1) % 1;
            if (f >= from && f <= to) beads.set(n++, curve.getPointAt(f, spot), bead);
          }
          beads?.show(n);
        },
      };
    },
    // Liquid from Make on its way through a tube: separate drops when Make makes drops, otherwise a filled tube in which
    // light and dark move along.
    stream(parent, points, { drops, waves = 9, ...options }) {
      const at = { value: 0 }, flow = of(part, 'film', { clearcoat: 0.6 });
      flow.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, { at, waves: { value: waves } });
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAlong;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlong = uv.x;');
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlong; uniform float at, waves;').replace('#include <color_fragment>', `#include <color_fragment>
          diffuseColor.rgb *= 0.86 + 0.5 * pow(0.5 + 0.5 * sin((vAlong * waves - at) * 6.2832), 3.0);`);
      };
      const way = ware.pipe(parent, points, options), full = place(parent, live(tube(way.curve, (options.r ?? 0.035) * 0.82, flow, options.pieces ?? 140)));
      full.castShadow = false;
      return {
        curve: way.curve,
        run(moved) {
          const apart = Boolean(drops) && kit.room.make === 'droplets';
          full.visible = !apart;
          at.value = moved * waves;
          way.run(moved, 0, apart ? 1 : -1);
        },
      };
    },
    // A closed cell: two end plates with bolts, a side for each electrode, a membrane between them, and a tube from each side.
    electrolyser(parent, x, z) {
      const metal = of(part, 'metal'), dark = of(part, 'dark'), Y = 0.62, light = kit.glow(part, part, 0.5);
      place(parent, box(1.24, 0.1, 0.9, dark, 0.04), x, 0.12, z);
      for (const [dx, w, size, material] of [[-0.4, 0.1, 0.86, of(part, 'shell')], [-0.29, 0.07, 0.72, metal], [-0.15, 0.2, 0.72, of(part, 'film')], [0, 0.07, 0.8, of(part, 'plate')], [0.15, 0.2, 0.72, of(part, 'filmDark')], [0.29, 0.07, 0.72, metal], [0.4, 0.1, 0.86, of(part, 'shell')]]) place(parent, box(w, size, size * 0.86, material, 0.02), x + dx, Y, z);
      for (const dy of [-0.36, 0.36]) for (const dz of [-0.3, 0.3]) place(parent, cylinder(0.03, 0.03, 1.02, metal, 16), x, Y + dy * 1.06, z + dz * 1.12).rotation.z = Math.PI / 2;
      const pipes = [-1, 1].map((side) => ware.pipe(parent, [[x + side * 0.15, 0.96, z], [x + side * 0.17, 1.26, z], [x + side * 0.42, 1.42, z - 0.12], [x + side * 0.72, 1.2, z - 0.4], [x + side * 0.74, 0.3, z - 0.5]], { r: 0.05, count: 12, bead: 0.036, inside: of(part, side < 0 ? 'film' : 'plate'), pieces: 70 }));
      for (const side of [-1, 1]) {
        place(parent, cylinder(0.17, 0.17, 0.44, clear, 32), x + side * 0.74, 0.3, z - 0.5);
        place(parent, cylinder(0.15, 0.15, 0.24, of(part, side < 0 ? 'film' : 'plate'), 32), x + side * 0.74, 0.21, z - 0.5);
        place(parent, box(0.02, 0.4, 0.08, light, 0.01), x + side * 0.46, Y, z).castShadow = false;
      }
      return (t, on) => { for (const pipe of pipes) pipe.run(t * 0.16); light.userData.glow = 0.4 + 1.6 * on; };
    },
    // A plate with wells; `level(k)` says from 0 to 1 how full, or how bright, well k is.
    wells(parent, x, y, z, { columns = 8, rows = 5, gap = 0.155, material = liquid } = {}) {
      const w = columns * gap + 0.1, d = rows * gap + 0.1, count = columns * rows;
      place(parent, box(w, 0.12, d, of(part, 'plate'), 0.03), x, y + 0.06, z);
      place(parent, box(w - 0.06, 0.02, d - 0.06, of(part, 'dark'), 0.01), x, y + 0.12, z);
      const seats = (k) => [x + ((k % columns) - (columns - 1) / 2) * gap, y + 0.125, z + (Math.floor(k / columns) - (rows - 1) / 2) * gap];
      const discs = crowd(count, unit(), material, parent);
      return { count, seats, draw(level) { for (let k = 0; k < count; k++) { const s = level(k); discs.set(k, seats(k), s > 0.01 ? [gap * 0.4 * Math.sqrt(s), 0.02 + 0.05 * s, gap * 0.4 * Math.sqrt(s)] : [0, 0, 0]); } discs.show(count); } };
    },
    // Two posts and a beam at the back, and a tool that hangs in front of it: move(x, y, z).
    bridge(parent, tool, { x = -0.4, wide = 1.7, high = 1.3 } = {}) {
      for (const side of [-1, 1]) {
        place(parent, box(0.22, 0.1, 0.3, of(part, 'dark'), 0.04), x + side * wide / 2, 0.11, -0.66);
        place(parent, box(0.13, high, 0.16, of(part, 'shell'), 0.05), x + side * wide / 2, 0.07 + high / 2, -0.66);
      }
      place(parent, box(wide + 0.2, 0.16, 0.18, of(part, 'shell'), 0.06), x, high, -0.66);
      const beam = place(parent, live(box(0.12, 0.1, 1, of(part, 'dark'), 0.04))), slide = place(parent, live(new three.Group()));
      place(slide, box(0.24, 0.3, 0.22, of(part, 'shell'), 0.07), 0, high - 0.02, 0);
      const hand = place(slide, live(new three.Group()));
      tool(hand);
      return (at, y, z) => {
        slide.position.set(at, 0, z);
        hand.position.y = y;
        beam.position.set(at, high + 0.06, mix(-0.62, z, 0.5));
        beam.scale.z = Math.max(0.05, z + 0.62);
      };
    },
    // A shaft with a paddle that turns in a vessel.
    stirrer(parent, x, y, z, h, wide = 0.12) {
      const shaft = place(parent, live(new three.Group()), x, y, z);
      place(shaft, cylinder(0.014, 0.014, h, of(part, 'metal'), 12), 0, h / 2, 0);
      place(shaft, box(wide * 2, 0.07, 0.02, of(part, 'metal'), 0.01), 0, 0.04, 0);
      return shaft;
    },
    // Bubbles that rise in a vessel.
    bubbles(parent, count, r, h, x, y, z, material = of(part, 'plate')) {
      const all = kit.swarm(count, material, parent), spot = v(0, 0, 0);
      return (t, on) => {
        for (let k = 0; k < count; k++) {
          const f = (t * (0.35 + 0.25 * ((k * 0.37) % 1)) + k * 0.618) % 1, a = k * 2.4;
          all.set(k, spot.set(x + r * ((k * 0.29) % 1) * Math.cos(a), y + f * h, z + r * ((k * 0.29) % 1) * Math.sin(a)), 0.012 + 0.014 * ((k * 0.53) % 1));
        }
        all.show(on ? count : 0);
      };
    },
  };
  return ware;
}
