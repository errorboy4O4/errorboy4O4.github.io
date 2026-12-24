// DineFlow: a restaurant in miniature. An order leaves the table, is approved, cooked, served and billed.
import { THREE, P, clamp, lerp, seg, smooth, inOut, outBack, outExpo, pulse, random, glow, setGlow, many, mesh, panel, label, wire, dust, FONT, VIEW } from '../kit.js';

const PI = Math.PI;
const C = {
  cream: 0xf3e3cc, paper: 0xe2dbd2, wood: 0xa8683a, oak: 0xc88a52, dark: 0x5a3422, navy: 0x2b3270, indigo: 0x4a41b8, plum: 0x6d3f73,
  leaf: 0x3f7d58, leaf2: 0x63a06b, pot: 0x9a5a38, stone: 0x474a72, brass: 0xe0aa58, steel: 0xb9c0d6, mustard: 0xcc842c, teal: 0x2f8c94, night: 0x1c2148,
  skin: [0xdba37a, 0xc08457, 0xa1673f, 0xe8b88f, 0xa86c45], hair: [0x1f1416, 0x4a2a1c, 0x17121c, 0x5c3320, 0x2c1c1a],
};

/* ---- one draw call per batch: many small shapes, each with its own colour ---- */
const M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), E3 = new THREE.Euler(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3();
class Batch {
  parts = [];
  add(geometry, color, x = 0, y = 0, z = 0, { rx = 0, ry = 0, rz = 0, s = 1, sx = s, sy = s, sz = s } = {}) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(M4.compose(V1.set(x, y, z), Q4.setFromEuler(E3.set(rx, ry, rz)), V2.set(sx, sy, sz)));
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.parts.push(g);
    return this;
  }
  box(w, h, d, color, x, y, z, o = {}) {
    const r = o.r ?? 0.03;
    return this.add(r ? new THREE.RoundedBoxGeometry(w, h, d, o.seg ?? 1, Math.min(r, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d), color, x, y, z, o);
  }
  tube(r0, r1, h, color, x, y, z, o = {}) { return this.add(new THREE.CylinderGeometry(r0, r1, h, o.n ?? 16), color, x, y, z, o); }
  ball(r, color, x, y, z, o = {}) { return this.add(new THREE.SphereGeometry(r, o.n ?? 12, o.m ?? 8), color, x, y, z, o); }
  /** Rounded stick between two points. */
  stick(a, b, r, color) {
    const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), len = d.length();
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    return this.add(new THREE.CapsuleGeometry(r, len, 2, 8), color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, { rx: e.x, ry: e.y, rz: e.z });
  }
  /** Copy everything from another batch, moved. */
  put(other, x, y, z, ry = 0, s = 1) {
    M4.compose(V1.set(x, y, z), Q4.setFromEuler(E3.set(0, ry, 0)), V2.set(s, s, s));
    for (const g of other.parts) this.parts.push(g.clone().applyMatrix4(M4));
    return this;
  }
  mesh(material, o) { return mesh(THREE.mergeGeometries(this.parts), material, o); }
}
const lathe = (pts, n = 28, from = 0, len = PI * 2) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n, from, len);

/* ---- surfaces. Big plain ones skip the reflection lookup, the dearest part of a pixel, and get the studio's tint by direction instead ---- */
const tinted = (m) => {
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      vec3 wn = inverseTransformDirection(normal, viewMatrix), w2 = wn * wn;
      totalEmissiveRadiance += diffuseColor.rgb * (vec3(.2) * (wn.y > 0. ? w2.y : 0.) + (wn.x > 0. ? vec3(.03, .2, .26) : vec3(.12, .09, .36)) * w2.x + vec3(.075, .08, .1) * w2.z);`);
  };
  return m;
};
const MATTE = tinted(new THREE.MeshLambertMaterial({ vertexColors: true }));
const TOY = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0 });
const SHINE = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.27, metalness: 0.85 });

const late = (m, n) => { m.renderOrder = n; return m; };
/** Takes shadows but throws none. */
const quiet = (m) => { m.castShadow = false; return m; };

/* ---- people: vinyl figures, facing +z ---- */
const shade = (c, k) => new THREE.Color(c).multiplyScalar(k);
const blend = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k);
const table = (keys, v) => { // smooth reading between listed values
  let i = 0;
  while (i < keys.length - 2 && v > keys[i + 1][0]) i++;
  return lerp(keys[i][1], keys[i + 1][1], smooth(seg(v, keys[i][0], keys[i + 1][0])));
};
/** Sheet of cols x rows points; at(u, v) gives each one. */
function sheet(cols, rows, at, around = false, inside = false) {
  const pos = [], ix = [], w = around ? cols : cols + 1;
  for (let j = 0; j <= rows; j++) for (let i = 0; i < w; i++) pos.push(...at(i / cols, j / rows));
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * w + i, b = j * w + (i + 1) % w; inside ? ix.push(a, a + w, b, b, a + w, b + w) : ix.push(a, b, a + w, b, b + w, a + w); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

const TORSO = [[0, 0.17], [0.05, 0.186], [0.2, 0.19], [0.32, 0.18], [0.45, 0.2], [0.53, 0.196], [0.6, 0.165], [0.66, 0.1], [0.7, 0.066], [0.74, 0.06]], FLAT = 0.86;
/** A figure's trunk. Everything worn is a patch lying on the same surface, so edges stay clean. */
class Body extends Batch {
  constructor({ coat, seated = false, from = 0 }) {
    super();
    this.up = seated ? 0.4 : 0; this.k = seated ? 0.82 : 1; this.top = this.up + 0.74 * this.k;
    this.add(sheet(20, 10, (u, v) => this.on(u * 6.2832, lerp(from, 0.74, v)), true), coat);
  }
  on(a, y, off = 0) { const r = table(TORSO, y) + off; return [Math.sin(a) * r, this.up + y * this.k, Math.cos(a) * r * FLAT]; }
  wear(color, y0, y1, left, right, { off = 0.007, m = 8, n = 6 } = {}) {
    const f = (e, y) => (typeof e === 'function' ? e(y) : e);
    return this.add(sheet(n, m, (u, v) => { const y = lerp(y0, y1, v); return this.on(lerp(f(left, y), f(right, y), u), y, off); }), color);
  }
  button(a, y, color, r = 0.014) { return this.ball(r, color, ...this.on(a, y, 0.01), { n: 8, m: 6 }); }
  neck(skin) { return this.tube(0.062, 0.066, 0.12, shade(skin, 0.9), 0, this.top, 0, { n: 14 }); }
  /** Two folded collar points around an open neck. */
  collar(color, size = 1) {
    for (const s of [-1, 1]) this.box(0.1 * size, 0.055, 0.02, color, s * 0.052, this.top - 0.045, 0.074, { r: 0.008, rx: -0.62, ry: s * 0.42, rz: -s * 0.5 });
    return this.add(new THREE.TorusGeometry(0.072, 0.02, 6, 18), color, 0, this.top - 0.022, 0, { rx: PI / 2 });
  }
}
/** Rounded pipe along a segment, thickness r. */
const between = (b, a, c, t0, t1, r, color) => {
  const q = (t) => a.map((x, i) => lerp(x, c[i], t));
  const p0 = q(t0), p1 = q(t1), d = new THREE.Vector3(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]), len = d.length();
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return b.tube(r, r, len, color, (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2, { rx: e.x, ry: e.y, rz: e.z, n: 12 });
};
/** Sleeve, cuff and a hand with a thumb. `curl` closes the hand round what it holds. */
function arm(b, side, from, hand, { sleeve, cuff, skin, curl = false, elbow, bare = false }) {
  const e = elbow ?? [side * 0.27, (from[1] + hand[1]) / 2 - 0.07, (from[2] + hand[2]) * 0.42], wrist = hand.map((x, i) => lerp(e[i], x, 0.86));
  b.stick(from, e, 0.057, sleeve).stick(e, wrist, bare ? 0.04 : 0.049, bare ? skin : sleeve);
  if (bare) between(b, e, hand, 0, 0.16, 0.061, cuff); else between(b, e, hand, 0.7, 0.86, 0.056, cuff);
  b.ball(1, skin, ...hand, { n: 12, m: 8, sx: 0.046, sy: curl ? 0.048 : 0.034, sz: curl ? 0.046 : 0.058 });
  b.stick([hand[0] - side * 0.032, hand[1] + 0.016, hand[2] - 0.006], [hand[0] - side * 0.046, hand[1] + (curl ? 0.044 : 0.012), hand[2] + 0.034], 0.0165, skin);
  return b;
}

/* heads: centre at the origin */
const HR = 0.2, onHead = (a, e, r = HR) => [Math.sin(a) * Math.cos(e) * r, Math.sin(e) * r, Math.cos(a) * Math.cos(e) * r * 0.97];
/** Wraps a flat feature round the head, so nothing sticks out in profile. */
const wrap = (g, R = HR) => { const a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i); a.setZ(i, a.getZ(i) + Math.sqrt(Math.max(0, R * R - x * x - y * y)) - R); } g.computeVertexNormals(); return g; };
/** Hair as a shell whose edge follows a drawn hairline: degrees round from the front, degrees down from the crown. */
const LINES = {
  short: [[0, 50], [34, 52], [52, 66], [64, 96], [78, 101], [90, 82], [108, 88], [126, 116], [180, 126]],
  tied: [[0, 46], [30, 50], [58, 70], [84, 84], [104, 96], [130, 118], [180, 128]],
  bob: [[0, 49], [28, 53], [48, 72], [58, 124], [100, 136], [180, 140]],
  beard: [[0, 47], [22, 50], [46, 70], [66, 88], [80, 92], [96, 70], [120, 40], [180, 30]],
};
function shell(line, { thick = 0.02, tilt = 0, lift = 0, hang = 0, flip = false, n = 34, m = 8 } = {}) {
  return sheet(n, m + 1, (u, v) => {
    const a = u * 6.2832, side = a > PI ? 6.2832 - a : a, j = v * (m + 1);
    const end = (table(LINES[line], side * 57.3) + tilt * Math.sin(a) * Math.max(0, Math.cos(a))) / 57.3, th = end * (j >= m ? 1 : j / m);
    const r = j > m ? HR - 0.012 : HR + thick + lift * Math.exp(-(((th - 0.62) / 0.42) ** 2)) * (0.62 + 0.38 * Math.cos(a - 0.5));
    const out = th > 1.57 ? lerp(Math.sin(th), 1.02, hang) : Math.sin(th);
    return [Math.sin(a) * out * r * (flip ? -1 : 1), Math.cos(th) * r * (hang && th > 1.57 ? 1.16 : 1) * (flip ? -1 : 1), Math.cos(a) * out * r * 0.97];
  }, true, true);
}
function head({ skin, hair, style = 'short', tilt = 0, lift = 0.02, beard = false, moustache = false, specs, bun = false, braid = false, curls = false, earring, lip = 0x7a342c }) {
  const b = new Batch(), sk = C.skin[skin], hr = C.hair[hair];
  b.ball(HR, sk, 0, 0, 0, { n: 26, m: 16, sz: 0.97 });
  for (const s of [-1, 1]) {
    b.ball(1, shade(sk, 0.93), s * 0.197, -0.02, -0.008, { n: 10, m: 8, sx: 0.026, sy: 0.045, sz: 0.034 });
    b.ball(1, blend(sk, 0xe0604a, 0.17), ...onHead(s * 0.66, -0.24, HR * 0.985), { n: 14, m: 6, sx: 0.029, sy: 0.026, sz: 0.009, ry: s * 0.66, rx: 0.3 });
    if (earring) b.ball(0.016, earring, s * 0.212, -0.072, 0.0, { n: 8, m: 6 });
  }
  b.ball(1, shade(sk, 0.9), ...onHead(0, -0.13, HR * 1.03), { n: 12, m: 8, sx: 0.024, sy: 0.019, sz: 0.022 });
  if (moustache) for (const s of [-1, 1]) b.ball(1, hr, ...onHead(s * 0.17, -0.29, HR * 1.0), { n: 10, m: 6, sx: 0.043, sy: 0.0155, sz: 0.017, ry: s * 0.2, rz: -s * 0.3 });
  b.add(wrap(new THREE.TorusGeometry(0.056, 0.0094, 6, 14, 2.3).rotateZ(-PI / 2 - 1.15), 0.19), lip, 0, moustache ? -0.052 : -0.042, 0.19, { rx: 0.26 });
  b.add(shell(style, { tilt, lift, thick: style === 'tied' ? 0.013 : 0.02, hang: style === 'bob' ? 0.9 : 0 }), hr);
  if (beard) b.add(shell('beard', { flip: true, thick: 0.017, m: 6 }), hr);
  if (bun) b.ball(0.082, hr, 0, 0.17, -0.15, { n: 14, m: 10 }).add(new THREE.TorusGeometry(0.05, 0.014, 6, 16), earring ?? C.brass, 0, 0.128, -0.118, { rx: 0.85 + PI / 2 });
  if (braid) { for (let i = 0; i < 7; i++) b.ball(1, hr, (i % 2 ? 1 : -1) * 0.012, -0.08 - i * 0.052, -0.2 - Math.sin(i * 0.5) * 0.02, { n: 10, m: 7, sx: 0.05 - i * 0.003, sy: 0.038, sz: 0.042 }); b.ball(0.03, C.brass, 0, -0.44, -0.2, { n: 8, m: 6, sy: 0.6 }); }
  if (curls) for (let i = 0; i < 24; i++) { const y = 1 - (i / 24) * 0.94, a = i * 2.4, q = Math.sqrt(1 - y * y); if (Math.cos(a) * q > 0.55 && y < 0.72) continue; b.add(new THREE.IcosahedronGeometry(0.055, 1), hr, Math.sin(a) * q * 0.205, y * 0.2 + 0.018, Math.cos(a) * q * 0.2 - 0.014); }
  if (specs) { for (const s of [-1, 1]) b.add(new THREE.TorusGeometry(0.05, 0.0075, 6, 20), specs, s * 0.071, -0.002, 0.196, { ry: s * 0.3 }).stick([s * 0.12, 0.006, 0.18], [s * 0.2, 0.01, 0.02], 0.006, specs); b.stick([-0.022, 0.004, 0.207], [0.022, 0.004, 0.207], 0.0065, specs); }
  return b;
}

/* ---- furniture ---- */
function cloth(r, drop) {
  const g = lathe([[0, 0], [r * 0.6, 0.004], [r * 0.96, 0.002], [r, -0.02], [r * 1.02, -drop * 0.4], [r * 1.05, -drop]].reverse(), 66);
  const a = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i), y = a.getY(i), z = a.getZ(i), f = clamp(-y / drop), w = 1 + Math.sin(Math.atan2(x, z) * 11) * 0.075 * f;
    a.setXYZ(i, x * w, y - Math.cos(Math.atan2(x, z) * 4) * 0.035 * f, z * w);
  }
  g.computeVertexNormals();
  return g;
}
function chair(color) {
  const b = new Batch();
  b.box(0.42, 0.07, 0.4, color, 0, 0.36, 0, { r: 0.03 });
  for (const x of [-0.16, 0.16]) { b.stick([x, 0.04, 0.15], [x, 0.33, 0.14], 0.024, color); b.stick([x, 0.04, -0.17], [x, 0.84, -0.22], 0.024, color); }
  for (const y of [0.56, 0.7, 0.84]) b.box(0.36, 0.065, 0.035, color, 0, y, -0.205, { rx: -0.06, r: 0 });
  return b;
}
function plant(h = 0.6, seed = 1) {
  const b = new Batch(), r = random(seed);
  b.add(lathe([[0, 0], [0.13, 0], [0.18, 0.24], [0.2, 0.25], [0.2, 0.3], [0.16, 0.3], [0.15, 0.26], [0, 0.26]], 16), C.pot);
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4, k = i / 12, l = h * (0.55 + r() * 0.5);
    b.ball(1, i % 3 ? C.leaf : C.leaf2, Math.sin(a) * 0.13 * (1.3 - k), 0.27 + l * (0.35 + k * 0.4), Math.cos(a) * 0.13 * (1.3 - k), { n: 6, m: 6, sx: 0.076, sy: l * 0.42, sz: 0.035, ry: a, rx: 0.75 * (1 - k) });
  }
  return b;
}

const round = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
const tick = (c, x, y, s) => { c.beginPath(); c.moveTo(x - s * 0.5, y); c.lineTo(x - s * 0.12, y + s * 0.38); c.lineTo(x + s * 0.55, y - s * 0.42); c.stroke(); };

function pill(text, bg, fg, w, { tail = false, mark = false } = {}) {
  return panel(w, 0.46, (c, W, H) => {
    c.fillStyle = bg;
    round(c, 4, 4, W - 8, H * 0.78, H * 0.36); c.fill();
    if (tail) { c.beginPath(); c.moveTo(W * 0.22, H * 0.7); c.lineTo(W * 0.2, H * 0.99); c.lineTo(W * 0.34, H * 0.7); c.fill(); }
    c.fillStyle = c.strokeStyle = fg;
    c.font = `700 ${H * 0.43}px ${FONT}`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, W / 2 + (mark ? H * 0.24 : 0), H * 0.43);
    if (mark) { c.lineWidth = H * 0.085; c.lineCap = c.lineJoin = 'round'; tick(c, H * 0.48, H * 0.42, H * 0.34); }
  }, { px: 240 });
}

/* ---- soft points: steam, sparkle, out-of-focus city ---- */
function puffs(count, vertex, fragment, uniforms = {}, blending = THREE.AdditiveBlending) {
  const r = random(count + 5), a = new Float32Array(count * 3), s = new Float32Array(count * 4);
  for (let i = 0; i < s.length; i++) s[i] = r();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(s, 4));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending, uniforms: { t: { value: 0 }, k: { value: 1 }, viewH: VIEW.h, ...uniforms }, vertexShader: `attribute vec4 seed; uniform float t,k,viewH; varying vec4 v; varying float a; void main(){ ${vertex} gl_PointSize*=viewH/810.; }`, fragmentShader: `varying vec4 v; varying float a; uniform float t,k; void main(){ float d=length(gl_PointCoord-.5)*2.; if(d>1.) discard; ${fragment} }` });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  p.u = m.uniforms;
  return p;
}

const TABLES = [{ x: 0.2, z: 0.95, r: 0.52 }, { x: -2.45, z: 0.8, r: 0.46 }, { x: 2.65, z: 0.95, r: 0.46 }];
const LAMPS = [
  { x: 0.2, y: 3.55, z: 0.8, on: 0.098, s: 1 }, { x: -2.45, y: 3.2, z: 0.75, on: 0.11, s: 1 }, { x: 2.65, y: 1.03, z: 0.95, on: 0.122, s: 0.62 },
  { x: -3.0, y: 2.42, z: -1.3, on: 0.134, s: 0.8 }, { x: 0.95, y: 2.62, z: -1.35, on: 0.146, s: 0.8 }, { x: 2.65, y: 2.62, z: -1.35, on: 0.154, s: 0.8 },
];
const QR = [0.46, 0.64, 0.74];

// p, orbit, height, distance, look x y z, lens
const SHOTS = [
  [0, 0.52, 0.25, 16.4, 0, 1.35, 0, 34], [0.03, 0.48, 0.27, 16, 0, 1.35, 0, 34], [0.14, 0.32, 0.57, 14.8, 0, 0.6, 0, 34], [0.245, 0.25, 0.56, 12.8, 0.05, 0.7, 0.1, 34],
  [0.285, 0.22, 0.5, 8.8, 0.15, 1.0, 0.4, 34], [0.345, 0.12, 0.46, 9.4, -0.75, 1.1, -0.5, 34], [0.4, 0.14, 0.48, 9.8, -0.35, 1.05, -0.6, 34], [0.44, 0.22, 0.5, 10.6, 0.4, 1.0, -0.5, 34], [0.5, 0.26, 0.5, 10.2, 0.75, 1.1, -0.2, 34],
  [0.56, 0.18, 0.42, 7.9, 1.6, 1.3, -1.3, 34], [0.65, 0.1, 0.4, 6.7, 1.8, 1.35, -1.3, 34], [0.74, 0.15, 0.44, 7.2, 1.7, 1.15, -1.1, 34],
  [0.8, 0.24, 0.52, 9.2, 1.0, 0.85, -0.2, 34], [0.86, 0.34, 0.5, 8.6, 0.45, 0.95, 0.3, 34], [0.92, 0.46, 0.46, 8.8, 0.45, 1.15, 0.4, 34], [1, 0.76, 0.54, 13.2, 0.45, 0.6, 0, 34],
];
const shot = new Float32Array(7);
function aim(p) {
  let i = 0;
  while (i < SHOTS.length - 2 && p > SHOTS[i + 1][0]) i++;
  const a = SHOTS[i], b = SHOTS[i + 1], z = SHOTS[Math.max(0, i - 1)], y = SHOTS[Math.min(SHOTS.length - 1, i + 2)];
  const w = b[0] - a[0], q = clamp((p - a[0]) / w);
  for (let k = 0; k < 7; k++) {
    // Hermite through the shots, so the camera never stops dead or jerks between them.
    const f = k + 1, m0 = i ? (b[f] - z[f]) / (b[0] - z[0]) * w : 0, m1 = i < SHOTS.length - 2 ? (y[f] - a[f]) / (y[0] - a[0]) * w : 0;
    const q2 = q * q, q3 = q2 * q;
    shot[k] = (2 * q3 - 3 * q2 + 1) * a[f] + (q3 - 2 * q2 + q) * m0 * 0.8 + (3 * q2 - 2 * q3) * b[f] + (q3 - q2) * m1 * 0.8;
  }
  return shot;
}

function floorTexture() {
  const W = 2048, H = 1246, k = W / 7.4, cv = document.createElement('canvas'), r = random(4);
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d'), X = (x) => (x + 3.7) * k, Y = (z) => (z + 2.6) * k;
  const tone = ['#b57a48', '#aa7042', '#bf8450', '#a2693b', '#b87f4d'], h = 0.2 * k;
  for (let y = 0; y < H; y += h) for (let x = -r() * 300; x < W;) {
    const w = 280 + r() * 260;
    c.save();
    c.beginPath(); c.rect(x, y, w, h); c.clip();
    c.fillStyle = tone[Math.floor(r() * 5)]; c.fillRect(x, y, w, h);
    // long flowing grain, and now and then a knot
    c.lineWidth = 2.6;
    for (let j = 0; j < 6; j++) { const g = y + (j + 0.3 + r() * 0.4) * h / 6, b = (r() - 0.5) * 12; c.strokeStyle = `rgba(78,38,14,${0.1 + r() * 0.12})`; c.beginPath(); c.moveTo(x, g); c.bezierCurveTo(x + w * 0.3, g + b, x + w * 0.6, g - b, x + w, g + b * 0.4); c.stroke(); }
    if (r() > 0.8) { const a = x + w * (0.3 + r() * 0.4), b = y + h * 0.5; c.strokeStyle = 'rgba(70,32,12,.3)'; for (const q of [4, 9]) { c.beginPath(); c.ellipse(a, b, q * 2.4, q, 0, 0, 7); c.stroke(); } }
    c.fillStyle = 'rgba(255,214,160,.2)'; c.fillRect(x, y, w, 3);
    c.fillStyle = 'rgba(48,20,8,.75)'; c.fillRect(x, y + h - 3.5, w, 3.5); c.fillRect(x + w - 3.5, y, 3.5, h);
    c.restore();
    x += w;
  }
  const q = 0.3 * k;
  for (let i = 0; i * q < 3.75 * k; i++) for (let j = 0; j * q < 1.8 * k; j++) {
    const x = W - (i + 1) * q, y = j * q;
    c.fillStyle = '#6d6a80'; c.fillRect(x, y, q, q);
    c.fillStyle = (i + j) % 2 ? '#e6dfd3' : '#39407a'; round(c, x + 2, y + 2, q - 4, q - 4, 5); c.fill();
  }
  c.fillStyle = '#5a3422'; c.fillRect(W - 13 * q - 9, 0, 9, 6 * q + 9); c.fillRect(W - 13 * q - 9, 6 * q, 13 * q + 9, 9);
  // light and shade that never move are painted in: a warm pool under each table lamp, darkness under the furniture
  const spot = (x, z, rx, rz, color, a) => { c.save(); c.translate(X(x), Y(z)); c.scale(rx * k, rz * k); const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(${color},${a})`); g.addColorStop(0.45, `rgba(${color},${a * 0.62})`); g.addColorStop(1, `rgba(${color},0)`); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore(); };
  c.globalCompositeOperation = 'soft-light';
  for (const t of TABLES) spot(t.x, t.z + 0.1, 1.6, 1.2, '255,190,140', 0.5);
  c.globalCompositeOperation = 'multiply';
  for (const t of TABLES) { spot(t.x, t.z, 0.72, 0.62, '40,16,20', 0.8); for (const e of [-1, 1]) spot(t.x + e * (t.r + 0.25), t.z, 0.36, 0.34, '40,16,20', 0.6); }
  spot(-2.25, -1.2, 1.3, 0.62, '36,14,24', 0.75); spot(1.85, -0.95, 1.9, 0.66, '30,18,40', 0.75); spot(1.8, -2.3, 2.4, 0.6, '30,18,40', 0.7);
  for (const [x, y, w, z, a, b] of [[0, 0, 0, 50, W, 50], [0, 0, 50, 0, 50, H]]) { const g = c.createLinearGradient(x, y, w, z); g.addColorStop(0, 'rgba(40,18,24,.7)'); g.addColorStop(1, 'rgba(40,18,24,0)'); c.fillStyle = g; c.fillRect(0, 0, a, b); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
  return t;
}

/** The night around the plinth: one flat disc that knows the plinth's outline, so its shadow costs no lights at all. */
function ground(radius) {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { porch: { value: 0 } },
    vertexShader: 'varying vec2 q; void main(){ q=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 q; uniform float porch;
      float slab(vec2 p, vec2 b, float r){ vec2 d=abs(p)-b+r; return length(max(d,0.))+min(max(d.x,d.y),0.)-r; }
      void main(){ float l=length(q), d=slab(q,vec2(4.1,2.95),.8), far=slab(q-vec2(1.3,-1.6),vec2(4.1,2.9),.9);
        vec3 c=vec3(.0105,.0125,.043)*(1.25-.45*smoothstep(2.,13.,l))+vec3(.010,.006,.022)*exp(-d*.5);
        c+=vec3(.06,.022,.012)*porch*exp(-dot(q-vec2(.6,4.6),q-vec2(.6,4.6))*.16);
        c*=(1.-.72*exp(-max(d,0.)*3.2))*mix(.42,1.,smoothstep(-.4,2.4,far));
        gl_FragColor=vec4(c,1.-smoothstep(${(radius * 0.45).toFixed(2)},${radius.toFixed(1)},l)); }`,
  });
  const g = new THREE.Mesh(new THREE.CircleGeometry(radius, 48).rotateX(-PI / 2), m);
  g.renderOrder = -1;
  return g;
}

/** The shared wire is tuned for a black room; here it has to read against lit wood. */
function cable(points, o) {
  const m = wire(points, o);
  m.material.fragmentShader = m.material.fragmentShader.replace('.32+head*power', '.85+head*power').replace('.45+head*.55', '.7+head*.3');
  return m;
}

export default {
  id: 'dineflow',
  side: 'right',
  mood: { bg: 0x080a1a, key: 0xffcf98, keyPower: 1.75, keyAt: [-3, 10, 8], rim: P.cyan, rimPower: 2.6, rimAt: [7, 5, -8], fill: 0.42, fogNear: 17, fogFar: 42, bloom: 0.42, exposure: 1.06 },

  create({ calm }) {
    const group = new THREE.Group(), d = new THREE.Group();
    d.scale.setScalar(0.92);
    d.position.y = 0.68;
    const night = ground(17);
    group.add(d, night);
    const inn = new THREE.Group(); // everything the closed house hides
    d.add(inn);
    const motes = dust(90, [13, 6, 9], P.amber);
    const city = puffs(34, `v=seed; vec3 p=vec3((seed.x-.5)*46., -3.+seed.y*13., -15.-seed.z*9.); vec4 q=modelViewMatrix*vec4(p,1.); a=.5+.5*sin(t*.4+seed.w*40.); gl_PointSize=(420.+seed.w*620.)/-q.z*1.9; gl_Position=projectionMatrix*q;`,
      `vec3 c=v.z<.5?vec3(1.,.62,.28):(v.z<.78?vec3(.45,.38,1.):vec3(.2,.7,.85)); gl_FragColor=vec4(c,(.05+.05*smoothstep(.6,.95,d))*(1.-smoothstep(.94,1.,d))*(.7+.3*a));`);
    group.add(motes, city);

    /* ---- plinth ---- */
    const outline = new THREE.Shape(), X = 4.35, Z = 3.1, R = 0.75;
    outline.moveTo(-X + R, -Z).lineTo(X - R, -Z).absarc(X - R, -Z + R, R, -PI / 2, 0).lineTo(X, Z - R).absarc(X - R, Z - R, R, 0, PI / 2).lineTo(-X + R, Z).absarc(-X + R, Z - R, R, PI / 2, PI).lineTo(-X, -Z + R).absarc(-X + R, -Z + R, R, PI, PI * 1.5);
    const slab = (h, bevel) => new THREE.ExtrudeGeometry(outline, { depth: h, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 12 }).rotateX(-PI / 2);
    d.add(mesh(slab(0.42, 0.1), new THREE.MeshStandardMaterial({ color: 0x2b2f66, roughness: 0.42, metalness: 0.1 }), { at: [0, -0.63, 0], shadow: false }));
    d.children.at(-1).renderOrder = 5;
    const plaque = label('DineFlow', { h: 0.52, color: '#ffdca6', weight: 750, px: 260, at: [-2.75, -0.41, Z + 0.112] });
    plaque.material.color.setScalar(1.05); plaque.name = 'plaque';
    d.add(plaque);

    /* ---- the room ---- */
    const room = new Batch(), walls = new Batch(), trims = new Batch(), shine = new Batch(), toys = new Batch();
    const floor = mesh(new THREE.PlaneGeometry(7.4, 4.5), tinted(new THREE.MeshPhongMaterial({ map: floorTexture(), shininess: 34, specular: 0x2a2018 })), { at: [0, 0.052, -0.35] });
    floor.rotation.x = -PI / 2;
    floor.castShadow = false;
    floor.renderOrder = 4;
    d.add(floor);
    trims.box(8.3, 0.04, 5.8, C.stone, 0, 0.0, 0, { r: 0.02 });
    // paving outside
    const rr = random(12);
    for (let i = 0; i < 17; i++) for (let j = 0; j < 2; j++) trims.box(0.46, 0.05, 0.4, [0x5b5e8c, 0x676a99, 0x50537e][Math.floor(rr() * 3)], -3.92 + i * 0.49, 0.02, 2.3 + j * 0.43, { r: 0.02 });
    trims.box(7.56, 0.05, 4.66, C.dark, 0, 0.022, -0.35, { r: 0.02 });
    // back and left walls stay, front and right go
    walls.box(7.7, 2.5, 0.16, C.cream, 0, 1.28, -2.68, { r: 0.04, seg: 2 });
    walls.box(0.16, 2.5, 4.66, C.cream, -3.78, 1.28, -0.35, { r: 0.04, seg: 2 });
    walls.box(7.8, 0.09, 0.24, C.dark, 0, 2.55, -2.68).box(0.24, 0.09, 4.75, C.dark, -3.78, 2.55, -0.35);
    trims.box(4.3, 0.72, 0.02, 0x1d2250, -1.57, 0.42, -2.595, { r: 0 }).box(0.02, 0.72, 2.5, 0x1d2250, -3.695, 0.42, -1.27, { r: 0 }).box(0.02, 0.72, 0.8, 0x1d2250, -3.695, 0.42, 1.5, { r: 0 });
    for (let i = 0; i < 12; i++) trims.box(0.34, 0.66, 0.05, C.navy, -3.5 + i * 0.355, 0.42, -2.58, { r: 0.02 });
    trims.box(4.3, 0.06, 0.09, C.oak, -1.57, 0.79, -2.57);
    for (const z of [-2.35, -1.99, -1.63, -1.27, -0.91, -0.55, -0.19, 1.27, 1.63]) trims.box(0.05, 0.66, 0.34, C.navy, -3.68, 0.42, z, { r: 0.02 });
    trims.box(0.09, 0.06, 2.5, C.oak, -3.67, 0.79, -1.27).box(0.09, 0.06, 0.8, C.oak, -3.67, 0.79, 1.5);
    // low walls where the front and side were
    for (const [w, x] of [[4.65, -1.48], [1.55, 3.0]]) room.box(w, 0.26, 0.14, C.cream, x, 0.16, 1.98).box(w + 0.04, 0.05, 0.2, C.dark, x, 0.3, 1.98);
    room.box(0.14, 0.26, 4.6, C.cream, 3.78, 0.16, -0.35).box(0.2, 0.05, 4.66, C.dark, 3.78, 0.3, -0.35);
    trims.box(1.1, 0.03, 0.42, C.plum, 1.52, 0.06, 2.34);
    // kitchen tiles
    for (let i = 0; i < 17; i++) for (let j = 0; j < 4; j++) trims.box(0.168, 0.168, 0.03, [0xe8ecf4, 0xcfd8ea, 0xb9c8e2][(i * 5 + j * 3) % 7 % 3], 0.66 + i * 0.18, 0.5 + j * 0.18, -2.59, { r: 0 });
    // back door with a round window, clock, framed pictures, menu board
    trims.box(3.1, 0.76, 0.02, 0x8e98b8, 2.1, 0.77, -2.6, { r: 0 });
    trims.box(0.84, 1.62, 0.08, C.dark, -0.1, 0.86, -2.57).box(0.7, 1.5, 0.08, C.teal, -0.1, 0.82, -2.53);
    trims.box(1.22, 0.82, 0.06, C.wood, -1.35, 1.72, -2.57, { r: 0.02 });
    // left wall: window and door
    trims.box(0.08, 1.7, 0.98, C.dark, -3.68, 0.9, 0.42).box(0.08, 1.55, 0.8, C.oak, -3.65, 0.84, 0.42).box(0.07, 0.5, 0.52, C.night, -3.62, 1.25, 0.42);
    trims.box(0.08, 0.9, 1.34, C.dark, -3.68, 1.6, -1.2).box(0.06, 0.78, 1.2, 0x2e3b80, -3.65, 1.6, -1.2).box(0.05, 0.78, 0.05, C.dark, -3.61, 1.6, -1.2).box(0.05, 0.05, 1.2, C.dark, -3.61, 1.6, -1.2);
    // manager's counter
    room.box(1.8, 0.7, 0.5, C.plum, -2.25, 0.4, -1.3, { r: 0.05, seg: 2 }).box(1.94, 0.07, 0.62, C.oak, -2.25, 0.78, -1.3, { r: 0.03, seg: 2 });
    for (let i = 0; i < 5; i++) trims.box(0.29, 0.48, 0.03, 0x82508a, -2.93 + i * 0.34, 0.41, -1.045);
    // kitchen island, stove, back counter, fridge
    room.box(2.75, 0.6, 0.62, C.navy, 1.85, 0.35, -1.05, { r: 0.04, seg: 2 }).box(2.87, 0.07, 0.74, C.paper, 1.85, 0.69, -1.05, { r: 0.03, seg: 2 });
    for (let i = 0; i < 6; i++) trims.box(0.4, 0.42, 0.03, 0x3a438c, 0.72 + i * 0.45, 0.36, -0.735);
    room.box(2.2, 0.62, 0.4, C.navy, 1.7, 0.36, -2.4).box(2.3, 0.06, 0.48, C.oak, 1.7, 0.69, -2.38);
    room.box(0.68, 1.75, 0.56, 0x8fc3cb, 3.28, 0.94, -2.3, { r: 0.08, seg: 3 }).box(0.62, 0.02, 0.02, 0x4d7f88, 3.28, 1.28, -2.02, { r: 0 });
    shine.box(0.04, 0.3, 0.05, C.steel, 3.05, 1.5, -2.0).box(0.04, 0.4, 0.05, C.steel, 3.05, 1.0, -2.0);
    for (const y of [1.3, 1.78]) { room.box(2.45, 0.06, 0.32, C.oak, 1.66, y, -2.45); for (const x of [0.6, 2.7]) room.box(0.05, 0.14, 0.24, C.dark, x, y - 0.09, -2.48); }
    shine.box(0.72, 0.04, 0.56, 0x3c4158, 1.3, 0.74, -1.05).tube(0.2, 0.22, 0.035, 0x6b718c, 1.3, 0.77, -1.05);
    for (const x of [0.74, 0.86, 0.98]) shine.tube(0.028, 0.028, 0.04, C.brass, x + 0.4, 0.55, -0.71, { rx: PI / 2 });
    // stock pot, bowls, board
    shine.tube(0.17, 0.17, 0.25, C.steel, 0.95, 0.85, -2.38).tube(0.18, 0.18, 0.03, C.steel, 0.95, 0.99, -2.38).ball(0.03, C.brass, 0.95, 1.02, -2.38);
    shine.add(lathe([[0, 0], [0.09, 0], [0.17, 0.12], [0.155, 0.12], [0.08, 0.02], [0, 0.02]]), C.brass, 2.3, 0.73, -2.36);
    room.box(0.44, 0.035, 0.28, C.oak, 3.0, 0.745, -1.05); toys.ball(0.07, 0xb23a48, 2.92, 0.82, -1.02).ball(0.06, C.leaf2, 3.05, 0.81, -1.08).ball(0.055, C.mustard, 3.12, 0.81, -0.97);
    // counter things: till, brass bell, a little plant
    toys.box(0.4, 0.05, 0.3, C.night, -2.78, 0.84, -1.3).box(0.44, 0.3, 0.05, C.night, -2.78, 1.02, -1.24, { rx: -0.3 });
    shine.add(new THREE.SphereGeometry(0.085, 18, 8, 0, PI * 2, 0, PI / 2), C.brass, -1.45, 0.83, -1.2).ball(0.018, C.brass, -1.45, 0.925, -1.2);
    // tables, chairs, settings
    const seat = chair(C.oak), seat2 = chair(0xb98250);
    for (const [i, t] of TABLES.entries()) {
      room.add(cloth(t.r, 0.24), i ? 0xd9cdc4 : 0xd9d2cc, t.x, 0.64, t.z);
      room.tube(0.05, 0.05, 0.5, C.dark, t.x, 0.3, t.z).tube(0.2, 0.25, 0.05, C.dark, t.x, 0.08, t.z);
      for (const s of [-1, 1]) {
        room.put(i ? seat2 : seat, t.x + s * (t.r + 0.27), 0.05, t.z, -s * PI / 2);
        toys.add(lathe([[0, 0], [0.08, 0], [0.13, 0.022], [0.128, 0.03], [0.075, 0.012], [0, 0.012]], 22), 0xd6d3de, t.x + s * 0.3, 0.645, t.z + 0.05);
        if (i) toys.add(lathe([[0, 0], [0.04, 0], [0.012, 0.02], [0.012, 0.07], [0.045, 0.1], [0.04, 0.17]], 14), i > 1 ? 0xb98be0 : 0xe9a94a, t.x + s * 0.16, 0.645, t.z - 0.24);
        if (i) toys.ball(0.075, s > 0 ? C.mustard : C.leaf2, t.x + s * 0.3, 0.67, t.z + 0.05, { sy: 0.55 });
      }
    }
    shine.tube(0.018, 0.018, 0.34, C.brass, 2.65, 0.82, 0.95).tube(0.09, 0.1, 0.025, C.brass, 2.65, 0.655, 0.95);
    toys.add(lathe([[0, 0], [0.05, 0], [0.055, 0.08], [0.025, 0.15], [0.035, 0.18]], 14), C.teal, -2.45, 0.645, 0.72).ball(0.055, 0xe88fb0, -2.45, 0.88, 0.72).ball(0.04, 0xf4c2d3, -2.39, 0.84, 0.75);
    toys.box(0.4, 0.05, 0.16, C.oak, QR[0], QR[1] + 0.025, QR[2], { r: 0.02 });
    // greenery
    room.put(plant(0.75, 3), 3.35, 0.05, 1.55).put(plant(0.85, 8), -3.3, 0.05, 1.55).put(plant(0.4, 5), -1.75, 0.8, -1.42, 0, 0.45);
    for (const x of [-3.75, -0.35, 3.75]) room.put(plant(0.55, x + 9), x, 0.04, 2.62, x);

    d.add(late(walls.mesh(MATTE), 3), late(quiet(trims.mesh(MATTE)), 2), late(room.mesh(MATTE), 1), late(shine.mesh(SHINE, { shadow: false }), 1), late(quiet(toys.mesh(MATTE)), 1));
    // the board above the counter
    const menu = panel(1.12, 0.72, (c, W, H) => {
      c.fillStyle = '#20293a'; c.fillRect(0, 0, W, H);
      const g = c.createRadialGradient(W * 0.4, H * 0.4, 0, W * 0.4, H * 0.4, W * 0.6); g.addColorStop(0, 'rgba(255,255,255,.09)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.lineCap = c.lineJoin = 'round';
      c.fillStyle = '#ffd58a'; c.font = `750 ${H * 0.3}px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('Menu', W * 0.075, H * 0.24);
      [[0.36, '#f3f1ea'], [0.44, '#f3f1ea'], [0.3, '#f3f1ea']].forEach(([w, f], i) => { const y = H * (0.5 + i * 0.165); c.fillStyle = f; round(c, W * 0.08, y, W * w, H * 0.06, 9); c.fill(); });
      // a steaming bowl in chalk
      c.strokeStyle = '#ffb27a'; c.lineWidth = H * 0.035; const x = W * 0.76, y = H * 0.6, q = H * 0.2;
      c.beginPath(); c.moveTo(x - q, y); c.lineTo(x + q, y); c.arc(x, y, q, 0, PI); c.stroke();
      c.strokeStyle = '#f3f1ea'; for (const e of [-0.45, 0, 0.45]) { c.beginPath(); c.moveTo(x + e * q, y - H * 0.09); c.bezierCurveTo(x + e * q + 14, y - H * 0.15, x + e * q - 14, y - H * 0.2, x + e * q, y - H * 0.26); c.stroke(); }
    }, { px: 420, transparent: false, at: [-1.35, 1.72, -2.535] });
    menu.material.color.setScalar(0.62); menu.renderOrder = 2;
    d.add(menu);
    const porthole = new THREE.Mesh(new THREE.CircleGeometry(0.15, 24), glow(P.amber, 0.9));
    porthole.position.set(-0.1, 1.24, -2.485);
    inn.add(porthole);

    /* ---- jars ---- */
    const stock = [0xd9a441, 0xb5442e, 0x5f9a4c, 0xe8dcc0, 0x8a4a2a, 0xe0b23c, 0x7d8f3a, 0xc9743a];
    const jarAt = (i) => [0.62 + (i % 8) * 0.29, i < 8 ? 1.33 : 1.81, -2.4];
    const jars = many(lathe([[0, 0], [0.095, 0], [0.1, 0.02], [0.1, 0.19], [0.075, 0.23], [0, 0.23]], 14), new THREE.MeshStandardMaterial({ roughness: 0.16 }), 16, { colors: true, shadow: false });
    const lids = many(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 16), new THREE.MeshStandardMaterial({ color: C.brass, roughness: 0.3, metalness: 0.8 }), 16, { shadow: false });
    const PICK = [3, 5, 7];
    const halo = many(new THREE.PlaneGeometry(0.75, 0.75), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 u; void main(){ float d=length(u-.5)*2.; gl_FragColor=vec4(.62,.5,1.,1.)*pow(max(0.,1.-d),1.6)*1.5; }',
    }), 3, { shadow: false });
    inn.add(jars, lids, halo);

    /* ---- lamps ---- */
    const shades = many(lathe([[0.305, -0.012], [0.3, 0.012], [0.288, 0.048], [0.262, 0.09], [0.222, 0.13], [0.17, 0.165], [0.11, 0.195], [0.06, 0.222], [0.044, 0.25], [0.04, 0.3], [0, 0.305]], 32), SHADE, 6, { colors: true, shadow: false });
    const cords = many(new THREE.CylinderGeometry(0.0105, 0.0105, 1, 6), MATTE_DARK, 5, { shadow: false });
    const bulbs = many(new THREE.SphereGeometry(0.1, 16, 12), new THREE.MeshBasicMaterial(), 6, { shadow: false, colors: true });
    const pools = many(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 u; void main(){ float d=length(u-.5)*2.; gl_FragColor=vec4(1.,.6,.26,1.)*pow(max(0.,1.-d),1.5)*.17; }',
    }), 6, { shadow: false });
    inn.add(shades, cords, bulbs, pools);
    const warm = new THREE.PointLight(0xffb060, 0, 11, 1.4), stove = new THREE.PointLight(0xffa450, 0, 8, 1.5);
    warm.position.set(-0.4, 3.3, 0.9);
    stove.position.set(1.9, 2.7, -0.1);
    d.add(warm, stove);

    /* ---- front, side wall and roof: these lift off ---- */
    const front = new Batch(), side = new Batch(), roof = new Batch(), glassF = new Batch(), glassS = new Batch();
    front.box(7.7, 2.5, 0.16, C.cream, 0, 1.28, 2.0, { r: 0.04, seg: 2 }).box(7.74, 0.55, 0.06, C.navy, 0, 0.32, 2.09).box(7.76, 0.07, 0.1, C.oak, 0, 0.62, 2.1);
    const pane = (b, g, x, y, z, w, h, turn) => {
      const o = turn ? { ry: PI / 2 } : {}, f = (dx, dy, ww, hh, dd, col, out) => b.box(ww, hh, dd, col, turn ? x + out : x + dx, y + dy, turn ? z - dx : z + out, o);
      g.add(new THREE.PlaneGeometry(w, h), 0xffffff, turn ? x + 0.1 : x, y, turn ? z : z + 0.1, o);
      for (const s of [-1, 1]) { f(s * w / 2, 0, 0.09, h + 0.09, 0.1, C.dark, 0.1); f(0, s * h / 2, w + 0.09, 0.09, 0.1, C.dark, 0.1); }
      f(0, 0, 0.045, h, 0.06, C.dark, 0.11); f(0, h * 0.18, w, 0.045, 0.06, C.dark, 0.11);
      f(0, -h / 2 - 0.09, w + 0.26, 0.13, 0.24, C.wood, 0.17);
    };
    pane(front, glassF, -2.6, 1.22, 2.0, 1.5, 0.92); pane(front, glassF, -0.62, 1.22, 2.0, 1.5, 0.92); pane(front, glassF, 3.02, 1.22, 2.0, 0.8, 0.92);
    for (const x of [-3.2, -2.9, -2.6, -2.3, -2.0, -1.2, -0.9, -0.6, -0.3, 0]) front.ball(0.13, (x * 10) % 2 ? C.leaf : C.leaf2, x, 0.79, 2.2, { n: 10, m: 8 });
    front.box(1.12, 1.72, 0.12, C.dark, 1.52, 0.88, 2.06).box(0.92, 1.6, 0.1, C.teal, 1.52, 0.84, 2.11).ball(0.045, C.brass, 1.86, 0.8, 2.2);
    glassF.add(new THREE.PlaneGeometry(0.6, 0.75), 0xffffff, 1.52, 1.18, 2.175);
    front.box(1.3, 0.1, 0.42, C.stone, 1.52, 0.07, 2.3);
    for (let i = 0; i < 18; i++) {
      const col = i % 2 ? C.paper : C.indigo, x = -3.57 + i * 0.42;
      front.box(0.42, 0.045, 0.82, col, x, 1.83, 2.42, { rx: 0.42, r: 0 }).add(new THREE.CylinderGeometry(0.21, 0.21, 0.045, 14, 1, false, -PI / 2, PI), col, x, 1.665, 2.79, { rx: PI / 2 });
    }
    front.box(2.3, 0.5, 0.1, C.navy, -0.2, 2.27, 2.12, { r: 0.05, seg: 2 });
    side.box(0.16, 2.5, 4.6, C.cream, 3.78, 1.28, -0.35, { r: 0.04, seg: 2 }).box(0.06, 0.55, 4.64, C.navy, 3.87, 0.32, -0.35).box(0.1, 0.07, 4.66, C.oak, 3.88, 0.62, -0.35);
    pane(side, glassS, 3.78, 1.32, 0.7, 1.2, 0.95, true); pane(side, glassS, 3.78, 1.32, -1.3, 1.2, 0.95, true);
    const H = 1.3, D = 2.75, slope = Math.atan2(H, D), len = Math.hypot(H, D), rt = random(9);
    const gable = new THREE.Shape().moveTo(-2.45, 0).lineTo(2.45, 0).lineTo(0, 1.17);
    roof.add(new THREE.ExtrudeGeometry(gable, { depth: 7.6, bevelEnabled: false }).rotateY(PI / 2).translate(-3.8, 0, 0), C.cream, 0, 2.55, -0.35);
    for (const s of [-1, 1]) for (let r = 0; r < 9; r++) for (let i = 0; i < 25; i++) {
      const k = (r + 0.5) / 9;
      roof.box(0.31, 0.05, len / 9 + 0.09, [0x3b4390, 0x454e9f, 0x333a80, 0x505ab0][Math.floor(rt() * 4)], -3.96 + i * 0.33 + (r % 2) * 0.07 - 0.035, 2.55 + H * k + 0.04, -0.35 + s * D * (1 - k), { rx: s * (slope + 0.05), r: 0 });
    }
    roof.add(new THREE.CapsuleGeometry(0.09, 8.05, 4, 10), 0x5a64bd, 0, 3.92, -0.35, { rz: PI / 2 });
    roof.box(0.5, 1.0, 0.5, C.wood, -2.4, 3.8, -1.2, { r: 0.03 }).box(0.62, 0.12, 0.62, C.dark, -2.4, 4.3, -1.2);
    roof.add(new THREE.TorusGeometry(0.24, 0.045, 8, 28), C.paper, 3.83, 3.02, -0.35, { ry: PI / 2 });
    const lit = glow(P.amber, 1);
    const shellFront = new THREE.Group(), shellSide = new THREE.Group(), shellRoof = roof.mesh(MATTE);
    const still = (b) => { const m = b.mesh(lit, { shadow: false }); return m; };
    const name = label('DineFlow', { h: 0.46, color: '#ffe2b4', weight: 750, px: 260, at: [-0.2, 2.27, 2.18] });
    shellFront.add(quiet(front.mesh(MATTE)), still(glassF), name);
    shellSide.add(quiet(side.mesh(MATTE)), still(glassS));
    d.add(shellFront, shellSide, shellRoof);

    /* ---- people ---- */
    const crowd = new Batch(), cast = [];
    const face = (o, s, lean = 0) => { o.rotation.set(-s[1] * 0.75, s[0], lean, 'YXZ'); };
    /** Puts a head on a figure. yaw and pitch are where it rests; heed is how much it follows the story. */
    const join = (root, top, spec, o) => {
      const h = quiet(head(spec).mesh(TOY));
      h.position.set(0, top + 0.175, 0.012);
      h.rotation.order = 'YXZ';
      root.add(h);
      cast.push({ root, head: h, brow: shade(C.hair[spec.hair], 0.8), yaw: 0, pitch: 0, heed: 0.3, top, low: 0.02, gx: 0, gy: 0, joy: 0, raise: 0, i: cast.length, ...o });
      return cast.at(-1);
    };
    const LAP = (b, cloth, shoe) => { for (const s of [-1, 1]) { b.stick([s * 0.1, 0.45, 0.08], [s * 0.1, 0.44, 0.34], 0.076, cloth).stick([s * 0.1, 0.4, 0.37], [s * 0.1, 0.12, 0.37], 0.056, cloth).ball(1, shoe, s * 0.1, 0.055, 0.42, { n: 10, m: 8, sx: 0.062, sy: 0.05, sz: 0.105 }); } return b; };
    /** Everyday clothes: 'shirt' folds a collar and has a button row, 'kurta' has a stand collar and trimmed placket, 'knit' has ribbing. */
    function guest({ coat, trim, kind, skin, legs = C.navy, shawl, hands }) {
      const b = new Body({ coat, seated: true });
      b.neck(C.skin[skin]);
      if (kind === 'shirt') { b.collar(shade(coat, 1.25)).wear(shade(coat, 0.82), 0.08, 0.62, -0.09, 0.09, { n: 2 }); for (const y of [0.24, 0.34, 0.44, 0.54]) b.button(0, y, trim); }
      if (kind === 'kurta') { b.add(new THREE.TorusGeometry(0.078, 0.02, 6, 18), trim, 0, b.top - 0.03, 0, { rx: PI / 2 }).wear(trim, 0.36, 0.63, -0.13, 0.13, { n: 2 }).wear(coat, 0.375, 0.63, -0.065, 0.065, { n: 2, off: 0.01 }); for (const y of [0.42, 0.49, 0.56]) b.button(0, y, trim, 0.013); }
      if (kind === 'knit') { b.add(new THREE.TorusGeometry(0.078, 0.025, 6, 18), trim, 0, b.top - 0.035, 0, { rx: PI / 2 }); for (const y of [0.3, 0.36, 0.42]) b.wear(y === 0.36 ? trim : shade(trim, 0.8), y, y + 0.03, -3.1416, 3.1416, { n: 20, m: 1 }); }
      if (shawl) b.wear(shawl, 0.02, 0.66, (y) => lerp(1.25, -0.62, y / 0.66), (y) => lerp(1.9, 0.08, y / 0.66), { off: 0.014, n: 5, m: 10 }).wear(shawl, 0.2, 0.66, (y) => lerp(3.5, 2.9, y / 0.66) - 6.2832, (y) => lerp(4.3, 5.9, y / 0.66) - 6.2832, { off: 0.014, n: 5 });
      for (const [side, at, o] of hands) arm(b, side, [side * 0.17, 0.86, 0.0], at, { sleeve: coat, cuff: trim, skin: C.skin[skin], ...o });
      return LAP(b, legs, C.dark);
    }
    const TURN = PI / 2 - 0.2;
    const sit = (t, s, look, wear, o) => {
      const root = new THREE.Group(), b = guest({ skin: look.skin, ...wear });
      root.position.set(t.x + s * (t.r + 0.24), 0.03, t.z);
      root.rotation.y = -s * TURN;
      crowd.put(b, root.position.x, 0.03, t.z, root.rotation.y);
      inn.add(root);
      return join(root, b.top, look, { yaw: s > 0 ? 1.02 : -0.45, pitch: 0.04, low: 0.4, heed: 0.22, ...o });
    };
    const L = (x, z = 0.33, y = 0.69) => [x, y, z];
    sit(TABLES[1], -1, { skin: 1, hair: 2, style: 'tied', bun: true, earring: C.brass }, { coat: C.teal, trim: 0xf0c878, kind: 'kurta', hands: [[-1, L(-0.14, 0.36)], [1, L(0.12, 0.3)]] });
    sit(TABLES[1], 1, { skin: 3, hair: 3, style: 'short', beard: true, specs: 0x2a2436 }, { coat: 0xc9683f, trim: 0xf4e6cf, kind: 'shirt', legs: 0x3a3f5e, hands: [[-1, L(-0.13)], [1, [0.12, 0.76, 0.31], { curl: true }]] });
    sit(TABLES[2], -1, { skin: 4, hair: 0, style: 'short', curls: true }, { coat: 0x7d6bd6, trim: 0xd9d0ff, kind: 'knit', hands: [[-1, L(-0.13)], [1, L(0.13, 0.36)]] });
    sit(TABLES[2], 1, { skin: 0, hair: 4, style: 'bob' }, { coat: 0x5d8f7a, trim: 0xe9e2c8, kind: 'shirt', hands: [[-1, L(-0.13)], [1, L(0.13)]] });
    const friend = sit(TABLES[0], 1, { skin: 1, hair: 0, style: 'tied', braid: true, earring: C.brass, lip: 0x8c2f3c }, { coat: 0x8a4488, trim: 0xf0b85c, kind: 'kurta', shawl: 0xe0a13c, hands: [[-1, L(-0.15)], [1, L(0.13, 0.36)]] }, { heed: 0.26, yaw: 1.0 });
    inn.add(quiet(crowd.mesh(MATTE)));

    const host = new THREE.Group();
    host.position.set(TABLES[0].x - TABLES[0].r - 0.24, 0.03, TABLES[0].z);
    host.rotation.y = TURN;
    const hostBody = guest({ coat: C.mustard, trim: 0xfff0cc, kind: 'shirt', skin: 2, legs: 0x34406e, hands: [[1, L(0.14)]] });
    const reach = new THREE.Group();
    reach.position.set(-0.17, 0.86, 0);
    const hand = arm(new Batch(), -1, [0, 0, 0], [0.05, 0.06, 0.42], { sleeve: C.mustard, cuff: 0xfff0cc, skin: C.skin[2], curl: true, elbow: [-0.07, -0.13, 0.17] });
    hand.box(0.15, 0.29, 0.026, 0x20244c, 0.05, 0.18, 0.462, { r: 0.012, seg: 2, rx: -0.15 }).box(0.13, 0.262, 0.006, 0xa9dcf0, 0.05, 0.181, 0.4475, { r: 0, rx: -0.15 }).box(0.05, 0.05, 0.012, 0x4d5596, 0.018, 0.27, 0.464, { r: 0.005, rx: -0.15 });
    for (let i = 0; i < 3; i++) hand.stick([-0.024, 0.06 + i * 0.032, 0.472 - i * 0.004], [0.05, 0.062 + i * 0.032, 0.49 - i * 0.004], 0.0155, C.skin[2]);
    reach.add(quiet(hand.mesh(MATTE)));
    host.add(quiet(hostBody.mesh(MATTE)), reach);
    const hero = join(host, hostBody.top, { skin: 2, hair: 2, style: 'short', tilt: 10, lift: 0.035 }, { yaw: -0.72, pitch: 0.05, heed: 0.26, low: 0.4 });

    const boss = new THREE.Group(), stampArm = new THREE.Group(), JACKET = 0x5a4fd0, LAPEL = 0x7a70ea;
    boss.position.set(-2.2, 0.05, -1.85);
    const bossBody = new Body({ coat: JACKET, from: 0.2 });
    const vee = (y) => 0.52 * seg(y, 0.34, 0.66) ** 0.8;
    bossBody.wear(0xf6f0e6, 0.34, 0.68, (y) => -vee(y), vee).neck(C.skin[3]).collar(0xf6f0e6, 0.85);
    for (const s of [-1, 1]) bossBody.wear(LAPEL, 0.34, 0.67, (y) => { const a = vee(y), w = 0.05 + 0.3 * Math.sin(clamp(seg(y, 0.33, 0.62)) * 2.4); return s > 0 ? a : -a - w; }, (y) => { const a = vee(y), w = 0.05 + 0.3 * Math.sin(clamp(seg(y, 0.33, 0.62)) * 2.4); return s > 0 ? a + w : -a; }, { off: 0.016, m: 10, n: 3 });
    bossBody.button(0, 0.3, C.brass, 0.016).box(0.085, 0.035, 0.008, 0xf6f0e6, ...bossBody.on(0.82, 0.46, 0.01), { ry: 0.8, r: 0 });
    arm(bossBody, -1, [-0.17, 0.58, 0], [-0.19, 0.735, 0.36], { sleeve: JACKET, cuff: 0xf6f0e6, skin: C.skin[3] });
    stampArm.position.set(0.17, 0.6, 0);
    const sa = arm(new Batch(), 1, [0, 0, 0], [0.1, 0.17, 0.44], { sleeve: JACKET, cuff: 0xf6f0e6, skin: C.skin[3], curl: true, elbow: [0.11, -0.03, 0.2] });
    sa.tube(0.03, 0.03, 0.14, C.oak, 0.1, 0.15, 0.46).ball(0.042, C.oak, 0.1, 0.235, 0.46).box(0.18, 0.055, 0.12, C.dark, 0.1, 0.06, 0.46, { r: 0.012 }).box(0.17, 0.012, 0.11, 0x2fa873, 0.1, 0.03, 0.46, { r: 0 });
    stampArm.add(quiet(sa.mesh(MATTE)));
    boss.add(quiet(bossBody.mesh(MATTE)), stampArm);
    boss.scale.setScalar(1.12);
    const chief = join(boss, bossBody.top, { skin: 3, hair: 1, style: 'bob', tilt: 9, lift: 0.02, earring: 0xf4e6cf, lip: 0x94343c }, { yaw: 0.2, pitch: 0.02, heed: 0.55 });

    const chef = new THREE.Group(), pan = new THREE.Group(), WHITE = 0xe9e4dc;
    chef.position.set(1.3, 0.05, -1.75);
    chef.scale.setScalar(1.14);
    const cb = new Body({ coat: WHITE, from: 0.1 });
    // double-breasted: a flap that crosses the chest, piped along its edge, with two rows of buttons
    cb.wear(0xf7f3ec, 0.2, 0.655, (y) => -lerp(0.62, 0.16, seg(y, 0.5, 0.66)), 1.0, { off: 0.012, m: 10 });
    cb.wear(C.indigo, 0.2, 0.655, (y) => -lerp(0.68, 0.24, seg(y, 0.5, 0.66)), (y) => -lerp(0.61, 0.15, seg(y, 0.5, 0.66)), { off: 0.015, n: 1, m: 10 });
    for (const a of [-0.36, 0.36]) for (const y of [0.33, 0.42, 0.51]) cb.button(a, y, C.navy, 0.018);
    cb.neck(C.skin[1]).add(new THREE.TorusGeometry(0.082, 0.032, 8, 20), 0xc93f4a, 0, 0.7, 0.004, { rx: PI / 2 }).ball(0.028, 0xc93f4a, 0, 0.675, 0.098, { n: 10, m: 8 });
    for (const s of [-1, 1]) cb.box(0.036, 0.09, 0.016, 0xb23440, s * 0.026, 0.632, 0.128, { r: 0.007, rz: s * 0.35, rx: -0.4 });
    cb.wear(0x3d3b86, 0.1, 0.27, -1.5, 1.5, { off: 0.016 }).wear(0x57539f, 0.255, 0.285, -3.1416, 3.1416, { off: 0.018, n: 20, m: 1 });
    arm(cb, -1, [-0.17, 0.6, 0], [-0.25, 0.7, 0.3], { sleeve: WHITE, cuff: C.indigo, skin: C.skin[1], curl: true });
    cb.stick([-0.2, 0.62, 0.4], [-0.33, 0.92, 0.2], 0.013, C.oak).ball(1, C.oak, -0.345, 0.95, 0.18, { n: 10, m: 8, sx: 0.036, sy: 0.05, sz: 0.018 });
    pan.position.set(0.16, 0.62, 0.02);
    const pa = arm(new Batch(), 1, [0, 0, 0], [-0.02, 0.1, 0.34], { sleeve: WHITE, cuff: C.indigo, skin: C.skin[1], curl: true, elbow: [0.11, -0.04, 0.16] });
    const wok = new Batch().add(lathe([[0, 0], [0.13, 0.005], [0.225, 0.085], [0.235, 0.09], [0.225, 0.1], [0.125, 0.02], [0, 0.015]], 32), 0x4c5268, -0.16, 0.075, 0.6).stick([-0.07, 0.15, 0.42], [-0.01, 0.1, 0.27], 0.02, 0x2a2436);
    pan.add(quiet(pa.mesh(MATTE)), wok.mesh(SHINE, { shadow: false }));
    chef.add(quiet(cb.mesh(MATTE)), pan);
    const cook1 = join(chef, cb.top, { skin: 1, hair: 0, style: 'short', moustache: true }, { yaw: -0.05, pitch: 0.06, heed: 0.4, gy: -0.05 });
    // pleated hat with a crisp band
    const hat = new Batch().add(sheet(48, 10, (u, v) => {
      const y = lerp(0.2, 0.4, v), a = u * 6.2832, r = table([[0.2, 0.178], [0.25, 0.205], [0.32, 0.232], [0.37, 0.2], [0.39, 0.11], [0.4, 0]], y) * (1 + 0.045 * Math.cos(a * 12) * Math.sin(clamp(v * 1.15) * PI));
      return [Math.sin(a) * r, y + (1 - Math.abs(v * 2 - 1)) * 0.0, Math.cos(a) * r];
    }, true), 0xfaf7f2).tube(0.196, 0.2, 0.105, 0xffffff, 0, 0.158, 0, { n: 32 }).tube(0.2015, 0.202, 0.018, C.indigo, 0, 0.113, 0, { n: 32 }).mesh(TOY);
    quiet(hat);
    hat.rotation.x = -0.2; hat.position.set(0, -0.005, -0.012);
    cook1.head.add(hat);

    const waiter = new THREE.Group();
    const VEST = 0x2b2f66, BIB = 0xf2ebdf, wb = new Body({ coat: VEST, from: 0.2 });
    const open = (y) => 0.46 * seg(y, 0.4, 0.66) ** 0.8;
    wb.wear(0xffffff, 0.4, 0.68, (y) => -open(y), open).neck(C.skin[0]).collar(0xffffff, 0.85);
    for (const y of [0.3, 0.37]) wb.button(0, y, C.brass, 0.014);
    for (const s of [-1, 1]) wb.add(new THREE.ConeGeometry(0.034, 0.062, 10), 0xc93f4a, s * 0.034, 0.678, 0.104, { rz: s * PI / 2, sz: 0.55 }).stick([s * 0.075, 0.05, 0], [s * 0.08, 0.24, 0], 0.06, 0x1b1e42);
    wb.ball(0.016, 0xa52f3a, 0, 0.678, 0.112, { n: 8, m: 6 });
    // long apron: skirt, waistband, and a bow with two tails at the back
    wb.add(sheet(24, 5, (u, v) => { const a = lerp(-1.75, 1.75, u), r = 0.2 + (1 - v) * 0.03 + Math.sin(a * 7) * 0.006 * (1 - v); return [Math.sin(a) * r, lerp(0.09, 0.27, v), Math.cos(a) * r * FLAT]; }), BIB);
    wb.wear(0xd9cdb8, 0.25, 0.285, -3.1416, 3.1416, { off: 0.016, n: 20, m: 1 });
    for (const s of [-1, 1]) wb.add(new THREE.TorusGeometry(0.036, 0.011, 6, 14), 0xd9cdb8, s * 0.04, 0.275, -0.178, { sy: 0.6, rz: s * 0.3 }).stick([s * 0.012, 0.265, -0.18], [s * 0.045, 0.12, -0.21], 0.011, 0xd9cdb8);
    for (const s of [-1, 1]) arm(wb, s, [s * 0.17, 0.6, 0], [s * 0.255, 0.665, 0.33], { sleeve: 0xf7f4ee, cuff: 0xffffff, skin: C.skin[0], elbow: [s * 0.29, 0.47, 0.13] });
    const salver = new Batch().add(lathe([[0, 0], [0.25, 0], [0.285, 0.03], [0.275, 0.036], [0.245, 0.012], [0, 0.012]], 36), C.brass, 0, 0.665, 0.42);
    waiter.add(quiet(wb.mesh(MATTE)), salver.mesh(TOY));
    waiter.scale.setScalar(1.1);
    const server = join(waiter, wb.top, { skin: 0, hair: 1, style: 'short', tilt: -9, lift: 0.03 }, { yaw: 0, pitch: 0.02, heed: 0.25 });
    inn.add(host, boss, chef, waiter);

    /* faces: every eye, brow and laughing mouth is one of three instanced shapes */
    const N = cast.length, still1 = { shadow: false };
    const eyes = many(new Batch().ball(1, 0x1d1220, 0, 0, 0, { n: 12, m: 7, sx: 0.0255, sy: 0.034, sz: 0.011 }).ball(0.0085, 0xffffff, 0.008, 0.013, 0.0095, { n: 7, m: 5, sz: 0.004 }).parts.reduce((a, b) => THREE.mergeGeometries([a, b])), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 }), N * 2, still1);
    const arcs = many(new THREE.TorusGeometry(0.028, 0.0078, 5, 10, 2.5).rotateZ(PI / 2 - 1.25), new THREE.MeshStandardMaterial({ color: 0x1d1220, roughness: 0.5 }), N * 2, still1);
    const brows = many(new THREE.TorusGeometry(0.06, 0.0092, 6, 8, 0.95).rotateZ(PI / 2 - 0.475).translate(0, -0.06, 0), new THREE.MeshStandardMaterial({ roughness: 0.7 }), N * 2, { shadow: false, colors: true });
    const laugh = many(wrap(new Batch().add(new THREE.SphereGeometry(1, 16, 6, 0, PI * 2, PI / 2, PI / 2), 0xa02232, 0, 0, 0, { sx: 0.047, sy: 0.056, sz: 0.007 }).ball(1, 0xff9a98, 0, -0.035, 0.006, { n: 10, m: 6, sx: 0.027, sy: 0.014, sz: 0.006 }).add(new THREE.BoxGeometry(0.076, 0.014, 0.006, 6), 0xfff3e4, 0, -0.0075, 0.0075).parts.reduce((a, b) => THREE.mergeGeometries([a, b]))), new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x9a8c90 }), N, still1);
    const shoes = many(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshStandardMaterial({ color: 0x3a2018, roughness: 0.35 }), 2);
    // Shadows come from plain shapes tucked inside the figures, at a tenth of the cost.
    const cores = many(new THREE.SphereGeometry(1, 12, 8), TOY_PLAIN, N * 2);
    for (const c of cast) { brows.setColorAt(c.i * 2, c.brow); brows.setColorAt(c.i * 2 + 1, c.brow); }
    inn.add(eyes, arcs, brows, laugh, shoes, cores);
    const A4 = new THREE.Matrix4(), B4 = new THREE.Matrix4(), QF = new THREE.Quaternion(), EF = new THREE.Euler(0, 0, 0, 'YXZ'), PF = new THREE.Vector3(), SF = new THREE.Vector3(), NONE = new THREE.Matrix4().makeScale(0, 0, 0), focus = new THREE.Vector3();
    const place = (inst, i, a, e, r, sx, sy, roll = 0) => {
      const q = Math.cos(e) * r;
      PF.set(Math.sin(a) * q, Math.sin(e) * r, Math.cos(a) * q * 0.97);
      B4.compose(PF, QF.setFromEuler(EF.set(-e * 0.9, a * 0.9, roll)), SF.set(sx, sy, 1)).premultiply(A4);
      inst.setMatrixAt(i, B4);
    };
    function act(T) {
      for (const c of cast) {
        c.root.updateMatrix();
        // where the story is, seen from this pair of eyes
        PF.setFromMatrixPosition(c.head.matrix).applyMatrix4(c.root.matrix);
        const dx = focus.x - PF.x, dy = focus.y - PF.y, dz = focus.z - PF.z;
        const turn = Math.atan2(dx, dz) - c.root.rotation.y, yaw = clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -1.25, 1.25), pitch = clamp(-Math.atan2(dy, Math.hypot(dx, dz)), -0.3, 0.3);
        const idle = calm ? 0 : Math.sin(T * 0.42 + c.i * 2.3), nod = calm ? 0 : Math.sin(T * 0.63 + c.i * 1.7);
        const heed = c.heed * (1 - smooth(seg(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))), 1.2, 2.2))); // nobody twists right round
        c.head.rotation.set(lerp(c.pitch, pitch, heed) + nod * 0.025, lerp(c.yaw, yaw, heed) + idle * 0.07, (calm ? 0 : Math.sin(T * 0.35 + c.i)) * 0.03 + (c.roll ?? 0));
        c.head.updateMatrix();
        A4.multiplyMatrices(c.root.matrix, c.head.matrix);
        cores.setMatrixAt(c.i * 2, B4.makeScale(0.17, 0.185, 0.165).premultiply(A4));
        cores.setMatrixAt(c.i * 2 + 1, B4.makeScale(0.165, (c.top - c.low) * 0.47, 0.14).setPosition(0, (c.top + c.low) / 2, 0).premultiply(c.root.matrix));
        const beat = (T + c.i * 1.37) % (3.6 + (c.i % 4) * 0.7), lid = calm || beat > 0.22 ? 0 : Math.sin(beat / 0.22 * PI), glad = c.joy > 0.5;
        for (const s of [-1, 1]) {
          const j = c.i * 2 + (s + 1) / 2;
          if (glad) { eyes.setMatrixAt(j, NONE); place(arcs, j, s * 0.36, -0.045, HR * 1.0, 1, 1.05); }
          else { arcs.setMatrixAt(j, NONE); place(eyes, j, s * 0.36 + c.gx, -0.02 + c.gy, HR * 0.99, 1, 1 - 0.9 * lid); }
          place(brows, j, s * 0.38, 0.3 + c.raise * 0.09, HR * 1.0, 1, 1, s * 0.04);
        }
        const m = c.laugh ?? 0;
        if (m > 0.02) place(laugh, c.i, 0, -0.24, HR * 1.04, 0.85 + 0.45 * m, 1.3 * m); else laugh.setMatrixAt(c.i, NONE);
      }
      cores.done(); eyes.done(); arcs.done(); brows.done(); laugh.done();
    }

    /* ---- cooking ---- */
    const fire = many(sheet(8, 9, (u, v) => { const a = u * 6.2832, q = table([[0, 0.012], [0.22, 0.036], [0.45, 0.031], [0.75, 0.013], [1, 0]], v); return [Math.sin(a) * q, v * 0.2, Math.cos(a) * q]; }, true), new THREE.MeshBasicMaterial({ vertexColors: true }), 14, { shadow: false });
    { // gas blue at the ring, then orange, then a yellow tip
      const g = fire.geometry, a = g.attributes.position, c = new Float32Array(a.count * 3), k = new THREE.Color(), stops = [0x2f6bff, 0xff7a1c, 0xff9a26, 0xffd35a].map((q) => new THREE.Color(q));
      for (let i = 0; i < a.count; i++) { const h = a.getY(i) / 0.2, v = h < 0.12 ? 0 : 1 + (h - 0.12) * 2.27, j = Math.min(2, Math.floor(v)); k.copy(stops[j]).lerp(stops[j + 1], smooth(clamp(v - j))).multiplyScalar(1.25).toArray(c, i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    }
    fire.position.set(1.3, 0.785, -1.045);
    const bits = many(new THREE.DodecahedronGeometry(0.036, 0), new THREE.MeshStandardMaterial({ roughness: 0.5 }), 16, { colors: true, shadow: false });
    for (let i = 0; i < 16; i++) bits.setColorAt(i, new THREE.Color([0xf0c65a, 0x74b05a, 0xc4483a, 0xf6ead0][i % 4]));
    const steam = puffs(11, `v=seed; float k2=fract(t*.22+seed.x); a=sin(k2*3.1416)*k; vec3 p=vec3((seed.y-.5)*.25+sin(k2*5.+seed.z*9.)*.14*k2, k2*1.05, (seed.w-.5)*.2); vec4 q=modelViewMatrix*vec4(p,1.); gl_PointSize=(260.+520.*k2)/-q.z*2.; gl_Position=projectionMatrix*q;`,
      'gl_FragColor=vec4(1.,.9,.8,pow(1.-d,2.)*.03*a);');
    steam.position.set(1.3, 0.95, -1.05);
    inn.add(fire, bits, steam);

    /* ---- the dish ---- */
    const MIX = [2.3, 1.72, -0.85], PASS = [2.3, 0.73, -0.98];
    const things = [
      (() => { const b = new Batch(), r = random(3); for (let i = 0; i < 26; i++) b.add(new THREE.CapsuleGeometry(0.018, 0.06, 2, 6), i % 5 ? 0xfff6e2 : 0xf1c45a, (r() - 0.5) * 0.2, (r() - 0.5) * 0.17, (r() - 0.5) * 0.2, { rx: r() * 3, rz: r() * 3 }); return b; })(),
      (() => { const b = new Batch().ball(0.13, 0xc93a3a, 0, 0, 0, { sy: 0.85, n: 20, m: 12 }); for (let i = 0; i < 5; i++) b.ball(1, C.leaf, Math.sin(i * 1.257) * 0.045, 0.11, Math.cos(i * 1.257) * 0.045, { n: 8, m: 5, sx: 0.02, sy: 0.012, sz: 0.05, ry: i * 1.257 }); return b; })(),
      (() => { const b = new Batch(); for (let i = 0; i < 7; i++) b.ball(1, i % 2 ? 0x59a34f : 0x7cc25f, Math.sin(i * 0.9) * 0.08, 0.05 + (i % 3) * 0.025, Math.cos(i * 0.9) * 0.08, { n: 10, m: 6, sx: 0.045, sy: 0.02, sz: 0.085, ry: i * 0.9, rx: -0.5 }); return b.stick([0, -0.13, 0], [0, 0.05, 0], 0.013, C.leaf); })(),
    ].map((b) => quiet(b.mesh(TOY)));
    const dish = new THREE.Group();
    const bowl = new Batch().add(lathe([[0, 0], [0.13, 0], [0.13, 0.02], [0.24, 0.08], [0.29, 0.18], [0.305, 0.2], [0.285, 0.21], [0.27, 0.18], [0, 0.15]], 36), 0xd98a4e);
    for (const s of [-1, 1]) bowl.add(new THREE.TorusGeometry(0.055, 0.016, 8, 16), C.brass, s * 0.32, 0.17, 0, { rx: PI / 2 });
    const food = new Batch(), rf = random(21);
    food.add(new THREE.SphereGeometry(0.27, 24, 8, 0, PI * 2, 0, PI / 2), 0xf0b64c, 0, 0.17, 0, { sy: 0.5 });
    for (let i = 0; i < 110; i++) { const a = rf() * 6.28, r = Math.sqrt(rf()) * 0.25; food.add(new THREE.CapsuleGeometry(0.012, 0.045, 1, 5), [0xffe0a0, 0xf4b440, 0xe08a26][i % 3], Math.sin(a) * r, 0.175 + Math.sqrt(1 - (r / 0.27) ** 2) * 0.135, Math.cos(a) * r, { rx: rf() * 3, ry: rf() * 3, rz: 1.3 }); }
    for (let i = 0; i < 9; i++) { const a = i * 2.2, r = 0.05 + (i % 3) * 0.06; food.ball(1, i % 3 === 1 ? 0xb8372f : 0x4f9a4a, Math.sin(a) * r, 0.315 - r * 0.24, Math.cos(a) * r, { n: 8, m: 6, sx: 0.04, sy: 0.018, sz: 0.022 + (i % 3) * 0.014, ry: a }); }
    dish.add(bowl.mesh(SHINE), quiet(food.mesh(TOY)));
    const sparkle = puffs(70, `v=seed; float o=1.-pow(1.-k,3.); vec3 u2=normalize(seed.xyz-.5); vec3 p=u2*(.12+seed.w*.85*o); p.y+=.1-o*o*.25; vec4 q=modelViewMatrix*vec4(p,1.); a=sin(clamp(k,0.,1.)*3.1416); gl_PointSize=(18.+seed.w*44.)/-q.z*2.*a; gl_Position=projectionMatrix*q;`,
      'gl_FragColor=vec4(mix(vec3(.45,.28,1.),vec3(.95,.85,1.),1.-smoothstep(.2,.55,d))*1.4,(1.-smoothstep(.45,1.,d))*a);');
    sparkle.position.set(...MIX);
    inn.add(...things, dish, sparkle);

    /* ---- order ticket and signs ---- */
    const card = new THREE.Group();
    card.add(mesh(new THREE.RoundedBoxGeometry(0.62, 0.8, 0.03, 2, 0.014), new THREE.MeshStandardMaterial({ color: 0xcdc6ba, emissive: 0xffe3b8, emissiveIntensity: 0.06, roughness: 0.6 })));
    card.add(panel(0.6, 0.78, (c, W, H) => {
      c.fillStyle = '#5546ff'; round(c, W * 0.06, H * 0.05, W * 0.88, H * 0.23, 14); c.fill();
      c.fillStyle = '#fff'; c.font = `750 ${H * 0.15}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Order', W / 2, H * 0.17);
      [0.62, 0.48, 0.56].forEach((w, i) => { const y = H * (0.4 + i * 0.17); c.fillStyle = '#8b7cff'; c.beginPath(); c.arc(W * 0.15, y, W * 0.05, 0, 7); c.fill(); c.fillStyle = '#6a6f92'; round(c, W * 0.27, y - H * 0.024, W * w, H * 0.048, 8); c.fill(); });
    }, { px: 420, at: [0, 0, 0.017] }));
    const seal = panel(0.34, 0.34, (c, W) => { c.fillStyle = '#2fa873'; c.beginPath(); c.arc(W / 2, W / 2, W * 0.48, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = W * 0.12; c.lineCap = c.lineJoin = 'round'; tick(c, W * 0.49, W * 0.53, W * 0.46); }, { px: 420, at: [0.26, -0.33, 0.03] });
    card.add(seal);
    const ask = pill('Approve?', '#ff7348', '#2a0d08', 1.6), yes = pill('Approved', '#4fd195', '#06281a', 1.75, { mark: true });
    const crave = pill('Something spicy, with rice', '#eceefa', '#2a2560', 3.05, { tail: true });
    for (const m of [ask, yes, crave]) m.renderOrder = 6;
    inn.add(card, ask, yes, crave);

    const code = panel(0.44, 0.44, (c, W) => {
      const r = random(77), n = 15, s = W / (n + 3);
      c.fillStyle = '#fbfaff'; round(c, 0, 0, W, W, W * 0.07); c.fill();
      c.fillStyle = '#191b3a';
      const eye = (x, y) => x < 0 || y < 0 ? 0 : x < 5 && y < 5;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!eye(x, y) && !eye(n - 1 - x, y) && !eye(x, n - 1 - y) && r() > 0.5) c.fillRect((x + 1.5) * s, (y + 1.5) * s, s + 0.6, s + 0.6);
      for (const [x, y] of [[0, 0], [n - 4, 0], [0, n - 4]]) { c.fillRect((x + 1.5) * s, (y + 1.5) * s, 4 * s, 4 * s); c.fillStyle = '#fbfaff'; c.fillRect((x + 2.1) * s, (y + 2.1) * s, 2.8 * s, 2.8 * s); c.fillStyle = '#191b3a'; c.fillRect((x + 2.7) * s, (y + 2.7) * s, 1.6 * s, 1.6 * s); }
    }, { px: 420, transparent: false, at: [QR[0], QR[1] + 0.27, QR[2] + 0.022] });
    code.rotation.x = -0.14;
    code.material.color.setScalar(0.82);
    const back = mesh(new THREE.RoundedBoxGeometry(0.5, 0.5, 0.03, 2, 0.014), SHINE_BRASS, { at: [QR[0], QR[1] + 0.27, QR[2] + 0.002] });
    back.rotation.x = -0.14;
    const scan = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.022, 0.012), glow(P.cyan, 2.2));
    const ray = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: P.cyan, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    ray.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    ray.frustumCulled = false;
    inn.add(code, back, scan, ray);

    const START = [QR[0], 1.35, 0.85], DESK = [-1.14, 1.42, -0.95], HOOK = [0.5, 1.28, -0.85];
    const toDesk = cable([START, [0.05, 2.3, 0.7], [-0.75, 2.3, -0.1], DESK], { radius: 0.024, color: P.amber, color2: P.cyan, dashes: 5, power: 2.6 });
    const toCook = cable([DESK, [-0.75, 1.95, -0.95], [0.0, 1.9, -0.95], HOOK], { radius: 0.024, color: P.green, color2: P.amber, dashes: 4, power: 2.4 });
    const toShelf = cable([[0.0, 1.55, 0.95], [0.5, 2.3, -0.2], [1.6, 2.35, -1.6], [2.07, 1.62, -2.25]], { radius: 0.024, color: P.violet, color2: P.indigo, dashes: 5, power: 2.8 });
    const trail = cable([[2.35, -0.32], [1.75, -0.22], [1.0, -0.28], [0.3, -0.22], [-0.12, 0.08]].map(([x, z]) => [x, 0.8, z]), { radius: 0.032, color: 0xffd08a, color2: 0xff9d3c, dashes: 3, power: 2.6 });
    inn.add(toDesk, toCook, toShelf, trail);
    const hook = new Batch().tube(0.012, 0.012, 0.62, C.brass, HOOK[0], 1.0, HOOK[2] - 0.06, { n: 8 }).tube(0.09, 0.11, 0.03, C.brass, HOOK[0], 0.735, HOOK[2] - 0.06).mesh(SHINE, { shadow: false });
    inn.add(hook);

    /* ---- the bill: a paper strip that grows out of the stand and curls at its free end ---- */
    const BN = 56, BW = 0.52, BL = 2.5;
    const bg = new THREE.PlaneGeometry(BW, 1, 1, BN);
    const paper = document.createElement('canvas');
    paper.width = 420; paper.height = 2048;
    {
      const c = paper.getContext('2d'), W = 210, u = 1024 / BL;
      c.scale(2, 2);
      c.fillStyle = '#fbf6ea'; c.fillRect(0, 0, W, 1024);
      c.fillStyle = '#b8b5c4';
      for (let y = 0.1; y < 1.1; y += 0.12) { round(c, 22, y * u, 95, 13, 6); c.fill(); round(c, 150, y * u, 38, 13, 6); c.fill(); }
      c.fillStyle = '#231f4d'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 92px ${FONT}`; c.fillText('Bill', W / 2, 1.32 * u);
      c.fillStyle = '#8a88a5';
      for (const y of [1.5, 1.6, 1.7]) { round(c, 22, y * u, 98, 15, 7); c.fill(); round(c, 146, y * u, 42, 15, 7); c.fill(); }
      c.fillStyle = '#5546ff'; round(c, 22, 1.81 * u, 166, 34, 10); c.fill();
    }
    const bt = new THREE.CanvasTexture(paper);
    bt.colorSpace = THREE.SRGBColorSpace; bt.anisotropy = 16;
    const bill = mesh(bg, new THREE.MeshStandardMaterial({ map: bt, side: THREE.DoubleSide, roughness: 0.75, emissive: 0xffe0b0, emissiveMap: bt, emissiveIntensity: 0.22 }));
    bill.frustumCulled = false;
    bill.position.set(QR[0], QR[1] + 0.03, QR[2] - 0.05);
    inn.add(bill);
    let printed = -1;
    function print(L, breeze) {
      if (Math.abs(L + breeze - printed) < 1e-5) return;
      printed = L + breeze;
      const a = bg.attributes.position, uv = bg.attributes.uv, ds = L / BN;
      let y = 0, z = 0, ang = -0.1 + breeze;
      for (let i = 0; i <= BN; i++) {
        const row = BN - i, from = L - i * ds;
        for (let j = 0; j < 2; j++) { a.setXYZ(row * 2 + j, (j - 0.5) * BW, y, z); uv.setXY(row * 2 + j, j, 1 - from / BL); }
        const curl = from < 1.02 ? smooth(clamp(L / 1.3)) * smooth(clamp((1.02 - from) * 5)) / (0.09 + from * 0.15) : 0;
        ang += curl * ds;
        y += Math.cos(ang) * ds; z += Math.sin(ang) * ds;
      }
      a.needsUpdate = uv.needsUpdate = true;
      bg.computeVertexNormals();
    }

    /* ---- per frame ---- */
    const v = new THREE.Vector3(), w = new THREE.Vector3();
    let tall = false;
    const frontSign = group.getObjectByName('plaque');
    const pop = (o, k, size = 1) => { o.visible = k > 0.01; if (o.visible) o.scale.setScalar(size * outBack(clamp(k), 1.9)); };
    const arc = (out, a, b, k, up) => out.set(lerp(a[0], b[0], k), lerp(a[1], b[1], k) + Math.sin(k * PI) * up, lerp(a[2], b[2], k));
    const tray = [0, 0, 0], tableSpot = [0.2, 0.655, 1.2];

    return {
      group,
      update({ p, t }) {
        p = clamp(p);
        const s = aim(p), T = calm ? 1.1 : t;
        motes.tick(T); city.u.t.value = T;
        const sign = tall ? smooth(seg(p, 0.24, 0.16)) : 1; // on phones the close-up would cut it in half beside the heading
        frontSign.visible = sign > 0.01; frontSign.material.opacity = sign;

        /* 1: roof, front and side lift away one after another; lamps come on */
        const off = (o, a, b, turn) => {
          const k = seg(p, a, b), dip = Math.sin(clamp(k / 0.16) * PI) * 0.05;
          o.visible = k < 0.88; // out of the picture by then
          o.position.y = k <= 0 ? 0 : -dip + 12 * Math.max(0, (k - 0.1) / 0.9) ** 2.3;
          o.position.z = -2.4 * k * k; o.position.x = turn * 2.2 * k * k;
          o.rotation.z = -turn * 0.16 * k * k;
        };
        off(shellRoof, 0.028, 0.108, 0.8); off(shellFront, 0.05, 0.122, 0); off(shellSide, 0.062, 0.13, 1);
        setGlow(lit, 1.15 + 0.12 * Math.sin(T * 0.9));
        // The dining room dims while the kitchen has the stage.
        const hush = 1 - 0.7 * pulse(p, 0.535, 0.575, 0.735, 0.775);
        // Each flex hangs straight down out of the dark, once the roof is out of its way.
        const rise = smooth(seg(p, 0.066, 0.115)), top = lerp(2.98, 8, smooth(seg(p, 0.088, 0.125)));
        for (let i = 0; i < 6; i++) {
          const l = LAMPS[i], ly = lerp(Math.min(l.y, 2.25), l.y, rise), k = seg(p, l.on, l.on + 0.022);
          // A filament catches, dips, then settles.
          const power = (k <= 0 ? 0 : k < 0.3 ? k * 2.4 : k < 0.5 ? 0.35 : lerp(0.35, 1, outExpo((k - 0.5) * 2))) * (i < 4 ? hush : 1);
          const sw = i === 2 ? 0 : Math.sin(T * 0.8 + i * 1.7) * 0.008 + Math.sin(k * 12) * (1 - k) * k * 0.08;
          const drop = top - ly - 0.28 * l.s, cx = l.x + Math.sin(sw) * drop;
          shades.put(i, { x: cx, y: ly, z: l.z, s: l.s, rz: sw * 2, color: MIXED.copy(COLD).lerp(DIM.copy(HOT).multiplyScalar(0.45 + 0.55 * power), clamp(power * 5)) });
          bulbs.put(i, { x: cx, y: ly + 0.05, z: l.z, s: l.s, color: P.amber, power: 0.12 + power * 1.35 });
          pools.put(i, { x: cx, y: i < 3 ? 0.672 : i === 3 ? 0.83 : 0.74, z: l.z, s: Math.max(0.001, power) * (i < 3 ? 1.5 : 1.1) });
          if (i !== 2) {
            const j = i > 2 ? i - 1 : i;
            cords.put(j, { x: (cx + l.x) / 2, y: (top + ly + 0.28 * l.s) / 2, z: l.z, sx: 1, sy: drop, sz: 1, rz: sw });
          }
        }
        shades.done(); cords.done(); bulbs.done(); pools.done();
        // The same lamp plays porch light while the house is shut, then moves inside.
        const porch = p < 0.09;
        warm.position.set(porch ? 0.6 : -0.4, porch ? 1.5 : 4.3, porch ? 4.4 : 0.9);
        night.material.uniforms.porch.value = 1 - smooth(seg(p, 0.05, 0.088));
        inn.visible = p > 0.0275;
        warm.intensity = porch ? 9 * (1 - smooth(seg(p, 0.05, 0.088))) : 12 * smooth(seg(p, 0.098, 0.14)) * hush;

        /* 2: scan, ticket, approval */
        const lift = pulse(p, 0.2, 0.258, 0.31, 0.345), scanOn = pulse(p, 0.25, 0.256, 0.286, 0.296);
        reach.rotation.x = lerp(0.35, -0.12, lift);
        scan.visible = ray.visible = scanOn > 0.02;
        if (scan.visible) {
          const y = 0.27 + 0.2 * Math.cos(seg(p, 0.25, 0.296) * PI * 3 + (calm ? 0 : Math.sin(T * 3) * 0.3));
          scan.position.set(QR[0], QR[1] + y, QR[2] + 0.05 - (y - 0.27) * 0.14);
          ray.geometry.attributes.position.setXYZ(0, -0.11, 1.12, 1.13);
          ray.geometry.attributes.position.setXYZ(1, QR[0] - 0.24, QR[1] + y, scan.position.z);
          ray.geometry.attributes.position.setXYZ(2, QR[0] + 0.24, QR[1] + y, scan.position.z);
          ray.geometry.attributes.position.needsUpdate = true;
          ray.material.opacity = 0.5 * scanOn;
        }
        const born = seg(p, 0.277, 0.299), a1 = inOut(seg(p, 0.297, 0.334)), stamp = seg(p, 0.364, 0.386), ok = seg(p, 0.376, 0.392), a2 = inOut(seg(p, 0.396, 0.432));
        card.visible = born > 0 && p < 0.775;
        if (card.visible) {
          if (a2 > 0) toCook.curve.getPointAt(a2, v); else if (a1 > 0) toDesk.curve.getPointAt(a1, v); else v.set(START[0], lerp(0.9, START[1], outBack(born, 1.6)), START[2]);
          const moving = Math.sin(a1 * PI) - Math.sin(a2 * PI), gone = smooth(seg(p, 0.75, 0.775));
          v.y += (calm ? 0 : Math.sin(T * 1.6) * 0.02) + gone * 0.8;
          card.position.copy(v);
          card.scale.setScalar(Math.max(0.01, outBack(born, 1.8)) * lerp(1, 0.8, a2) * (1 - gone) * (1 + Math.sin(ok * PI) * 0.12));
          face(card, s, moving * 0.3 + (calm ? 0 : Math.sin(T * 1.1) * 0.03));
          card.rotation.y += Math.sin(a1 * PI) * 0.7;
        }
        pop(seal, ok);
        stampArm.rotation.x = -0.75 * Math.sin(clamp(stamp * 1.5) * PI * 0.5) * (1 - smooth(seg(stamp, 0.55, 0.75))) - (calm ? 0 : Math.sin(T * 0.9) * 0.03);
        pop(ask, seg(p, 0.325, 0.339) * (1 - seg(p, 0.373, 0.379)), 1 + (calm ? 0 : Math.sin(T * 4) * 0.015));
        pop(yes, seg(p, 0.377, 0.392) * (1 - seg(p, 0.49, 0.51)));
        for (const m of [ask, yes]) { m.position.set(-2.66, 1.72 + (calm ? 0 : Math.sin(T * 1.3) * 0.015), -1.55); face(m, s); }
        const loop = smooth(seg(p, 0.92, 0.96)) * 0.7;
        toDesk.flow = a1 * 0.7; toCook.flow = a2;
        toDesk.alpha = 1 - smooth(seg(p, 0.44, 0.53)) + loop * 0.6; toCook.alpha = 1 - smooth(seg(p, 0.46, 0.54)) + loop * 0.6;
        toDesk.shift = toCook.shift = toShelf.shift = T * 0.5; trail.shift = T * 0.9;

        /* 3: cooking, and a dish made from what is on the shelf */
        const cook = smooth(seg(p, 0.42, 0.5)) * (1 - 0.55 * smooth(seg(p, 0.75, 0.85))), idle = seg(p, 0.146, 0.17), heat = Math.max(idle * 0.45, cook);
        stove.intensity = 2.2 * idle + 1.6 * cook * (0.85 + 0.15 * Math.sin(T * 13) * Math.sin(T * 7.3));
        fire.visible = heat > 0.01;
        if (fire.visible) {
          for (let i = 0; i < 14; i++) {
            const a = i * 0.4488, w1 = Math.sin(T * 5.2 + i * 2.4), w2 = Math.sin(T * 3.7 + i * 4.1), lean = 0.34 + w2 * 0.12;
            fire.put(i, { x: Math.sin(a) * 0.215, z: Math.cos(a) * 0.215, rx: lean * Math.cos(a), rz: -lean * Math.sin(a), sx: 0.8 + heat * 0.4, sz: 0.8 + heat * 0.4, sy: heat * (0.92 + (i % 3) * 0.16 + w1 * 0.2) });
          }
          fire.done();
        }
        const beat = calm ? 0.95 : (T * 0.62) % 1, flick = Math.sin(clamp((beat - 0.12) / 0.34) * PI);
        pan.rotation.x = -0.05 - (0.05 + cook * 0.17) * flick + 0.1 * cook * Math.sin(clamp(beat / 0.12) * PI);
        chef.rotation.z = Math.sin(T * 1.9) * 0.02; chef.rotation.x = -0.05 * flick * cook;
        pan.updateMatrix(); chef.updateMatrix();
        for (let i = 0; i < 16; i++) {
          const k = clamp((beat - 0.24 - (i % 5) * 0.016) / (0.46 + (i % 4) * 0.03)), h = Math.sin(k * PI) * (0.32 + (i % 6) * 0.085) * cook, a = i * 2.4, r = 0.035 + (i % 4) * 0.036;
          v.set(-0.16 + Math.sin(a) * r, 0.13, 0.6 + Math.cos(a) * r).applyMatrix4(pan.matrix).applyMatrix4(chef.matrix);
          bits.put(i, { x: v.x, y: v.y + h, z: v.z - h * 0.12, rx: k * 7 + i, rz: k * 5, s: 1.15 * smooth(idle) });
        }
        bits.done();
        steam.u.t.value = T; steam.u.k.value = Math.max(idle * 0.5, cook);

        const talk = seg(p, 0.497, 0.512) * (1 - seg(p, 0.543, 0.553));
        pop(crave, talk, 0.84);
        crave.position.set(tall ? 1.3 : 0.2, 1.76, 0.95); face(crave, s);
        toShelf.flow = seg(p, 0.512, 0.545); toShelf.alpha = 1 - smooth(seg(p, 0.6, 0.64)); toShelf.visible = toShelf.flow > 0.001 && p < 0.64;
        for (let i = 0; i < 16; i++) {
          const j = PICK.indexOf(i), [x, y, z] = jarAt(i), k = j < 0 ? 0 : pulse(p, 0.54 + j * 0.008, 0.556 + j * 0.008, 0.66, 0.7);
          jars.put(i, { x, y: y + k * 0.07, z: z + k * 0.1, color: stock[(i * 3) % 8], power: 1 + k * 1.1, rz: j < 0 ? 0 : Math.sin(seg(p, 0.545, 0.6) * PI * 4) * 0.12 * k });
          const open = j < 0 ? 0 : pulse(p, 0.555 + j * 0.008, 0.566 + j * 0.008, 0.66, 0.7);
          lids.put(i, { x: x + open * 0.1, y: y + 0.245 + k * 0.07 + open * 0.13, z: z + k * 0.1, rz: -open * 0.7 });
          if (j >= 0) halo.put(j, { x, y: y + 0.17, z: z - 0.06 + k * 0.1, s: k * (1 + (calm ? 0 : Math.sin(T * 3 + j) * 0.06)) });
        }
        jars.done(); lids.done(); halo.done();
        const merge = seg(p, 0.628, 0.65);
        for (let j = 0; j < 3; j++) {
          const o = things[j], k = inOut(seg(p, 0.562 + j * 0.01, 0.605 + j * 0.01)), q = jarAt(PICK[j]);
          o.visible = k > 0 && merge < 1;
          if (!o.visible) continue;
          const a = j * 2.094 + p * 60 + (calm ? 0 : T * 0.6), r = 0.34 * k * (1 - merge);
          arc(v, [q[0], q[1] + 0.2, q[2]], MIX, k, 0.5);
          o.position.set(v.x + Math.sin(a) * r, v.y + Math.cos(a * 2) * 0.04 * k, v.z + Math.cos(a) * r * 0.6);
          o.scale.setScalar(Math.max(0.01, smooth(clamp(k * 3)) * 1.25 * (1 - merge * 0.75)));
          o.rotation.set(k * 3, a, k * 2);
        }
        sparkle.u.k.value = seg(p, 0.64, 0.7); sparkle.visible = sparkle.u.k.value > 0 && sparkle.u.k.value < 1;

        /* 4: carried to the table, then the bill */
        const go = inOut(seg(p, 0.785, 0.852)), leave = smooth(seg(p, 0.9, 0.95));
        trail.curve.getPointAt(go, v); trail.curve.getTangentAt(go, w);
        const heading = Math.atan2(w.x, w.z), walk = Math.sin(go * PI);
        const turnTo = lerp(PI + 0.25, heading + (heading < 0 ? PI * 2 : 0), smooth(seg(p, 0.783, 0.797)));
        const out1 = inOut(seg(p, 0.662, 0.695)), out2 = inOut(seg(p, 0.695, 0.738));
        const bob = Math.abs(Math.sin((go + out1 + out2) * PI * 5)) * 0.035 * Math.max(walk, Math.sin(out1 * PI), Math.sin(out2 * PI));
        // Waits by the kitchen door, walks round the island, then takes the dish.
        waiter.position.set(p < 0.75 ? lerp(lerp(-0.5, -0.05, out1), 2.35, out2) : v.x, 0.05 + bob, p < 0.75 ? lerp(-1.95, -0.32, out1) : v.z);
        waiter.rotation.set(walk * 0.07, p < 0.75 ? lerp(lerp(0.15, PI / 2, smooth(seg(p, 0.685, 0.7))), PI + 0.25, smooth(seg(p, 0.722, 0.742))) : lerp(turnTo, 0.1, smooth(seg(p, 0.845, 0.862))), Math.sin(go * PI * 5) * 0.03 + (calm ? 0 : Math.sin(T * 1.2) * 0.012));
        const ry = waiter.rotation.y;
        tray[0] = waiter.position.x + Math.sin(ry) * 0.46; tray[1] = waiter.position.y + 0.745; tray[2] = waiter.position.z + Math.cos(ry) * 0.46;
        const made = seg(p, 0.646, 0.668), load = inOut(seg(p, 0.765, 0.785)), serve = inOut(seg(p, 0.86, 0.88));
        dish.visible = made > 0;
        if (dish.visible) {
          if (serve > 0) arc(v, tray, tableSpot, serve, 0.22);
          else if (load > 0) arc(v, PASS, tray, load, 0.4);
          else { const fall = seg(p, 0.676, 0.7); v.set(PASS[0], lerp(MIX[1] - 0.12, PASS[1], fall * fall) + Math.sin(seg(p, 0.7, 0.715) * PI) * 0.06, lerp(MIX[2], PASS[2], fall)); }
          dish.position.copy(v);
          dish.scale.setScalar(Math.max(0.01, outBack(made, 2.2)) * lerp(1.22, 0.86, Math.max(load, serve)));
          dish.rotation.y = (1 - outExpo(made)) * 4 + p * 3;
        }
        trail.flow = go; trail.alpha = 1 - smooth(seg(p, 0.86, 0.905)); if (trail.alpha <= 0) trail.visible = false;
        const L = BL * lerp(0, 1, smooth(seg(p, 0.872, 0.93)));
        bill.visible = L > 0.02;
        if (bill.visible) print(L * 0.93, calm ? 0 : Math.sin(T * 1.1) * 0.02);

        // two shoes under the apron, stepping in time with the bob
        const stride = Math.max(walk, Math.sin(out1 * PI), Math.sin(out2 * PI)), step = (go + out1 + out2) * PI * 5;
        waiter.updateMatrix();
        for (const s of [-1, 1]) {
          const f = Math.sin(step + (s > 0 ? 0 : PI)) * stride;
          B4.compose(PF.set(s * 0.085, 0.045 + Math.max(0, Math.cos(step + (s > 0 ? 0 : PI))) * 0.05 * stride, 0.05 + f * 0.1), QF.identity(), SF.set(0.066, 0.05, 0.115)).premultiply(waiter.matrix);
          shoes.setMatrixAt((s + 1) / 2, B4);
        }
        shoes.done();

        /* small signs of life */
        host.rotation.x = Math.sin(T * 1.1) * 0.012 + leave * 0.05;
        boss.rotation.y = lerp(0.12, 0.35, a1) - 0.2 * a2 + (calm ? 0 : Math.sin(T * 0.7) * 0.05);

        /* everyone follows the story: code, ticket, stove, dish, bill */
        focus.set(QR[0], QR[1] + 0.25, QR[2]);
        if (card.visible) focus.lerp(card.position, smooth(seg(p, 0.285, 0.305)));
        focus.lerp(v.set(...MIX), smooth(seg(p, 0.53, 0.56)));
        if (dish.visible) focus.lerp(dish.position, smooth(seg(p, 0.66, 0.68)));
        focus.lerp(v.set(QR[0], 1.75, QR[2] + 0.2), smooth(seg(p, 0.895, 0.915)));
        const wow = pulse(p, 0.852, 0.872, 0.93, 0.95);
        hero.joy = pulse(p, 0.862, 0.872, 0.93, 0.95); hero.laugh = wow; hero.raise = Math.max(wow, 0.8 * pulse(p, 0.25, 0.262, 0.3, 0.32));
        friend.joy = pulse(p, 0.872, 0.882, 0.94, 0.96); friend.laugh = 0.7 * pulse(p, 0.866, 0.88, 0.935, 0.955); friend.raise = wow;
        cook1.joy = Math.max(pulse(p, 0.462, 0.472, 0.545, 0.555), pulse(p, 0.7, 0.71, 0.77, 0.78)); cook1.raise = pulse(p, 0.6, 0.63, 0.7, 0.72);
        chief.joy = pulse(p, 0.384, 0.39, 0.42, 0.43); chief.raise = pulse(p, 0.32, 0.335, 0.36, 0.37);
        server.joy = pulse(p, 0.875, 0.885, 0.95, 0.96); server.yaw = lerp(0.35, 0.95, clamp(walk * 2.5)); server.heed = 0.15;
        act(T);
      },
      camera(p, out, portrait) {
        tall = portrait;
        const [az, el, dist, x, y, z, fov] = aim(p), k = portrait ? lerp(0.93, 1.14, seg(dist, 8, 15)) : 1;
        out.look.set(x * 0.92, y * 0.92 + 0.68, z * 0.92);
        out.pos.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist * k).add(out.look);
        out.fov = fov;
      },
    };
  },
};
// Lampshades: their instance colour is also the light they give off.
const SHADE = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
SHADE.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * diffuseColor.r * .5;'); };
const TOY_PLAIN = new THREE.MeshLambertMaterial({ color: 0x3a2a34 });
const COLD = new THREE.Color(0x343a86), HOT = new THREE.Color(0xffb45c), MIXED = new THREE.Color(), DIM = new THREE.Color();
const MATTE_DARK = new THREE.MeshLambertMaterial({ color: 0x1a1428 });
const SHINE_BRASS = new THREE.MeshStandardMaterial({ color: C.brass, roughness: 0.3, metalness: 0.85 });
