// The small samples on the filter for the sample form, drawn by the room's own renderer and copied to the buttons.
// The chosen one turns, and the one under the pointer or with the focus turns faster. Grown ones (dock.js) are drawn at
// that size. Until a picture is there, and
// after the room has gone, the flat sign shows (StackSign.astro).
import { three, fuse } from './stage.js';
import { isDrawn, buildForm } from './samples.js';

const CSS_SIZE = 36, GROWN = 1.8 * CSS_SIZE, START = 0.5; // the turn at which each sample is easiest to know, in radians
const FROM = new three.Vector3(0, 0.6, 0.8); // the side it is seen from
const SLOW = 0.7, FAST = 2.2; // radians a second

// How far a sample reaches from its axis, and from where to where in height.
function extent(group) {
  const point = new three.Vector3(), reach = { wide: 0, low: Infinity, high: -Infinity };
  group.updateMatrixWorld(true);
  group.traverse((o) => {
    const at = o.geometry?.attributes.position;
    for (let i = 0; i < (at?.count ?? 0); i++) {
      point.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld);
      Object.assign(reach, { wide: Math.max(reach.wide, Math.hypot(point.x, point.z)), low: Math.min(reach.low, point.y), high: Math.max(reach.high, point.y) });
    }
  });
  return reach;
}

export function createSigns(stage, frame) {
  const places = [...frame.querySelectorAll('.sk-sign')].map((sign) => {
    const canvas = Object.assign(document.createElement('canvas'), { className: 'sk-sample' });
    sign.append(canvas);
    return { sign, canvas, pen: canvas.getContext('2d'), button: sign.closest('button'), shown: null };
  });
  // Surfaces of their own: those of the room would have to be made ready again for another light at every picture.
  const surfaces = new Map(), kit = {
    three, glass: stage.materials.glass,
    of(part, role, options) {
      const key = `${role} ${JSON.stringify(options)}`;
      if (!surfaces.has(key)) surfaces.set(key, stage.materials.of(part, role, { ...options }));
      return surfaces.get(key);
    },
  };
  const samples = [...new Set(places.map((p) => p.sign.dataset.sign))].filter(isDrawn).map((form) => {
    const made = buildForm(kit, form);
    fuse(made.group);
    made.draw(0);
    // As large as fits, whichever way it is turned.
    const { wide, low, high } = extent(made.group), middle = (low + high) / 2, camera = new three.PerspectiveCamera(20, 1, 1, 12);
    camera.position.set(0, middle, 0).addScaledVector(FROM, 1.08 * Math.max(wide, wide * FROM.y + (high - low) / 2 * FROM.z) / Math.tan(Math.PI / 18));
    camera.lookAt(0, middle, 0);
    return { form, ...made, camera, turn: START, time: 0, pixels: 0, stale: true, busy: false, picture: null };
  });
  let over = false, odd = false;

  function show() {
    for (const place of places) {
      const picture = samples.find((s) => s.form === place.sign.dataset.sign)?.picture;
      if (!picture) { place.sign.classList.remove('has-sample'); place.shown = null; }
      if (!picture || place.shown === picture) continue;
      if (place.canvas.width !== picture.width) Object.assign(place.canvas, { width: picture.width, height: picture.height });
      place.pen.putImageData(picture, 0, 0);
      place.shown = picture;
      place.sign.classList.add('has-sample');
    }
  }
  async function draw(sample) {
    Object.assign(sample, { stale: false, busy: true });
    sample.group.rotation.y = sample.turn;
    sample.draw(sample.time);
    try {
      const picture = await stage.small(sample.group, sample.camera, sample.pixels);
      if (over) return;
      sample.picture = picture;
      show();
    } catch (error) {
      if (!over) console.warn('A small sample could not be drawn; its flat sign stays.', error);
    } finally {
      sample.busy = false;
      if (sample.stale && !over) draw(sample); // another theme since then, and a room that stands still may not ask again
    }
  }

  return {
    /** Everything has to be drawn again: at the start, and when the theme changes. */
    renew() { for (const sample of samples) sample.stale = true; },
    /** After each picture of the room. `seconds` is 0 when nothing is to move. */
    step(seconds, chosen) {
      const sharp = Math.min(3, Math.ceil(devicePixelRatio || 1));
      odd = !odd;
      for (const sample of samples) {
        const here = places.filter((p) => p.sign.dataset.sign === sample.form), pointed = here.some((p) => p.button.matches(':hover, :focus-visible'));
        const pixels = Math.ceil(sharp * (here.some((p) => p.sign.classList.contains('is-grown')) ? GROWN : CSS_SIZE));
        if (pixels !== sample.pixels) Object.assign(sample, { pixels, stale: true });
        const speed = pointed ? FAST : sample.form === chosen ? SLOW : 0;
        if (seconds && speed) {
          sample.turn += seconds * speed;
          sample.time += seconds;
          sample.stale ||= odd; // thirty pictures a second are enough for something so small
        }
        if (sample.stale && !sample.busy) draw(sample);
      }
      show();
    },
    destroy() {
      over = true;
      for (const { sign, canvas } of places) { sign.classList.remove('has-sample'); canvas.remove(); }
      for (const { group } of samples) group.traverse((o) => o.geometry?.dispose());
    },
    info: () => Object.fromEntries(samples.map((s) => [s.form, { turn: s.turn, drawn: !!s.picture }])),
  };
}
