// A small block world drawn live in the browser: snowy hills, spruce trees, a frozen lake and falling snow.
// Everything here is made in code (no screenshots). Used behind the hero and in the in-game section.
import * as THREE from './vendor/three.module.min.js';

const SIZE = 120;
const WATER = 7;

/* ---------- noise ---------- */
function makeNoise(seed) {
  const hash = (x, y) => {
    let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  const smooth = (t) => t * t * (3 - 2 * t);
  const value = (x, y) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = smooth(x - x0), fy = smooth(y - y0);
    const a = hash(x0, y0), b = hash(x0 + 1, y0), c = hash(x0, y0 + 1), d = hash(x0 + 1, y0 + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  return (x, y) => {
    let sum = 0, amp = 1, freq = 1, norm = 0;
    for (let o = 0; o < 4; o++) { sum += value(x * freq, y * freq) * amp; norm += amp; amp *= .5; freq *= 2; }
    return sum / norm;
  };
}

/* ---------- pixel textures, painted in code ---------- */
const TILES = ['snow', 'snowSide', 'dirt', 'stone', 'ice', 'log', 'logTop', 'leaves'];
function atlas() {
  const c = document.createElement('canvas');
  c.width = 16 * TILES.length; c.height = 16;
  const g = c.getContext('2d');
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const paint = (i, colors, fn) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const pick = fn ? fn(x, y) : colors[Math.floor(rnd() * colors.length)];
      g.fillStyle = pick; g.fillRect(i * 16 + x, y, 1, 1);
    }
  };
  const any = (list) => list[Math.floor(rnd() * list.length)];
  paint(0, ['#f4f8fc', '#eef4fa', '#e6eef7', '#ffffff', '#dde8f3']);
  paint(1, null, (x, y) => (y < 3 + (x * 7 % 3 === 0 ? 1 : 0) ? any(['#f4f8fc', '#e8f0f8', '#ffffff']) : any(['#7a5a3c', '#6b4d33', '#86654a', '#5e432c'])));
  paint(2, ['#7a5a3c', '#6b4d33', '#86654a', '#5e432c', '#735339']);
  paint(3, ['#8a8f96', '#7d8289', '#969ba1', '#6f747a', '#8f949a']);
  paint(4, null, (x, y) => ((x + y) % 7 === 0 || (x - y + 16) % 11 === 0 ? '#e8f6ff' : any(['#a9d6f5', '#9ccdf0', '#b5dcf7', '#a2d1f2'])));
  paint(5, null, (x) => (x % 4 === 0 ? '#3b2817' : any(['#5a3d22', '#4f351d', '#634428'])));
  paint(6, null, (x, y) => { const r = Math.hypot(x - 7.5, y - 7.5); return r > 6.5 ? '#4f351d' : (Math.floor(r) % 2 ? '#9c7a4e' : '#87663e'); });
  paint(7, null, () => (rnd() < .12 ? '#e9f1f8' : any(['#2f4d34', '#284430', '#365a3c', '#213a28'])));
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ---------- geometry ---------- */
const FACES = {
  px: { n: [1, 0, 0], v: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], shade: .78 },
  nx: { n: [-1, 0, 0], v: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], shade: .7 },
  pz: { n: [0, 0, 1], v: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: .86 },
  nz: { n: [0, 0, -1], v: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], shade: .64 },
  py: { n: [0, 1, 0], v: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], shade: 1 },
  ny: { n: [0, -1, 0], v: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: .5 },
};

class Builder {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  face(x, y, z, dir, tile, tint = 1) {
    const f = FACES[dir];
    const base = this.p.length / 3;
    const u0 = tile / TILES.length + .0005, u1 = (tile + 1) / TILES.length - .0005;
    const uvs = [[u0, 0], [u1, 0], [u1, 1], [u0, 1]];
    const k = f.shade * tint;
    for (let j = 0; j < 4; j++) {
      const v = f.v[j];
      this.p.push(x + v[0], y + v[1], z + v[2]);
      this.n.push(...f.n);
      this.uv.push(...uvs[j]);
      this.c.push(k, k, k);
    }
    this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  mesh(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    return new THREE.Mesh(g, material);
  }
}

function buildWorld(seed) {
  const noise = makeNoise(seed), detail = makeNoise(seed + 9);
  const H = new Int16Array(SIZE * SIZE);
  const at = (x, z) => (x < 0 || z < 0 || x >= SIZE || z >= SIZE ? -99 : H[z * SIZE + x]);
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const n = noise(x / 38, z / 38), d = detail(x / 12, z / 12);
    // A bowl in the middle holds the frozen lake; hills rise around it.
    const dist = Math.hypot(x - SIZE * .55, z - SIZE * .5) / (SIZE * .5);
    let h = 6 + n * 13 + d * 2.5 + Math.max(0, dist - .45) * 9 - Math.max(0, .3 - dist) * 16;
    H[z * SIZE + x] = Math.max(2, Math.round(h));
  }
  const land = new Builder(), ice = new Builder();
  let s = seed * 31 + 1;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const tiles = (y, top) => (y === top ? 1 : top - y < 4 ? 2 : 3);
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const h = at(x, z);
    const jitter = .9 + rnd() * .14;
    land.face(x, h, z, 'py', h > 19 && rnd() < .4 ? 3 : 0, jitter);
    for (const [dir, nx, nz] of [['px', x + 1, z], ['nx', x - 1, z], ['pz', x, z + 1], ['nz', x, z - 1]]) {
      const nh = at(nx, nz);
      if (nh === -99) continue;
      for (let y = Math.max(nh + 1, h - 6); y <= h; y++) land.face(x, y, z, dir, tiles(y, h), jitter);
    }
    if (h < WATER) ice.face(x, WATER - .1, z, 'py', 4, .95 + rnd() * .05);
  }
  // Spruce trees.
  const solid = new Set();
  const key = (x, y, z) => x + ',' + y + ',' + z;
  const trees = [];
  for (let z = 3; z < SIZE - 3; z++) for (let x = 3; x < SIZE - 3; x++) {
    const h = at(x, z);
    if (h <= WATER + 1 || h > 20 || rnd() > .009) continue;
    if (trees.some(([tx, tz]) => Math.abs(tx - x) < 4 && Math.abs(tz - z) < 4)) continue;
    trees.push([x, z]);
    const tall = 5 + Math.floor(rnd() * 4);
    const blocks = [];
    for (let y = 1; y <= tall; y++) blocks.push([x, h + y, z, 5]);
    const layers = [[tall - 4, 2], [tall - 3, 1], [tall - 2, 2], [tall - 1, 1], [tall, 1], [tall + 1, 0]];
    for (const [ly, r] of layers) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.abs(dx) + Math.abs(dz) > r + (r > 1 ? 1 : 0)) continue;
      if (dx === 0 && dz === 0 && ly <= tall) continue;
      blocks.push([x + dx, h + ly, z + dz, 7]);
    }
    for (const b of blocks) solid.add(key(b[0], b[1], b[2]));
    for (const [bx, by, bz, t] of blocks) {
      for (const dir of Object.keys(FACES)) {
        const n = FACES[dir].n;
        if (solid.has(key(bx + n[0], by + n[1], bz + n[2]))) continue;
        const tile = t === 5 && (dir === 'py' || dir === 'ny') ? 6 : (t === 7 && dir === 'py' ? 0 : t);
        land.face(bx, by, bz, dir, tile, .92);
      }
    }
  }
  return { land, ice, at };
}

/* ---------- the scene ---------- */
export function createWorld(canvas, { mode = 'fly', seed = 4 } = {}) {
  const still = false;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mode === 'fly' ? 1.25 : 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const fogColor = new THREE.Color('#0b1626');
  scene.fog = new THREE.Fog(fogColor, mode === 'fly' ? 34 : 20, mode === 'fly' ? 120 : 70);
  const camera = new THREE.PerspectiveCamera(mode === 'fly' ? 58 : 72, 1, .1, 300);

  const texture = atlas();
  const { land, ice, at } = buildWorld(seed);
  scene.add(land.mesh(new THREE.MeshLambertMaterial({ map: texture, vertexColors: true })));
  scene.add(ice.mesh(new THREE.MeshLambertMaterial({ map: texture, vertexColors: true, transparent: true, opacity: .82, emissive: new THREE.Color('#1b3a55'), emissiveIntensity: .35 })));

  const hemi = new THREE.HemisphereLight('#cfe4ff', '#2a3444', 1.6);
  const sun = new THREE.DirectionalLight('#ffd9b8', 1.5);
  sun.position.set(-60, 80, 40);
  scene.add(hemi, sun);

  // Falling snow.
  const FLAKES = mode === 'fly' ? 1400 : 700;
  const flakeGeo = new THREE.BufferGeometry();
  const flakePos = new Float32Array(FLAKES * 3), flakeSpeed = new Float32Array(FLAKES);
  for (let i = 0; i < FLAKES; i++) {
    flakePos[i * 3] = Math.random() * 60 - 30; flakePos[i * 3 + 1] = Math.random() * 30; flakePos[i * 3 + 2] = Math.random() * 60 - 30;
    flakeSpeed[i] = .6 + Math.random() * 1.2;
  }
  flakeGeo.setAttribute('position', new THREE.BufferAttribute(flakePos, 3));
  const flakeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d'); const r = g.createRadialGradient(8, 8, 0, 8, 8, 8); r.addColorStop(0, '#fff'); r.addColorStop(1, '#fff0'); g.fillStyle = r; g.fillRect(0, 0, 16, 16); return new THREE.CanvasTexture(c); })();
  const flakes = new THREE.Points(flakeGeo, new THREE.PointsMaterial({ size: mode === 'fly' ? .22 : .12, map: flakeTex, transparent: true, opacity: .85, depthWrite: false, fog: true }));
  scene.add(flakes);

  const ground = (x, z) => Math.max(WATER, at(Math.round(x), Math.round(z)));
  const center = new THREE.Vector3(SIZE * .55, 10, SIZE * .5);
  let pointerX = 0, pointerY = 0, lift = 0;
  const camPos = new THREE.Vector3(), look = new THREE.Vector3();
  const state = { x: 0, y: 0, z: 0, fps: 0 };

  function place(t) {
    if (mode === 'fly') {
      const a = t * .018 + .6;
      const r = 44 + Math.sin(t * .05) * 4;
      camPos.set(center.x + Math.cos(a) * r, 0, center.z + Math.sin(a) * r);
      camPos.y = Math.max(ground(camPos.x, camPos.z) + 15, 28) + Math.sin(t * .11) * 1.5 + lift * 14;
      look.set(center.x + Math.cos(a + 2.2) * 30, camPos.y - 10 - lift * 8, center.z + Math.sin(a + 2.2) * 30);
      camPos.x += pointerX * 3; camPos.y += pointerY * -2;
    } else {
      // Walking slowly across the snow, head bobbing a little, like a player.
      const a = t * .03;
      const x = center.x + Math.cos(a) * 26, z = center.z + Math.sin(a * .9) * 22;
      let top = 0; for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) top = Math.max(top, ground(x + dx, z + dz));
      const target = top + 1.9 + Math.abs(Math.sin(t * 3.2)) * .06;
      camPos.set(x, camPos.y ? camPos.y + (target - camPos.y) * .08 : target, z);
      const dir = a + Math.PI / 2;
      look.set(x + Math.cos(dir) * 10 + pointerX * 4, camPos.y - .6 - pointerY * 2, z + Math.sin(dir * .9) * 10);
    }
    camera.position.copy(camPos);
    camera.lookAt(look);
    state.x = camPos.x - SIZE / 2; state.y = camPos.y; state.z = camPos.z - SIZE / 2;
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  let visible = true, last = performance.now(), t = 8, frames = 0, fpsAt = last;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { last = performance.now(); loop(); } });
  let running = false;
  function frame(now) {
    running = false;
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    t += dt;
    place(t);
    const p = flakes.geometry.attributes.position.array;
    for (let i = 0; i < FLAKES; i++) {
      p[i * 3 + 1] -= flakeSpeed[i] * dt * 2.2;
      p[i * 3] += Math.sin(t + i) * dt * .3;
      if (p[i * 3 + 1] < -8) p[i * 3 + 1] = 22;
    }
    flakes.position.set(camPos.x, camPos.y - 8, camPos.z);
    flakes.geometry.attributes.position.needsUpdate = true;
    renderer.render(scene, camera);
    frames++;
    if (now - fpsAt > 500) { state.fps = Math.round(frames * 1000 / (now - fpsAt)); frames = 0; fpsAt = now; }
    if (!still) loop();
  }
  function loop() { if (running || !visible || document.hidden) return; running = true; requestAnimationFrame(frame); }
  loop();

  return {
    state,
    pointer(x, y) { pointerX = x; pointerY = y; },
    scroll(k) { lift = k; },
    tint(color) { fogColor.set(color); scene.fog.color.copy(fogColor); },
  };
}
