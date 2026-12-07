// stray — "Take The Tour": a scroll-driven voxel island, printed as two-ink halftone.
//
// How it works
//  1. The scene renders into a tiny encoding target (2×2 texels per halftone cell):
//       R = light (0..1), G = ink index / 8, B = depth / far.
//  2. A full-screen pass turns every cell into one dot: ink colour from G, dot size from
//     shadow (1 - R), coverage and depth. Sky cells get faint paper dots, like the hero.
//  3. Hearts are drawn on top as crisp SDF point sprites, animated entirely in the vertex
//     shader from one scroll-driven uniform (no per-particle CPU work).
//  4. Scroll position → eased staircase → Catmull-Rom camera path with "holds" per chapter.
// Draw calls per frame: 4 into the target (blocks, players, bots, water share one material),
// 1 halftone pass, 1 heart pass.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.min.js';

const hex = (h) => new THREE.Vector3(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
// ink indices: 1 violet terrain, 2 orange players/bots, 3 ink, 4 water, 5 cream, 6 lemon sand
const INKS = ['#e2e2df', '#524ae9', '#fc5000', '#070607', '#9b978f', '#f7f6f2', '#f2ef89', '#070607'].map(hex);
const VIOLET = 1, ORANGE = 2, INK = 3, WATER = 4, CREAM = 5, SAND = 6;

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

function hash(x, z) {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, z) => vnoise(x, z) * 0.6 + vnoise(x * 2.1 + 5, z * 2.1 + 9) * 0.28 + vnoise(x * 4.3 + 11, z * 4.3 + 3) * 0.12;
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---------------- shaders ---------------- */
const ENC_VERT = /* glsl */`
uniform float uTime, uFar;
uniform vec3 uLight;
varying float vInk, vShade, vDepth;
void main() {
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
    m = m * instanceMatrix;
  #endif
  vec4 wp = m * vec4(position, 1.0);
  vec3 n = normalize(mat3(m) * normal);
  float lam = max(dot(n, uLight), 0.0);
  float ink = 0.0, alb = 1.0;
  #ifdef USE_INSTANCING_COLOR
    ink = instanceColor.r; alb = instanceColor.g;
    if (instanceColor.b > 0.5) lam = 0.86 + 0.14 * sin(wp.x * 0.9 + uTime * 1.6) * sin(wp.z * 0.7 - uTime * 1.1);
  #endif
  vShade = clamp((0.26 + 0.74 * lam) * alb, 0.0, 1.0);
  vInk = ink;
  vec4 mv = viewMatrix * wp;
  vDepth = clamp(-mv.z / uFar, 0.0, 1.0);
  gl_Position = projectionMatrix * mv;
}`;
const ENC_FRAG = /* glsl */`
varying float vInk, vShade, vDepth;
void main() { gl_FragColor = vec4(vShade, vInk, vDepth, 1.0); }`;

const POST_VERT = /* glsl */`void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const POST_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tEnc;
uniform vec2 uGrid;
uniform float uCell;
uniform vec3 uInk[8];
uniform vec3 uSky;
uniform vec3 uPtr;
void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 cell = floor(px / uCell);
  vec2 lc = (px - (cell + 0.5) * uCell) / uCell;
  vec2 tsz = uGrid * 2.0, b = cell * 2.0;
  vec4 s0 = texture2D(tEnc, (b + vec2(0.5, 0.5)) / tsz);
  vec4 s1 = texture2D(tEnc, (b + vec2(1.5, 0.5)) / tsz);
  vec4 s2 = texture2D(tEnc, (b + vec2(0.5, 1.5)) / tsz);
  vec4 s3 = texture2D(tEnc, (b + vec2(1.5, 1.5)) / tsz);
  vec4 pick = vec4(1.0, 0.0, 2.0, 1.0);
  float cov = 0.0, sh = 0.0;
  if (s0.g > 0.06) { cov += 1.0; sh += s0.r; if (s0.b < pick.b) pick = s0; }
  if (s1.g > 0.06) { cov += 1.0; sh += s1.r; if (s1.b < pick.b) pick = s1; }
  if (s2.g > 0.06) { cov += 1.0; sh += s2.r; if (s2.b < pick.b) pick = s2; }
  if (s3.g > 0.06) { cov += 1.0; sh += s3.r; if (s3.b < pick.b) pick = s3; }
  vec2 uv = (cell + 0.5) / uGrid;
  vec2 dp = px - uPtr.xy;
  float swell = 1.0 + uPtr.z * 0.45 * exp(-dot(dp, dp) / (uCell * uCell * 110.0));
  vec3 col = uSky;
  float r;
  if (cov < 0.5) {
    r = 0.07 + 0.2 * smoothstep(0.3, 0.95, length((uv - 0.5) * vec2(1.15, 1.0)) * 1.5);
  } else {
    sh /= cov;
    int k = int(floor(pick.g * 8.0 + 0.5));
    for (int i = 1; i < 8; i++) if (i == k) col = uInk[i];
    r = 0.58 * sqrt(mix(0.16, 1.0, 1.0 - sh) * cov * 0.25) * (1.0 - pick.b * 0.5);
  }
  r = min(r * swell, 0.62);
  float aa = 1.1 / uCell;
  float a = 1.0 - smoothstep(r - aa, r + aa, length(lc));
  gl_FragColor = vec4(mix(uInk[0], col, a), 1.0);
}`;

const HEART_VERT = /* glsl */`
attribute vec4 seed;
attribute float size;
uniform vec3 uFrom, uTo;
uniform float uK, uTime, uPx;
varying float vA;
void main() {
  float d = seed.w * 0.4;
  float k = clamp((uK - 0.12 - d) / 0.5, 0.0, 1.0);
  float e = k * k * (3.0 - 2.0 * k);
  vec3 a = uFrom + (seed.xyz - 0.5) * vec3(0.9, 1.2, 0.9);
  float spin = seed.x * 6.283 + uTime * 2.0;
  vec3 b = uTo + vec3(cos(spin) * 0.35, 0.2 + seed.y * 0.8, sin(spin) * 0.35);
  vec3 m = mix(a, b, 0.5) + vec3((seed.z - 0.5) * 3.0, 2.2 + seed.y * 2.6, (seed.x - 0.5) * 3.0);
  vec3 p = mix(mix(a, m, e), mix(m, b, e), e);
  p += 0.1 * vec3(sin(uTime * 2.3 + seed.y * 30.0), cos(uTime * 1.9 + seed.z * 30.0), sin(uTime * 1.7 + seed.x * 30.0)) * (1.0 - e);
  float pop = smoothstep(0.1 + d * 0.3, 0.18 + d * 0.3, uK);
  vA = pop * (1.0 - smoothstep(0.82, 1.0, k));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = size * uPx * vA / -mv.z;
}`;
const HEART_FRAG = /* glsl */`
precision highp float;
varying float vA;
float dot2(vec2 v) { return dot(v, v); }
float sdHeart(vec2 p) {
  p.x = abs(p.x);
  if (p.y + p.x > 1.0) return sqrt(dot2(p - vec2(0.25, 0.75))) - sqrt(2.0) / 4.0;
  return sqrt(min(dot2(p - vec2(0.0, 1.0)), dot2(p - 0.5 * max(p.x + p.y, 0.0)))) * sign(p.x - p.y);
}
void main() {
  vec2 q = vec2(gl_PointCoord.x - 0.5, 1.0 - gl_PointCoord.y) * 1.5 - vec2(0.0, 0.2);
  float d = sdHeart(q), w = 0.035;
  float edge = 1.0 - smoothstep(0.08 - w, 0.08 + w, d);
  if (edge < 0.01 || vA < 0.01) discard;
  float fill = 1.0 - smoothstep(-w, w, d);
  vec3 c = mix(vec3(0.027, 0.024, 0.027), vec3(1.0, 0.176, 0.227), fill);
  c = mix(c, vec3(1.0, 0.86, 0.86), fill * smoothstep(0.13, 0.0, length(q - vec2(-0.22, 0.82))) * 0.9);
  gl_FragColor = vec4(c, edge * vA);
}`;

/* ---------------- the world ---------------- */
export function start(section, { reduce = false } = {}) {
  const canvas = section.querySelector('.map__gl');
  const track = section.querySelector('.map__track');
  const cards = [...section.querySelectorAll('.mch')];
  const rail = [...section.querySelectorAll('.map__rail li')];
  const hpYou = section.querySelector('[data-hp]'), hpThem = section.querySelector('[data-hp2]'), botsEl = section.querySelector('[data-bots]');
  // telemetry: every figure below is read back from the scene, never invented
  const hud = ['hx', 'hy', 'hz', 'hb', 'hd'].map((k) => section.querySelector(`[data-${k}]`));
  const sign = (n) => (n < 0 ? '-' : '') + String(Math.abs(Math.round(n))).padStart(3, '0');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.autoClear = false;
  renderer.info.autoReset = false;
  const small = matchMedia('(max-width: 860px)').matches;
  const N = small ? 36 : 44, half = N / 2;

  // story spots (world x/z; a column at grid x has its centre at x - half + .5)
  const F = { x: -7, z: 5 }, A = { x: 5, z: -4 }, C = { x: -10, z: -6 };
  const H = new Int8Array(N * N);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const cx = x - half + 0.5, cz = z - half + 0.5;
    const d = Math.hypot(cx, cz * 1.12) / half;
    let h = (fbm(x * 0.13, z * 0.13) * 1.15 + 0.15) * (1 - smooth(0.5, 0.98, d)) * 9;
    const df = Math.hypot(cx - F.x, cz - F.z);
    const da = Math.max(Math.abs(cx - A.x), Math.abs(cz - A.z));
    const dc = Math.max(Math.abs(cx - C.x), Math.abs(cz - C.z));
    if (df < 3.5) h = 4; else if (df < 5.5) h = mix(4, h, (df - 3.5) / 2);
    if (da < 5.5) h = 3; else if (da < 7.5) h = mix(3, h, (da - 5.5) / 2);
    if (dc < 3.5) h = 4; else if (dc < 5) h = mix(4, h, (dc - 3.5) / 1.5);
    H[z * N + x] = Math.max(0, Math.round(h));
  }
  const at = (x, z) => (x < 0 || z < 0 || x >= N || z >= N ? 0 : H[z * N + x]);
  const ground = (wx, wz) => at(Math.floor(wx + half), Math.floor(wz + half));

  // static blocks: [x, y, z, ink, albedo]
  const blocks = [];
  const put = (x, y, z, ink, alb = 1) => blocks.push(x, y, z, ink, alb);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const h = at(x, z); if (h < 2) continue;
    let lo = Math.max(1, Math.min(at(x - 1, z), at(x + 1, z), at(x, z - 1), at(x, z + 1)));
    if (lo > h - 1) lo = h - 1;
    const cx = x - half + 0.5, cz = z - half + 0.5;
    for (let y = lo; y < h; y++) {
      const top = y === h - 1;
      const ink = h === 2 ? SAND : top && h >= 8 ? CREAM : VIOLET;
      put(cx, y + 0.5, cz, ink, top ? 1 : 0.9);
    }
  }
  const R = rng(11);
  // trees
  const treeCount = small ? 16 : 26;
  for (let i = 0, tries = 0; i < treeCount && tries < 600; tries++) {
    const x = Math.floor(R() * N), z = Math.floor(R() * N), h = at(x, z);
    const cx = x - half + 0.5, cz = z - half + 0.5;
    if (h < 3 || h > 7) continue;
    if (Math.hypot(cx - F.x, cz - F.z) < 6.5 || Math.max(Math.abs(cx - A.x), Math.abs(cz - A.z)) < 8 || Math.max(Math.abs(cx - C.x), Math.abs(cz - C.z)) < 5) continue;
    put(cx, h + 0.5, cz, INK, 0.7); put(cx, h + 1.5, cz, INK, 0.7);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      put(cx + dx, h + 2.5, cz + dz, INK, 1);
      if (!dx || !dz) put(cx + dx, h + 3.5, cz + dz, INK, 1);
    }
    i++;
  }
  // a player's cabin: cream walls, a door, an ink roof, and a lookout post
  {
    const gy = 4;
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
      const wall = Math.abs(dx) === 2 || Math.abs(dz) === 2;
      for (let y = 0; y < 3 && wall; y++) if (!(dz === 2 && dx === 0 && y < 2)) put(C.x + dx, gy + y + 0.5, C.z + dz, CREAM, 1);
      put(C.x + dx, gy + 3.5, C.z + dz, INK, 1);
    }
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) put(C.x + dx, gy + 4.5, C.z + dz, INK, 1);
    for (let y = 0; y < 6; y++) put(C.x + 4, gy + y + 0.5, C.z - 3, CREAM, 0.95);
    put(C.x + 4, gy + 6.5, C.z - 3, ORANGE, 1);
  }

  const box = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.ShaderMaterial({
    vertexShader: ENC_VERT, fragmentShader: ENC_FRAG,
    uniforms: { uTime: { value: 0 }, uFar: { value: 150 }, uLight: { value: new THREE.Vector3(0.45, 1, 0.3).normalize() } },
  });
  const ink = (i, k, alb = 1, water = 0) => new THREE.Color(k / 8, alb, water);
  const mkMesh = (count) => { const m = new THREE.InstancedMesh(box, mat, count); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return m; };

  const scene = new THREE.Scene();
  const nb = blocks.length / 5;
  const world = mkMesh(nb);
  world.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  const _m = new THREE.Matrix4(), _l = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  for (let i = 0; i < nb; i++) {
    const o = i * 5;
    _m.makeTranslation(blocks[o], blocks[o + 1], blocks[o + 2]);
    world.setMatrixAt(i, _m);
    world.setColorAt(i, ink(i, blocks[o + 3], blocks[o + 4]));
  }
  scene.add(world);

  const water = mkMesh(1);
  _m.compose(_p.set(0, 1.4, 0), _q.identity(), _s.set(N * 2.6, 0.2, N * 2.6));
  water.setMatrixAt(0, _m); water.setColorAt(0, ink(0, WATER, 1, 1));
  scene.add(water);

  // figures: legs, torso, head, left arm, right arm
  const PARTS = 5;
  const players = mkMesh(PARTS * 2);
  const colours = [[INK, ORANGE, CREAM, ORANGE, ORANGE], [INK, INK, CREAM, INK, INK]];
  colours.forEach((c, f) => c.forEach((k, j) => players.setColorAt(f * PARTS + j, ink(0, k, 1))));
  scene.add(players);
  const BOTS = 100;
  const bots = mkMesh(BOTS * 2);
  for (let i = 0; i < BOTS; i++) { bots.setColorAt(i * 2, ink(0, ORANGE, 1)); bots.setColorAt(i * 2 + 1, ink(0, INK, 1)); }
  scene.add(bots);

  const base = new THREE.Matrix4();
  function local(x, y, z, sx, sy, sz, rx = 0, pivotY = 0) {
    // part box centred at (x, y, z); optional swing rx around a pivot at height pivotY
    if (!rx) return _l.compose(_p.set(x, y, z), _q.identity(), _s.set(sx, sy, sz));
    _l.makeTranslation(x, pivotY, z);
    _m.makeRotationX(rx); _l.multiply(_m);
    _m.compose(_p.set(0, y - pivotY, 0), _q.identity(), _s.set(sx, sy, sz)); _l.multiply(_m);
    return _l;
  }
  function figure(mesh, i0, x, y, z, yaw, { fall = 0, scale = 1, swingL = 0, swingR = 0 } = {}) {
    _e.set(-fall, yaw, 0, 'YXZ'); _q.setFromEuler(_e);
    base.compose(_p.set(x, y, z), _q, _s.set(scale, scale, scale));
    // local() may use _m as scratch, but it finishes before multiplyMatrices writes _m
    mesh.setMatrixAt(i0, _m.multiplyMatrices(base, local(0, 0.4, 0, 0.5, 0.8, 0.3)));
    mesh.setMatrixAt(i0 + 1, _m.multiplyMatrices(base, local(0, 1.15, 0, 0.62, 0.7, 0.34)));
    mesh.setMatrixAt(i0 + 2, _m.multiplyMatrices(base, local(0, 1.75, 0, 0.5, 0.5, 0.5)));
    mesh.setMatrixAt(i0 + 3, _m.multiplyMatrices(base, local(-0.42, 1.12, 0, 0.2, 0.66, 0.22, swingL, 1.45)));
    mesh.setMatrixAt(i0 + 4, _m.multiplyMatrices(base, local(0.42, 1.12, 0, 0.2, 0.66, 0.22, swingR, 1.45)));
  }

  // hearts: one big one and a swarm
  const HN = small ? 46 : 70;
  const hg = new THREE.BufferGeometry();
  const seeds = new Float32Array(HN * 4), sizes = new Float32Array(HN);
  for (let i = 0; i < HN; i++) {
    seeds.set(i ? [R(), R(), R(), R()] : [0.5, 0.5, 0.5, 0], i * 4);
    sizes[i] = i ? 0.22 + R() * 0.28 : 1.0;
  }
  hg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(HN * 3), 3));
  hg.setAttribute('seed', new THREE.BufferAttribute(seeds, 4));
  hg.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
  const killer = new THREE.Vector3(F.x + 1.6, 4, F.z), victim = new THREE.Vector3(F.x - 1.6, 4, F.z);
  const heartMat = new THREE.ShaderMaterial({
    vertexShader: HEART_VERT, fragmentShader: HEART_FRAG, transparent: true, depthTest: false, depthWrite: false,
    uniforms: { uFrom: { value: victim.clone().add(new THREE.Vector3(0, 1.3, 0)) }, uTo: { value: killer.clone().add(new THREE.Vector3(0, 1.4, 0)) }, uK: { value: 0 }, uTime: { value: 0 }, uPx: { value: 800 } },
  });
  const hearts = new THREE.Points(hg, heartMat); hearts.frustumCulled = false;
  const heartScene = new THREE.Scene(); heartScene.add(hearts);

  // halftone pass
  const rt = new THREE.WebGLRenderTarget(2, 2, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true, generateMipmaps: false });
  const post = new THREE.ShaderMaterial({
    vertexShader: POST_VERT, fragmentShader: POST_FRAG, depthTest: false, depthWrite: false,
    uniforms: { tEnc: { value: rt.texture }, uGrid: { value: new THREE.Vector2(1, 1) }, uCell: { value: 7 }, uInk: { value: INKS }, uSky: { value: hex('#c9c5bd') }, uPtr: { value: new THREE.Vector3(-1e4, -1e4, 0) } },
  });
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const quad = new THREE.Mesh(tri, post); quad.frustumCulled = false;
  const postScene = new THREE.Scene(); postScene.add(quad);
  const flat = new THREE.OrthographicCamera();

  const camera = new THREE.PerspectiveCamera(35, 1, 0.5, 300);
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  let posCurve, lookCurve;
  function buildPath(aspect) {
    const far = clamp(1.2 / aspect, 1, 1.55), near = clamp(1.0 / aspect, 1, 1.45);
    // portrait: the chapter card owns the lower half, so drop the aim and let the subject ride high
    const bias = -3.2 * clamp((1.25 - aspect) / 0.6);
    const Fp = v(F.x, 4, F.z), Ap = v(A.x, 3, A.z);
    const K = [v(34, 30, 40).multiplyScalar(far), Fp.clone().add(v(8, 10, 11).multiplyScalar(near)), Ap.clone().add(v(-11, 12, 13).multiplyScalar(near)), v(-28, 50, 32).multiplyScalar(far)];
    const L = [v(0, 3 + bias, 0), Fp.clone().add(v(0, 2.4 + bias, 0)), Ap.clone().add(v(0, 1.6 + bias, 0)), v(0, bias, 0)];
    const mid = (a, b, lift) => a.clone().lerp(b, 0.5).add(v(0, lift, 0));
    posCurve = new THREE.CatmullRomCurve3([K[0], mid(K[0], K[1], 4), K[1], mid(K[1], K[2], 7), K[2], mid(K[2], K[3], 6), K[3]], false, 'catmullrom', 0.5);
    lookCurve = new THREE.CatmullRomCurve3([L[0], mid(L[0], L[1], 0), L[1], mid(L[1], L[2], 0), L[2], mid(L[2], L[3], 0), L[3]], false, 'catmullrom', 0.5);
  }

  let cols = 1, rows = 1, dpr = 1, W = 0, Hh = 0;
  function resize() {
    W = canvas.clientWidth; Hh = canvas.clientHeight; if (!W || !Hh) return;
    dpr = Math.min(devicePixelRatio || 1, 1.5); // halftone dots don't need 2x, and this is a fill-bound pass
    renderer.setPixelRatio(dpr); renderer.setSize(W, Hh, false);
    const cell = W < 600 ? 6 : 7;
    cols = Math.ceil(W / cell); rows = Math.ceil(Hh / cell);
    rt.setSize(cols * 2, rows * 2);
    post.uniforms.uGrid.value.set(cols, rows); post.uniforms.uCell.value = cell * dpr;
    camera.aspect = W / Hh; camera.updateProjectionMatrix();
    heartMat.uniforms.uPx.value = Hh * dpr / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    buildPath(camera.aspect);
    dirty = true;
  }
  let dirty = true;
  new ResizeObserver(resize).observe(canvas);

  // pointer: halftone swell + a little parallax
  const ptr = { x: 0, y: 0, k: 0, tx: 0, ty: 0, on: false };
  canvas.parentElement.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    ptr.x = (e.clientX - r.left) * dpr; ptr.y = (r.bottom - e.clientY) * dpr;
    ptr.tx = (e.clientX - r.left) / r.width - 0.5; ptr.ty = (e.clientY - r.top) / r.height - 0.5; ptr.on = true;
  });
  canvas.parentElement.addEventListener('pointerleave', () => { ptr.on = false; ptr.tx = ptr.ty = 0; });

  // chapters
  let chapter = -1;
  function setChapter(c) {
    if (c === chapter) return; chapter = c;
    cards.forEach((el, i) => el.classList.toggle('is-on', i === c));
    rail.forEach((el, i) => el.classList.toggle('is-on', i === c));
  }
  const progress = () => { const r = track.getBoundingClientRect(); return clamp(-r.top / Math.max(1, r.height - innerHeight)); };

  const look = new THREE.Vector3(), camPos = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
  const light = mat.uniforms.uLight.value;
  let pS = progress(), lastP = -1, t0 = performance.now(), last = t0, visible = false, raf = 0, hpShown = '', botsShown = -1;

  function frame(now) {
    raf = 0; if (!visible) return;
    raf = requestAnimationFrame(frame);
    if (document.hidden) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const time = reduce ? 0 : (now - t0) / 1000;
    const p = progress();
    pS = reduce ? p : pS + (p - pS) * (1 - Math.exp(-dt * 5));
    ptr.k += ((ptr.on && !reduce ? 1 : 0) - ptr.k) * (1 - Math.exp(-dt * 6));
    if (reduce && Math.abs(pS - lastP) < 1e-4 && !dirty) return;
    lastP = pS; dirty = false;

    setChapter(p < 1 / 6 ? 0 : p < 0.5 ? 1 : p < 5 / 6 ? 2 : 3);

    // camera: eased staircase, so it holds on each chapter
    const f = pS * 3, i = Math.min(2, Math.floor(f)), t = (i + smooth(0.25, 0.75, f - i)) / 3;
    posCurve.getPoint(t, camPos); lookCurve.getPoint(t, look);
    camera.position.copy(camPos);
    camera.lookAt(look);
    right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
    const drift = reduce ? 0 : 1;
    camera.position.addScaledVector(right, (ptr.tx * 1.6 + Math.sin(time * 0.31) * 0.5) * drift).addScaledVector(up, (-ptr.ty * 1.0 + Math.sin(time * 0.23) * 0.35) * drift);
    camera.lookAt(look);

    // chapter 2: the fight, then the heart moves
    const uK = smooth(0.27, 0.41, pS);
    const fight = time * 7;
    figure(players, 0, killer.x, 4, killer.z, -Math.PI / 2, { scale: 1.5, swingR: uK < 0.15 ? -1.2 - Math.sin(fight) * 0.9 : -0.3, swingL: Math.sin(time * 2) * 0.1 });
    const fall = smooth(0.12, 0.3, uK) * Math.PI / 2;
    const gone = 1 - smooth(0.45, 0.6, uK);
    figure(players, PARTS, victim.x, 4 - smooth(0.3, 0.6, uK) * 0.3, victim.z, Math.PI / 2, { fall, scale: Math.max(0.001, gone * 1.5), swingR: uK < 0.12 ? -1 - Math.sin(fight + 2) * 0.8 : 0.4, swingL: 0.2 });
    players.instanceMatrix.needsUpdate = true;
    heartMat.uniforms.uK.value = uK; heartMat.uniforms.uTime.value = time;
    hearts.visible = uK > 0.001 && uK < 0.999;
    const hp = uK > 0.85 ? '11|0' : '10|1';
    if (hp !== hpShown) { hpShown = hp; const [a, b] = hp.split('|'); if (hpYou) hpYou.textContent = a; if (hpThem) hpThem.textContent = b; }

    // chapter 3: a hundred bots rise out of the ground
    const uA = smooth(0.58, 0.74, pS);
    const yaw = Math.atan2(-9, 12);
    for (let b = 0; b < BOTS; b++) {
      const r = Math.floor(b / 10), c = b % 10;
      const d = (r + c) / 18 * 0.6;
      const s = clamp((uA - d) / 0.4);
      const back = s < 1 ? 1 + 2.4 * Math.pow(s - 1, 3) + 1.4 * Math.pow(s - 1, 2) : 1; // ease-out-back
      const x = A.x - 4.5 + c, z = A.z - 4.5 + r;
      const y = 3 - (1 - back) * 1.9 + (s >= 1 ? Math.abs(Math.sin(time * 6 + b * 0.7)) * 0.08 : 0);
      const sc = Math.max(0.001, s);
      _e.set(0, yaw + Math.sin(time + b) * 0.08 * s, 0); _q.setFromEuler(_e);
      base.compose(_p.set(x, y, z), _q, _s.set(sc, sc, sc));
      bots.setMatrixAt(b * 2, _m.multiplyMatrices(base, local(0, 0.75, 0, 0.55, 1.5, 0.32)));
      bots.setMatrixAt(b * 2 + 1, _m.multiplyMatrices(base, local(0, 1.75, 0, 0.5, 0.5, 0.5)));
    }
    bots.instanceMatrix.needsUpdate = true;
    const n = Math.round(uA * 100);
    if (n !== botsShown && botsEl) { botsShown = n; botsEl.textContent = n; }

    // chapter 4: the sun crosses, the world stays
    const sun = 0.6 + smooth(0.8, 1, pS) * Math.PI * 1.25 + time * 0.03;
    light.set(Math.cos(sun), 1.15, Math.sin(sun) * 0.65).normalize();
    mat.uniforms.uTime.value = time;

    post.uniforms.uPtr.value.set(ptr.x, ptr.y, ptr.k);
    renderer.info.reset();   // autoReset is off, so this counts the whole frame, not the last pass
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0xff00ff, 1); // R=1 light, G=0 no ink, B=1 far
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(postScene, flat);
    if (hearts.visible) renderer.render(heartScene, camera);

    if (hud[0] && (hudAt = (hudAt + 1) % 6) === 0) {
      const p = camera.position;
      hud[0].textContent = sign(p.x); hud[1].textContent = sign(p.y); hud[2].textContent = sign(p.z);
      hud[3].textContent = String(n).padStart(3, '0');
      hud[4].textContent = calls;   // what the last full frame actually cost
    }
    calls = renderer.info.render.calls;
  }
  let hudAt = 0, calls = 0;

  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }, { rootMargin: '120px 0px' });
  io.observe(track);
  resize();
  section.classList.add('is-live');
  return { renderer, info: () => renderer.info };
}
