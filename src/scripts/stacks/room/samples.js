// The sample forms, each as one small thing: on the filter buttons (signs.js) and, larger, in the room (parts/sample.js).
// They stand on height 0 and are about one unit wide. The sample itself always has the colour of the film.
import { shapes } from './stage.js';
import { random } from './timing.js';

const { box, cylinder, ball, ring, turned, place, live } = shapes;

const BUILD = {
  // A coated plate.
  films(kit, group) {
    place(group, box(1.3, 0.1, 1.06, kit.of(null, 'stand'), 0.04), 0, 0.05, 0);
    place(group, box(1, 0.1, 0.78, kit.of(null, 'film'), 0.03), 0, 0.14, 0);
    return () => {};
  },
  // A flask with a liquid that moves.
  solution({ of, glass }, group) {
    place(group, turned([[0.001, 0.02], [0.56, 0.02], [0.6, 0.1], [0.19, 0.78], [0.17, 1.12], [0.23, 1.16]], glass(null)));
    place(group, ring(0.215, 0.035, of(null, 'stand')), 0, 1.15, 0);
    place(group, ring(0.55, 0.03, of(null, 'stand')), 0, 0.03, 0);
    const liquid = place(group, live(turned([[0.001, 0.05], [0.53, 0.05], [0.55, 0.11], [0.35, 0.44], [0.001, 0.44]], of(null, 'film'))));
    return (t) => { liquid.rotation.set(0.07 * Math.sin(t * 2.3), 0, 0.09 * Math.sin(t * 1.9)); };
  },
  // Two liquids in a beaker, with drops of the one going through the other.
  formulations({ of, glass }, group) {
    place(group, cylinder(0.52, 0.52, 1, glass(null), 40), 0, 0.52, 0);
    for (const y of [0.03, 1.02]) place(group, ring(0.52, 0.032, of(null, 'stand')), 0, y, 0);
    place(group, cylinder(0.47, 0.47, 0.38, of(null, 'film'), 40), 0, 0.23, 0);
    place(group, cylinder(0.47, 0.47, 0.38, of(null, 'cool', { transparent: true, opacity: 0.22, depthWrite: false }), 40), 0, 0.61, 0);
    const drops = [[0.3, 0.27, 0.15], [2.4, 0.28, 0.12], [4.4, 0.25, 0.17]].map(([turn, out, r], k) => ({ mesh: place(group, live(ball(r, of(null, 'film'))), out * Math.cos(turn), 0, out * Math.sin(turn)), k }));
    return (t) => { for (const { mesh, k } of drops) mesh.position.y = 0.64 + 0.13 * Math.sin(t * (0.9 + 0.13 * k) + k * 1.9); };
  },
  // A crucible with grains.
  solids({ three, of }, group) {
    place(group, turned([[0.001, 0], [0.34, 0], [0.62, 0.62], [0.55, 0.62], [0.5, 0.52], [0.001, 0.52]], of(null, 'stand')));
    const next = random(4), grains = 46;
    for (let k = 0; k < grains; k++) {
      const out = 0.46 * Math.sqrt((k + 0.4) / grains), turn = k * 2.4, size = 0.1 + 0.055 * next();
      const grain = place(group, shapes.solid(new three.DodecahedronGeometry(size), of(null, k % 3 === 1 ? 'filmDark' : 'film', { flatShading: true })), out * Math.cos(turn), 0.55 + 0.42 * (1 - (out / 0.5) ** 2), out * Math.sin(turn));
      grain.rotation.set(3 * next(), 3 * next(), 0);
    }
    return () => {};
  },
  // A cell of several layers, with a grid on top and two contacts.
  devices({ of }, group) {
    [[1.24, 0.13, 'stand'], [1.08, 0.12, 'dark'], [0.98, 0.15, 'film'], [0.88, 0.11, 'dark']].reduce((y, [w, h, role]) => { place(group, box(w, h, w * 0.86, of(null, role), 0.02), 0, y + h / 2, 0); return y + h; }, 0);
    for (const z of [-0.22, 0, 0.22]) place(group, box(0.74, 0.04, 0.055, of(null, 'shell'), 0.01), 0, 0.53, z);
    for (const x of [-0.3, 0.3]) {
      place(group, cylinder(0.045, 0.045, 0.5, of(null, 'metal'), 16), x, 0.76, 0);
      place(group, ball(0.11, of(null, x < 0 ? 'stand' : 'film')), x, 1.04, 0);
    }
    return () => {};
  },
  // A cell with its nucleus, in a dish.
  living({ of, glass }, group) {
    place(group, cylinder(0.66, 0.62, 0.2, glass(null), 48), 0, 0.12, 0);
    for (const [r, y] of [[0.62, 0.03], [0.66, 0.22]]) place(group, ring(r, 0.03, of(null, 'stand')), 0, y, 0);
    const cell = place(group, live(ball(0.5, of(null, 'film', { transparent: true, opacity: 0.62, depthWrite: false }))), 0, 0.42, 0);
    place(group, ball(0.2, of(null, 'warm')), 0.06, 0.46, 0.04);
    for (const [x, y, z, r] of [[-0.27, 0.38, 0.12, 0.065], [0.05, 0.28, -0.3, 0.06], [0.28, 0.6, -0.1, 0.05], [-0.12, 0.66, 0.1, 0.05]]) place(group, ball(r, of(null, 'filmDark')), x, y, z);
    return (t) => { cell.scale.set(1.04 + 0.05 * Math.sin(t * 1.7), 0.78 + 0.05 * Math.sin(t * 1.7 + 2), 1.02 + 0.05 * Math.sin(t * 1.3 + 1)); };
  },
  // A small molecule in the pocket of a protein.
  drug({ three, of }, group) {
    // Lobes round three sides, the back ones higher; the fourth side is open.
    for (const [turn, r, y] of [[-2.5, 0.27, 0.27], [-1.7, 0.33, 0.36], [-0.75, 0.36, 0.46], [0.25, 0.33, 0.4], [1.05, 0.27, 0.27]]) place(group, ball(r, of(null, 'stand')), 0.46 * Math.cos(turn), y, 0.46 * Math.sin(turn));
    place(group, ball(0.34, of(null, 'stand')), 0, 0.12, 0).scale.y = 0.35;
    const ligand = place(group, live(new three.Group()), -0.04, 0.5, 0.1);
    const atoms = [[-0.24, 0, 0.16], [0.06, 0.12, 0.04], [0.06, 0.46, 0], [0.36, -0.02, 0.2]].map((at) => new three.Vector3(...at));
    atoms.forEach((at, k) => place(ligand, ball(k === 1 ? 0.19 : 0.165, of(null, 'film')), at.x, at.y, at.z));
    for (const k of [0, 2, 3]) {
      const way = atoms[k].clone().sub(atoms[1]), middle = atoms[1].clone().addScaledVector(way, 0.5);
      place(ligand, cylinder(0.065, 0.065, way.length(), of(null, 'film'), 14), middle.x, middle.y, middle.z).quaternion.setFromUnitVectors(new three.Vector3(0, 1, 0), way.normalize());
    }
    return (t) => { ligand.position.y = 0.5 + 0.025 * Math.sin(t * 1.8); ligand.rotation.y = 0.12 * Math.sin(t * 1.3); };
  },
};
/** A form without a drawing here keeps its flat sign, and nothing stands on the closed stations. */
export const isDrawn = (form) => form in BUILD;

/** @returns the group of a sample form, and `draw(seconds)` for what moves in it */
export function buildForm(kit, form) {
  const group = live(new kit.three.Group());
  return { group, draw: BUILD[form](kit, group) };
}
