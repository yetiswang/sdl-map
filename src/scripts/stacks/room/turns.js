// Long work in parts, so that the page can answer between them. The work is a generator that stops after each part.
const ENOUGH = 8; // ms of work without a stop; shorter parts go together

/** Does all of it at once. */
export function atOnce(work) {
  let part = work.next();
  while (!part.done) part = work.next();
  return part.value;
}

/** Does it in turns with the browser. `pause` gives a promise that waits for the next turn; when that rejects, the rest is left. */
export async function inTurns(work, pause) {
  let begun = performance.now();
  for (;;) {
    const part = work.next();
    if (part.done) return part.value;
    if (performance.now() - begun < ENOUGH) continue;
    await pause();
    begun = performance.now();
  }
}
