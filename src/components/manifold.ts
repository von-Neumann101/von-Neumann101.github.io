// Three-layer order example in "Layerwise Evolution of Input Geometry and
// Generative Behavior in Transformers" (Chinese manuscript v2, §§3.3, 4.3, 5.3).
// These are continuum profiles of the construction, not model activations.
const cStar = Math.log(8 / 7) - 0.75 * Math.log(7 / 6);
const tau = 40000; // one fixed choice of the slope of the odd history query

// Eq. (18). With y = c*/(1+t), the inner integral of lambda is a difference
// of log(3 + cosh y) divided by 64 c*. Midpoint quadrature for the outer integral.
function variance(order: number) {
  const n = 512;
  const end = Math.log(3 + Math.cosh(cStar / 2));
  let sum = 0;
  for (let j = 0; j < n; j++) {
    const q = cStar / (1 + (j + 0.5) / n);
    const gain = (Math.log(3 + Math.cosh(q)) - end) / (64 * cStar);
    sum += Math.exp(2 * order * tau * gain);
  }
  return sum / (8 * n);
}

export const variances = [variance(1), variance(-1)];

// The 2D traces and the 3D folds use the same functions. s in [0,1] measures
// progress through the final two blocks, then answer time, then the count axis.
export function profile(stage: number, reversed: boolean, s: number) {
  const order = reversed ? -1 : 1;
  const x = 3 + s; // prefix length in units of 4k
  switch (stage) {
    case 0:
      return s < 0.5 ? order : -order;
    case 1:
      return order * Math.min(s, 1 - s) / x;
    case 2: {
      // Eq. (7) applied up to each prefix. Integrate the first-layer mean.
      const area = s <= 0.5
        ? s - 3 * Math.log(x / 3)
        : 1 - s - 3 * Math.log(3.5 / 3) + 4 * Math.log(x / 3.5);
      return order * area / x;
    }
    case 3: {
      // Eq. (12) on the O row, with q diluted by the length of the answer.
      const q = order * cStar / (1 + s);
      return Math.sinh(q) / ((1 + s) * (3 + Math.cosh(q)));
    }
    default: {
      // Limit density of D_(n+1)/sqrt(n) over a common horizontal range.
      const z = 1.31 * (2 * s - 1);
      const v = variances[Number(reversed)];
      return Math.exp(-0.5 * z * z / v) / Math.sqrt(2 * Math.PI * v);
    }
  }
}

const cols = 216;
const rows = 176;
// The camera and display gains are shared between the two orders.
const cameras = [
  [0.17, -0.65,   0.23, 0.724],
  [0.67, -0.86,  -0.24, 0.753],
  [0.23, -0.77,  -0.47, 0.768],
  [0.92, -1.075, -0.13, 0.771],
  [0.66, -1.13,  -0.42, 0.765],
];

export function poseAt(index: number, reversed: boolean) {
  const v = variances[Number(reversed)];
  // Report the output spread in units of the no-feedback standard deviation.
  const spread = Math.sqrt(8 * v);
  const radius = index === 4 ? 0.27 * spread : 0.37;
  const samples = Array.from({ length: rows }, (_, j) => {
    const s = 0.5 - 0.5 * Math.cos(2 * Math.PI * j / rows);
    const y = profile(index, reversed, s);
    switch (index) {
      // Smooth the discontinuity in the surface only. Prefix calculations
      // and the 2D trace retain the exact step.
      case 0: return 0.39 * y * Math.tanh(3 * Math.abs(1 - 2 * s)) / Math.tanh(3);
      case 1: return 0.52 * 7 * y;
      case 2: return 0.69 * y / cStar;
      case 3: return 0.77 * y / profile(3, false, 0);
      default: return 0.52 * spread * (1.5 * y / profile(4, reversed, 0.5) - 0.5);
    }
  });
  return [...cameras[index], radius, ...samples];
}

const vertexSource = `#version 300 es
precision highp float;
uniform vec4 camera;
uniform float radius;
uniform float signal[${rows}];
centroid out vec3 position;
centroid out vec3 normal;

const float TAU = 6.28318530718;
mat2 rotate(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, s, -s, c);
}

vec3 spin(vec3 p) {
  p.xz = rotate(camera.x) * p.xz;
  p.yz = rotate(camera.y) * p.yz;
  p.xy = rotate(camera.z) * p.xy;
  return p;
}

vec2 circle(float a) { return vec2(cos(a), sin(a)); }

// Wrap a profile on a torus. The signed height moves a meridian in a
// rotating direction. The three turns and radial projection are visual choices.
vec3 point(float u, float v, float height) {
  vec2 rz = vec2(.87, 0.) + radius * circle(v) + height * circle(3. * u - v + .33);
  rz /= .805 + .195 * dot(rz, rz);
  return vec3(rz.x * sin(u), rz.y, rz.x * cos(u));
}

void main() {
  int row = gl_InstanceID + gl_VertexID / ${cols + 1};
  vec2 uv = vec2(gl_VertexID % ${cols + 1}, row) / vec2(${cols}, ${rows});
  float u = uv.x * TAU, v = uv.y * TAU;
  float f = signal[row % ${rows}];
  float dv = TAU / float(${rows});
  vec3 a = point(u + .005, v, f) - point(u - .005, v, f);
  vec3 b = point(u, v + dv, signal[(row + 1) % ${rows}])
         - point(u, v - dv, signal[(row + ${rows - 1}) % ${rows}]);
  normal = spin(normalize(cross(a, b)));
  position = spin(point(u, v, f)) * camera.w;
  gl_Position = vec4(position.xy, -position.z * .5, 1.);
}`;

const fragmentSource = `#version 300 es
precision highp float;
centroid in vec3 position;
centroid in vec3 normal;
out vec4 frag;

void main() {
  vec3 n = normalize(gl_FrontFacing ? normal : -normal);

  // Soften the light across both sides of the sheet and shade recessed folds.
  float front = smoothstep(-.92, .95, position.z);
  float exposure = smoothstep(-.42, .76, dot(n, position));
  float sky = .5 + .5 * dot(n, normalize(vec3(-.52, .81, .34)));
  float fill = (1. - n.z) * (.59 + .41 * n.x);
  float light = (.13 + .81 * sky + .38 * fill) * (.52 + .48 * exposure);
  float t = light * (.33 + .67 * front) + .056 * length(position);

  vec3 dark = vec3(.027, .055, .128);
  vec3 blue = vec3(.176, .396, .773);
  vec3 pale = vec3(.798, .89, 1.);
  vec3 color = mix(dark, blue, smoothstep(-.05, .72, t));
  frag = vec4(mix(color, pale, smoothstep(.405, 1.105, t)), 1.);
}`;

export async function createSurface(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'low-power' });
  if (!gl) return null;
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  gl.linkProgram(program);

  // Each row uses the same connectivity. Instance it without changing the
  // order of triangles or their vertices (which can affect interpolation).
  const indices = new Uint16Array(cols * 6);
  let k = 0;
  for (let a = 0; a < cols; a++) {
    const b = a + cols + 1;
    indices[k++] = a;
    indices[k++] = a + 1;
    indices[k++] = b;
    indices[k++] = a + 1;
    indices[k++] = b + 1;
    indices[k++] = b;
  }
  const buffer = gl.createBuffer();
  if (!buffer) {
    gl.deleteProgram(program);
    return null;
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  // The link status can block even after linkProgram returns. Test for
  // completion without stalling the UI, and always check the actual link.
  if (parallel) {
    gl.flush();
    const deadline = performance.now() + 1000;
    while (!gl.isContextLost() && performance.now() < deadline &&
      !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) {
      await new Promise<number>(resolve => requestAnimationFrame(resolve));
    }
  }
  if (gl.isContextLost()) return null;
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('Using static manifold views.', gl.getProgramInfoLog(program));
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  const camera = gl.getUniformLocation(program, 'camera');
  const signal = gl.getUniformLocation(program, 'signal[0]');
  const radius = gl.getUniformLocation(program, 'radius');

  // Rotating a settled stage needs only a new camera. Keep its profile on
  // the GPU until a morph, a stage selection or an order change replaces it.
  const samples = new Float32Array(rows);
  const count = indices.length;
  let uploaded: number[] | undefined;
  let size = 0;
  const draw = (pose: number[], yaw: number, pitch: number, morphing = false) => {
    if (size !== canvas.width) {
      size = canvas.width;
      gl.viewport(0, 0, size, canvas.height);
    }
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform4f(camera, pose[0] + yaw, pose[1] + pitch, pose[2], pose[3]);
    if (morphing || pose !== uploaded) {
      for (let i = 0; i < rows; i++) samples[i] = pose[i + 5];
      gl.uniform1fv(signal, samples);
      gl.uniform1f(radius, pose[4]);
      uploaded = morphing ? undefined : pose;
    }
    gl.drawElementsInstanced(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0, rows);
  };

  return {
    draw,
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}
