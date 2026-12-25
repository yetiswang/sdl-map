// The studio of the 3D room: canvas, light, floor, effects, basic shapes, and
// materials that take every colour from public/tokens.css in both themes.
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { N8AOPass } from 'n8ao';
import * as three from 'three';
import { atOnce } from './turns.js';

export { three };

// ---- Colours ----------------------------------------------------------------
// What each surface is made of, as a token, or as [token, second token, share of the second].
const STEPS = { decide: '--step-decide', make: '--step-make', measure: '--step-measure', analyse: '--step-measure' };
const THEMES = {
  dark: {
    ...STEPS, back: '--bg-3', floor: ['--rule', '--step-measure', 0.015], plinth: ['--ink-4', '--step-measure', 0.02], shell: '--ink', dark: '--rule', metal: '--ink-2', deck: '--rule-2', screen: '--surface-deep',
    rubber: '--bg', plate: '--ink-2', line: '--ink-3', glass: ['--step-measure', '--ink', 0.6], film: ['--step-make', '--surface-deep', 0.3], filmDark: ['--step-make', '--surface-deep', 0.78], warm: '--ink', cool: ['--ink', '--step-measure', 0.3], shade: '--surface-deep', calc: '--ink', stand: '--ink-2',
  },
  light: {
    ...STEPS, back: '--rule', floor: '--rule', plinth: '--bg-3', shell: '--bg', dark: '--ink-2', metal: '--rule', deck: '--land-edge', screen: '--ink',
    rubber: '--ink-2', plate: '--bg', line: '--ink-3', glass: ['--step-measure', '--ink-4', 0.5], film: '--step-make', filmDark: ['--step-make', '--ink', 0.55], warm: '--bg', cool: ['--bg', '--step-measure', 0.2], shade: '--ink-2', calc: '--ink', stand: '--ink-3',
  },
};
// `mark`: how far a part under the pointer goes to the colour of its step, the colour of a part that has none, and how much ink goes into it.
const LIGHT = {
  dark: { exposure: 1.12, small: 1, key: 2.7, rim: 0.9, around: 0.78, bloom: 0.26, glow: 1.5, mirror: 0.34, shadow: 0.45, lane: 0.62, boxes: [7, 4.5, 5, 3, 0.06], room: 0.01, mark: { share: 0.3, plain: 'metal', ink: 0 } },
  light: { exposure: 0.98, small: 0.62, key: 3.9, rim: 0.35, around: 0.46, bloom: 0, glow: 0.45, mirror: 0.2, shadow: 0.16, lane: 0.9, boxes: [5, 3, 3, 4, 0.75], room: 0.5, mark: { share: 1, plain: 'dark', ink: 0.35 } },
};
const themeName = () => document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';

function readPalette(theme) {
  const css = getComputedStyle(document.documentElement);
  const pen = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  const read = (token) => {
    pen.fillStyle = css.getPropertyValue(token);
    pen.fillRect(0, 0, 1, 1);
    const [r, g, b] = pen.getImageData(0, 0, 1, 1).data;
    return new three.Color().setRGB(r / 255, g / 255, b / 255, three.SRGBColorSpace);
  };
  return Object.fromEntries(Object.entries(THEMES[theme]).map(([role, from]) =>
    [role, Array.isArray(from) ? read(from[0]).lerp(read(from[1]), from[2]) : read(from)]));
}

// ---- Materials ----------------------------------------------------------------
const SURFACES = {
  floor: { roughness: 0.62, metalness: 0.1 }, plinth: { roughness: 0.4 }, shell: { roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.18 },
  dark: { roughness: 0.34, metalness: 0.55, clearcoat: 0.3 }, metal: { roughness: 0.22, metalness: 1 }, deck: { roughness: 0.3, metalness: 0.45 },
  screen: { roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.06 }, rubber: { roughness: 0.85 }, plate: { roughness: 0.25, clearcoat: 0.4 },
};

// Each material belongs to a part of the lab (or to none), so that a part can step back on its own.
function createMaterials() {
  const all = [], shared = new Map(), away = {}, wanted = {}, lit = {};
  let palette = readPalette(themeName()), light = LIGHT[themeName()], over = null;
  const add = (material, part, role, more) => { all.push({ material, part, role, ...more }); Object.assign(material.userData, { part, role }); return material; };

  const materials = {
    // A surface. Without options it is shared by everything of this part and role. Without a role it keeps its own colour.
    of(part, role, options) {
      const key = `${part} ${role}`;
      if (!options && shared.has(key)) return shared.get(key);
      const material = add(new three.MeshPhysicalMaterial({ roughness: 0.4, ...SURFACES[role], ...options }), part, role);
      if (!options) shared.set(key, material);
      return material;
    },
    // A surface that gives light. Its strength may change at any time: material.userData.glow.
    glow(part, role, strength = 1) {
      const material = add(new three.MeshStandardMaterial({ roughness: 0.4 }), part, role);
      material.userData.glow = strength;
      return material;
    },
    // Clear in the middle and bright at the rim, as real glass reads.
    glass(part) {
      const material = new three.MeshPhysicalMaterial({ transparent: true, opacity: 0.07, roughness: 0.04, clearcoat: 1, depthWrite: false, side: three.DoubleSide });
      material.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',
          'float rim = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.6);\ndiffuseColor.a = mix(diffuseColor.a, 0.62, rim);\n#include <opaque_fragment>');
      };
      return add(material, part, 'glass');
    },
    // Pure light, such as a beam or a cloud of particles: the shader gets the uniforms `color` and `on`.
    beam(part, role, { uniforms, ...shader }) {
      return add(new three.ShaderMaterial({ transparent: true, depthWrite: false, ...shader, uniforms: { color: { value: new three.Color() }, on: { value: 1 }, ...uniforms } }), part, role, { beam: true });
    },
    // The colour of a role as it stands now, for what is coloured piece by piece.
    colour: (target, part, role, second, share) => {
      target.copy(palette[role]);
      if (second) target.lerp(palette[second], share);
      return target.lerp(palette.floor, 0.72 * (away[part] ?? 0));
    },
    glowOf: (part) => light.glow * (1 - 0.8 * (away[part] ?? 0)),
    // These parts stay in front and the others step back, as far as `far` says and in the light theme `pale`; null brings all of them forward.
    focus(parts, everyone, far = 0.75, pale = far) { for (const p of everyone) wanted[p] = parts && !parts.includes(p) ? [far, pale] : [0, 0]; },
    hover(part) { over = part; },
    // Moves every part towards its place in front or at the back. Says whether something still moves.
    step(seconds) {
      let moving = false;
      const near = (now, to, speed) => {
        if (Math.abs(to - now) < 0.004) return to;
        moving = true;
        return now + (to - now) * Math.min(1, seconds * speed);
      };
      for (const p of Object.keys(wanted)) {
        away[p] = near(away[p] ?? 0, wanted[p][light === LIGHT.light ? 1 : 0], 5);
        lit[p] = near(lit[p] ?? 0, p === over ? 1 : 0, 10);
      }
      return moving;
    },
    paint() {
      const colour = new three.Color(), marked = new three.Color();
      for (const { material, part, role, beam } of all) {
        const back = away[part] ?? 0;
        if (beam) {
          material.uniforms.color.value.copy(palette[role]);
          continue;
        }
        if (role) {
          colour.copy(palette[role]);
          if (role === 'plinth' && lit[part]) colour.lerp(marked.copy(palette[part] ?? palette[light.mark.plain]).lerp(palette.calc, light.mark.ink), light.mark.share * lit[part]);
          material.color.copy(colour.lerp(palette.floor, back * 0.72));
        }
        material.envMapIntensity = (role === 'glass' ? 1.6 : 1) * (1 - 0.7 * back);
        if (material.userData.glow !== undefined) {
          material.emissive.copy(material.color);
          material.emissiveIntensity = material.userData.glow * light.glow * (1 - 0.8 * back);
        }
      }
    },
    theme() {
      palette = readPalette(themeName());
      light = LIGHT[themeName()];
      for (const { material, beam } of all) if (beam) {
        // Light adds to a dark room; on paper it has to be drawn.
        material.blending = themeName() === 'dark' ? three.AdditiveBlending : three.NormalBlending;
        material.needsUpdate = true;
      }
      return { palette, light };
    },
    dispose() { for (const { material } of all) material.dispose(); },
  };
  return materials;
}

// ---- Basic shapes ----------------------------------------------------------------
const UP = new three.Vector3(0, 1, 0);

/** Boxes, turned parts and the like. All cast and receive shadows. */
export const shapes = {
  solid(geometry, material) {
    const mesh = new three.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  },
  box: (w, h, d, material, radius = 0.05) => shapes.solid(new RoundedBoxGeometry(w, h, d, 4, Math.min(radius, w / 2.01, h / 2.01, d / 2.01)), material),
  cylinder: (top, bottom, h, material, sides = 48) => shapes.solid(new three.CylinderGeometry(top, bottom, h, sides), material),
  ball: (radius, material) => shapes.solid(new three.SphereGeometry(radius, 24, 16), material),
  ring(radius, thickness, material) {
    const mesh = shapes.solid(new three.TorusGeometry(radius, thickness, 12, 64), material);
    mesh.rotation.x = Math.PI / 2;
    return mesh;
  },
  // A part turned on a lathe: pairs of radius and height, from the bottom up.
  turned: (profile, material) => shapes.solid(new three.LatheGeometry(profile.map(([r, y]) => new three.Vector2(r, y)), 48), material),
  tube: (curve, radius, material, pieces = 100) => shapes.solid(new three.TubeGeometry(curve, pieces, radius, 10, false), material),
  place(parent, child, x = 0, y = 0, z = 0) {
    child.position.set(x, y, z);
    parent.add(child);
    return child;
  },
  // Lays a shape of height 1 between two points.
  span(mesh, a, b) {
    const way = b.clone().sub(a), length = way.length() || 1;
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(UP, way.divideScalar(length));
    mesh.scale.y = length;
    return mesh;
  },
  // Light that does not appear in the reflection of the floor.
  unmirrored(object) {
    object.traverse((o) => o.layers.set(1));
    return object;
  },
  // What moves, grows or disappears by itself. The rest is merged by fuse.
  live(object) {
    object.userData.live = true;
    return object;
  },
};

/** Makes one mesh per material of everything that never moves on its own. */
export const fuse = (root) => atOnce(fusing(root));
/** The same as work in parts (turns.js). */
export function* fusing(root) {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert(), bags = new Map(), next = [];
  (function collect(object) {
    if (object !== root && object.userData.live) { next.push(object); return; }
    if (object !== root && object.isMesh && !object.isInstancedMesh && object.material.isMeshStandardMaterial) {
      const key = `${object.material.uuid} ${object.castShadow}`;
      bags.set(key, [...(bags.get(key) ?? []), object]);
    }
    object.children.forEach(collect);
  })(root);
  for (const meshes of bags.values()) {
    if (meshes.length < 2) continue;
    const pieces = meshes.map((mesh) => {
      const piece = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      for (const name of Object.keys(piece.attributes)) if (!['position', 'normal', 'uv'].includes(name)) piece.deleteAttribute(name);
      return piece.applyMatrix4(inverse.clone().multiply(mesh.matrixWorld));
    });
    const whole = shapes.solid(mergeGeometries(pieces), meshes[0].material);
    whole.castShadow = meshes[0].castShadow;
    root.add(whole);
    for (const mesh of meshes) { mesh.removeFromParent(); mesh.geometry.dispose(); }
  }
  yield;
  for (const object of next) yield* fusing(object);
}

// ---- The floor ----------------------------------------------------------------
// A blurred mirror image over the slab, strongest at its middle.
const SOFT_MIRROR = {
  name: 'SoftMirror',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, strength: { value: 0.3 } },
  vertexShader: `uniform mat4 textureMatrix; varying vec4 vMirror; varying vec2 vUv;
    void main() { vMirror = textureMatrix * vec4(position, 1.0); vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float strength; varying vec4 vMirror; varying vec2 vUv;
    void main() {
      vec2 at = vMirror.xy / vMirror.w; vec3 sum = vec3(0.0); float weights = 0.0;
      float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      for (int i = 0; i < 16; i++) {
        float f = float(i), r = sqrt(f + noise) * 0.0039, a = f * 2.39996 + noise * 6.283, w = 1.0 / (1.0 + f * 0.07);
        sum += min(texture2D(tDiffuse, at + r * vec2(cos(a), sin(a) * 1.5)).rgb, vec3(0.55)) * w; weights += w;
      }
      vec2 edge = smoothstep(vec2(0.0), vec2(0.03), vUv) * smoothstep(vec2(0.0), vec2(0.03), 1.0 - vUv);
      gl_FragColor = vec4(sum / weights, strength * edge.x * edge.y);
    }`,
};

function createFloor(scene, materials) {
  const slab = shapes.place(scene, shapes.box(15.2, 0.34, 12, materials.of(null, 'floor'), 0.16), 0, -0.17, 0);
  slab.castShadow = false;
  const ground = shapes.place(scene, new three.Mesh(new three.PlaneGeometry(90, 90), new three.ShadowMaterial()), 0, -0.36, 0);
  const mirror = shapes.place(scene, new Reflector(new three.PlaneGeometry(14.7, 11.5), { textureWidth: 256, textureHeight: 256, clipBias: 0.002, multisample: 0, shader: SOFT_MIRROR }), 0, 0.004, 0);
  ground.rotation.x = mirror.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  Object.assign(mirror.material, { transparent: true, depthWrite: false });
  mirror.renderOrder = -1;
  return { ground, mirror };
}

// An effect holds buffers, textures and shaders in its fields, and not every one gives them all back itself.
function free(pass) {
  pass.dispose?.();
  for (const value of Object.values(pass).flat()) if (value !== pass && !value?.isObject3D && !value?.isWebGLRenderer) value?.dispose?.();
}

// ---- The stage ----------------------------------------------------------------
// Pixels of the picture for each pixel of the page, in steps down. A phone has a small stage, so it can start higher.
const SHARPNESS = [2, 1.5, 1.25, 1];

/** @returns the stage, or null when the browser has no WebGL */
export function createStage(canvas) {
  const context = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!context) return null;
  const small = Math.min(screen.width, innerWidth) < 640;
  const renderer = new three.WebGLRenderer({ canvas, context });
  renderer.debug.onShaderError = (gl, program) => { throw new Error(`A shader does not work: ${gl.getProgramInfoLog(program)}`); };
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = three.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = three.ACESFilmicToneMapping;

  const scene = new three.Scene(), materials = createMaterials(), { ground, mirror } = createFloor(scene, materials);
  const key = new three.DirectionalLight(), rim = new three.DirectionalLight();
  key.position.set(-6, 13, 7);
  rim.position.set(12, 7, 1);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(small ? 1024 : 2048);
  Object.assign(key.shadow, { radius: 5, bias: -0.0004, normalBias: 0.025 });
  scene.add(key, rim);
  // How far the shadows reach: over the lab, over the computational stack behind it as well, or over five rooms.
  const REACHES = { lab: [-11, 11, 10, -10, 2, 34], stack: [-13, 11, 14.5, -10, 2, 34], network: [-25, 25, 25, -25, -18, 50] };
  function reach(over) {
    const [left, right, top, bottom, near, far] = REACHES[over];
    Object.assign(key.shadow.camera, { left, right, top, bottom, near, far });
    key.shadow.camera.updateProjectionMatrix();
  }
  reach('lab');

  // Reflection and shadows are drawn for every second picture only.
  let pictures = 0, mirrored = -2, fresh = true, shine = 1;
  const reflect = mirror.onBeforeRender;
  mirror.onBeforeRender = (...args) => {
    if (!shine || (pictures - mirrored < 2 && !fresh)) return;
    mirrored = pictures;
    fresh = false;
    reflect.apply(mirror, args);
  };

  // Soft boxes around the room, which show in glass and metal.
  const surroundings = new three.PMREMGenerator(renderer);
  let around = null;
  function lightBoxes({ palette, light }) {
    const studio = new three.Scene();
    const add = (w, h, x, y, z, strength, colour) => {
      const plane = shapes.place(studio, new three.Mesh(new three.PlaneGeometry(w, h), new three.MeshBasicMaterial({ color: colour.clone().multiplyScalar(strength), side: three.DoubleSide })), x, y, z);
      plane.lookAt(0, 0, 0);
    };
    const [front, side, back, top, below] = light.boxes;
    studio.background = palette.shell.clone().multiplyScalar(light.room);
    add(9, 5, -6, 9, 5, front, palette.warm);
    add(3, 10, 11, 5, 2, side, palette.cool);
    add(12, 2, 0, 6, -11, back, palette.cool);
    add(5, 5, 3, 12, 0, top, palette.warm);
    add(26, 26, 0, -8, 0, below, palette.warm);
    around?.dispose();
    around = surroundings.fromScene(studio, 0.025);
    scene.environment = around.texture;
    studio.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }

  let composer = null, shade = null, bloom = null;
  function effects(camera) {
    composer = new EffectComposer(renderer, new three.WebGLRenderTarget(4, 4, { type: three.HalfFloatType, samples: 4 }));
    shade = new N8AOPass(scene, camera, 4, 4);
    Object.assign(shade.configuration, { aoRadius: 0.75, distanceFalloff: 0.6, intensity: 1.9, halfRes: true, gammaCorrection: false, screenSpaceRadius: false });
    shade.setQualityMode('Performance');
    shade.beautyRenderTarget.samples = 4;
    bloom = new UnrealBloomPass(new three.Vector2(4, 4), 0.4, 0.55, 1);
    for (const pass of [shade, bloom, new OutputPass()]) composer.addPass(pass);
  }

  // A picture of one small thing on nothing, in the light of the room but without its shadows and effects.
  let desk = null;
  function setDesk() {
    const lights = [key, rim].map((light) => { const own = new three.DirectionalLight(); own.position.copy(light.position); return own; }), table = new three.Scene();
    table.add(...lights);
    return { table, lights, targets: new Map(), output: new OutputPass() };
  }
  let dim = 1; // on light glass a small sample has to be darker than in the room, to be seen
  async function drawSmall(object, camera, size) {
    desk ??= setDesk();
    const { table, lights, targets, output } = desk, exposure = renderer.toneMappingExposure, colour = renderer.getClearColor(new three.Color()), alpha = renderer.getClearAlpha();
    [key, rim].forEach((from, i) => { lights[i].intensity = from.intensity; lights[i].color.copy(from.color); });
    Object.assign(table, { environment: scene.environment, environmentIntensity: scene.environmentIntensity });
    // Two sizes take turns, at rest and grown, so each keeps its own.
    if (!targets.has(size)) targets.set(size, { light: new three.WebGLRenderTarget(size, size, { type: three.HalfFloatType, samples: 4 }), flat: new three.WebGLRenderTarget(size, size, { depthBuffer: false }) });
    const { light, flat } = targets.get(size);
    table.add(object);
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(light);
    renderer.clear();
    renderer.render(table, camera);
    renderer.toneMappingExposure = exposure * dim;
    output.render(renderer, flat, light);
    renderer.toneMappingExposure = exposure;
    renderer.setRenderTarget(null);
    renderer.setClearColor(colour, alpha);
    table.remove(object);
    const bytes = await renderer.readRenderTargetPixelsAsync(flat, 0, 0, size, size, new Uint8Array(size * size * 4)), picture = new ImageData(size, size);
    // From the lower row up. At an edge the light was mixed with nothing, so there the colour is taken back out of the mixture.
    const colourOf = (byte, a) => {
      const seen = byte / 255, light = Math.min(1, (seen <= 0.04045 ? seen / 12.92 : ((seen + 0.055) / 1.055) ** 2.4) * 255 / a);
      return 255 * (light <= 0.0031308 ? light * 12.92 : 1.055 * light ** (1 / 2.4) - 0.055);
    };
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const from = ((size - 1 - y) * size + x) * 4, to = (y * size + x) * 4, a = bytes[from + 3];
      if (!a) continue;
      for (let c = 0; c < 3; c++) picture.data[to + c] = a === 255 ? bytes[from + c] : colourOf(bytes[from + c], a);
      picture.data[to + 3] = a;
    }
    return picture;
  }

  const SHARPEST = small ? 0 : 1;
  let sharp = SHARPEST, width = 0, height = 0;
  const stage = {
    scene, materials, canvas, small: drawSmall,
    reach(over) { reach(over); fresh = true; },
    /** How strongly the floor of the lab mirrors, from 0 to 1. Seen from far away it does not. */
    shine(share) {
      if (share === shine) return;
      if (!shine) fresh = true;
      shine = share;
      mirror.material.uniforms.strength.value = shine * LIGHT[themeName()].mirror;
    },
    begin(camera) { effects(camera); stage.theme(); },
    /** Whether the browser has taken WebGL away. */
    lost: () => context.isContextLost(),
    /** Makes the surfaces and shapes of a group ready, in a small picture that nobody sees, so that its first one on the screen comes in time. */
    prepare(group) {
      const target = new three.WebGLRenderTarget(4, 4, { type: three.HalfFloatType, samples: 4 }), camera = new three.PerspectiveCamera(60, 1, 1, 200), seen = scene.children.map((o) => [o, o.visible]);
      camera.position.set(0, 50, 70);
      camera.lookAt(0, 0, 0);
      camera.layers.enable(1);
      for (const [o] of seen) o.visible = o.isLight || o === group;
      materials.paint();
      renderer.setRenderTarget(target);
      try { renderer.render(scene, camera); } finally {
        renderer.setRenderTarget(null);
        for (const [o, was] of seen) o.visible = was;
        target.dispose();
      }
    },
    theme() {
      const now = materials.theme(), { palette, light } = now;
      scene.background = palette.back;
      scene.environmentIntensity = light.around;
      renderer.toneMappingExposure = light.exposure;
      dim = light.small;
      Object.assign(key, { intensity: light.key, color: palette.warm });
      Object.assign(rim, { intensity: light.rim, color: palette.cool });
      Object.assign(bloom, { strength: light.bloom, enabled: light.bloom > 0 });
      shade.configuration.color = palette.shade.clone();
      mirror.material.uniforms.strength.value = shine * light.mirror;
      ground.material.opacity = light.shadow;
      lightBoxes(now);
      fresh = true;
    },
    size(w = width, h = height) {
      [width, height] = [w, h];
      const ratio = Math.min(devicePixelRatio || 1, SHARPNESS[sharp]);
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      composer.setPixelRatio(ratio);
      composer.setSize(w, h);
      bloom.setSize(w * ratio / 2, h * ratio / 2); // glow is soft, so half the pixels do
      materials.pixels = h * ratio;
      fresh = true;
    },
    // Fewer pixels first, then no reflection: speed is the last thing to go. Says whether there was something left to give up.
    ease() {
      if (sharp < SHARPNESS.length - 1) { sharp++; stage.size(); return true; }
      if (!mirror.visible) return false;
      mirror.visible = false;
      return true;
    },
    restore() { sharp = SHARPEST; mirror.visible = true; stage.size(); },
    render(seconds) {
      pictures++;
      materials.paint();
      if (fresh || pictures % 2) renderer.shadowMap.needsUpdate = true;
      composer.render(seconds);
    },
    destroy() {
      scene.traverse((o) => {
        o.geometry?.dispose();
        if (o.isInstancedMesh || o.isLight || o === mirror) o.dispose();
        if (!o.material) return;
        for (const value of Object.values(o.material)) if (value?.isTexture) value.dispose();
        o.material.dispose();
      });
      materials.dispose();
      around?.dispose();
      surroundings.dispose();
      for (const own of desk ? [...[...desk.targets.values()].flatMap(({ light, flat }) => [light, flat]), desk.output] : []) own.dispose();
      for (const pass of composer?.passes ?? []) free(pass);
      composer?.dispose();
      renderer.dispose();
      if (!context.isContextLost()) renderer.forceContextLoss();
    },
  };
  return stage;
}
