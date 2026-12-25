// Sample transfer, for what only some sample forms have: liquid through tubes, a pipette, a store, a parcel, a person.
import { shapes } from '../stage.js';
import { TOP, PLACES, RAIL, share, mix, smooth, clamp } from '../timing.js';
import { createWare } from './ware.js';

const { box, cylinder, ball, ring, turned, place, live } = shapes;

/** Where a sample stands at the right front of Make and of Measure, from the middle of the station. */
export const FRONT = [0.98, 0.42];
const X = PLACES.make[0] + FRONT[0], FROM = PLACES.make[1] + FRONT[1], TO = PLACES.measure[1] + FRONT[1];
/** The sample itself stays: only liquid goes over. */
export const POURED = ['tubing', 'pipette'];
/** How far a parcel is: x, height and z. */
export function parcelAt(t) {
  const p = smooth(t, 8.2, 9.85), out = smooth(t, 7.5, 8.2), off = smooth(t, 9.8, 10.2);
  return [mix(mix(X, RAIL + 0.3, out), X, off), TOP + 0.12 + 0.3 * Math.sin(Math.PI * out) + 1.25 * Math.sin(Math.PI * p) + 0.2 * Math.sin(Math.PI * off), mix(FROM, TO, p)];
}

export function ways(kit, { carrierAt }) {
  const { three, group, v, of, glow } = kit, ware = createWare(kit, 'move'), dark = of('move', 'dark'), shell = of('move', 'shell'), metal = of('move', 'metal'), film = of('move', 'film');

  return kit.looks('move', group, {
    // A pump pushes the liquid through a tube.
    tubing(g) {
      const HIGH = TOP + 0.42, way = ware.stream(g, [[3.32, HIGH, -3.6], [4.3, HIGH, -3.6], [RAIL, HIGH, -3], [RAIL, HIGH, -1.2], [RAIL, HIGH, 0], [RAIL, HIGH, 1.2], [RAIL, HIGH, 2.2], [4.3, HIGH, 2.78], [3.32, HIGH - 0.07, 2.78]], { r: 0.085, drops: true, count: 40, bead: 0.074, waves: 14, pieces: 260 });
      for (const [x, z] of [[4.1, -3.58], [RAIL, -2], [RAIL, 2], [4.1, 2.72]]) { place(g, cylinder(0.045, 0.06, HIGH - 0.1, metal, 20), x, (HIGH - 0.1) / 2, z); place(g, box(0.26, 0.09, 0.26, dark, 0.04), x, HIGH - 0.1, z); place(g, cylinder(0.2, 0.22, 0.05, dark, 28), x, 0.025, z); }
      place(g, box(0.96, HIGH - 0.16, 1.1, shell, 0.12), RAIL, (HIGH - 0.16) / 2, 0);
      place(g, box(0.98, 0.05, 1.12, dark, 0.02), RAIL, 0.3, 0);
      // The wheel of the pump, on both sides that are seen, with three rollers.
      const wheels = [[RAIL - 0.5, 0, 0], [RAIL, 0.57, Math.PI / 2]].map(([x, z, turn]) => {
        const side = place(g, live(new three.Group()), x, 0.72, z), wheel = place(side, live(new three.Group()));
        side.rotation.y = turn;
        for (const [r, w, material] of [[0.3, 0.05, dark], [0.07, 0.12, metal]]) place(wheel, cylinder(r, r, w, material, 36)).rotation.z = Math.PI / 2;
        for (let k = 0; k < 3; k++) place(wheel, cylinder(0.075, 0.075, 0.1, k ? metal : glow('move', 'make', 1), 24), -0.04, 0.19 * Math.cos(k * 2.094), 0.19 * Math.sin(k * 2.094)).rotation.z = Math.PI / 2;
        return wheel;
      });
      return (t) => { const on = 0.03 * t + 0.32 * smooth(t, 7.4, 10.4); way.run(on); for (const wheel of wheels) wheel.rotation.x = on * 40; };
    },
    // A pipette on a rail takes a little and lets it go at the instrument.
    pipette(g) {
      // The rail is thin and dark, so that the pipette is what one sees.
      const HIGH = 2.75;
      for (const z of [-3.9, 4.3]) { place(g, cylinder(0.18, 0.2, 0.05, dark, 28), 4.35, 0.025, z); place(g, cylinder(0.04, 0.05, HIGH, dark, 20), 4.35, HIGH / 2, z); place(g, box(4.39 - X, 0.07, 0.07, dark, 0.03), (4.35 + X) / 2, HIGH, z); }
      place(g, box(0.07, 0.07, 8.27, dark, 0.03), X, HIGH, 0.2);
      const trolley = place(g, live(new three.Group()), X, HIGH, 0), rod = place(trolley, live(new three.Group()));
      rod.scale.set(3, 1.4, 3);
      place(trolley, box(0.3, 0.2, 0.4, dark, 0.06), 0, -0.02, 0);
      place(rod, cylinder(0.05, 0.05, 0.9, metal, 20), 0, -0.15, 0);
      place(rod, turned([[0.001, -0.95], [0.014, -0.95], [0.055, -0.55], [0.06, -0.3], [0.001, -0.3]], ware.clear), 0, -0.1, 0);
      place(rod, box(0.2, 0.24, 0.2, shell, 0.06), 0, -0.42, 0);
      const drop = place(rod, live(turned([[0.001, -0.92], [0.012, -0.92], [0.046, -0.58], [0.001, -0.56]], glow('move', 'make', 0.9))), 0, -0.1, 0);
      return (t) => {
        const p = smooth(t, 8.35, 9.7) - smooth(t, 10.6, 12), dip = smooth(t, 7.6, 8) * (1 - smooth(t, 8, 8.35)) + smooth(t, 9.7, 10.05) * (1 - smooth(t, 10.15, 10.5));
        trolley.position.z = mix(FROM, TO, clamp(p)); rod.position.y = 0.2 - 0.28 * dip;
        drop.visible = t > 7.95 && t < 10.1;
      };
    },
    // A tower with places for many tubes, from which later tests draw.
    'compound-store'(g) {
      const at = [6.15, 0], R = 0.86, tower = place(g, live(new three.Group()), at[0], 0, at[1]);
      place(g, cylinder(R + 0.08, R + 0.12, 0.2, dark, 56), at[0], 0.1, at[1]);
      place(g, cylinder(R, R, 1.9, ware.clear, 64), at[0], 1.15, at[1]);
      place(g, cylinder(R + 0.05, R + 0.05, 0.16, shell, 56), at[0], 2.16, at[1]);
      const PER = 14, FLOORS = 4, tubes = kit.crowd(PER * FLOORS, ware.unit(), film, tower), caps = kit.crowd(PER * FLOORS, ware.unit(), of('move', 'plate'), tower);
      place(tower, cylinder(0.12, 0.12, 1.86, metal, 28), 0, 1.13, 0);
      for (let f = 0; f < FLOORS; f++) place(tower, cylinder(R - 0.08, R - 0.08, 0.04, metal, 56), 0, 0.3 + f * 0.46, 0);
      for (let k = 0; k < PER * FLOORS; k++) { const a = k / PER * 2 * Math.PI, y = 0.32 + Math.floor(k / PER) * 0.46, x = (R - 0.2) * Math.cos(a), z = (R - 0.2) * Math.sin(a), full = (k * 5) % 9 > 1 ? 1 : 0; tubes.set(k, [x, y, z], [0.075 * full, 0.24, 0.075 * full]); caps.set(k, [x, y + 0.24, z], [0.082 * full, 0.05, 0.082 * full]); }
      tubes.show(PER * FLOORS); caps.show(PER * FLOORS);
      const gate = glow('move', 'measure', 1);
      place(g, box(0.05, 0.46, 0.5, gate, 0.02), at[0] - R - 0.02, 0.98, 0).castShadow = false;
      return (t) => { tower.rotation.y = 0.12 * t + 1.6 * smooth(t, 8.3, 9.6); gate.userData.glow = 0.3 + 1.7 * smooth(t, 8.5, 8.9) * (1 - smooth(t, 9.2, 9.7)); };
    },
    // A parcel goes from one laboratory to another.
    'between-sites'(g) {
      const from = [RAIL + 0.3, FROM], to = [RAIL + 0.3, TO], light = glow('move', 'measure', 1.2);
      for (const [x, z] of [from, to]) { place(g, cylinder(0.5, 0.54, 0.12, dark, 48), x, 0.06, z); place(g, cylinder(0.16, 0.2, 0.62, shell, 36), x, 0.4, z); place(g, cylinder(0.44, 0.44, 0.09, shell, 48), x, 0.76, z); place(g, ring(0.44, 0.02, light), x, 0.8, z).castShadow = false; }
      const DASHES = 17, dashes = kit.swarm(DASHES, of('move', 'line'), g), spot = v(0, 0, 0), parcel = place(g, live(new three.Group()));
      for (let k = 0; k < DASHES; k++) { const f = (k + 0.5) / DASHES; dashes.set(k, spot.set(from[0], TOP + 0.1 + 1.25 * Math.sin(Math.PI * f), mix(FROM, TO, f)), 0.035); }
      dashes.show(DASHES);
      place(parcel, box(0.78, 0.06, 0.78, shell, 0.02), 0, -0.02, 0);
      for (const [x, z, w, d] of [[-0.37, 0, 0.05, 0.78], [0.37, 0, 0.05, 0.78], [0, -0.37, 0.78, 0.05], [0, 0.37, 0.78, 0.05]]) place(parcel, box(w, 0.4, d, shell, 0.02), x, 0.18, z);
      for (const x of [-1, 1]) place(parcel, box(0.3, 0.03, 0.74, shell, 0.01), x * 0.47, 0.42, 0).rotation.z = -x * 0.7;
      place(parcel, box(0.16, 0.402, 0.79, film, 0.01), 0, 0.17, 0.005);
      return (t) => {
        const [x, y, z] = parcelAt(t), s = smooth(t, 6.9, 7.3) * (1 - smooth(t, 10.5, 11));
        parcel.visible = s > 0.01; parcel.position.set(x, y, z); parcel.scale.setScalar(Math.max(s, 0.01)); parcel.rotation.y = 0.5 * Math.sin(Math.PI * share(t, 8.2, 9.85));
        light.userData.glow = 0.4 + 1.2 * (smooth(t, 7.9, 8.2) - smooth(t, 8.4, 8.9) + smooth(t, 9.5, 9.8) - smooth(t, 10.2, 10.8));
      };
    },
    // A person walks behind a trolley.
    'by-hand'(g) {
      const TALL = 1.4, HOLD = 1.01 * TALL; // as large as the arm that stands there otherwise
      const person = place(g, live(new three.Group())), cloth = of('move', 'shell'), skin = of('move', 'metal'), legs = [];
      person.scale.setScalar(TALL);
      place(person, turned([[0.001, 0.62], [0.2, 0.62], [0.26, 0.8], [0.27, 1.1], [0.24, 1.36], [0.1, 1.48], [0.001, 1.5]], cloth));
      place(person, ball(0.19, skin), 0, 1.72, 0);
      for (const side of [-1, 1]) {
        const arm = place(person, cylinder(0.055, 0.05, 0.62, cloth, 16), side * 0.27, 1.12, 0.26); arm.rotation.x = Math.PI / 2 - 0.35;
        place(person, ball(0.065, skin), side * 0.27, 1.01, 0.57);
        const leg = place(person, live(new three.Group()), side * 0.12, 0.68, 0); place(leg, cylinder(0.095, 0.075, 0.6, dark, 20), 0, -0.32, 0); place(leg, box(0.15, 0.09, 0.28, dark, 0.04), 0, -0.62, 0.05); legs.push([leg, side]);
      }
      const bar = place(g, live(new three.Group()));
      place(bar, box(0.86, 0.06, 0.06, dark, 0.03), 0, HOLD, -0.86);
      for (const x of [-0.4, 0.4]) { const post = place(bar, box(0.05, 1, 0.05, metal, 0.02), x, HOLD - 0.46, -0.72); post.rotation.x = -0.28; }
      return (t) => { const z = carrierAt(t); person.position.set(RAIL, 0.02 * Math.abs(Math.sin(z * 4)), z - 0.86 - 0.57 * TALL); bar.position.set(RAIL, 0, z); for (const [leg, side] of legs) leg.rotation.x = 0.4 * side * Math.sin(z * 4) * (Math.abs(carrierAt(t + 0.05) - z) > 0.004 ? 1 : 0.2); };
    },
  });
}
