// Sample transfer: a track, a mobile robot, an arm, tubes under vacuum, or none at all.
import { shapes } from '../stage.js';
import { isFilm } from '../looks.js';
import { ways, FRONT } from './ways.js';
import { TOP, PLACES, RAIL, clamp, mix, smooth, COMES, ALONG, GOES, ARM } from '../timing.js';

const { box, cylinder, ring, turned, place, span, live } = shapes;

export function buildMove(kit, { top: makeTop, slitAt }) {
  const { three, group, v, of, glow, glass, form, target } = kit;

  const rail = form(group, (r) => ['track', 'compound-store'].includes(r.move), { flat: true, part: 'move', names: ['track'] });
  place(rail, box(1.02, 0.12, 8.3, of('move', 'plinth'), 0.06), RAIL, 0.06, 0);
  for (const x of [-0.27, 0.27]) place(rail, box(0.075, 0.075, 8.1, of('move', 'metal'), 0.02), RAIL + x, 0.15, 0);
  for (let i = -7; i <= 7; i++) place(rail, box(0.4, 0.02, 0.07, of('move', 'dark'), 0.01), RAIL, 0.122, i * 0.53);
  // Covered: the closed foot of that track, over which the sample passes by itself.
  const lid = form(group, (r) => r.move === 'covered', { flat: true, part: 'move', names: ['covered'] });
  place(lid, box(1.02, 0.12, 8.3, of('move', 'plinth'), 0.06), RAIL, 0.06, 0);
  const moveBase = place(group, live(new three.Group()), RAIL, 0, 0);
  target('move', 1.2, 1.1, 4, moveBase);

  const carrier = form(group, (r) => ['track', 'mobile', 'compound-store', 'by-hand'].includes(r.move), { part: 'move', names: ['mobile'] });
  place(carrier, box(1.02, 0.3, 1.26, of('move', 'shell'), 0.13), 0, 0.36, 0);
  place(carrier, box(1.04, 0.05, 1.28, of('move', 'dark'), 0.025), 0, 0.33, 0);
  place(carrier, cylinder(0.13, 0.17, 0.32, of('move', 'metal')), 0, 0.64, 0);
  place(carrier, box(1.3, 0.07, 1.06, of('move', 'dark'), 0.035), 0, TOP + 0.045, 0);
  for (const z of [-1, 1]) place(carrier, box(0.5, 0.03, 0.02, glow('move', 'measure', 1.4), 0.01), 0, 0.43, z * 0.632).castShadow = false;
  const driving = place(carrier, live(new three.Group())), wheels = [];
  for (const x of [-0.46, 0.46]) for (const z of [-0.4, 0.4]) {
    const wheel = place(driving, live(new three.Group()), x, 0.18, z);
    for (const [r, w, role] of [[0.18, 0.14, 'rubber'], [0.09, 0.15, 'metal']]) place(wheel, cylinder(r, r, w, of('move', role))).rotation.z = Math.PI / 2;
    wheels.push(wheel);
  }
  place(driving, cylinder(0.09, 0.1, 0.1, of('move', 'dark')), 0.34, 0.56, -0.44);
  place(driving, ring(0.092, 0.01, glow('move', 'make', 1.6)), 0.34, 0.57, -0.44);
  const sliding = place(carrier, live(new three.Group()));
  for (const x of [-0.27, 0.27]) place(sliding, box(0.16, 0.08, 0.9, of('move', 'dark'), 0.03), x, 0.2, 0);
  const carrierAt = (t) => t < 7.2 ? mix(0, PLACES.make[1], smooth(t, ...COMES)) : t < 10.4 ? mix(PLACES.make[1], PLACES.measure[1], smooth(t, ...ALONG)) : mix(PLACES.measure[1], 0, smooth(t, ...GOES));
  const bow = (t) => 0.95 * Math.sin(Math.PI * clamp((carrierAt(t) + 3.2) / 6.4)); // a robot on wheels takes a bend
  let mobile = false, wheeled = false;
  function drawCarrier(t) {
    const { move } = kit.room, z = carrierAt(t);
    if (['track', 'mobile', 'compound-store', 'by-hand'].includes(move)) { mobile = move === 'mobile'; wheeled = mobile || move === 'by-hand'; } // without a way it keeps its shape while it goes
    driving.visible = wheeled;
    sliding.visible = !wheeled;
    carrier.position.set(RAIL + (mobile ? bow(t) : 0), 0, z);
    carrier.rotation.y = mobile ? 0.44 * Math.cos(Math.PI * clamp((z + 3.2) / 6.4)) * smooth(Math.min(z + 3.2, 3.2 - z), 0, 0.7) : 0;
    for (const wheel of wheels) wheel.rotation.x = z / 0.18;
  }

  // Under vacuum: glass tubes and chambers with metal flanges, all the way.
  const tunnel = form(group, (r) => r.move === 'vacuum', { flat: true, part: 'move', names: ['vacuum'] });
  {
    const clear = glass('move'), metal = of('move', 'metal'), dark = of('move', 'dark'), y = TOP + 0.42, r = 0.76;
    const pipe = (a, b) => {
      tunnel.add(live(span(new three.Mesh(new three.CylinderGeometry(r, r, 1, 64, 1, true), clear), a, b)));
      const rings = Math.max(1, Math.round(a.distanceTo(b) / 1.3));
      for (let i = 0; i <= rings; i++) {
        const flange = place(tunnel, ring(r + 0.015, 0.045, metal));
        flange.position.lerpVectors(a, b, i / rings);
        flange.quaternion.setFromUnitVectors(v(0, 0, 1), b.clone().sub(a).normalize());
      }
    };
    pipe(v(RAIL, y, -2.35), v(RAIL, y, 2.35));
    for (const z of [-3.2, 3.2]) {
      pipe(v(z < 0 ? 3.42 : 3.5, y, z), v(4.1, y, z));
      place(tunnel, live(new three.Mesh(new three.CylinderGeometry(0.9, 0.9, 1.5, 72, 1, true), clear)), RAIL, y, z);
      for (const dy of [-0.75, 0.75]) place(tunnel, ring(0.91, 0.055, metal), RAIL, y + dy, z);
      place(tunnel, cylinder(0.93, 0.93, 0.07, metal), RAIL, y - 0.78, z);
      place(tunnel, cylinder(0.3, 0.42, 0.42, dark), RAIL, 0.21, z);
    }
    const clickable = (z, ...size) => target('move', ...size, place(tunnel, live(new three.Group()), RAIL, 0, z));
    clickable(0, 1.5, 2, 4.7);
    for (const z of [-3.2, 3.2]) clickable(z, 1.9, 2, null);
    // Measure gets a chamber too, high and wide enough for its column; Make has its own.
    place(tunnel, live(new three.Mesh(box(3.24, 2.15, 2.14, null, 0.36).geometry, clear)), PLACES.measure[0], TOP + 1.1, PLACES.measure[1]);
    for (const z of [-1.2, 1.2]) {
      place(tunnel, box(0.9, 0.12, 0.2, dark, 0.05), RAIL, y - r - 0.02, z);
      place(tunnel, cylinder(0.07, 0.09, y - r, metal), RAIL, (y - r) / 2, z);
    }
  }

  // An arm that reaches both stations.
  const arm = form(group, (r) => r.move === 'arm', { part: 'move', names: ['arm'] });
  // It takes a film by its middle, and other samples at the front, from above.
  const spotOf = () => isFilm(kit.room) ? [0, 0, 0] : [...FRONT, 0.52];
  const FOOT = 4.7, LINK = 2.42, SHOULDER = 1.32, shell = of('move', 'shell'), dark = of('move', 'dark');
  arm.position.x = FOOT;
  place(arm, cylinder(0.52, 0.58, 0.12, dark), 0, 0.06, 0);
  place(arm, turned([[0.001, 0.1], [0.44, 0.1], [0.42, 0.2], [0.3, 0.55], [0.29, 0.9], [0.001, 0.9]], shell));
  place(arm, ring(0.3, 0.014, glow('move', 'measure', 1.5)), 0, 0.93, 0);
  place(arm, cylinder(0.3, 0.3, 0.16, dark), 0, 1.02, 0);
  const joints = [[0.27, 0.46], [0.21, 0.4], [0.13, 0.28]].map(([r, l]) => {
    const joint = place(arm, live(new three.Group()));
    joint.add(cylinder(r, r, l, shell), cylinder(r * 0.7, r * 0.7, l + 0.05, dark), cylinder(r * 0.28, r * 0.28, l + 0.08, of('move', 'metal')));
    return joint;
  });
  const links = [[0.19, 0.15], [0.145, 0.1]].map(([a, b]) => {
    const link = place(arm, live(new three.Group()));
    link.add(cylinder(b, a, LINK - 0.2, shell, 40));
    place(link, cylinder(a * 0.98, a, 0.1, dark), 0, -LINK / 2 + 0.36, 0);
    place(link, cylinder(b * 1.1, b * 1.12, 0.08, dark), 0, LINK / 2 - 0.3, 0);
    return link;
  });
  // Its own places to click on: it stands higher than the way.
  target('move', 1.1, 1.4, 1.1, arm);
  for (const link of links) target('move', 0.5, LINK, 0.5, link, 0);
  const hand = place(arm, live(new three.Group()));
  place(hand, cylinder(0.075, 0.075, 0.2, of('move', 'metal')), 0, 0.2, 0);
  place(hand, box(0.74, 0.07, 0.22, dark, 0.03), 0, 0.09, 0);
  for (const x of [-0.3, 0.3]) place(hand, turned([[0.001, 0], [0.085, 0], [0.07, 0.03], [0.035, 0.05], [0.035, 0.1], [0.001, 0.1]], of('move', 'rubber')), x, -0.02, 0);
  const tip = v(0, 0, 0), wrist = v(0, 0, 0), elbow = v(0, 0, 0), shoulder = v(0, SHOULDER, 0), across = v(0, 0, 0), along = v(0, 0, 0), up = v(0, 1, 0);
  function drawArm(t) {
    const [dx, dz, dy] = spotOf(), reachX = PLACES.make[0] + dx - FOOT, from = Math.atan2(-3.2 + dz, reachX), to = Math.atan2(3.2 + dz, reachX) - 2 * Math.PI;
    const p = smooth(t, ...ARM.across) - 0.5 * smooth(t, 10.4, 10.95), a = mix(from, to, p), r = mix(Math.hypot(3.2 - dz, reachX), Math.hypot(3.2 + dz, reachX), clamp(p)) * (1 - 0.32 * Math.sin(Math.PI * p));
    const lift = smooth(t, ...ARM.lift) * (1 - smooth(t, ...ARM.lower)), raised = (1 - smooth(t, ...ARM.reach)) * 0.7 + smooth(t, ...ARM.leave) * 0.7;
    hand.position.set(Math.cos(a) * r, TOP + 0.21 + dy + lift * 0.85 + raised, Math.sin(a) * r);
    tip.copy(hand.position).setX(hand.position.x + FOOT);
    wrist.copy(hand.position).setY(hand.position.y + 0.34);
    const d = shoulder.distanceTo(wrist);
    across.set(-Math.sin(a), 0, Math.cos(a));
    along.subVectors(wrist, shoulder).normalize();
    elbow.crossVectors(across, along).normalize();
    if (elbow.y < 0) elbow.negate();
    elbow.multiplyScalar(Math.sqrt(Math.max(0.01, LINK * LINK - d * d / 4))).add(shoulder).addScaledVector(along, d / 2);
    [[links[0], shoulder, elbow], [links[1], elbow, wrist]].forEach(([link, a, b]) => {
      link.position.addVectors(a, b).multiplyScalar(0.5);
      link.quaternion.setFromUnitVectors(up, along.subVectors(b, a).normalize());
    });
    [shoulder, elbow, wrist].forEach((at, k) => { joints[k].position.copy(at); joints[k].quaternion.setFromUnitVectors(up, across); });
  }

  // No transfer: a mask with a slit moves over the sample, which stays where it is.
  const mask = form(makeTop, (r) => r.mask);
  const plates = place(mask, live(new three.Group()));
  for (const x of [-0.72, 0.72]) place(plates, box(1.12, 0.035, 1.18, of('move', 'metal'), 0.015), x, 0.37, 0);
  for (const z of [-0.6, 0.6]) place(plates, box(2.56, 0.06, 0.05, of('move', 'dark'), 0.02), 0, 0.375, z);

  const drawOthers = ways(kit, { carrierAt });
  // Where the dot of the name sits, for each way: on what moves, or on what it stands on.
  const side = v(0, 0, 0), onCarrier = () => carrier.localToWorld(side.set(0.51, 0.36, 0.1)).toArray(), ON = {
    track: () => [RAIL + 0.5, 0.1, 1.2], covered: () => [RAIL + 0.5, 0.1, 1.2], 'compound-store': () => [7.07, 0.12, 0.24], mobile: onCarrier, 'by-hand': onCarrier,
    arm: () => [FOOT + 0.41, 0.24, 0.1], vacuum: () => [RAIL + 0.89, TOP + 1.17, 3.43], tubing: () => [RAIL + 0.48, 0.5, 0.3], pipette: () => [4.39, 0.9, 4.3], 'between-sites': () => [RAIL + 0.82, 0.08, 3.62],
  };
  const holds = () => kit.forms.some((f) => f.part === 'move' && f.names.includes(kit.room.move) && f.grown === 1) ? ON[kit.room.move]?.() ?? null : null;
  return {
    holds,
    way: { tip, bow, carrierAt, carrier },
    draw(t) { drawCarrier(t); drawArm(t); drawOthers(t); plates.position.x = slitAt(t); },
  };
}
