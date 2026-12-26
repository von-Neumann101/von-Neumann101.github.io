// Start the driver on a worker. The visible canvas never leaves the page.
const scratch = new OffscreenCanvas(1, 1);
const gl = scratch.getContext('webgl2', { antialias: true, powerPreference: 'low-power' });
self.postMessage(!!gl);
export {};
