// The switch for the sounds of the room. On at the first visit, off with reduced motion, and after that as the visitor
// left it. A browser plays nothing before the visitor has pressed something, so sound.js is fetched, and audio started,
// at the first press. Without audio in the browser there is no switch. An error here ends the sound, never the room.
const KEPT = 'sdl-stacks-sound'; // 'on' or 'off', once a visitor has chosen
const LATE = 1000; // ms: what the first press chose is still answered when the sound comes within this time

/** @param {() => boolean} audible whether the room moves and is in view now */
export function createSwitch(button, audible) {
  let on = false, context = null, sound = null, resting = 0, asked = null;

  function say(next) {
    on = next;
    button.setAttribute('aria-pressed', on);
    for (const text of button.querySelectorAll('[data-when]')) text.hidden = text.dataset.when !== (on ? 'on' : 'off');
  }
  /** Ends the audio; the switch stays as it is, and the next press starts it again. */
  function end() {
    const [ending, late] = [context, sound];
    context = sound = asked = null;
    clearTimeout(resting);
    let fades = !!late;
    try { late?.hush(); } catch { fades = false; }
    if (ending) setTimeout(async () => { try { await ending.close(); } catch { /* it is closed already */ } }, fades ? 100 : 0);
  }
  function off() {
    say(false);
    end();
  }
  const guarded = (work) => (...all) => {
    try { work(...all); } catch (error) {
      console.warn('The sound stopped; the room goes on.', error);
      off();
    }
  };
  async function start() {
    let mine = null;
    try {
      mine = context = new AudioContext(); // before anything else, while the browser still sees the press
      const [{ createSound }] = await Promise.all([import('./sound.js'), Promise.race([mine.resume(), new Promise((_, no) => { setTimeout(no, 3000, new Error('audio does not start')); })])]);
      if (context !== mine) return; // switched off meanwhile
      sound = createSound(mine);
      update();
      if (asked && performance.now() - asked.at < LATE) touch(asked.kind);
      asked = null;
    } catch (error) {
      console.warn('No sound in this browser.', error);
      if (context === mine) off();
    }
  }
  // Audio that is not needed takes no power. Not at once: the last sound still fades.
  function rest() {
    const mine = context;
    clearTimeout(resting);
    resting = setTimeout(() => { mine.suspend().catch(() => {}); }, 300);
  }
  const wake = () => { if (context.state !== 'running') context.resume().catch(() => {}); };
  // Silent at once when the room stops, and after that the audio rests as well.
  const update = guarded(() => {
    if (!sound) return;
    clearTimeout(resting);
    if (audible()) { wake(); return; }
    sound.hush();
    rest();
  });

  const touch = guarded((kind) => {
    if (!on || !audible()) return;
    if (!sound) { if (context && !(asked && kind === 'hover')) asked = { kind, at: performance.now() }; return; } // the first press: the sound is on its way
    wake();
    sound.touch(kind);
  });
  let kept = null;
  try { kept = localStorage.getItem(KEPT); } catch { /* not allowed: as at a first visit */ }
  say(kept ? kept === 'on' : !matchMedia('(prefers-reduced-motion: reduce)').matches);

  return {
    possible: 'AudioContext' in window,
    /** The visitor's own choice, which is kept. */
    toggle() {
      if (on) off(); else { say(true); start(); }
      try { localStorage.setItem(KEPT, on ? 'on' : 'off'); } catch { /* it holds for this visit */ }
    },
    /** To call at every press on the page. Before the first one a browser would refuse, and warn. */
    pressed(event) {
      if (!on || context || !('AudioContext' in window) || button.hidden || button.contains(event.target)) return; // nothing sounds without the switch, and on it the click decides
      if (navigator.userActivation ? navigator.userActivation.isActive : event.type === 'click') start();
    },
    /** To call whenever the room starts, stops or shows something else. */
    update,
    /** What sounded so far belongs to a choice that is gone. */
    hush: guarded(() => sound?.hush()),
    play: guarded((passed) => { if (sound && audible()) sound.play(passed); }),
    /** Answers the visitor's hand (`hover`, `select` or `close`), while the room moves and is in view. */
    touch,
    end,
    off,
    info: () => ({ on, sounding: sound?.voices() ?? 0, state: context?.state ?? null, touches: sound?.touches() ?? null }),
  };
}
