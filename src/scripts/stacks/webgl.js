// The drawing surface of the 3D room. The page asks for it before it fetches the room, so that a browser without WebGL
// neither waits for that script nor loads it; the room then draws on the same one (a canvas gives the same context again).

/** @param {HTMLCanvasElement} canvas @returns {WebGL2RenderingContext | null} null when the browser has no WebGL */
export const webglOf = (canvas) => canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });

/** Gives back what the canvas holds on the graphics card. A browser has only a few contexts for all its pages. */
export function freeWebgl(canvas) {
  const context = webglOf(canvas);
  if (context && !context.isContextLost()) context.getExtension('WEBGL_lose_context')?.loseContext();
}

/** Before the room draws: the browser may have taken WebGL away meanwhile, and a canvas never gets another
 * context, so a new one takes its place, once. Without WebGL there either it throws. @param {HTMLCanvasElement} canvas */
export function renewWebgl(canvas) {
  if (!webglOf(canvas).isContextLost()) return;
  const fresh = canvas.cloneNode();
  canvas.replaceWith(fresh);
  if (webglOf(fresh)?.isContextLost() ?? true) throw new Error('WebGL was lost while the 3D room was loading, and the browser gives no other.');
}
