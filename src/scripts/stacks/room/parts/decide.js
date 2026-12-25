// Decide: a map of what is known, or a text that is read, and the recipe that goes to Make.
import { shapes } from '../stage.js';
import { isCovered } from '../looks.js';
import { choices } from './choices.js';
import { answerOf, clamp, share, mix, ease, smooth, size, random, riseAt, CHOICE, wordAt, collectedAt } from '../timing.js';

const { box, ring, turned, place, live } = shapes;

export function buildDecide(kit) {
  const { three, materials, group, v, of, glow, form, station } = kit;

  const SIDE = 7, GAP = 0.27, CELLS = SIDE * SIDE;
  const cell = (k) => [Math.floor(k / SIDE) - 3, k % SIDE - 3];
  const decideTop = station('decide');

  // Columns in one draw. Each has a height, a colour and a light of its own.
  function columns(parent, options) {
    const geometry = box(0.215, 1, 0.215, null, 0.045).geometry.translate(0, 0.5, 0);
    geometry.setAttribute('light', new three.InstancedBufferAttribute(new Float32Array(CELLS), 1));
    const material = of('decide', null, { roughness: 0.28, clearcoat: 0.7, clearcoatRoughness: 0.2, ...options });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float light; varying float vLight;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLight = light;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLight;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vLight;');
      if (!options) return;
      // A faint column is mostly its edges: near an edge, two of the three distances to a face are small.
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFaces;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFaces = vec3(0.1075 - abs(position.x), (0.5 - abs(position.y - 0.5)) * instanceMatrix[1][1], 0.1075 - abs(position.z));');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFaces;').replace('#include <opaque_fragment>',
        'float edge = max(min(vFaces.x, vFaces.y), max(min(vFaces.y, vFaces.z), min(vFaces.x, vFaces.z)));\ndiffuseColor.a = mix(0.75, diffuseColor.a, smoothstep(0.012, 0.03, edge));\n#include <opaque_fragment>');
    };
    const many = new three.InstancedMesh(geometry, material, CELLS), at = new three.Matrix4();
    many.castShadow = many.receiveShadow = !options?.transparent;
    many.frustumCulled = false;
    parent.add(live(many));
    return {
      set(k, height, colour, light = 0) {
        const [x, z] = cell(k);
        many.setMatrixAt(k, at.makeScale(height > 0.005 ? 1 : 0, Math.max(height, 0.005), height > 0.005 ? 1 : 0).setPosition(x * GAP, 0.055, z * GAP));
        many.setColorAt(k, colour);
        geometry.attributes.light.setX(k, light);
      },
      done() { many.instanceMatrix.needsUpdate = many.instanceColor.needsUpdate = geometry.attributes.light.needsUpdate = true; },
    };
  }
  const isMap = (r) => ['bayesian', 'active-learning'].includes(r.decide);
  const map = form(decideTop, isMap, { part: 'decide', names: ['bayesian', 'active-learning'] });
  place(map, box(2.3, 0.07, 1.98, of('decide', 'dark'), 0.035), 0, 0.02, 0);
  const known = columns(map), unknown = columns(map, { transparent: true, opacity: 0.1, depthWrite: false, clearcoat: 0 });
  const marker = place(map, live(new three.Group()));
  const pin = place(marker, live(turned([[0, 0], [0.1, 0.17], [0.115, 0.24], [0.09, 0.3], [0, 0.32]], glow('decide', 'decide', 1.3))));
  const halo = place(marker, live(ring(0.2, 0.012, glow('decide', 'decide', 2.2))), 0, -0.06, 0);
  halo.castShadow = false;

  // What the model expects of each place on the map, for one round.
  function expected(seed) {
    const r = random(seed * 977 + 13), a = r() * 6, b = r() * 6, fx = 0.7 + r() * 0.5, fz = 0.7 + r() * 0.5, cx = r() * 4 - 2, cz = r() * 4 - 2;
    return Array.from({ length: CELLS }, (_, k) => {
      const [x, z] = cell(k);
      return 0.14 + 0.3 * (0.5 + 0.5 * Math.sin(x * fx + a) * Math.cos(z * fz + b)) + 0.66 * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / 4.2);
    });
  }
  const highest = (heights) => heights.indexOf(Math.max(...heights));
  const colour = new three.Color();
  // The two maps are one shape. From one to the other, the landscape sinks and rises again as the other one.
  let landscape = 'bayesian', raised = 1, answer = 0; // the answer to what comes from computation
  function change(seconds) {
    const next = kit.room.decide;
    if (!isMap(kit.room) || landscape === next) {
      if (raised === 1) return false;
      raised = Math.min(1, raised + seconds * 1.9);
    } else {
      // Behind the sheet of text nobody sees it change.
      raised = map.visible && seconds < Infinity ? Math.max(0, raised - seconds * 3.6) : 0;
      if (!raised) { landscape = next; if (!map.visible || seconds === Infinity) raised = 1; }
    }
    return true;
  }
  function mark(from, to, heightFrom, heightTo, moved, arrived, t) {
    const [ax, az] = cell(from), [bx, bz] = cell(to);
    marker.position.set(mix(ax, bx, moved) * GAP, mix(heightFrom, heightTo, moved) * raised + 0.2 + 0.32 * Math.sin(Math.PI * moved) + 0.03 * Math.sin(t * 2.2), mix(az, bz, moved) * GAP);
    size(marker, raised);
    halo.scale.setScalar(1 + 0.5 * arrived * (1 - share(t, 2.4, 3.2)));
  }

  // Bayesian: the landscape changes with every result, and the marker goes to its highest place.
  function drawBayesian(round, t) {
    const before = expected(round - 1), after = expected(round), from = highest(before), to = highest(after), arrived = smooth(t, 2, 2.4);
    for (let k = 0; k < CELLS; k++) {
      const wave = (Math.floor(k / SIDE) + k % SIDE) / (2 * SIDE), h = mix(before[k], after[k], smooth(t, riseAt(wave), riseAt(wave) + 0.7));
      known.set(k, h * (1 + 0.1 * answer) * ease(raised), materials.colour(colour, 'decide', 'shell', 'decide', Math.min(1, 0.12 + 0.3 * answer + 0.86 * clamp((h - 0.18) / 0.85) ** 1.4)), (0.35 * answer + (k === to ? 0.6 * arrived : 0)) * materials.glowOf('decide'));
      unknown.set(k, 0, colour);
    }
    mark(from, to, before[from], after[to], smooth(t, ...CHOICE.bayesian), arrived, t);
  }

  // Active learning: the marker goes where least is known, and that part of the map fills in.
  const truth = expected(4), VISITS = 5, GUESS = 0.42, reach = (d2) => clamp(3.2 - d2 / 1.6);
  const visits = [cell(8)];
  while (visits.length <= VISITS) {
    const far = (k) => Math.min(...visits.map(([x, z]) => (x - cell(k)[0]) ** 2 + (z - cell(k)[1]) ** 2));
    visits.push(cell(Array.from({ length: CELLS }, (_, k) => k).reduce((best, k) => far(k) > far(best) ? k : best)));
  }
  const knowledge = (k, count) => Math.max(0, ...visits.slice(0, count).map(([x, z]) => reach((x - cell(k)[0]) ** 2 + (z - cell(k)[1]) ** 2)));
  const index = ([x, z]) => (x + 3) * SIDE + z + 3;
  function drawActiveLearning(round, t) {
    const n = (round - 1) % VISITS, from = index(visits[n]), to = index(visits[n + 1]), learned = smooth(t, 2, 3.1), arrived = smooth(t, 2, 2.4);
    const forgotten = n ? 0 : 1 - smooth(t, 0, 0.8); // a new map after the last visit
    for (let k = 0; k < CELLS; k++) {
      const old = Math.max(knowledge(k, n + 1), forgotten * knowledge(k, VISITS + 1)), sure = mix(old, Math.max(old, knowledge(k, n + 2)), learned), fresh = sure - old;
      known.set(k, truth[k] * sure * ease(raised), materials.colour(colour, 'decide', 'shell', 'decide', Math.min(1, 0.12 + 0.3 * answer + 0.8 * clamp(fresh * 1.6))), (0.5 * fresh + 0.35 * answer + (k === to ? 0.4 * arrived : 0)) * materials.glowOf('decide'));
      unknown.set(k, sure > 0.5 ? 0 : GUESS * ease(raised), materials.colour(colour, 'decide', 'line', 'shell', 0.5), 0.1 * materials.glowOf('decide'));
    }
    mark(from, to, truth[from], mix(GUESS, truth[to], learned), smooth(t, ...CHOICE['active-learning']), arrived, t);
  }

  // Language models: lines of text appear on a sheet, and what matters in them becomes the recipe.
  const page = form(decideTop, (r) => r.decide === 'language-models', { part: 'decide', names: ['language-models'] });
  place(page, box(2.3, 0.07, 1.5, of('decide', 'dark'), 0.035), 0, 0.02, 0);
  const sheet = place(page, new three.Group(), -0.35, 0.1, -0.42);
  sheet.rotation.x = -0.32;
  place(sheet, box(1.95, 1.5, 0.07, of('decide', 'shell'), 0.05), 0, 0.72, 0);
  // [line, start, length, how the word matters]
  const TEXT = [[0, 0, 0.5], [0, 0.56, 0.28], [0, 0.9, 0.62], [1, 0, 0.34], [1, 0.4, 0.44, 0], [1, 0.9, 0.36], [2, 0, 0.7], [2, 0.76, 0.3], [2, 1.12, 0.4], [3, 0, 0.26], [3, 0.32, 0.36], [3, 0.74, 0.56, 1], [4, 0, 0.5], [4, 0.56, 0.5], [5, 0, 0.36, 2], [5, 0.42, 0.62]];
  const inkMaterial = of('decide', 'line'), keyMaterial = glow('decide', 'decide', 0.9);
  const wordsOnSheet = TEXT.map(([row, start, length, matters], k) => ({
    mesh: place(sheet, live(box(length, 0.085, 0.03, matters === undefined ? inkMaterial : keyMaterial, 0.014)), 0, 1.26 - row * 0.205, 0.045), left: -0.78 + start, length, from: wordAt(k),
  }));
  function drawText(t) {
    for (const { mesh, left, length, from } of wordsOnSheet) {
      const p = share(t, from, from + 0.09);
      mesh.visible = p > 0;
      mesh.scale.x = Math.max(p, 0.01);
      mesh.position.x = left + length * p / 2;
    }
  }

  const drawOthers = kit.looks('decide', decideTop, choices(kit));

  // The recipe: a card with three lines, which travels to Make.
  const card = place(group, live(new three.Group()));
  place(card, box(0.62, 0.05, 0.46, glow(null, 'decide', 0.55), 0.022));
  const rows = [0.42, 0.3, 0.36].map((w, k) => ({ mesh: place(card, live(box(w, 0.03, 0.06, of(null, 'shell'), 0.012)), (w - 0.46) / 2, 0.03, -0.13 + k * 0.13), k }));
  const CARD_FROM = v(-3.05, 1.3, -2.75), CARD_TO = v(0.7, 1.1, -3.2);
  const wordPlace = v(0, 0, 0);
  const sends = () => !isCovered(kit.room, 'decide') && !isCovered(kit.room, 'make');
  function drawCard(t) {
    const written = kit.room.decide === 'language-models', p = share(t, 2.7, 3.9), s = written ? smooth(t, 1.3, 1.7) * (1 - share(p, 0.9, 1)) : Math.min(1, Math.min(p, 1 - p) * 9);
    size(card, sends() ? s : 0);
    if (!card.visible) return;
    card.position.lerpVectors(CARD_FROM, CARD_TO, ease(p));
    card.position.y += Math.sin(Math.PI * p) * 0.5;
    card.rotation.set(0.45 * (1 - p) + 0.2 * Math.sin(p * 6), p * 0.6, 0);
    for (const { mesh, k } of rows) mesh.visible = !written || t > collectedAt(k) + 0.4;
  }
  // The words that matter, on their way from the sheet to the card.
  const loose = wordsOnSheet.filter((_, k) => TEXT[k][3] !== undefined).map((word, k) => ({ word, k, mesh: place(group, live(box(word.length, 0.085, 0.04, keyMaterial, 0.014))) }));
  function drawLoose(t) {
    for (const { word, k, mesh } of loose) {
      const p = share(t, collectedAt(k), collectedAt(k) + 0.4);
      mesh.visible = sends() && kit.room.decide === 'language-models' && p > 0 && p < 1;
      if (!mesh.visible) continue;
      sheet.localToWorld(wordPlace.set(word.left + word.length / 2, word.mesh.position.y, 0.06));
      mesh.position.lerpVectors(wordPlace, card.position, ease(p));
      mesh.position.y += 0.35 * Math.sin(Math.PI * p);
      mesh.scale.setScalar(mix(1, 0.8, p));
    }
  }

  return {
    draw(round, t) {
      answer = kit.room.fed ? answerOf('decide', t) : 0;
      if (isMap(kit.room)) {
        (landscape === 'active-learning' ? drawActiveLearning : drawBayesian)(round, t);
        known.done();
        unknown.done();
      } else if (page.visible) drawText(t);
      drawOthers(round, t);
      pin.rotation.y = t;
    },
    change,
    // The card and the words fly between the stations: they need every station at its place.
    drawRecipe(t) { drawCard(t); drawLoose(t); },
  };
}
