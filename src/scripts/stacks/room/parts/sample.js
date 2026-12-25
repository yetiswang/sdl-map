// The sample: a plate with a film, on its way through the lab.
import { shapes } from '../stage.js';
import { isDrawn, buildForm } from '../samples.js';
import { look, isFilm, isCovered, POURED } from '../looks.js';
import { SEATS, BESIDE } from './instruments.js';
import { FRONT, parcelAt } from './ways.js';
import { TOP, PLACES, RAIL, SCAN, STEP, LAYERS, TURN, GAS, clamp, share, mix, smooth, size, SPOTS, STRIPS, INTO_LINE, ONTO, OFF } from '../timing.js';

const { box, cylinder, place, live } = shapes;

export function buildSample(kit, { turnOf, slitAt }, forms) {
  const { three, group, of, glow, stations } = kit;

  // A plate with a film. How the film appears follows from how it is made.
  const sample = place(group, live(new three.Group()));
  place(sample, box(1.2, 0.07, 0.95, of(null, 'plate'), 0.03), 0, 0.035, 0);
  const thickness = new three.DataTexture(new Uint8Array([0, 40, 0, 255, 0, 130, 0, 255, 0, 150, 0, 255, 0, 235, 0, 255]), 2, 2);
  thickness.magFilter = three.LinearFilter;
  thickness.needsUpdate = true;
  const shine = { roughness: 0.3, metalness: 0.3, clearcoat: 0.25, clearcoatRoughness: 0.2, iridescence: 0.4, iridescenceIOR: 1.6, iridescenceThicknessMinimum: 220, iridescenceThicknessMaximum: 560, iridescenceThicknessMap: thickness };
  const filmMaterial = of(null, 'film', shine), spread = { value: 2 }, cover = { value: 1 };
  const spreading = of(null, 'film', shine);
  spreading.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { spread, cover });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFilm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFilm = position.xz;');
    // From solution it spreads from the middle; in vacuum islands grow until they meet.
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFilm; uniform float spread, cover;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (length(vFilm) + 0.025 * sin(atan(vFilm.y, vFilm.x) * 7.0 + 1.0) * smoothstep(0.1, 0.4, length(vFilm)) > spread) discard;
      vec2 w = vFilm * 17.0 + 0.9 * sin(vFilm.yx * 13.0 + 2.0);
      if (0.5 + 0.25 * (sin(w.x + 0.6 * w.y) + sin(w.y - 0.5 * w.x)) > cover) discard;`);
  };
  const film = place(sample, live(box(1.14, 0.03, 0.89, spreading, 0.014)), 0, 0.08, 0);
  const strips = STRIPS.map((x) => place(sample, live(box(0.25, 0.03, 0.89, filmMaterial, 0.014)), x, 0.08, 0));
  const LAYER = 0.055;
  const layers = Array.from({ length: LAYERS }, (_, k) => place(sample, live(box(1.14 - k * 0.012, LAYER, 0.89 - k * 0.012, k % 2 ? of(null, 'plate') : filmMaterial, 0.014)), 0, 0, 0));
  const markMaterial = glow(null, 'measure', 1.5);
  const marks = SPOTS.map(([x, z]) => place(sample, live(cylinder(0.045, 0.045, 0.012, markMaterial, 24)), x, 0.104, z));

  // The other sample forms: the product appears at the front of Make, goes over, and moves into the instrument. Liquid in a
  // tube or a pipette goes over by itself, so there the sample stands on both sides. `sample` goes along, for what starts there.
  const others = forms.filter((id) => id !== 'films' && isDrawn(id)).map((id) => ({ id, ...buildForm(kit, id) }));
  for (const { group: other } of others) place(group, other);
  const [dx, dz] = FRONT, HELD = 0.55, READY = [6.3, 6.8];
  function drawOther(t, fade, way) {
    const { room } = kit, seat = SEATS[look(room, 'measure')] ?? BESIDE, poured = POURED.includes(room.move), there = room.kept ? 0 : smooth(t, 10.02, 10.38);
    let x = PLACES.make[0] + dx, y = TOP + 0.07, z = PLACES.make[1] + dz, turn = 0.5;
    if (poured && t > 9.3) z = PLACES.measure[1] + dz;
    else if (!room.kept && !poured && t >= 7.5) {
      if (room.move === 'arm') { if (t >= 7.8 && t < 10.02) { ({ x, z } = way.tip); y = way.tip.y - 0.66; } else if (t >= 10.02) z = PLACES.measure[1] + dz; }
      else if (room.move === 'between-sites') [x, y, z] = parcelAt(t);
      else {
        const out = smooth(t, ...ONTO), off = smooth(t, 9.72, 10.05), riding = t > 8.3 && t < 9.72;
        x = mix(mix(x, RAIL, out), PLACES.measure[0] + dx, off) + (room.move === 'mobile' && riding ? way.bow(t) : 0);
        z = riding ? way.carrierAt(t) : t <= 8.3 ? mix(z, PLACES.make[1], out) : mix(PLACES.measure[1], PLACES.measure[1] + dz, off);
        y += 0.03 * out * (1 - off) + 0.12 * (Math.sin(Math.PI * out) + Math.sin(Math.PI * off));
        if (room.move === 'mobile' && riding) turn += way.carrier.rotation.y;
      }
    }
    x = mix(x, PLACES.measure[0] + seat[0], there); y = mix(y, TOP + seat[1], there); z = mix(z, PLACES.measure[1] + seat[2], there);
    // From tube or pipette it comes in on the other side.
    const grown = smooth(t, ...READY) * (1 - smooth(t, 16.3, 16.9)) * fade * (poured && !room.kept ? 1 - smooth(t, 8.4, 9) + smooth(t, 9.6, 10) : 1);
    sample.position.set(x, y, z);
    for (const { id, group: other, draw } of others) {
      const here = room.form === id;
      size(other, here ? grown * mix(HELD, seat[3], there) : 0);
      if (!here) continue;
      other.position.set(x, y, z);
      other.rotation.y = turn;
      draw(t);
    }
  }

  function draw(t, fade, way) {
    const { tip, bow, carrierAt, carrier } = way;
    if (!isFilm(kit.room)) { sample.visible = false; drawOther(t, fade, way); return; }
    for (const { group: other } of others) other.visible = false;
    let [x, z] = PLACES.make, y = TOP + 0.075;
    const { position } = stations.measure;
    if (kit.room.measure === 'inline') {
      const p = smooth(t, ...INTO_LINE);
      [x, z] = [mix(x, position.x, p), mix(z, position.z, p)];
    } else if (kit.room.move === 'arm') {
      if (t >= 7.8 && t < 10) { x = tip.x; z = tip.z; y = tip.y - 0.135; } else if (t >= 10) [x, z] = PLACES.measure;
    } else if (!kit.room.kept && t >= 7.6) {
      if (t < 8.35) x = mix(x, RAIL, smooth(t, ...ONTO));
      else if (t < 9.72) { x = RAIL + (kit.room.move === 'mobile' ? bow(t) : 0); z = carrierAt(t); } else { z = PLACES.measure[1]; x = mix(RAIL, PLACES.measure[0], smooth(t, ...OFF)); }
      y += 0.05 * clamp((x - 3.4) / 0.8);
    }
    if (kit.room.make === 'vacuum') y += 0.045 * (kit.room.kept ? 1 : 1 - smooth(t, 8, 8.3)); // the chamber has a floor of its own
    sample.position.set(x, y, z);
    sample.rotation.y = kit.room.move === 'mobile' && t > 8.35 && t < 9.72 ? carrier.rotation.y : turnOf(t);
    size(sample, smooth(t, 3.8, 4.3) * (1 - smooth(t, 16.3, 16.9)) * fade);

    const layered = kit.room.make === 'gas';
    film.visible = !kit.room.mask && !layered && (t > 4.55 || kit.room.make === 'covered');
    spread.value = kit.room.make === 'solution' ? 0.05 + 0.17 * share(t, 4.6, 5.2) + 0.64 * smooth(t, 5.1, 7) : 2;
    cover.value = kit.room.make === 'vacuum' ? 1.02 * smooth(t, 4.2, 7.3) : 2;
    strips.forEach((strip, k) => {
      const p = smooth(t - 4.2 - k, 0.25, 0.95);
      strip.visible = kit.room.mask && p > 0.01;
      strip.scale.y = Math.max(p, 0.001);
      strip.position.y = 0.068 + 0.012 * p;
    });
    layers.forEach((layer, k) => {
      const p = smooth(t, GAS + k * TURN + 0.12, GAS + (k + 1) * TURN);
      layer.visible = layered && p > 0.01;
      layer.scale.y = Math.max(p, 0.001);
      layer.position.y = 0.07 + LAYER * (k + p / 2);
    });
    marks.forEach((m, k) => size(m, kit.room.inside || isCovered(kit.room, 'measure') ? 0 : smooth(t, SCAN + k * STEP + 0.08, SCAN + k * STEP + 0.25)));
  }

  const seen = () => sample.visible ? 'films' : others.find((o) => o.group.visible)?.id ?? null;
  return { sample, markMaterial, draw, seen };
}
