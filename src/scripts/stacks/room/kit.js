// What the parts of the lab are built with: stations, benches, light, particles, and
// shapes that come and go with the choice. `kit.room` is the arrangement as it stands.
import { shapes } from './stage.js';
import { TOP, PLACES, arrangement, ease, random } from './timing.js';
import { look, isCovered } from './looks.js';

const { box, cylinder, ball, place, live, unmirrored } = shapes;

export function createKit(three, materials) {
  const group = new three.Group();
  const v = (x, y, z) => new three.Vector3(x, y, z);
  const { of, glow, glass, beam } = materials;
  const line = (points) => new three.CatmullRomCurve3(points.map((p) => v(...p)));

  // Shapes that stand in the room only for some choices. They grow in and shrink out. `part` and `names`: the shape they are.
  const forms = [];
  function form(parent, when, { flat = false, part, names = [] } = {}) {
    const object = live(new three.Group());
    forms.push({ object, when, flat, part, names, grown: 1 });
    return place(parent, object);
  }
  // The shapes of a part, one for each kind of option: `builders` makes them, and gives back what draws them at a moment.
  function looks(part, parent, builders, options) {
    const list = Object.entries(builders).map(([name, build]) => {
      const object = form(parent, (r) => look(r, part) === name && !(part === 'measure' && r.inside), { ...options, part, names: [name] });
      return { object, draw: build(object) };
    });
    return (...moment) => { for (const { object, draw } of list) if (object.visible) draw(...moment); };
  }
  /** Whether a shape with this name stands in the room at this moment. */
  function stands(part, name) {
    return forms.some((f) => {
      let drawn = false;
      if (f.part === part && f.names.includes(name) && f.object.visible) f.object.traverseVisible((o) => { drawn ||= o.isMesh; });
      return drawn;
    });
  }
  /** The shapes that have a size and do not belong to the room of this moment, or belong to it and have none. */
  const strays = () => forms.filter(({ when, grown }) => !!when(kit.room) !== grown > 0.01).map(({ part, names }) => [part, ...names].join(' '));
  function settle(seconds) {
    let moving = false;
    for (const f of forms) {
      const to = f.when(kit.room) ? 1 : 0;
      if (to > f.grown) f.grown = Math.min(1, f.grown + seconds * 1.9);
      else if (to < f.grown) f.grown = Math.max(0, f.grown - seconds * 3.6);
      moving ||= f.grown !== to;
      f.object.visible = f.grown > 0.01;
      const s = Math.max(ease(f.grown), 0.001);
      f.object.scale.set(f.flat ? 1 : s, s, f.flat ? 1 : s);
    }
    return moving;
  }

  // Many copies of one shape in one draw, and as many small balls.
  function crowd(count, geometry, material, parent = group) {
    const mesh = new three.InstancedMesh(geometry, material, count), at = new three.Matrix4();
    mesh.frustumCulled = false;
    parent.add(live(mesh));
    return {
      mesh,
      set(k, [x, y, z], [w, h, d]) { mesh.setMatrixAt(k, at.makeScale(w, h, d).setPosition(x, y, z)); },
      show(count) { mesh.count = count; mesh.visible = count > 0; mesh.instanceMatrix.needsUpdate = true; },
    };
  }
  function swarm(count, material, parent) {
    const { set, show } = crowd(count, new three.SphereGeometry(1, 14, 10), material, parent);
    return { set: (k, { x, y, z }, radius) => set(k, [x, y, z], [radius, radius, radius]), show };
  }

  // ---- Stations and benches ----------------------------------------------------------
  const targets = [], stations = {};
  // A place to click on: a box, or a round one of width w.
  function target(part, w, h, d, parent, y = h / 2) {
    const mesh = place(parent, new three.Mesh(d ? new three.BoxGeometry(w, h, d) : new three.CylinderGeometry(w / 2, w / 2, h, 24), new three.MeshBasicMaterial({ visible: false })), 0, y, 0);
    mesh.userData.part = part;
    targets.push(live(mesh));
  }
  /** What stands there only while the part has something to show. */
  function own(parent, part, y = 0) {
    const object = form(parent, (r) => !isCovered(r, part), { part });
    object.position.y = y;
    return object;
  }
  // Else a lid lies on the base, which is w by d and h high: closed, of the same colour, and as low as the deck, so that a
  // sample passes over it at its usual height.
  function cover(base, part, w, h, d) {
    const lid = form(base, (r) => isCovered(r, part), { flat: true, part, names: ['covered'] });
    lid.position.y = h;
    place(lid, box(w + 0.06, 0.13, d + 0.06, of(part, 'plinth'), 0.05), 0, 0.005, 0);
  }
  function station(part) {
    const [x, z] = PLACES[part], base = stations[part] = place(group, live(new three.Group()), x, 0, z);
    place(base, box(3.36, 0.16, 2.06, of(part, 'rubber'), 0.06), 0, 0.08, 0);
    place(base, box(3.62, TOP - 0.1, 2.32, of(part, 'plinth'), 0.14), 0, 0.1 + (TOP - 0.1) / 2, 0);
    const here = own(base, part);
    place(here, ball(0.035, glow(part, part, 1.6)), -1.52, 0.52, 1.165);
    for (const dx of [0.12, 0.2]) place(here, ball(0.022, of(part, 'metal')), -1.52 + dx, 0.52, 1.165);
    cover(base, part, 3.62, TOP, 2.32);
    target(part, 3.62, TOP, 2.32, base);
    target(part, 3.1, 1.9, 2, here); // what stands on it
    return place(base, new three.Group(), 0, TOP, 0);
  }
  function deck(top, part) {
    const here = own(top, part);
    place(here, box(3, 0.07, 1.72, of(part, 'dark'), 0.035), 0, 0.02, 0);
    place(here, box(2.86, 0.05, 1.58, of(part, 'deck'), 0.025), 0, 0.045, 0);
    for (const x of [-1.36, 1.36]) for (const z of [-0.72, 0.72]) place(here, cylinder(0.028, 0.028, 0.02, of(part, 'metal'), 20), x, 0.073, z);
  }
  function bench(part, height) {
    const [x, z] = PLACES[part], base = place(group, new three.Group(), x, 0, z);
    place(base, box(1.2, 0.1, 1, of(part, 'rubber'), 0.04), 0, 0.05, 0);
    place(base, box(1.38, 0.47, 1.18, of(part, 'plinth'), 0.12), 0, 0.31, 0);
    cover(base, part, 1.38, 0.545, 1.18);
    target(part, 1.4, height, 1.2, base);
    return own(base, part, 0.55);
  }

  // ---- Light and particles ----------------------------------------------------------
  // Particles that stream from one point to another and spread on the way.
  function stream(parent, part, role, from, to, { count = 220, wide = 0.34, narrow = 0.03, dots = 0.062 } = {}) {
    const seeds = new Float32Array(count * 4), next = random(5), geometry = new three.BufferGeometry();
    for (let i = 0; i < seeds.length; i++) seeds[i] = next();
    geometry.setAttribute('position', new three.BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute('seed', new three.BufferAttribute(seeds, 4));
    const material = beam(part, role, {
      uniforms: { t: { value: 0 }, from: { value: v(...from) }, to: { value: v(...to) }, wide: { value: wide }, narrow: { value: narrow }, dots: { value: dots }, pixels: { value: 1 } },
      vertexShader: `attribute vec4 seed; uniform vec3 from, to; uniform float t, on, wide, narrow, dots, pixels; varying float strength;
        void main() {
          float f = fract(t * (0.7 + seed.w * 0.8) + seed.x), r = sqrt(seed.y) * (narrow + wide * f), a = seed.z * 6.283 + f * 1.2;
          vec3 way = normalize(to - from), side = normalize(cross(way, abs(way.z) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0))), other = cross(way, side);
          vec4 seen = modelViewMatrix * vec4(mix(from, to, f) + (side * cos(a) + other * sin(a) * 1.3) * r, 1.0);
          strength = on * smoothstep(0.0, 0.12, f) * (1.0 - f * 0.72);
          gl_PointSize = pixels * dots * (0.6 + 0.9 * seed.w) / -seen.z; gl_Position = projectionMatrix * seen;
        }`,
      fragmentShader: 'uniform vec3 color; varying float strength; void main() { gl_FragColor = vec4(color * 1.4, strength * smoothstep(1.0, 0.1, length(gl_PointCoord - 0.5) * 2.0)); }',
    });
    const points = unmirrored(live(new three.Points(geometry, material)));
    points.frustumCulled = false;
    parent.add(points);
    return {
      material,
      draw(t, on) {
        points.visible = on > 0.01;
        Object.assign(material.uniforms.t, { value: t });
        Object.assign(material.uniforms.on, { value: on });
        Object.assign(material.uniforms.pixels, { value: materials.pixels ?? 600 });
      },
    };
  }
  // A beam of light as a cone of height 1, brightest in its middle.
  function ray(parent, part, top, bottom, depthTest = true) {
    const material = beam(part, 'measure', {
      depthTest, side: three.DoubleSide,
      vertexShader: 'varying vec3 vN, vP; varying float y; void main() { y = uv.y; vN = normalize(normalMatrix * normal); vec4 seen = modelViewMatrix * vec4(position, 1.0); vP = -seen.xyz; gl_Position = projectionMatrix * seen; }',
      fragmentShader: 'uniform vec3 color; uniform float on; varying vec3 vN, vP; varying float y; void main() { gl_FragColor = vec4(color, on * pow(abs(dot(normalize(vN), normalize(vP))), 1.6) * mix(1.0, 0.55, y)); }',
    });
    const mesh = unmirrored(live(new three.Mesh(new three.CylinderGeometry(top, bottom, 1, 28, 1, true), material)));
    parent.add(mesh);
    return { mesh, draw(on) { mesh.visible = on > 0.01; material.uniforms.on.value = on; } };
  }
  // Arrows on the floor, in the direction of the loop. With `gap`, a place along the lane from 0 to 1, a line may pass there
  // (`userData.open`): an arrow that would touch it fades as a whole. On such a lane an arrow at the end does so too.
  const lanes = [];
  function lane([x1, z1], [x2, z2], part, { gap = null, pitch = 0.556 } = {}) {
    const length = Math.hypot(x2 - x1, z2 - z1), width = 0.5;
    const material = beam(null, part, {
      uniforms: { t: { value: 0 }, count: { value: length / pitch }, gap: { value: -9 }, whole: { value: Number(gap !== null) } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float t, count, gap, whole, on; uniform vec3 color; varying vec2 vUv;
        void main() { float y = abs(vUv.y - 0.5) * 2.0, p = vUv.x * count + y * 0.42 - t * 0.55, f = fract(p);
          float arrow = smoothstep(0.0, 0.05, f) * smoothstep(0.34, 0.24, f) * smoothstep(1.0, 0.86, y), ends = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
          if (whole > 0.5) { float middle = floor(p) + t * 0.55 - 0.03; ends = smoothstep(0.4, 0.5, abs(middle - gap * count)) * smoothstep(0.25, 0.35, count - middle); }
          gl_FragColor = vec4(color, arrow * ends * on * 0.7); }`,
    });
    const mesh = place(group, unmirrored(live(new three.Mesh(new three.PlaneGeometry(length, width), material))), (x1 + x2) / 2, 0.012, (z1 + z2) / 2);
    mesh.rotation.set(-Math.PI / 2, 0, -Math.atan2(z2 - z1, x2 - x1));
    lanes.push(material);
    // Where they are seen, for the checks.
    const seen = (open) => { mesh.userData.arrows = gap === null ? [[0.12, 0.88]] : open ? [[0, gap - 0.02], [gap + 0.02, 0.98]] : [[0, 0.98]]; };
    mesh.userData.open = (open) => { material.uniforms.gap.value = open ? gap : -9; seen(open); };
    seen(false);
    return mesh;
  }

  const kit = {
    room: arrangement(null, null),
    three, materials, group, forms, v, line, of, glow, glass, beam, form, looks, stands, strays, settle, crowd, swarm, stations, targets, target, own, station, deck, bench, stream, ray, lane, lanes,
  };
  return kit;
}
