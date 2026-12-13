// The hero sky: northern lights over dark mountains, stars and falling snow, drawn by one shader.
// Colours follow the page theme. Rendering stops while the hero is off screen or the tab is hidden.

const VERT = `attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime, uScroll;
uniform vec2 uMouse;
uniform vec3 uA, uB, uC;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return v;
}

// One curtain of light: a bright wavy lower edge with rays rising from it.
vec3 curtain(vec2 p, float t, float seed, float height, vec3 low, vec3 high) {
  float x = p.x + seed;
  float base = height + 0.07 * sin(x * 1.4 + t * 0.22 + seed) + 0.16 * (fbm(vec2(x * 0.9 + t * 0.035, seed)) - 0.5);
  float d = p.y - base;
  float rays = pow(fbm(vec2(x * 16.0 + t * 0.12, seed * 3.0 + t * 0.04)), 2.0) * 2.6;
  float body = smoothstep(-0.02, 0.03, d) * exp(-max(d, 0.0) * 4.2) * rays;
  float edge = exp(-d * d * 700.0) * 0.55;
  float fade = smoothstep(0.25, 0.65, fbm(vec2(x * 1.6 - t * 0.05, seed + 4.0)));
  return mix(low, high, clamp(d * 2.6, 0.0, 1.0)) * (body + edge) * fade;
}

float stars(vec2 fc, float size, float t) {
  vec2 c = floor(fc / size), f = fract(fc / size);
  float r = hash(c);
  vec2 at = vec2(hash(c + 3.1), hash(c + 7.7)) * 0.8 + 0.1;
  float d = length(f - at) * size;
  float twinkle = 0.55 + 0.45 * sin(t * (0.8 + r * 2.5) + r * 40.0);
  return step(r, 0.42) * smoothstep(1.5, 0.0, d) * twinkle * (0.35 + hash(c + 1.3) * 0.75);
}

float snow(vec2 fc, float size, float speed, float t) {
  vec2 q = fc / size + vec2(sin(t * 0.3 + fc.y / size * 0.7) * 0.25, t * speed);
  vec2 c = floor(q), f = fract(q);
  vec2 at = vec2(hash(c + 2.3), hash(c + 5.1)) * 0.7 + 0.15;
  float d = length(f - at) * size;
  return step(hash(c + 9.4), 0.5) * smoothstep(size * 0.06, 0.0, d);
}

float ridge(float x, float seed, float height, float rough) {
  return height + rough * (fbm(vec2(x * 1.2 + seed, seed)) - 0.5) + rough * 0.35 * abs(sin(x * 3.1 + seed));
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y);
  float t = uTime;
  vec2 sky = p + uMouse * vec2(0.035, 0.025) + vec2(0.0, uScroll * 0.12);

  // Night sky, a little lighter near the horizon in the theme colour.
  vec3 col = mix(vec3(0.010, 0.016, 0.032), vec3(0.004, 0.008, 0.018), uv.y);
  col += uA * 0.16 * pow(1.0 - uv.y, 2.5);

  col += vec3(0.85, 0.92, 1.0) * stars(gl_FragCoord.xy + uMouse * 8.0, 46.0, t) * smoothstep(0.25, 0.7, uv.y);
  col += vec3(0.7, 0.8, 1.0) * stars(gl_FragCoord.xy + uMouse * 4.0 + 13.0, 23.0, t * 1.3) * 0.5 * smoothstep(0.3, 0.8, uv.y);

  // Three curtains of light, slowly moving.
  vec3 light = curtain(sky, t, 0.0, 0.50, uC, uB) * 0.95;
  light += curtain(sky * vec2(0.8, 1.0), t * 0.8, 7.3, 0.60, uA, uC) * 0.75;
  light += curtain(sky * vec2(1.3, 1.0), t * 1.1, 13.9, 0.42, mix(uC, vec3(1.0), 0.25), uA) * 0.5;
  col += light * 0.9;
  // A soft glow under the curtains.
  col += (uC * 0.5 + uA * 0.5) * 0.10 * exp(-pow((uv.y - 0.5) * 3.0, 2.0));

  // Mountains: two dark ridges with a rim of light from the sky.
  vec2 m = p + uMouse * vec2(0.012, 0.0);
  float far = ridge(m.x * 1.1, 3.0, 0.26, 0.20);
  float near = ridge(m.x * 0.8 + 0.6, 11.0, 0.13, 0.22);
  vec3 farCol = mix(vec3(0.020, 0.032, 0.055), uA * 0.08, 0.5);
  vec3 nearCol = vec3(0.008, 0.012, 0.022);
  float inFar = smoothstep(0.002, -0.002, m.y - far);
  col = mix(col, farCol + uC * 0.05 * smoothstep(far - 0.12, far, m.y), inFar);
  col += uC * 0.35 * exp(-pow((m.y - far) * 260.0, 2.0)) * inFar * 0.6;
  float inNear = smoothstep(0.002, -0.002, m.y - near);
  col = mix(col, nearCol, inNear);
  col += mix(uC, vec3(1.0), 0.4) * 0.22 * exp(-pow((m.y - near) * 300.0, 2.0)) * inNear;

  // Falling snow in two depths.
  col += vec3(0.9, 0.95, 1.0) * snow(gl_FragCoord.xy, 70.0, 0.35, t) * 0.55;
  col += vec3(0.9, 0.95, 1.0) * snow(gl_FragCoord.xy + 31.0, 38.0, 0.22, t) * 0.3;

  // Vignette, and the bottom fades into the page.
  col *= 1.0 - 0.35 * pow(length((uv - 0.5) * vec2(1.0, 1.2)), 2.2);
  col = mix(col, vec3(0.020, 0.031, 0.051), smoothstep(0.12, 0.0, uv.y));
  gl_FragColor = vec4(col, 1.0);
}`;

const rgb = (hex) => { const n = parseInt(hex.replace('#', ''), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

export function createSky(canvas, colours) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) throw new Error('No WebGL');
  const shader = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = Object.fromEntries(['uRes', 'uTime', 'uScroll', 'uMouse', 'uA', 'uB', 'uC'].map((n) => [n, gl.getUniformLocation(prog, n)]));

  // Colours ease from one theme to the next.
  const now = { a: rgb(colours.a), b: rgb(colours.b), c: rgb(colours.accent) };
  let want = { ...now };
  const mouse = [0, 0], mouseWant = [0, 0];
  let scroll = 0, visible = true, frame = 0, last = performance.now(), time = Math.random() * 100;

  const size = () => {
    const scale = Math.min(devicePixelRatio || 1, 1.5) * (innerWidth > 1600 ? .8 : innerWidth < 760 ? .6 : 1);
    const w = Math.round(canvas.clientWidth * scale), h = Math.round(canvas.clientHeight * scale);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
  };

  const draw = (ms) => {
    frame = 0;
    const dt = Math.min(.05, (ms - last) / 1000); last = ms; time += dt;
    for (const k of ['a', 'b', 'c']) for (let i = 0; i < 3; i++) now[k][i] += (want[k][i] - now[k][i]) * Math.min(1, dt * 2.5);
    mouse[0] += (mouseWant[0] - mouse[0]) * Math.min(1, dt * 3); mouse[1] += (mouseWant[1] - mouse[1]) * Math.min(1, dt * 3);
    size();
    gl.uniform2f(u.uRes, canvas.width, canvas.height);
    gl.uniform1f(u.uTime, time);
    gl.uniform1f(u.uScroll, scroll);
    gl.uniform2f(u.uMouse, mouse[0], mouse[1]);
    gl.uniform3fv(u.uA, now.a); gl.uniform3fv(u.uB, now.b); gl.uniform3fv(u.uC, now.c);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    loop();
  };
  const loop = () => { if (!frame && visible && !document.hidden) frame = requestAnimationFrame(draw); };

  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) { last = performance.now(); loop(); } }).observe(canvas);
  document.addEventListener('visibilitychange', () => { last = performance.now(); loop(); });
  loop();

  return {
    pointer(x, y) { mouseWant[0] = x; mouseWant[1] = -y; },
    scroll(k) { scroll = k; },
    tint(c) { want = { a: rgb(c.a), b: rgb(c.b), c: rgb(c.accent) }; },
  };
}
