// DineFlow: a restaurant in miniature. An order leaves the table, is approved, cooked, served and billed.
import { THREE, P, clamp, lerp, seg, smooth, inOut, outBack, outExpo, pulse, random, glow, setGlow, many, mesh, panel, label, wire, stage, dust, FONT, VIEW } from '../kit.js';

const PI = Math.PI;
const C = {
  cream: 0xf3e3cc, paper: 0xe2dbd2, wood: 0xa8683a, oak: 0xc88a52, dark: 0x5a3422, navy: 0x2b3270, indigo: 0x4a41b8, plum: 0x6d3f73,
  leaf: 0x3f7d58, leaf2: 0x63a06b, pot: 0x9a5a38, stone: 0x474a72, brass: 0xe0aa58, steel: 0xb9c0d6, mustard: 0xd99a2b, teal: 0x2f8c94, night: 0x1c2148,
  skin: [0xe9b98d, 0xc98d5f, 0x9a6440, 0xf0c8a0, 0xb87a4e], hair: [0x2a1a18, 0x4a2a1c, 0x1b1520, 0x6e4022, 0x33211e],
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
  tube(r0, r1, h, color, x, y, z, o = {}) { return this.add(new THREE.CylinderGeometry(r0, r1, h, o.n ?? 18), color, x, y, z, o); }
  ball(r, color, x, y, z, o = {}) { return this.add(new THREE.SphereGeometry(r, o.n ?? 16, o.m ?? 12), color, x, y, z, o); }
  /** Rounded stick between two points. */
  stick(a, b, r, color) {
    const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), len = d.length();
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    return this.add(new THREE.CapsuleGeometry(r, len, 4, 10), color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, { rx: e.x, ry: e.y, rz: e.z });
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

const MATTE = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.02 });
const TOY = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.3 });
const SHINE = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.27, metalness: 0.85 });

/* ---- people: turned wooden figures, facing +z ---- */
const BODY = [[0, 0], [0.2, 0], [0.235, 0.03], [0.235, 0.16], [0.205, 0.42], [0.165, 0.6], [0.1, 0.7], [0, 0.73]];
function person({ coat, skin = 0, hair = 0, seated = false, bun = false }) {
  const b = new Batch(), up = seated ? 0.4 : 0, k = seated ? 0.8 : 1, top = up + 0.73 * k;
  b.add(lathe(BODY), coat, 0, up, 0, { sy: k });
  b.ball(0.185, C.skin[skin], 0, top + 0.145, 0, { n: 24, m: 18 });
  b.add(new THREE.SphereGeometry(0.2, 24, 12, 0, PI * 2, 0, 1.5), C.hair[hair], 0, top + 0.152, -0.018, { rx: -0.78 });
  if (bun) b.ball(0.085, C.hair[hair], 0, top + 0.32, -0.12);
  if (seated) for (const s of [-1, 1]) { b.stick([s * 0.1, 0.45, 0.1], [s * 0.1, 0.44, 0.36], 0.075, C.navy); b.stick([s * 0.1, 0.4, 0.38], [s * 0.1, 0.1, 0.38], 0.06, C.navy); b.ball(0.075, C.dark, s * 0.1, 0.06, 0.42, { sz: 1.4 }); }
  b.top = top;
  return b;
}
const arm = (b, side, coat, skin, hand, y = 0.58) => {
  const elbow = [side * 0.25, (y + hand[1]) / 2 - 0.06, hand[2] * 0.4];
  b.stick([side * 0.16, y, 0.02], elbow, 0.058, coat).stick(elbow, hand, 0.052, coat).ball(0.062, C.skin[skin], ...hand);
  return b;
};

/* ---- furniture ---- */
function cloth(r, drop) {
  const g = lathe([[0, 0], [r * 0.6, 0.004], [r * 0.96, 0.002], [r, -0.02], [r * 1.02, -drop * 0.4], [r * 1.05, -drop]].reverse(), 72);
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
  b.box(0.42, 0.07, 0.4, color, 0, 0.36, 0, { r: 0.03, seg: 2 });
  for (const x of [-0.16, 0.16]) { b.stick([x, 0.04, 0.15], [x, 0.33, 0.14], 0.024, color); b.stick([x, 0.04, -0.17], [x, 0.84, -0.22], 0.024, color); }
  for (const y of [0.56, 0.7, 0.84]) b.box(0.36, 0.065, 0.035, color, 0, y, -0.205, { rx: -0.06, r: 0.015 });
  return b;
}
function plant(h = 0.6, seed = 1) {
  const b = new Batch(), r = random(seed);
  b.add(lathe([[0, 0], [0.13, 0], [0.18, 0.24], [0.2, 0.25], [0.2, 0.3], [0.16, 0.3], [0.15, 0.26], [0, 0.26]], 20), C.pot);
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4, k = i / 15, l = h * (0.55 + r() * 0.5);
    b.ball(1, i % 3 ? C.leaf : C.leaf2, Math.sin(a) * 0.13 * (1.3 - k), 0.27 + l * (0.35 + k * 0.4), Math.cos(a) * 0.13 * (1.3 - k), { n: 8, m: 6, sx: 0.07, sy: l * 0.42, sz: 0.035, ry: a, rx: 0.75 * (1 - k) });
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
  { x: 0.2, y: 2.28, z: 0.85, on: 0.098, s: 1 }, { x: -2.45, y: 2.0, z: 0.75, on: 0.11, s: 1 }, { x: 2.65, y: 1.03, z: 0.95, on: 0.122, s: 0.62 },
  { x: -3.0, y: 2.1, z: -1.3, on: 0.134, s: 0.8 }, { x: 0.95, y: 2.2, z: -1.35, on: 0.146, s: 0.8 }, { x: 2.65, y: 2.2, z: -1.35, on: 0.154, s: 0.8 },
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
  const W = 1024, H = 624, k = W / 7.4, cv = document.createElement('canvas'), r = random(4);
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  const tone = ['#b57a48', '#a96f40', '#c08551', '#9f673a', '#b98050'];
  for (let y = 0, n = 0; y < H; y += 0.2 * k, n++) for (let x = -r() * 150; x < W;) {
    const w = 130 + r() * 130;
    c.fillStyle = tone[Math.floor(r() * 5)]; c.fillRect(x, y, w - 2, 0.2 * k - 2);
    c.fillStyle = 'rgba(70,35,15,.13)'; for (let j = 0; j < 3; j++) c.fillRect(x + r() * w * 0.4, y + 4 + r() * 18, w * 0.5, 1.5);
    x += w;
  }
  const s = 0.3 * k;
  for (let i = 0; i * s < 3.75 * k; i++) for (let j = 0; j * s < 1.8 * k; j++) { c.fillStyle = (i + j) % 2 ? '#e9e2d6' : '#39407a'; c.fillRect(W - (i + 1) * s, j * s, s - 1.5, s - 1.5); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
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
    const ground = stage(17, 0x151938);
    ground.material.depthWrite = false; // so the soft city lights behind show through its fading edge
    group.add(d, ground);
    const motes = dust(90, [13, 6, 9], P.amber);
    const city = puffs(34, `v=seed; vec3 p=vec3((seed.x-.5)*46., -3.+seed.y*13., -15.-seed.z*9.); vec4 q=modelViewMatrix*vec4(p,1.); a=.5+.5*sin(t*.4+seed.w*40.); gl_PointSize=(420.+seed.w*620.)/-q.z*1.9; gl_Position=projectionMatrix*q;`,
      `vec3 c=v.z<.5?vec3(1.,.62,.28):(v.z<.78?vec3(.45,.38,1.):vec3(.2,.7,.85)); gl_FragColor=vec4(c,(.05+.05*smoothstep(.6,.95,d))*(1.-smoothstep(.94,1.,d))*(.7+.3*a));`);
    group.add(motes, city);

    /* ---- plinth ---- */
    const outline = new THREE.Shape(), X = 4.35, Z = 3.1, R = 0.75;
    outline.moveTo(-X + R, -Z).lineTo(X - R, -Z).absarc(X - R, -Z + R, R, -PI / 2, 0).lineTo(X, Z - R).absarc(X - R, Z - R, R, 0, PI / 2).lineTo(-X + R, Z).absarc(-X + R, Z - R, R, PI / 2, PI).lineTo(-X, -Z + R).absarc(-X + R, -Z + R, R, PI, PI * 1.5);
    const slab = (h, bevel) => new THREE.ExtrudeGeometry(outline, { depth: h, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 5, curveSegments: 14 }).rotateX(-PI / 2);
    d.add(mesh(slab(0.42, 0.1), new THREE.MeshPhysicalMaterial({ color: 0x2b2f66, roughness: 0.5, metalness: 0.1, clearcoat: 0.4, clearcoatRoughness: 0.4 }), { at: [0, -0.63, 0] }));
    const plaque = label('DineFlow', { h: 0.52, color: '#ffdca6', weight: 750, px: 260, at: [-2.75, -0.41, Z + 0.112] });
    plaque.material.color.setScalar(1.05);
    d.add(plaque);

    /* ---- the room ---- */
    const room = new Batch(), shine = new Batch(), toys = new Batch();
    const floor = mesh(new THREE.PlaneGeometry(7.4, 4.5), new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.42, metalness: 0.05 }), { at: [0, 0.052, -0.35] });
    floor.rotation.x = -PI / 2;
    floor.castShadow = false;
    d.add(floor);
    room.box(8.3, 0.04, 5.8, C.stone, 0, 0.0, 0, { r: 0.02 });
    // paving outside
    const rr = random(12);
    for (let i = 0; i < 17; i++) for (let j = 0; j < 2; j++) room.box(0.46, 0.05, 0.4, [0x5b5e8c, 0x676a99, 0x50537e][Math.floor(rr() * 3)], -3.92 + i * 0.49, 0.02, 2.3 + j * 0.43, { r: 0.02 });
    room.box(7.56, 0.05, 4.66, C.dark, 0, 0.022, -0.35, { r: 0.02 });
    // back and left walls stay, front and right go
    room.box(7.7, 2.5, 0.16, C.cream, 0, 1.28, -2.68, { r: 0.04, seg: 2 });
    room.box(0.16, 2.5, 4.66, C.cream, -3.78, 1.28, -0.35, { r: 0.04, seg: 2 });
    room.box(7.8, 0.09, 0.24, C.dark, 0, 2.55, -2.68).box(0.24, 0.09, 4.75, C.dark, -3.78, 2.55, -0.35);
    for (let i = 0; i < 12; i++) room.box(0.34, 0.66, 0.05, C.navy, -3.5 + i * 0.355, 0.42, -2.58, { r: 0.02 });
    room.box(4.3, 0.06, 0.09, C.oak, -1.57, 0.79, -2.57);
    for (const z of [-2.35, -1.99, -1.63, -1.27, -0.91, -0.55, -0.19, 1.27, 1.63]) room.box(0.05, 0.66, 0.34, C.navy, -3.68, 0.42, z, { r: 0.02 });
    room.box(0.09, 0.06, 2.5, C.oak, -3.67, 0.79, -1.27).box(0.09, 0.06, 0.8, C.oak, -3.67, 0.79, 1.5);
    // low walls where the front and side were
    for (const [w, x] of [[4.65, -1.48], [1.55, 3.0]]) room.box(w, 0.26, 0.14, C.cream, x, 0.16, 1.98).box(w + 0.04, 0.05, 0.2, C.dark, x, 0.3, 1.98);
    room.box(0.14, 0.26, 4.6, C.cream, 3.78, 0.16, -0.35).box(0.2, 0.05, 4.66, C.dark, 3.78, 0.3, -0.35);
    room.box(1.1, 0.03, 0.42, C.plum, 1.52, 0.06, 2.34);
    // kitchen tiles
    for (let i = 0; i < 17; i++) for (let j = 0; j < 4; j++) room.box(0.17, 0.17, 0.03, [0xe8ecf4, 0xcfd8ea, 0xb9c8e2][(i * 5 + j * 3) % 7 % 3], 0.66 + i * 0.18, 0.5 + j * 0.18, -2.59, { r: 0 });
    // back door with a round window, clock, framed pictures, menu board
    room.box(0.84, 1.62, 0.08, C.dark, -0.1, 0.86, -2.57).box(0.7, 1.5, 0.08, C.teal, -0.1, 0.82, -2.53);
    room.box(0.98, 0.64, 0.05, C.dark, -1.42, 1.62, -2.57).box(0.88, 0.54, 0.04, 0x232a3f, -1.42, 1.62, -2.55);
    for (let i = 0; i < 4; i++) room.box([0.5, 0.62, 0.42, 0.56][i], 0.035, 0.02, i ? 0xd8dbe8 : C.brass, -1.74 + [0.5, 0.62, 0.42, 0.56][i] / 2, 1.79 - i * 0.11, -2.525, { r: 0 });
    // left wall: window and door
    room.box(0.08, 1.7, 0.98, C.dark, -3.68, 0.9, 0.42).box(0.08, 1.55, 0.8, C.oak, -3.65, 0.84, 0.42).box(0.07, 0.5, 0.52, C.night, -3.62, 1.25, 0.42);
    room.box(0.08, 0.9, 1.34, C.dark, -3.68, 1.6, -1.2).box(0.06, 0.78, 1.2, 0x2e3b80, -3.65, 1.6, -1.2).box(0.05, 0.78, 0.05, C.dark, -3.61, 1.6, -1.2).box(0.05, 0.05, 1.2, C.dark, -3.61, 1.6, -1.2);
    // slim brass arms carry the lamps
    for (const [x, z] of [[-2.45, 0.75], [0.2, 0.85], [-3.0, -1.3], [0.95, -1.35], [2.65, -1.35]]) shine.stick([x, 2.62, -2.65], [x, 2.62, z], 0.016, C.brass).tube(0.05, 0.05, 0.04, C.brass, x, 2.62, -2.55, { rx: PI / 2 });
    // manager's counter
    room.box(1.8, 0.7, 0.5, C.plum, -2.25, 0.4, -1.3, { r: 0.05, seg: 2 }).box(1.94, 0.07, 0.62, C.oak, -2.25, 0.78, -1.3, { r: 0.03, seg: 2 });
    for (let i = 0; i < 5; i++) room.box(0.29, 0.48, 0.03, 0x82508a, -2.93 + i * 0.34, 0.41, -1.045);
    // kitchen island, stove, back counter, fridge
    room.box(2.75, 0.6, 0.62, C.navy, 1.85, 0.35, -1.05, { r: 0.04, seg: 2 }).box(2.87, 0.07, 0.74, C.paper, 1.85, 0.69, -1.05, { r: 0.03, seg: 2 });
    for (let i = 0; i < 6; i++) room.box(0.4, 0.42, 0.03, 0x3a438c, 0.72 + i * 0.45, 0.36, -0.735);
    room.box(2.2, 0.62, 0.4, C.navy, 1.7, 0.36, -2.4).box(2.3, 0.06, 0.48, C.oak, 1.7, 0.69, -2.38);
    toys.box(0.68, 1.75, 0.56, 0x8fc3cb, 3.28, 0.94, -2.3, { r: 0.08, seg: 3 }).box(0.62, 0.02, 0.02, 0x4d7f88, 3.28, 1.28, -2.02, { r: 0 });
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
      toys.add(cloth(t.r, 0.24), i ? 0xd9cdc4 : 0xd9d2cc, t.x, 0.64, t.z);
      room.tube(0.05, 0.05, 0.5, C.dark, t.x, 0.3, t.z).tube(0.2, 0.25, 0.05, C.dark, t.x, 0.08, t.z);
      for (const s of [-1, 1]) {
        room.put(i ? seat2 : seat, t.x + s * (t.r + 0.27), 0.05, t.z, -s * PI / 2);
        toys.add(lathe([[0, 0], [0.08, 0], [0.13, 0.022], [0.128, 0.03], [0.075, 0.012], [0, 0.012]]), 0xffffff, t.x + s * 0.3, 0.645, t.z + 0.05);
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
    d.add(room.mesh(MATTE), shine.mesh(SHINE), toys.mesh(TOY));
    const porthole = new THREE.Mesh(new THREE.CircleGeometry(0.15, 24), glow(P.amber, 0.9));
    porthole.position.set(-0.1, 1.24, -2.485);
    d.add(porthole);

    /* ---- jars ---- */
    const stock = [0xd9a441, 0xb5442e, 0x5f9a4c, 0xe8dcc0, 0x8a4a2a, 0xe0b23c, 0x7d8f3a, 0xc9743a];
    const jarAt = (i) => [0.62 + (i % 8) * 0.29, i < 8 ? 1.33 : 1.81, -2.4];
    const jars = many(lathe([[0, 0], [0.095, 0], [0.1, 0.02], [0.1, 0.19], [0.075, 0.23], [0, 0.23]], 16), new THREE.MeshPhysicalMaterial({ roughness: 0.18, clearcoat: 1 }), 16, { colors: true });
    const lids = many(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 16), new THREE.MeshStandardMaterial({ color: C.brass, roughness: 0.3, metalness: 0.8 }), 16, { shadow: false });
    const PICK = [3, 5, 7];
    const halo = many(new THREE.PlaneGeometry(0.75, 0.75), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 u; void main(){ float d=length(u-.5)*2.; gl_FragColor=vec4(.62,.5,1.,1.)*pow(max(0.,1.-d),1.6)*1.5; }',
    }), 3, { shadow: false });
    d.add(jars, lids, halo);

    /* ---- lamps ---- */
    const shades = many(lathe([[0.3, 0], [0.28, 0.05], [0.17, 0.17], [0.05, 0.23], [0.035, 0.3], [0, 0.3]], 28), SHADE, 6, { colors: true });
    const cords = many(new THREE.CylinderGeometry(0.012, 0.012, 1, 6), MATTE_DARK, 5, { shadow: false });
    const bulbs = many(new THREE.SphereGeometry(0.1, 16, 12), new THREE.MeshBasicMaterial(), 6, { shadow: false, colors: true });
    const beams = many(new THREE.CylinderGeometry(0.2, 0.75, 1, 32, 1, true).translate(0, -0.5, 0), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 u; varying float k; varying vec3 n,e; void main(){ u=uv; k=instanceMatrix[1][1]; vec4 q=modelViewMatrix*instanceMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-q.xyz); gl_Position=projectionMatrix*q; }',
      fragmentShader: 'varying vec2 u; varying float k; varying vec3 n,e; void main(){ float y=clamp(u.y,0.,1.), f=pow(min(abs(dot(normalize(n),normalize(e))),1.),1.6); gl_FragColor=vec4(1.,.68,.34,1.)*y*y*f*.17*smoothstep(.0,.6,k); }',
    }), 5, { shadow: false });
    const pools = many(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 u; void main(){ float d=length(u-.5)*2.; gl_FragColor=vec4(1.,.6,.26,1.)*pow(max(0.,1.-d),1.5)*.17; }',
    }), 6, { shadow: false });
    d.add(shades, cords, bulbs, beams, pools);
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
    shellFront.add(front.mesh(MATTE), still(glassF), name);
    shellSide.add(side.mesh(MATTE), still(glassS));
    d.add(shellFront, shellSide, shellRoof);

    /* ---- people ---- */
    const others = new Batch(), others2 = new Batch();
    const seatIn = (b, who, t, s) => b.put(who, t.x + s * (t.r + 0.24), 0.03, t.z, -s * PI / 2);
    const rest = (o, col, sk) => { const b = person(o); arm(b, -1, col, sk, [-0.13, 0.7, 0.32], 0.82); arm(b, 1, col, sk, [0.13, 0.7, 0.32], 0.82); return b; };
    seatIn(others, rest({ coat: C.teal, skin: 1, hair: 2, seated: true, bun: true }, C.teal, 1), TABLES[1], -1);
    seatIn(others2, rest({ coat: C.mustard, skin: 3, hair: 3, seated: true }, C.mustard, 3), TABLES[1], 1);
    seatIn(others2, rest({ coat: 0x7d6bd6, skin: 4, hair: 0, seated: true }, 0x7d6bd6, 4), TABLES[2], -1);
    seatIn(others, rest({ coat: 0x5d8f7a, skin: 0, hair: 4, seated: true, bun: true }, 0x5d8f7a, 0), TABLES[2], 1);
    seatIn(others2, rest({ coat: C.plum, skin: 1, hair: 0, seated: true, bun: true }, C.plum, 1), TABLES[0], 1);
    const sway = others.mesh(TOY), sway2 = others2.mesh(TOY);
    const host = new THREE.Group();
    host.position.set(TABLES[0].x - TABLES[0].r - 0.24, 0.03, TABLES[0].z);
    host.rotation.y = PI / 2;
    const hostBody = person({ coat: C.mustard, skin: 2, hair: 2, seated: true });
    arm(hostBody, 1, C.mustard, 2, [0.13, 0.7, 0.32], 0.82);
    const reach = new THREE.Group();
    reach.position.set(-0.14, 0.84, 0.02);
    const hand = new Batch();
    hand.stick([0, 0, 0], [-0.03, -0.08, 0.2], 0.055, C.mustard).stick([-0.03, -0.08, 0.2], [0.04, 0.06, 0.42], 0.05, C.mustard).ball(0.06, C.skin[2], 0.04, 0.07, 0.45).box(0.15, 0.28, 0.03, C.night, 0.06, 0.2, 0.5, { r: 0.015, rx: -0.15 });
    reach.add(hand.mesh(TOY));
    host.add(hostBody.mesh(TOY), reach);

    const boss = new THREE.Group(), stampArm = new THREE.Group();
    boss.position.set(-2.2, 0.05, -1.85);
    const bossBody = person({ coat: 0x5a4fd0, skin: 3, hair: 1 });
    bossBody.add(lathe(BODY.map(([x, y]) => [x + 0.008, y]), 10, -0.32, 0.64), C.paper).box(0.055, 0.26, 0.03, C.night, 0, 0.46, 0.205, { rx: -0.16 });
    arm(bossBody, -1, 0x5a4fd0, 3, [-0.2, 0.86, 0.34], 0.6);
    stampArm.position.set(0.17, 0.64, 0.02);
    const sa = new Batch().stick([0, 0, 0], [0.1, -0.04, 0.2], 0.058, 0x5a4fd0).stick([0.1, -0.04, 0.2], [0.16, 0.12, 0.42], 0.052, 0x5a4fd0).ball(0.062, C.skin[3], 0.16, 0.14, 0.45);
    sa.tube(0.035, 0.035, 0.12, C.oak, 0.16, 0.1, 0.5).box(0.17, 0.05, 0.12, C.dark, 0.16, 0.03, 0.5);
    stampArm.add(sa.mesh(TOY));
    boss.add(bossBody.mesh(TOY), stampArm);
    boss.scale.setScalar(1.12);

    const chef = new THREE.Group(), pan = new THREE.Group();
    chef.position.set(1.3, 0.05, -1.75);
    chef.scale.setScalar(1.14);
    const cb = person({ coat: C.paper, skin: 1, hair: 0 });
    cb.add(new THREE.TorusGeometry(0.12, 0.04, 8, 20), C.indigo, 0, 0.67, 0.01, { rx: PI / 2 });
    for (const x of [-0.06, 0.06]) for (const y of [0.3, 0.4, 0.5]) cb.ball(0.018, C.navy, x, y, 0.225 - (y - 0.3) * 0.14, { n: 8, m: 6 });
    cb.tube(0.185, 0.175, 0.15, 0xffffff, 0, 1.06, -0.01, { n: 24 });
    for (let i = 0; i < 6; i++) cb.ball(0.115, 0xffffff, Math.sin(i * PI / 3) * 0.115, 1.2, Math.cos(i * PI / 3) * 0.115 - 0.01);
    cb.ball(0.15, 0xffffff, 0, 1.24, -0.01);
    arm(cb, -1, C.paper, 1, [-0.2, 0.72, 0.36], 0.6);
    pan.position.set(0.16, 0.62, 0.02);
    const pa = new Batch().stick([0, 0, 0], [0.09, -0.02, 0.18], 0.058, C.paper).stick([0.09, -0.02, 0.18], [0.0, 0.08, 0.32], 0.052, C.paper).ball(0.06, C.skin[1], -0.02, 0.09, 0.34);
    const wok = new Batch().add(lathe([[0, 0], [0.13, 0.005], [0.225, 0.085], [0.235, 0.09], [0.225, 0.1], [0.125, 0.02], [0, 0.015]]), 0x4c5268, -0.16, 0.045, 0.6).stick([-0.06, 0.12, 0.42], [-0.02, 0.09, 0.32], 0.022, C.dark);
    pan.add(pa.mesh(TOY), wok.mesh(SHINE));
    chef.add(cb.mesh(TOY), pan);

    const waiter = new THREE.Group();
    const wb = person({ coat: C.night, skin: 0, hair: 1 });
    wb.add(lathe(BODY.map(([x, y]) => [x + 0.01, y * 0.62 + 0.02]).slice(1, 6), 14, -1.1, 2.2), C.paper);
    wb.add(lathe(BODY.map(([x, y]) => [x + 0.008, y]).slice(4, 7), 8, -0.45, 0.9), C.paper).ball(0.04, C.indigo, -0.04, 0.64, 0.15).ball(0.04, C.indigo, 0.04, 0.64, 0.15);
    arm(wb, -1, C.paper, 0, [-0.16, 0.6, 0.34], 0.6); arm(wb, 1, C.paper, 0, [0.16, 0.6, 0.34], 0.6);
    wb.add(lathe([[0, 0], [0.27, 0], [0.3, 0.035], [0.285, 0.035], [0.26, 0.015], [0, 0.015]], 32), C.brass, 0, 0.66, 0.42);
    waiter.add(wb.mesh(TOY));
    waiter.scale.setScalar(1.1);
    d.add(sway, sway2, host, boss, chef, waiter);

    /* ---- cooking ---- */
    const fire = puffs(64, `v=seed; float life=fract(t*(1.3+seed.w)+seed.x), g=seed.y*6.283; a=life; float r=(.1+.13*seed.z)*(1.-life*.45); vec3 p=vec3(sin(g)*r+sin(t*9.+seed.x*30.)*.012, life*(.13+.2*seed.w)*k, cos(g)*r); vec4 q=modelViewMatrix*vec4(p,1.); gl_PointSize=(105.*(1.-life)+26.)*k/-q.z*projectionMatrix[1][1]*.55; gl_Position=projectionMatrix*q;`,
      'vec3 c=mix(vec3(1.,.5,.1),vec3(1.,.16,.02),a); gl_FragColor=vec4(c,pow(1.-d,1.4)*(1.-a)*.62);');
    fire.position.set(1.12, 0.77, -1.05);
    const bits = many(new THREE.DodecahedronGeometry(0.036, 0), new THREE.MeshStandardMaterial({ roughness: 0.5 }), 16, { colors: true });
    for (let i = 0; i < 16; i++) bits.setColorAt(i, new THREE.Color([0xf0c65a, 0x74b05a, 0xc4483a, 0xf6ead0][i % 4]));
    const steam = puffs(26, `v=seed; float k2=fract(t*.22+seed.x); a=sin(k2*3.1416)*k; vec3 p=vec3((seed.y-.5)*.25+sin(k2*5.+seed.z*9.)*.14*k2, k2*1.05, (seed.w-.5)*.2); vec4 q=modelViewMatrix*vec4(p,1.); gl_PointSize=(260.+520.*k2)/-q.z*2.; gl_Position=projectionMatrix*q;`,
      'gl_FragColor=vec4(1.,.9,.8,pow(1.-d,2.)*.04*a);');
    steam.position.set(1.12, 0.95, -1.05);
    d.add(fire, bits, steam);

    /* ---- the dish ---- */
    const MIX = [2.3, 1.72, -0.85], PASS = [2.3, 0.73, -0.98];
    const things = [
      (() => { const b = new Batch(), r = random(3); for (let i = 0; i < 26; i++) b.add(new THREE.CapsuleGeometry(0.018, 0.06, 2, 6), i % 5 ? 0xfff6e2 : 0xf1c45a, (r() - 0.5) * 0.2, (r() - 0.5) * 0.17, (r() - 0.5) * 0.2, { rx: r() * 3, rz: r() * 3 }); return b; })(),
      (() => { const b = new Batch().ball(0.13, 0xc93a3a, 0, 0, 0, { sy: 0.85, n: 20 }); for (let i = 0; i < 5; i++) b.ball(1, C.leaf, Math.sin(i * 1.257) * 0.045, 0.11, Math.cos(i * 1.257) * 0.045, { n: 8, m: 5, sx: 0.02, sy: 0.012, sz: 0.05, ry: i * 1.257 }); return b; })(),
      (() => { const b = new Batch(); for (let i = 0; i < 7; i++) b.ball(1, i % 2 ? 0x59a34f : 0x7cc25f, Math.sin(i * 0.9) * 0.08, 0.05 + (i % 3) * 0.025, Math.cos(i * 0.9) * 0.08, { n: 10, m: 6, sx: 0.045, sy: 0.02, sz: 0.085, ry: i * 0.9, rx: -0.5 }); return b.stick([0, -0.13, 0], [0, 0.05, 0], 0.013, C.leaf); })(),
    ].map((b) => b.mesh(TOY));
    const dish = new THREE.Group();
    const bowl = new Batch().add(lathe([[0, 0], [0.13, 0], [0.13, 0.02], [0.24, 0.08], [0.29, 0.18], [0.305, 0.2], [0.285, 0.21], [0.27, 0.18], [0, 0.15]], 36), 0xd98a4e);
    for (const s of [-1, 1]) bowl.add(new THREE.TorusGeometry(0.055, 0.016, 8, 16), C.brass, s * 0.32, 0.17, 0, { rx: PI / 2 });
    const food = new Batch(), rf = random(21);
    food.add(new THREE.SphereGeometry(0.27, 24, 8, 0, PI * 2, 0, PI / 2), 0xf0b64c, 0, 0.17, 0, { sy: 0.5 });
    for (let i = 0; i < 110; i++) { const a = rf() * 6.28, r = Math.sqrt(rf()) * 0.25; food.add(new THREE.CapsuleGeometry(0.012, 0.045, 1, 5), [0xffe0a0, 0xf4b440, 0xe08a26][i % 3], Math.sin(a) * r, 0.175 + Math.sqrt(1 - (r / 0.27) ** 2) * 0.135, Math.cos(a) * r, { rx: rf() * 3, ry: rf() * 3, rz: 1.3 }); }
    for (let i = 0; i < 9; i++) { const a = i * 2.2, r = 0.05 + (i % 3) * 0.06; food.ball(1, i % 3 === 1 ? 0xb8372f : 0x4f9a4a, Math.sin(a) * r, 0.315 - r * 0.24, Math.cos(a) * r, { n: 8, m: 6, sx: 0.04, sy: 0.018, sz: 0.022 + (i % 3) * 0.014, ry: a }); }
    dish.add(bowl.mesh(SHINE), food.mesh(TOY));
    const sparkle = puffs(70, `v=seed; float o=1.-pow(1.-k,3.); vec3 u2=normalize(seed.xyz-.5); vec3 p=u2*(.12+seed.w*.85*o); p.y+=.1-o*o*.25; vec4 q=modelViewMatrix*vec4(p,1.); a=sin(clamp(k,0.,1.)*3.1416); gl_PointSize=(26.+seed.w*80.)/-q.z*2.*a; gl_Position=projectionMatrix*q;`,
      'gl_FragColor=vec4(mix(vec3(.45,.28,1.),vec3(.95,.85,1.),pow(1.-d,4.))*1.5,pow(1.-d,2.)*a);');
    sparkle.position.set(...MIX);
    d.add(...things, dish, sparkle);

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
    d.add(card, ask, yes, crave);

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
    d.add(code, back, scan, ray);

    const START = [QR[0], 1.35, 0.85], DESK = [-1.35, 1.42, -0.95], HOOK = [0.5, 1.28, -0.85];
    const toDesk = cable([START, [0.1, 2.0, 0.75], [-0.75, 2.05, -0.1], DESK], { radius: 0.024, color: P.amber, color2: P.cyan, dashes: 5, power: 2.6 });
    const toCook = cable([DESK, [-0.75, 1.95, -0.95], [0.0, 1.9, -0.95], HOOK], { radius: 0.024, color: P.green, color2: P.amber, dashes: 4, power: 2.4 });
    const toShelf = cable([[0.0, 1.55, 0.95], [0.5, 2.3, -0.2], [1.6, 2.35, -1.6], [2.07, 1.62, -2.25]], { radius: 0.024, color: P.violet, color2: P.indigo, dashes: 5, power: 2.8 });
    const trail = cable([[2.35, -0.32], [1.75, -0.22], [1.0, -0.28], [0.3, -0.22], [-0.12, 0.08]].map(([x, z]) => [x, 0.8, z]), { radius: 0.032, color: 0xffd08a, color2: 0xff9d3c, dashes: 3, power: 2.6 });
    d.add(toDesk, toCook, toShelf, trail);
    const hook = new Batch().tube(0.012, 0.012, 0.62, C.brass, HOOK[0], 1.0, HOOK[2] - 0.06, { n: 8 }).tube(0.09, 0.11, 0.03, C.brass, HOOK[0], 0.735, HOOK[2] - 0.06).mesh(SHINE, { shadow: false });
    d.add(hook);

    /* ---- the bill: a paper strip that grows out of the stand and curls at its free end ---- */
    const BN = 56, BW = 0.52, BL = 2.5;
    const bg = new THREE.PlaneGeometry(BW, 1, 1, BN);
    const paper = document.createElement('canvas');
    paper.width = 210; paper.height = 1024;
    {
      const c = paper.getContext('2d'), W = 210, u = 1024 / BL;
      c.fillStyle = '#fbf6ea'; c.fillRect(0, 0, W, 1024);
      c.fillStyle = '#b8b5c4';
      for (let y = 0.1; y < 1.1; y += 0.12) { round(c, 22, y * u, 95, 13, 6); c.fill(); round(c, 150, y * u, 38, 13, 6); c.fill(); }
      c.fillStyle = '#231f4d'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 92px ${FONT}`; c.fillText('Bill', W / 2, 1.32 * u);
      c.fillStyle = '#8a88a5';
      for (const y of [1.5, 1.6, 1.7]) { round(c, 22, y * u, 98, 15, 7); c.fill(); round(c, 146, y * u, 42, 15, 7); c.fill(); }
      c.fillStyle = '#5546ff'; round(c, 22, 1.81 * u, 166, 34, 10); c.fill();
    }
    const bt = new THREE.CanvasTexture(paper);
    bt.colorSpace = THREE.SRGBColorSpace; bt.anisotropy = 8;
    const bill = mesh(bg, new THREE.MeshStandardMaterial({ map: bt, side: THREE.DoubleSide, roughness: 0.75, emissive: 0xffe0b0, emissiveMap: bt, emissiveIntensity: 0.22 }));
    bill.frustumCulled = false;
    bill.position.set(QR[0], QR[1] + 0.03, QR[2] - 0.05);
    d.add(bill);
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
    const face = (o, s, lean = 0) => { o.rotation.set(-s[1] * 0.75, s[0], lean, 'YXZ'); };
    const pop = (o, k, size = 1) => { o.visible = k > 0.01; if (o.visible) o.scale.setScalar(size * outBack(clamp(k), 1.9)); };
    const arc = (out, a, b, k, up) => out.set(lerp(a[0], b[0], k), lerp(a[1], b[1], k) + Math.sin(k * PI) * up, lerp(a[2], b[2], k));
    const tray = [0, 0, 0], tableSpot = [0.2, 0.655, 1.2];

    return {
      group,
      update({ p, t }) {
        const s = aim(p), T = calm ? 1.1 : t;
        motes.tick(T); city.u.t.value = T;

        /* 1: roof, front and side lift away one after another; lamps come on */
        const off = (o, a, b, turn) => {
          const k = seg(p, a, b), dip = Math.sin(clamp(k / 0.16) * PI) * 0.05;
          o.visible = k < 1;
          o.position.y = k <= 0 ? 0 : -dip + 12 * Math.max(0, (k - 0.1) / 0.9) ** 2.3;
          o.position.z = -2.4 * k * k; o.position.x = turn * 2.2 * k * k;
          o.rotation.z = -turn * 0.16 * k * k;
        };
        off(shellRoof, 0.028, 0.108, 0.8); off(shellFront, 0.05, 0.122, 0); off(shellSide, 0.062, 0.13, 1);
        setGlow(lit, 1.15 + 0.12 * Math.sin(T * 0.9));
        // The dining room dims while the kitchen has the stage.
        const hush = 1 - 0.7 * pulse(p, 0.535, 0.575, 0.735, 0.775);
        for (let i = 0; i < 6; i++) {
          const l = LAMPS[i], k = seg(p, l.on, l.on + 0.022);
          // A filament catches, dips, then settles.
          const power = (k <= 0 ? 0 : k < 0.3 ? k * 2.4 : k < 0.5 ? 0.35 : lerp(0.35, 1, outExpo((k - 0.5) * 2))) * (i < 4 ? hush : 1);
          const sw = i === 2 ? 0 : Math.sin(T * 0.8 + i * 1.7) * 0.022 + Math.sin(k * 12) * (1 - k) * k * 0.3;
          const top = 2.62, drop = top - l.y - 0.28 * l.s, cx = l.x + Math.sin(sw) * drop;
          shades.put(i, { x: cx, y: l.y, z: l.z, s: l.s, rz: sw, color: MIXED.copy(COLD).lerp(DIM.copy(HOT).multiplyScalar(0.45 + 0.55 * power), clamp(power * 5)) });
          bulbs.put(i, { x: cx, y: l.y + 0.05, z: l.z, s: l.s, color: P.amber, power: 0.12 + power * 1.7 });
          pools.put(i, { x: cx, y: i < 3 ? 0.672 : i === 3 ? 0.83 : 0.74, z: l.z, s: Math.max(0.001, power) * (i < 3 ? 1.5 : 1.1) });
          if (i !== 2) {
            const j = i > 2 ? i - 1 : i;
            cords.put(j, { x: (cx + l.x) / 2, y: (top + l.y + 0.28 * l.s) / 2, z: l.z, sx: 1, sy: drop, sz: 1, rz: sw });
            beams.put(j, { x: cx, y: l.y, z: l.z, sx: l.s, sy: Math.max(0.001, power) * (l.y - 0.7), sz: l.s });
          }
        }
        shades.done(); cords.done(); bulbs.done(); beams.done(); pools.done();
        // The same lamp plays porch light while the house is shut, then moves inside.
        const porch = p < 0.09;
        warm.position.set(porch ? 0.6 : -0.4, porch ? 1.5 : 3.3, porch ? 4.4 : 0.9);
        warm.intensity = porch ? 9 * (1 - smooth(seg(p, 0.05, 0.088))) : 8.5 * smooth(seg(p, 0.098, 0.14)) * hush;

        /* 2: scan, ticket, approval */
        const lift = pulse(p, 0.2, 0.258, 0.31, 0.345), scanOn = pulse(p, 0.25, 0.256, 0.286, 0.296);
        reach.rotation.x = lerp(0.35, -0.12, lift);
        scan.visible = ray.visible = scanOn > 0.02;
        if (scan.visible) {
          const y = 0.27 + 0.2 * Math.cos(seg(p, 0.25, 0.296) * PI * 3 + (calm ? 0 : Math.sin(T * 3) * 0.3));
          scan.position.set(QR[0], QR[1] + y, QR[2] + 0.05 - (y - 0.27) * 0.14);
          ray.geometry.attributes.position.setXYZ(0, 0.02, 1.08, 0.93);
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
        for (const m of [ask, yes]) { m.position.set(-2.2, 1.78 + (calm ? 0 : Math.sin(T * 1.3) * 0.015), -1.55); face(m, s); }
        const loop = smooth(seg(p, 0.86, 0.93));
        toDesk.flow = a1; toCook.flow = a2;
        toDesk.alpha = 1 - smooth(seg(p, 0.44, 0.53)) + loop * 0.6; toCook.alpha = 1 - smooth(seg(p, 0.46, 0.54)) + loop * 0.6;
        toDesk.shift = toCook.shift = toShelf.shift = T * 0.5; trail.shift = T * 0.9;

        /* 3: cooking, and a dish made from what is on the shelf */
        const cook = smooth(seg(p, 0.42, 0.5)) * (1 - 0.55 * smooth(seg(p, 0.75, 0.85))), idle = seg(p, 0.146, 0.17), heat = Math.max(idle * 0.45, cook);
        stove.intensity = 2.2 * idle + 1.6 * cook * (0.85 + 0.15 * Math.sin(T * 13) * Math.sin(T * 7.3));
        fire.u.t.value = T; fire.u.k.value = heat * 1.15; fire.visible = heat > 0.01;
        const beat = (T * 0.62) % 1, flick = Math.sin(clamp((beat - 0.12) / 0.34) * PI);
        pan.rotation.x = -0.05 - (0.05 + cook * 0.17) * flick + 0.1 * cook * Math.sin(clamp(beat / 0.12) * PI);
        chef.rotation.z = Math.sin(T * 1.9) * 0.02; chef.rotation.x = -0.05 * flick * cook;
        pan.updateMatrix(); chef.updateMatrix();
        for (let i = 0; i < 16; i++) {
          const k = clamp((beat - 0.24 - (i % 5) * 0.016) / (0.46 + (i % 4) * 0.03)), h = Math.sin(k * PI) * (0.32 + (i % 6) * 0.085) * cook, a = i * 2.4, r = 0.035 + (i % 4) * 0.036;
          v.set(-0.16 + Math.sin(a) * r, 0.1, 0.6 + Math.cos(a) * r).applyMatrix4(pan.matrix).applyMatrix4(chef.matrix);
          bits.put(i, { x: v.x, y: v.y + h, z: v.z - h * 0.12, rx: k * 7 + i, rz: k * 5, s: 1.15 * smooth(idle) });
        }
        bits.done();
        steam.u.t.value = T; steam.u.k.value = Math.max(idle * 0.5, cook);

        const talk = seg(p, 0.497, 0.512) * (1 - seg(p, 0.543, 0.553));
        pop(crave, talk, 0.9);
        crave.position.set(0.75, 1.72, 0.95); face(crave, s);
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

        /* small signs of life */
        sway.rotation.z = Math.sin(T * 0.9) * 0.004; sway2.rotation.z = -Math.sin(T * 0.8 + 1) * 0.004;
        host.rotation.x = Math.sin(T * 1.1) * 0.012 + leave * 0.05;
        boss.rotation.y = lerp(0.12, 0.35, a1) - 0.2 * a2 + (calm ? 0 : Math.sin(T * 0.7) * 0.05);
      },
      camera(p, out, portrait) {
        const [az, el, dist, x, y, z, fov] = aim(p), k = portrait ? lerp(0.93, 1.14, seg(dist, 8, 15)) : 1;
        out.look.set(x * 0.92, y * 0.92 + 0.68, z * 0.92);
        out.pos.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist * k).add(out.look);
        out.fov = fov;
      },
    };
  },
};
// Lampshades: their instance colour is also the light they give off.
const SHADE = new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide });
SHADE.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * diffuseColor.r * .5;'); };
const COLD = new THREE.Color(0x343a86), HOT = new THREE.Color(0xffb45c), MIXED = new THREE.Color(), DIM = new THREE.Color();
const MATTE_DARK = new THREE.MeshStandardMaterial({ color: C.dark, roughness: 0.6 });
const SHINE_BRASS = new THREE.MeshStandardMaterial({ color: C.brass, roughness: 0.3, metalness: 0.85 });
