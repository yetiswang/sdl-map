// One lab: four steps in a loop, and what holds them together. Every picture follows
// from the time and from the choice alone, so any moment can be drawn by itself.
// Shapes stand for the kind of work, never for a real instrument.
import { fusing } from './stage.js';
import { ROOMS, VARIETIES, isFilm, isCovered, look } from './looks.js';
import { PLACES, PASSAGE, ROUND, START, PLAYS, PLAYS_INLINE, PLAYS_INSIDE, STILLS, STILLS_OTHER, STILL, HOLD, arrangement, varied, standing, shownIn, smooth } from './timing.js';
import { createKit } from './kit.js';
import { buildDecide } from './parts/decide.js';
import { buildMake } from './parts/make.js';
import { buildSample } from './parts/sample.js';
import { buildMeasure } from './parts/measure.js';
import { buildAnalyse } from './parts/analyse.js';
import { buildMove } from './parts/move.js';
import { buildCentre } from './parts/centre.js';
import { buildData } from './parts/data.js';

/** Work in parts (turns.js). */
export function* buildLab(three, materials, forms) {
  const kit = createKit(three, materials), { group, lane, lanes } = kit;
  lane([-2.3, -3.2], [0, -3.2], 'decide');
  const measured = lane([0, 3.2], [-2.3, 3.2], 'measure');
  const loop = lane([PASSAGE[0], 2], [PASSAGE[0], -2.02], 'analyse', { gap: (2 - PASSAGE[1]) / 4.02, pitch: 0.46 });
  const decide = buildDecide(kit);
  yield;
  const make = buildMake(kit);
  yield;
  const film = buildSample(kit, make, forms);
  yield;
  const measure = buildMeasure(kit, make);
  yield;
  const analyse = buildAnalyse(kit);
  yield;
  const move = buildMove(kit, make), centre = buildCentre(kit), data = buildData(kit, film, analyse);
  yield;

  // ---- Time ----------------------------------------------------------------
  let time = START, played = 0, fade = 1, keeps = false, passed = [0, 0, null]; // the last step: from, to, and where a play ends
  const plays = () => (kit.room.kept && PLAYS_INSIDE[kit.room.open]) || (isFilm(kit.room) && kit.room.measure === 'inline' && PLAYS_INLINE[kit.room.open]) || PLAYS[kit.room.open];
  function advance(seconds) {
    const play = plays();
    if (!play) {
      if (!kit.room.open && !keeps) kit.room = varied(kit.room, time, seconds);
      passed = [time % ROUND, time % ROUND + seconds, null];
      time += seconds;
      fade = 1;
      return;
    }
    // Only the open part plays, again and again. Each time belongs to a new round.
    const [from, to] = play, whole = to - from + HOLD;
    let round = Math.floor(time / ROUND);
    played += seconds;
    let before = played - seconds;
    if (played >= whole) { played -= whole; before = 0; round++; }
    const at = (moment) => from + Math.min(moment, to - from);
    passed = [at(before), at(played), to];
    time = round * ROUND + at(played);
    fade = 1 - smooth(played, whole - 0.35, whole);
  }
  function draw() {
    const round = Math.floor(time / ROUND) + 1, t = time - (round - 1) * ROUND;
    decide.draw(round, t);
    make.draw(t);
    move.draw(t);
    measure.drawProbe(t);
    film.draw(t, fade, move.way);
    measure.draw(t);
    analyse.draw(round, t);
    group.updateMatrixWorld(true);
    decide.drawRecipe(t);
    data.draw(round, t);
    centre.draw(round, t);
    for (const { uniforms } of lanes) uniforms.t.value = time;
  }

  yield* fusing(group);

  return {
    group,
    // What a click can hit: not the shapes of options that are not there.
    targets: () => kit.targets.filter((target) => { let seen = true; target.traverseAncestors((o) => { seen &&= o.visible; }); return seen; }),
    // What the last step went through, for what goes along with the motion (sound.js).
    passed: () => ({ room: kit.room, round: Math.floor((time - 1e-6) / ROUND) + 1, from: passed[0], to: passed[1], end: passed[2] }),
    // The option that a part shows now, or null.
    shown: (part) => shownIn(kit.room, part),
    /** The shapes that stand in the room now, by part; null where nothing does. */
    looks: () => Object.fromEntries(Object.keys(ROOMS.films).map((part) => {
      const name = part === 'measure' && kit.room.inside ? 'inside' : look(kit.room, part);
      return [part, name === 'none' || kit.stands(part, name) ? name : null];
    })),
    /** Whether a closed cover stands there, because the data has nothing to show. */
    covered: (part) => isCovered(kit.room, part),
    strays: () => kit.strays(), // for the checks
    /** The sample form that is seen in the room at this moment, or null. */
    sample: () => film.seen(),
    /** The point on Sample transfer that its name holds on to, or null when nothing stands there; and where the name stands: beside the widest way of this room. */
    holds: () => move.holds(),
    /** Whether the line of Orchestration passes between the arrows to Decide. */
    passage: (on) => loop.userData.open(on),
    beside: () => [VARIETIES[kit.room.form ?? 'films'].move.some((way) => ['compound-store', 'vacuum'].includes(way)) ? 7.55 : 6.95, 0.1, 1.2],
    /** The moment of the round, in seconds. */
    now: () => time % ROUND,
    // The other parts keep what they show, or stand as marked in the data when the room is to stand still.
    // `fed`: computation sends something. `form`: the sample form, whose lab this is. Another one begins as marked, with the same map in Decide.
    // `stays`: the rounds go on without other shapes.
    show(part, option, still, { fed = false, form = 'films', stays = false } = {}) {
      keeps = stays;
      const before = kit.room, begin = ROOMS[form], { decide } = standing(before), same = (before.form ?? 'films') === form;
      const base = same && !still ? standing(before) : { ...begin, form, ...(!still && VARIETIES[form].decide.includes(decide) && { decide }) };
      const room = kit.room = { ...arrangement(part, option, { ...base, form }), fed };
      if (part !== before.open || room[part] !== before[part]) played = 0;
      measured.visible = room.measure === 'apart';
      centre.joinMeasure(measured.visible);
      // Making, moving and measuring share the sample, so these three stay in front together.
      const together = part === 'measure' || part === 'move' ? ['make', 'measure', 'move'] : part && [part];
      materials.focus(together, Object.keys(PLACES));
    },
    // To a moment that explains the choice, for a room that stands still.
    rest() {
      const { room } = kit;
      const t = (isFilm(room) && STILLS[room.open]?.[room[room.open]]) || STILLS_OTHER[room.open] || STILL, round = room.decide === 'active-learning' ? 2 : 0;
      time = round * ROUND + t;
      played = plays() ? t - plays()[0] : 0;
      fade = 1;
    },
    /** Lets time pass, and shapes and colours settle. Says whether they still do. */
    step(seconds, settling = seconds) {
      advance(seconds);
      const moving = [kit.settle(settling), measure.move(settling), decide.change(settling), materials.step(settling)].some(Boolean);
      draw();
      return moving;
    },
  };
}
