// The drawing surface of the 3D room. The page asks for it before it fetches the room, so that a browser without WebGL
// neither waits for that script nor loads it; the room then draws on the same one (a canvas gives the same context again).

/** @param {HTMLCanvasElement} canvas @returns {WebGL2RenderingContext | null} null when the browser has no WebGL */
export const webglOf = (canvas) => canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
