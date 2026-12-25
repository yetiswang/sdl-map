// What travels from Measure to Analyse, and the result that goes on to Decide.
import { shapes } from '../stage.js';
import { isCovered } from '../looks.js';
import { PLACES, SCAN, STEP, POINTS, share, ease, SPOTS } from '../timing.js';

const { turned, place, live } = shapes;

export function buildData(kit, { sample, markMaterial }, { landing, outcome }) {
  const { group, v, glow, swarm } = kit;

  const flying = swarm(POINTS * 4, markMaterial), start = v(0, 0, 0), end = v(0, 0, 0), at = v(0, 0, 0);
  const result = place(group, live(turned([[0, 0], [0.12, 0.2], [0.13, 0.27], [0.09, 0.33], [0, 0.35]], glow(null, 'analyse', 1.2))));
  const arc = (p, height) => { at.lerpVectors(start, end, ease(p)).y += Math.sin(Math.PI * p) * height; return at; };
  function draw(round, t) {
    const { room } = kit, reads = !isCovered(room, 'analyse');
    let n = 0;
    if (!room.inside && reads && !isCovered(room, 'measure')) for (let k = 0; k < POINTS; k++) for (let i = 0; i < 4; i++) {
      const p = share(t, SCAN + k * STEP + 0.15 + i * 0.035, SCAN + k * STEP + 1.05 + i * 0.035);
      if (p <= 0 || p >= 1) continue;
      start.set(SPOTS[k][0], 0.12, SPOTS[k][1]).add(sample.position);
      landing(round, k, end);
      flying.set(n++, arc(p, 0.75), 0.06 - i * 0.012);
    }
    flying.show(n);
    const p = share(t, 15.4, 16.8);
    result.visible = reads && !isCovered(room, 'decide') && p > 0 && p < 1;
    if (!result.visible) return;
    outcome(start);
    end.set(PLACES.decide[0], 2, PLACES.decide[1]);
    result.position.copy(arc(p, 0.6));
    result.rotation.y = t * 2;
  }

  return { draw };
}
