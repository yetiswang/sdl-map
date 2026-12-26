// Which shape stands for an option. A shape has the name of its option, so options with the same name in several
// sample forms look the same. Only what differs from that stands here. Plain data: nothing here draws.

// Options of the other sample forms that share a shape, or whose name means something else for a film.
const SHARED = {
  decide: { hypotheses: 'rules' },
  make: { pipetting: 'plates', 'supported-catalyst': 'powder' },
  measure: {
    during: 'inside', 'in-vessel': 'inside', inline: 'flow-cell', apart: 'analyser', 'auto-sample': 'chromatography', 'purity-identity': 'chromatography',
    'biochemical-assay': 'plate-reader', 'electrode-test': 'wet-cell', 'reactor-test': 'fixed-bed', sequencing: 'analyser', adme: 'chromatography',
  },
};
export const isFilm = (room) => (room.form ?? 'films') === 'films';
/** The shape that a part shows in a room. */
export const look = (room, part) => (isFilm(room) ? undefined : SHARED[part]?.[room[part]]) ?? room[part];

// Each room before anything is chosen: the marked option of each part (`shown` in sdl_stacks.json).
export const ROOMS = {
  films: { decide: 'bayesian', make: 'solution', measure: 'apart', analyse: 'fitting', move: 'track' },
  solution: { decide: 'bayesian', make: 'steady-flow', measure: 'inline', analyse: 'fitting', move: 'tubing' },
  formulations: { decide: 'bayesian', make: 'pipetting', measure: 'inline', analyse: 'fitting', move: 'tubing' },
  solids: { decide: 'physics', make: 'powder', measure: 'diffraction', analyse: 'fitting', move: 'arm' },
  devices: { decide: 'bayesian', make: 'cell-assembly', measure: 'cycling', analyse: 'prediction', move: 'arm' },
  living: { decide: 'bayesian', make: 'plates', measure: 'plate-reader', analyse: 'fitting', move: 'arm' },
  drug: { decide: 'bayesian', make: 'vials', measure: 'biochemical-assay', analyse: 'fitting', move: 'arm' },
};

// With no part open, every round shows other options, in this order. Those that move, remove or replace a station are not
// among them: Measure stays as it is, so tubes stay out where it is no instrument in line (living systems). Transfer under
// vacuum belongs to a film that is made in vacuum.
export const VARIETIES = {
  films: { decide: ['bayesian', 'active-learning', 'language-models'], make: ['solution', 'vacuum', 'gas'], analyse: ['fitting', 'images', 'one-score', 'prediction'], move: ['track', 'mobile', 'arm', 'vacuum'] },
  solution: { decide: ['bayesian', 'rules', 'active-learning', 'evolution', 'reinforcement-learning', 'language-models'], make: ['steady-flow', 'vials', 'droplets', 'connected-vessels'], analyse: ['fitting', 'target-match', 'images'], move: ['tubing', 'arm', 'mobile'] },
  formulations: { decide: ['bayesian', 'evolution', 'active-learning', 'language-models'], make: ['pipetting', 'pumps', 'microfluidic', 'dosing', 'melt'], analyse: ['fitting', 'phase-labels', 'images', 'one-score'], move: ['tubing', 'arm', 'pipette', 'mobile'] },
  solids: { decide: ['physics', 'bayesian', 'active-learning', 'language-models'], make: ['powder', 'printing', 'supported-catalyst', 'melting', 'crystals', 'heat-treatment', 'catalyst-on-electrode'], analyse: ['fitting', 'images', 'one-score'], move: ['arm', 'track', 'mobile'] },
  devices: { decide: ['bayesian', 'language-models'], make: ['cell-assembly', 'layers-on-substrate', 'roll-to-roll'], analyse: ['prediction', 'fitting', 'images'], move: ['arm', 'track', 'by-hand', 'mobile'] },
  living: { decide: ['bayesian', 'live-control', 'hypotheses', 'active-learning', 'language-models'], make: ['plates', 'bioreactors', 'variants', 'cell-free'], analyse: ['fitting', 'images', 'quality-checks', 'ai-analysts'], move: ['arm', 'track', 'mobile'] },
  drug: { decide: ['bayesian', 'generative-synthesis', 'active-learning', 'language-models'], make: ['vials', 'solid-phase', 'steady-flow', 'protein-expression', 'plates'], analyse: ['fitting', 'images', 'quality-checks', 'ai-analysts'], move: ['arm', 'compound-store', 'between-sites'] },
};

// Options that only the data of another site has. Their shapes are drawn as all others are, but only `restrictTo` brings them
// into the rounds, after those above.
export const ELSEWHERE = { living: { make: ['sample-preparation'] } };

// Instruments that liquid reaches through a tube. To the others a robot brings a vial or a plate, and a tube that is chosen
// leads to the first of these instead.
export const BY_TUBE = ['inline', 'auto-sample'];
/** The sample itself stays: only liquid goes over. */
export const POURED = ['tubing', 'pipette'];

// Made and measured in one place: the way to measure that means this, and where it is made then. The third: what stands in
// Make when nothing is carried, where that is no way to make something, such as a finished cell that stays in its test station.
export const INSIDE = {
  films: ['during', 'vacuum'], solution: ['during', 'connected-vessels'], formulations: ['in-vessel', 'pumps'],
  solids: [null, 'catalyst-on-electrode'], devices: ['during', 'layers-on-substrate', 'cell-in-test'], living: ['during', 'bioreactors'],
};

// ---- A site whose data lacks some options --------------------------------------------
// Where a part has no option, or none that can stand at its place in the whole room, a closed cover stands there (`cover`
// in kit.js): a machine would say something that no paper supports.
let data = null; // the ids of the options that such a site has: { living: { make: ['plates'] } }
/** Of the parts that look the same for all their options, those that have none, for each sample form. */
export const COVERED = Object.fromEntries(Object.keys(ROOMS).map((form) => [form, new Set()]));
export const isCovered = (room, part) => room[part] === 'covered' || COVERED[room.form ?? 'films'].has(part);
/** What a choice in one part brings along in another: this option, or the cover where the data lacks it. */
export const given = ({ form = 'films' }, part, option) => !data || data[form]?.[part]?.includes(option) ? option : 'covered';
/** Whether a tube may lead there. */
export const byTube = (measure) => measure === 'covered' || BY_TUBE.includes(measure);

/** Leaves only what is in the data of this site (`lab` and `shown` of its catalogue, state.js). Called once, before a room is built. */
export function restrictTo({ lab, shown }) {
  data = lab;
  for (const [form, room] of Object.entries(ROOMS)) {
    const ids = (part) => lab[form]?.[part] ?? [], varied = VARIETIES[form];
    // The marked option, on which a click opens the part; where that cannot stand in the whole room, another one.
    const begin = (part, list) => { room[part] = [shown[form]?.[part], room[part], ...ids(part)].find((o) => list.includes(o)) ?? 'covered'; };
    // Measured inside Make, or for a film in line with it, Measure has left its place: only a choice shows that.
    begin('measure', ids('measure').filter((o) => o !== INSIDE[form]?.[0] && !(form === 'films' && o === 'inline')));
    for (const [part, all] of Object.entries(varied)) {
      const list = [...all, ...ELSEWHERE[form]?.[part] ?? []].filter((o) => ids(part).includes(o) && (o !== 'tubing' || byTube(room.measure))), alone = list.filter((o) => part !== 'move' || o !== 'vacuum');
      begin(part, alone);
      varied[part] = alone.length ? list : ['covered', ...list]; // a transfer under vacuum stands only beside a film made in vacuum
    }
    COVERED[form].clear();
    for (const part of ['run', 'record', 'connect']) if (!ids(part).length) COVERED[form].add(part);
  }
}
