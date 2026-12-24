// A clothing store help desk as one long machine. A refund request rolls through it on rails:
// the order is looked up, plain code checks three rules, and then everything waits for a person to press a button.
// The machine slides past the origin (rather than the camera chasing it) so shadows stay sharp at every stop.
import {
  THREE, P, clamp, lerp, seg, smooth, inOut, outExpo, outBack, pulse, random,
  gloss, clay, metal, glow, setGlow, mesh, box, many, roundedBox, panel, label, wire, stage, dust, FONT,
} from '../kit.js';

const X = [0, 9.6, 20.4, 32.4]; // where each quarter happens
const RAIL = 0.42;
const CHECK_X = [-2.4, 0, 2.4].map((x) => X[2] + x);
const CHECK_P = [0.555, 0.61, 0.665]; // the instant each stamp lands
const PRESS = 0.88;

/* ---- small builders ---- */
const place = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);
  const c = g.index ? g.toNonIndexed() : g.clone();
  return c.applyMatrix4(m);
};
/** One mesh from many shapes. */
const fuse = (parts, material, o) => mesh(THREE.mergeGeometries(parts), material, o);
const slab = (w, h, d, r, ...at) => place(roundedBox(w, h, d, r), ...at);
const rod = (r, h, ...at) => place(new THREE.CylinderGeometry(r, r, h, 20), ...at);

function roundRect(s, w, h, r) {
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}
function bubbleShape(w, h, r, k = r / 0.72) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r + 0.22 * k, y);
  s.quadraticCurveTo(x + r + 0.12, y - 0.42 * k, x + r - 0.42 * k, y - 0.74 * k); // tail
  s.quadraticCurveTo(x + r - 0.5 * k, y - 0.92 * k, x + r - 0.2 * k, y - 0.93 * k);
  s.quadraticCurveTo(x + r + 0.95 * k, y - 0.8 * k, x + r + 1.35 * k, y);
  s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}
const extrude = (shape, depth, bevel, segments = 4, curveSegments = 14, offset = -bevel) => {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: offset, bevelSegments: segments, curveSegments });
  return g.translate(0, 0, -depth / 2);
};
function gearShape(teeth, inner, outer, holes) {
  const s = new THREE.Shape(), a = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const c = i * a;
    for (const [da, r] of [[-0.31, inner], [-0.17, outer], [0.17, outer], [0.31, inner]]) {
      const q = c + da * a;
      s[i || da !== -0.31 ? 'lineTo' : 'moveTo'](Math.cos(q) * r, Math.sin(q) * r);
    }
  }
  s.closePath();
  for (let i = 0; i < holes; i++) {
    const h = new THREE.Path(), q = ((i + 0.5) / holes) * Math.PI * 2;
    h.absarc(Math.cos(q) * inner * 0.79, Math.sin(q) * inner * 0.79, inner * 0.13, 0, Math.PI * 2, true);
    s.holes.push(h);
  }
  return s;
}
function tickShape() {
  const s = new THREE.Shape();
  [[-0.34, 0.03], [-0.21, 0.16], [-0.07, 0.02], [0.23, 0.32], [0.36, 0.19], [-0.07, -0.24]].forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y));
  s.closePath();
  return s;
}

/** A loft: rings of points, each ring given by ring(v, angle, out). Real cloth volume, not a flat cut-out. */
function loft(rows, cols, ring) {
  const pos = [], uv = [], idx = [], o = new THREE.Vector3();
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
    const v = i / rows, u = j / cols;
    ring(v, u * Math.PI * 2, o);
    pos.push(o.x, o.y, o.z); uv.push(u, v);
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const a = i * (cols + 1) + j, b = a + cols + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Block-printed cotton: motifs, a border at the hem, an embroidered neck and a buttoned placket. */
function cotton(sleeve) {
  const W = 1024, H = sleeve ? 512 : 1024;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = '#f3ae35'; x.fillRect(0, 0, W, H);
  const flower = (cx, cy, r, col) => {
    x.fillStyle = col;
    for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283; x.beginPath(); x.ellipse(cx + Math.cos(a) * r, cy + Math.sin(a) * r, r * 0.62, r * 0.3, a, 0, 7); x.fill(); }
    x.beginPath(); x.arc(cx, cy, r * 0.3, 0, 7); x.fill();
  };
  const step = sleeve ? 128 : 73;
  for (let j = 0; j * step < H; j++) for (let i = 0; i * step < W; i++) flower((i + (j % 2) / 2 + 0.25) * step, (j + 0.5) * step, sleeve ? 13 : 9, '#fff1cf');
  const band = (y, h) => {
    x.fillStyle = '#3a2a9c'; x.fillRect(0, y, W, h);
    x.fillStyle = '#fff1cf'; x.fillRect(0, y + h * 0.08, W, h * 0.06); x.fillRect(0, y + h * 0.86, W, h * 0.06);
    const n = sleeve ? 10 : 22;
    for (let i = 0; i < n; i++) flower(((i + 0.5) / n) * W, y + h / 2, h * 0.2, '#ffd98a');
  };
  if (sleeve) band(H * 0.84, H * 0.16);
  else {
    band(H * 0.885, H * 0.1);
    // u = .25 is the middle of the chest
    const m = W * 0.25;
    x.fillStyle = '#3a2a9c'; x.beginPath(); x.moveTo(m - 74, 0); x.lineTo(m + 74, 0); x.lineTo(m + 40, H * 0.36); x.lineTo(m, H * 0.41); x.lineTo(m - 40, H * 0.36); x.fill();
    x.strokeStyle = '#ffd98a'; x.lineWidth = 5; x.beginPath(); x.moveTo(m - 60, 0); x.lineTo(m - 30, H * 0.345); x.lineTo(m, H * 0.385); x.lineTo(m + 30, H * 0.345); x.lineTo(m + 60, 0); x.stroke();
    x.fillStyle = '#fff6e2'; x.fillRect(m - 11, 0, 22, H * 0.34);
    for (let k = 0; k < 5; k++) { x.fillStyle = '#3a2a9c'; x.beginPath(); x.arc(m, H * (0.045 + k * 0.066), 8, 0, 7); x.fill(); }
    // side slits
    for (const u of [0, 0.5, 1]) x.clearRect(u * W - 9, H * 0.76, 18, H);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.82, side: THREE.DoubleSide, alphaTest: sleeve ? 0 : 0.5 });
}

function kurta() {
  const g = new THREE.Group();
  const H = 3.0;
  // v 0 = shoulders, 1 = hem
  const half = (v) => (v < 0.09 ? lerp(0.24, 0.66, Math.sin((v / 0.09) * 1.57)) : v < 0.3 ? lerp(0.66, 0.6, (v - 0.09) / 0.21) : lerp(0.6, 0.98, ((v - 0.3) / 0.7) ** 1.15));
  const body = loft(46, 88, (v, a, o) => {
    const fold = Math.cos(a * 9 + v * 1.5) * 0.045 * seg(v, 0.28, 1) + Math.sin(a * 5 - v * 3) * 0.02 * v;
    const w = half(v) + fold, d = lerp(0.17, 0.33, smooth(seg(v, 0, 0.9))) + fold * 1.5;
    const drop = v < 0.09 ? 0.17 * (v / 0.09) ** 1.4 : 0.17 + (v - 0.09) / 0.91 * (H - 0.17);
    o.set(Math.cos(a) * w, -drop, Math.sin(a) * d);
  });
  g.add(mesh(body, cotton(false)));
  const cloth = cotton(true);
  for (const s of [-1, 1]) {
    const arm = loft(24, 28, (v, a, o) => {
      const r = lerp(0.225, 0.155, v) * (1 + Math.sin(v * 26 + a) * 0.035);
      const reach = v * 1.62, bend = 0.62 - v * 0.2; // hangs, slightly out from the body
      const cx = 0.5 + Math.sin(bend) * reach * 0.98, cy = -0.2 - Math.cos(bend) * reach;
      o.set(s * (cx + Math.cos(a) * r * Math.cos(bend)), cy + Math.cos(a) * r * Math.sin(bend), Math.sin(a) * r * 0.85 + 0.02);
    });
    g.add(mesh(arm, cloth));
  }
  // mandarin collar
  const collar = loft(5, 40, (v, a, o) => { const r = 0.235 - v * 0.02; o.set(Math.cos(a) * r, -0.03 + v * 0.17 - Math.max(0, Math.sin(a)) * 0.05, Math.sin(a) * r * 0.75); });
  const navy = clay(0x3a2a9c, 0.8).clone(); navy.side = THREE.DoubleSide;
  g.add(mesh(collar, navy));
  // wooden hanger and the cable that lifts it
  const hook = new THREE.CatmullRomCurve3([[0, 0.02, 0], [0, 0.32, 0], [0.13, 0.42, 0], [0.13, 0.57, 0], [0, 0.65, 0], [-0.12, 0.57, 0]].map((v) => new THREE.Vector3(...v)));
  g.add(fuse([place(new THREE.TubeGeometry(hook, 28, 0.022, 8)), rod(0.014, 9, 0, 5.12, 0)], metal(0xdfe3ff, 0.2)));
  g.add(fuse([slab(0.5, 0.09, 0.09, 0.04, -0.2, -0.02, 0, 0, 0, 0.2), slab(0.5, 0.09, 0.09, 0.04, 0.2, -0.02, 0, 0, 0, -0.2)], clay(0xc98d55, 0.5)));
  return g;
}

const ink = '#171a35';
function write(c, text, x, y, size, color = ink, weight = 700, align = 'left') {
  c.font = `${weight} ${size}px ${FONT}`; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle';
  c.fillText(text, x, y);
}

/** Coin with a rupee sign struck into both faces. */
function coinMaterials() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#ffc557'; x.fillRect(0, 0, 256, 256);
  x.lineWidth = 12; x.strokeStyle = '#a8651a'; x.beginPath(); x.arc(128, 128, 102, 0, 7); x.stroke();
  x.lineWidth = 5; x.strokeStyle = '#fff0bd'; x.beginPath(); x.arc(128, 128, 112, 0, 7); x.stroke();
  write(x, '₹', 128, 138, 150, '#8c4f12', 800, 'center');
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const face = new THREE.MeshStandardMaterial({ map, roughness: 0.35, metalness: 0.35 });
  return [new THREE.MeshStandardMaterial({ color: 0xffb743, roughness: 0.38, metalness: 0.55 }), face, face];
}

/* ---- where the request is along the rail, in world x of the straight run, for any p ---- */
const HOPS = [
  [0.225, 0.292, 0, X[1] - 2.75], [0.455, 0.528, X[1] - 2.75, CHECK_X[0]],
  [0.572, 0.595, CHECK_X[0], CHECK_X[1]], [0.627, 0.65, CHECK_X[1], CHECK_X[2]],
];
const RACE = [0.69, 0.752];

export default {
  id: 'support',
  side: 'right',
  mood: { bg: 0x090a1c, key: 0xf0efff, keyPower: 2.7, keyAt: [-5, 11, 9], rim: 0x5f9dff, rimPower: 2.6, rimAt: [7, 6, -7], fill: 0.7, fogNear: 17, fogFar: 44, bloom: 0.36, exposure: 1.14 },

  create({ calm }) {
    const group = new THREE.Group();
    const track = new THREE.Group();
    group.add(track);
    const floor = stage(64, 0x141731, { grid: 1.6 });
    floor.position.x = 16;
    track.add(floor);
    const motes = dust(150, [52, 8, 13]);
    motes.position.x = 16;
    track.add(motes);
    const at = (i) => { const g = new THREE.Group(); g.position.x = X[i]; track.add(g); return g; };
    const slate = clay(0x2a2f5c, 0.5), deep = clay(0x1b1f42, 0.6), paper = clay(0xeceefa, 0.5), steel = metal(0x9aa3d8, 0.3);

    /* the wall: 50 test chats, each run 3 times */
    const wall = many(roundedBox(1.36, 1.3, 0.24, 0.08, 2), new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.2 }), 150, { shadow: false, colors: true });
    const rnd = random(5);
    const tiles = Array.from({ length: 150 }, (_, i) => ({ x: -8 + Math.floor(i / 5) * 1.55, y: 0.72 + (i % 5) * 1.5, a: rnd() * 6.28, k: 0.85 + rnd() * 0.3 }));
    track.add(wall);

    /* ---- rail ---- */
    const path = new THREE.CurvePath();
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const bend = 3.2, end = -1.5;
    path.add(new THREE.LineCurve3(V(-5, RAIL, 0), V(X[3] - bend, RAIL, 0)));
    path.add(new THREE.QuadraticBezierCurve3(V(X[3] - bend, RAIL, 0), V(X[3], RAIL, 0), V(X[3], RAIL, end - 0.7)));
    path.add(new THREE.LineCurve3(V(X[3], RAIL, end - 0.7), V(X[3], RAIL, -9)));
    const total = path.getLength(), straight = X[3] - bend + 5;
    const stop = straight + path.curves[1].getLength() + 0.15; // resting place at the gate
    const beam = new THREE.Shape(); roundRect(beam, 0.1, 0.12, 0.03);
    const rails = [], q = V(), tan = V(), nrm = V();
    for (const s of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 90; i++) { path.getPointAt(i / 90, q); path.getTangentAt(i / 90, tan); pts.push(q.clone().add(nrm.set(-tan.z, 0, tan.x).multiplyScalar(s * 0.3))); }
      rails.push(place(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 150, 0.055, 8)));
    }
    track.add(fuse(rails, steel));
    const ties = many(roundedBox(0.16, 0.1, 0.9, 0.03, 1), slate, 64, { shadow: false });
    const posts = many(roundedBox(0.12, RAIL, 0.3, 0.03, 1), deep, 64, { shadow: false });
    for (let i = 0; i < 64; i++) {
      const u = (i + 0.5) / 64; path.getPointAt(u, q); path.getTangentAt(u, tan);
      const ry = Math.atan2(-tan.z, tan.x);
      ties.put(i, { x: q.x, y: RAIL - 0.09, z: q.z, ry }); posts.put(i, { x: q.x, y: RAIL / 2 - 0.08, z: q.z, ry });
    }
    ties.done(); posts.done();
    track.add(ties, posts);
    const current = wire(Array.from({ length: 60 }, (_, i) => path.getPointAt(i / 59, V()).add(V(0, -0.02, 0))), { radius: 0.032, dashes: 26, segments: 220, power: 1.1 });
    current.renderOrder = 1;
    track.add(current);

    /* ---- the request: a speech bubble that becomes a packet on a sled, and stays the same object ---- */
    const sled = new THREE.Group();
    track.add(sled);
    sled.add(box(1.5, 0.16, 0.86, gloss(0x2f3570), { at: [0, 0.14, 0], r: 0.07 }));
    const under = glow(P.cyan, 1.3);
    sled.add(mesh(roundedBox(1.2, 0.05, 0.6, 0.02), under, { at: [0, 0.045, 0], shadow: false }));
    const pips = many(roundedBox(0.26, 0.07, 0.05, 0.025, 2), new THREE.MeshBasicMaterial(), 3, { shadow: false, colors: true });
    sled.add(pips);
    const bubble = new THREE.Group();
    const skin = gloss(0xf4f5ff, 0.2).clone();
    skin.emissive = new THREE.Color(P.violet); skin.emissiveIntensity = 0;
    bubble.add(mesh(extrude(bubbleShape(5, 2.6, 0.72), 0.42, 0.2, 6, 18, -0.12), skin));
    const words = panel(4.4, 2.2, (c, W, H) => {
      write(c, 'Can I get', W * 0.04, H * 0.29, H * 0.34, ink, 720);
      write(c, 'a refund?', W * 0.04, H * 0.71, H * 0.34, ink, 720);
    }, { px: 210, at: [0.1, 0.02, 0.425] });
    bubble.add(words);
    const dots = many(new THREE.SphereGeometry(0.33, 20, 14), glow(0xffffff, 1.15), 3, { shadow: false });
    bubble.add(dots);
    track.add(bubble);
    const lamp = new THREE.PointLight(P.violet, 0, 7, 1.8);
    track.add(lamp);

    /* ---- 1: other messages waiting, and the ring that turns a message into a request ---- */
    const s1 = at(0);
    const ringY = 1.72;
    s1.add(fuse([
      rod(0.07, 2.75, -1.12, 1.375, -0.35), rod(0.07, 2.75, 1.12, 1.375, -0.35),
      slab(0.6, 0.12, 0.6, 0.05, -1.12, 0.06, -0.35), slab(0.6, 0.12, 0.6, 0.05, 1.12, 0.06, -0.35),
    ], steel));
    // The hoop slides up its posts once the request has dropped through.
    const hoop = new THREE.Group();
    hoop.add(mesh(place(new THREE.TorusGeometry(1.12, 0.12, 14, 56), 0, 0, 0, Math.PI / 2), steel));
    s1.add(hoop);
    const halo = glow(P.cyan, 1);
    const haloRing = mesh(new THREE.TorusGeometry(1.0, 0.035, 10, 56), halo, { shadow: false });
    haloRing.rotation.x = Math.PI / 2;
    hoop.add(haloRing);
    const ripple = mesh(new THREE.RingGeometry(0.95, 1, 64), new THREE.MeshBasicMaterial({ color: P.cyan, transparent: true, depthWrite: false }), { shadow: false });
    ripple.rotation.x = -Math.PI / 2;
    ripple.renderOrder = 1;
    track.add(ripple);
    const chatter = many(extrude(bubbleShape(2.3, 1.25, 0.4), 0.16, 0.1, 3, 8), new THREE.MeshPhysicalMaterial({ roughness: 0.25, clearcoat: 1 }), 5, { colors: true });
    const bars = many(roundedBox(1, 0.13, 0.04, 0.02, 1), clay(0xd6dafa, 0.6), 10, { shadow: false });
    s1.add(chatter, bars);
    const others = [[-3.7, 4.95, -2.7, 0.8, 0x4a3fd0], [3.35, 5.15, -3, 0.95, 0x2b87a8], [3.9, 2.5, -1.9, 0.72, 0x5a4be0], [-3.75, 2.2, -2.2, 0.66, 0x2a6f9c], [0.4, 6.0, -4.4, 0.8, 0x3b3a92]];

    /* ---- 2: the order shelf, the parcel and the kurta ---- */
    const s2 = at(1);
    const cw = 1.72, ch = 1.38, SZ = -3.5;
    const shelf = [slab(cw * 5 + 0.3, 0.14, 1.5, 0.05, 0, 0.12, SZ)];
    for (let r = 1; r <= 3; r++) shelf.push(slab(cw * 5 + 0.3, 0.12, 1.5, 0.05, 0, 0.12 + r * ch, SZ));
    for (let c = 0; c <= 5; c++) shelf.push(slab(0.12, ch * 3 + 0.12, 1.5, 0.05, (c - 2.5) * cw, 0.12 + ch * 1.5, SZ));
    s2.add(fuse(shelf, slate));
    s2.add(box(cw * 5 + 0.3, ch * 3, 0.12, deep, { at: [0, 0.12 + ch * 1.5, SZ - 0.72] }));
    const stock = many(roundedBox(1.18, 0.86, 1.05, 0.05, 2), new THREE.MeshStandardMaterial({ roughness: 0.7 }), 14, { colors: true });
    const tape = many(roundedBox(0.2, 0.875, 1.065, 0.02, 1), new THREE.MeshStandardMaterial({ roughness: 0.4 }), 14, { shadow: false, colors: true });
    const cells = [];
    for (let i = 0; i < 15; i++) if (i !== 7 - 5) cells.push({ x: ((i % 5) - 2) * cw, y: 0.2 + Math.floor(i / 5) * ch + 0.43, i, j: (i * 7) % 15, w: 0.85 + ((i * 37) % 10) / 45 });
    s2.add(stock, tape);
    s2.add(box(3.0, 0.3, 1.9, gloss(0x343a78, 0.3), { at: [0, 0.15, -1.55], r: 0.1 }));
    const plinthEdge = glow(P.violet, 1.2);
    s2.add(mesh(roundedBox(2.7, 0.04, 0.03, 0.015), plinthEdge, { at: [0, 0.2, -0.59], shadow: false }));

    const parcel = new THREE.Group();
    const card = clay(0xf0f1fb, 0.62), BW = 2.1, BH = 0.92, BD = 1.25;
    parcel.add(fuse([
      slab(BW, 0.06, BD, 0.02, 0, 0.03, 0), slab(BW, BH, 0.06, 0.02, 0, BH / 2, BD / 2), slab(BW, BH, 0.06, 0.02, 0, BH / 2, -BD / 2),
      slab(0.06, BH, BD, 0.02, BW / 2, BH / 2, 0), slab(0.06, BH, BD, 0.02, -BW / 2, BH / 2, 0),
    ], card));
    parcel.add(fuse([slab(0.3, BH + 0.01, 0.02, 0.008, 0, BH / 2, BD / 2 + 0.03), slab(0.62, 0.36, 0.02, 0.01, 0.66, 0.36, BD / 2 + 0.03)], gloss(0x7868ff, 0.35)));
    parcel.add(fuse([slab(0.42, 0.045, 0.02, 0.008, 0.66, 0.43, BD / 2 + 0.045), slab(0.3, 0.045, 0.02, 0.008, 0.6, 0.31, BD / 2 + 0.045)], paper));
    const flaps = [['x', BD / 2, 1], ['x', -BD / 2, -1], ['z', BW / 2, 1], ['z', -BW / 2, -1]].map(([axis, off, dir]) => {
      const long = axis === 'x';
      return { long, dir, off, y: BH + (long ? 0.03 : 0) };
    });
    const lids = many(roundedBox(1, 0.05, 1, 0.02), card, 4);
    parcel.add(lids);
    s2.add(parcel);
    const shirt = kurta();
    s2.add(shirt);

    const bill = new THREE.Group();
    bill.add(box(2.45, 2.15, 0.1, paper, { r: 0.05, at: [0, -1.2, 0] }));
    bill.add(panel(2.35, 2.05, (c, W, H) => {
      write(c, 'Cotton kurta', W * 0.07, H * 0.17, H * 0.145, ink, 680);
      c.fillStyle = '#c4c9e6'; c.fillRect(W * 0.07, H * 0.31, W * 0.86, H * 0.012);
      write(c, '₹999', W * 0.065, H * 0.55, H * 0.34, ink, 780);
    }, { px: 240, at: [0, -1.2, 0.056] }));
    s2.add(bill);
    const coupon = new THREE.Group();
    const ticket = roundRect(new THREE.Shape(), 2.2, 0.72, 0.1);
    coupon.add(mesh(extrude(ticket, 0.05, 0.03, 2, 6), gloss(0x6f5cff, 0.3)));
    coupon.add(label('Coupon −₹100', { h: 0.42, color: '#e3e4f6', weight: 720, px: 220, at: [0, 0, 0.062] }));
    bill.add(coupon);

    /* ---- 3: the rule machine: plain gears, plain stamps ---- */
    const s3 = at(2);
    s3.add(box(8.3, 5.7, 0.4, deep, { at: [0, 3.05, -1.75], r: 0.2 }));
    s3.add(fuse([
      slab(8.7, 0.34, 1.3, 0.12, 0, 5.95, -1.4), slab(0.42, 5.9, 0.9, 0.12, -4.15, 2.95, -1.4), slab(0.42, 5.9, 0.9, 0.12, 4.15, 2.95, -1.4),
      slab(8.7, 0.3, 1.3, 0.1, 0, 0.15, -1.5), slab(7.9, 0.26, 0.5, 0.08, 0, 2.72, -1.2),
    ], slate));
    const bolts = many(new THREE.CylinderGeometry(0.075, 0.075, 0.09, 6), steel, 22, { shadow: false });
    for (let i = 0; i < 22; i++) { const side = i < 12; bolts.put(i, side ? { x: (i % 2 ? 4.15 : -4.15), y: 0.7 + Math.floor(i / 2) * 0.96, z: -0.93, rx: Math.PI / 2 } : { x: (i - 16.5) * 0.86, y: 5.95, z: -0.73, rx: Math.PI / 2 }); }
    bolts.done();
    s3.add(bolts);
    const cog = extrude(gearShape(16, 1.06, 1.31, 6), 0.24, 0.045, 2, 10);
    const gears = many(cog, new THREE.MeshPhysicalMaterial({ roughness: 0.28, metalness: 0.45, clearcoat: 0.8, clearcoatRoughness: 0.2 }), 3, { colors: true });
    [0x7468f0, 0x4a8fd6, 0x7468f0].forEach((c, i) => gears.setColorAt(i, new THREE.Color(c)));
    s3.add(gears);
    const housing = [];
    const hubs = many(place(new THREE.CylinderGeometry(0.62, 0.62, 0.3, 40), 0, 0, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 1 }), 3, { colors: true });
    const ticks = many(extrude(tickShape(), 0.08, 0.03, 2, 4), gloss(0xffffff, 0.3), 3);
    const plates = many(roundedBox(2.28, 0.66, 0.16, 0.08), paper, 3);
    const strips = many(roundedBox(1, 0.07, 1, 0.03), new THREE.MeshBasicMaterial(), 6, { shadow: false, colors: true });
    const rams = many(roundedBox(1.25, 0.26, 0.8, 0.08), gloss(0x4b43b8, 0.3), 3);
    const pistons = many(THREE.mergeGeometries([rod(0.13, 0.9, 0, 0.5, 0), rod(0.24, 0.12, 0, 0.16, 0)]), steel, 3, { shadow: false });
    const checks = ['Their order', 'Within 7 days', 'Not final sale'].map((text, i) => {
      const x = CHECK_X[i] - X[2];
      housing.push(slab(0.62, 0.86, 1.5, 0.1, x, 2.78, -0.35), slab(1.0, 0.2, 0.3, 0.06, x, 2.74, 0.38));
      const words = label(text, { h: 0.44, color: ink, weight: 720, px: 230, at: [x, 2.74, 0.61] });
      s3.add(words);
      return { x, words };
    });
    s3.add(hubs, ticks, plates, strips, rams, pistons);
    s3.add(fuse(housing, slate));

    /* ---- 4: the gate, the button, the money ---- */
    const s4 = at(3);
    const GZ = -3.6;
    s4.add(fuse([
      slab(5, 5.6, 0.9, 0.16, -5.35, 2.8, GZ), slab(5, 5.6, 0.9, 0.16, 5.35, 2.8, GZ),
      slab(16, 0.5, 1.3, 0.12, 0, 5.75, GZ), slab(0.34, 5.6, 1.25, 0.1, -2.75, 2.8, GZ), slab(0.34, 5.6, 1.25, 0.1, 2.75, 2.8, GZ),
    ], slate));
    const ribs = many(roundedBox(0.16, 4.5, 0.16, 0.05, 1), deep, 10);
    for (let i = 0; i < 10; i++) ribs.put(i, { x: (i < 5 ? -1 : 1) * (3.6 + (i % 5) * 0.8), y: 2.75, z: GZ + 0.47 });
    ribs.done();
    s4.add(ribs);
    const lintel = box(7.9, 1.04, 0.5, deep, { at: [0, 5.24, GZ + 0.72], r: 0.12 });
    s4.add(lintel);
    const rule = label('A person approves every payout', { h: 0.67, color: '#d9dcf2', weight: 700, px: 130, at: [0, 5.24, GZ + 0.985] });
    s4.add(rule);
    const coral = gloss(0xff6f49, 0.52).clone();
    coral.emissive = new THREE.Color(P.coral); coral.emissiveIntensity = 0.06;
    const doors = [-1, 1].map((s) => {
      const d = new THREE.Group();
      d.add(fuse([
        slab(2.62, 4.8, 0.34, 0.08, s * 1.31, 2.4, 0),
        ...[0.62, 1.5, 3.5, 4.36].map((y) => slab(2.3, 0.34, 0.16, 0.07, s * 1.36, y, 0.2)),
      ], coral));
      s4.add(d);
      return { d, s };
    });
    // The lock is a person.
    const lock = new THREE.Group();
    const lockSteel = gloss(0xf4f5ff, 0.25);
    const disc = mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.2, 48), lockSteel);
    disc.rotation.x = Math.PI / 2;
    const rimRing = mesh(new THREE.TorusGeometry(0.86, 0.09, 12, 48), steel);
    const bust = new THREE.Shape();
    bust.moveTo(-0.44, -0.46); bust.bezierCurveTo(-0.44, 0.08, 0.44, 0.08, 0.44, -0.46); bust.closePath();
    const person = fuse([place(extrude(bust, 0.06, 0.03, 2, 12), 0, 0, 0.13), place(new THREE.CylinderGeometry(0.21, 0.21, 0.12, 28), 0, 0.2, 0.13, Math.PI / 2)], gloss(0xe8623a, 0.35));
    lock.add(disc, rimRing, person);
    s4.add(lock);
    const lamps = glow(P.coral, 1.3);
    s4.add(fuse([slab(0.07, 4.2, 0.05, 0.02, -2.75, 2.5, GZ + 0.64), slab(0.07, 4.2, 0.05, 0.02, 2.75, 2.5, GZ + 0.64)], lamps, { shadow: false }));

    const vault = panel(8, 6, (c, W, H) => {
      const g = c.createRadialGradient(W / 2, H * 0.55, 0, W / 2, H * 0.55, W * 0.62);
      g.addColorStop(0, '#ffe2a6'); g.addColorStop(0.35, '#d98a4a'); g.addColorStop(0.75, '#4a2a55'); g.addColorStop(1, '#141530');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    }, { px: 40, transparent: false, at: [0, 2.7, GZ - 2.9] });
    s4.add(vault);
    const blaze = new THREE.PointLight(0xffb46a, 0, 14, 1.4);
    blaze.position.set(0, 2.6, GZ + 1.6);
    s4.add(blaze);

    // ₹899, given thickness by stacking the same print
    const sum = label('₹899', { h: 2.5, color: '#ffffff', weight: 800, px: 190 });
    const SUM = 9;
    const amount = many(sum.geometry, sum.material, SUM, { shadow: false, colors: true });
    for (let i = 0; i < SUM; i++) amount.put(i, { z: i * 0.032, x: (i - SUM) * 0.006, y: (i - SUM) * 0.006, color: i === SUM - 1 ? 0xfff6e2 : 0xb8671f });
    amount.done();
    amount.renderOrder = 3;
    s4.add(amount);

    // the button
    const desk = new THREE.Group();
    desk.position.set(0, 0, 2.7);
    desk.add(fuse([slab(4.7, 0.42, 2.1, 0.14, 0, 0.21, 0)], slate));
    const pad = new THREE.Group();
    pad.position.set(0, 0.86, 0.05);
    pad.rotation.x = 0.92;
    desk.add(pad);
    pad.add(box(4.1, 0.6, 1.9, gloss(0x20254f, 0.3), { r: 0.22, at: [0, -0.05, 0] }));
    const edge = glow(P.coral, 1.2);
    const frame = roundRect(new THREE.Shape(), 3.74, 1.58, 0.36);
    frame.holes.push(roundRect(new THREE.Path(), 3.62, 1.46, 0.31));
    pad.add(mesh(place(new THREE.ShapeGeometry(frame, 10), 0, 0, 0, -Math.PI / 2), edge, { at: [0, 0.262, 0], shadow: false }));
    const button = new THREE.Group();
    const capSkin = gloss(0xff6a43, 0.24).clone();
    capSkin.emissive = new THREE.Color(P.coral); capSkin.emissiveIntensity = 0.1;
    const cap = mesh(new THREE.RoundedBoxGeometry(3.42, 0.72, 1.28, 6, 0.26), capSkin, { name: 'approve' });
    const word = label('Approve', { h: 0.98, color: '#2a0f0a', weight: 780, px: 230, at: [0, 0.365, 0.01] });
    word.rotation.x = -Math.PI / 2;
    button.add(cap, word);
    pad.add(button);
    s4.add(desk);
    const wave = mesh(new THREE.RingGeometry(0.965, 1, 80), new THREE.MeshBasicMaterial({ color: P.coral, transparent: true, depthWrite: false }), { shadow: false, at: [0, 0.03, 2.7] });
    wave.rotation.x = -Math.PI / 2;
    wave.renderOrder = 1;
    s4.add(wave);

    // the coins and where each one comes to rest
    const N = 34, TH = 0.18;
    const coins = many(new THREE.CylinderGeometry(0.56, 0.56, TH, 40), coinMaterials(), N);
    s4.add(coins);
    const spots = [[-3.2, 2.1, 6], [3.0, 1.75, 8], [-4.3, 1.1, 8], [3.86, 0.75, 5], [-3.0, 0.4, 3], [2.7, 0.3, 1]];
    const rests = [];
    const cr = random(11);
    for (let level = 0; rests.length < 31; level++) for (const [x, z, n] of spots) if (level < n) rests.push({ x: x + (cr() - 0.5) * 0.09, z: z + (cr() - 0.5) * 0.09, y: TH / 2 + level * TH, level, ry: Math.PI / 2 + (cr() - 0.5) * 0.9 });
    rests.push({ x: -3.75, z: 3.55, y: TH / 2, level: 0, ry: 1.9 }, { x: 3.05, z: 3.5, y: TH / 2, level: 0, ry: 1.3 }, { x: -4.95, z: 2.45, y: TH / 2, level: 0, ry: 1.7 });
    rests.forEach((c, i) => { c.t0 = 0.908 + (i / N) * 0.052; c.up = 2.4 + cr() * 1.6; c.spin = 2 + Math.floor(cr() * 3); c.from = (cr() - 0.5) * 1.6; });

    /* ---- motion ---- */
    const slateTint = new THREE.Color(0x1c2045), lit = new THREE.Color(0x5b58c4), col = new THREE.Color(), grey = new THREE.Color(0x3a4076), green = new THREE.Color(P.green), white = new THREE.Color(0xf4f5ff), violet = new THREE.Color(0x8d7dff);
    const coralLight = new THREE.Color(P.coral), warm = new THREE.Color(0xffb870);
    let kick = 0;

    /** Distance travelled along the rail. */
    function along(p) {
      let x = 0;
      for (const [a, b, u, v] of HOPS) if (p > a) x = lerp(u, v, inOut(seg(p, a, b)));
      if (p > RACE[0]) {
        const k = seg(p, RACE[0], RACE[1]);
        const wind = Math.sin(clamp(k / 0.16) * Math.PI) * -0.25; // pull back before the dash
        const through = seg(p, 0.9, 0.93); // approved: the request goes in, the money comes out
        return lerp(CHECK_X[2] + 5, stop, k < 0.16 ? 0 : inOut((k - 0.16) / 0.84)) + wind + through * through * 5;
      }
      return x + 5;
    }
    const focus = (p) => lerp(lerp(lerp(X[0], X[1], inOut(seg(p, 0.22, 0.31))), X[2], inOut(seg(p, 0.445, 0.54))), X[3], inOut(seg(p, 0.688, 0.775)));
    const gate = (p) => outBack(seg(p, 0.898, 0.932), 0.7);

    return {
      group,
      hits: [cap],
      describe: () => 'Only a person can press this',
      press() { kick = 1; },

      update({ p, t, dt }) {
        kick = calm ? 0 : kick * Math.exp(-3.2 * dt);
        if (kick < 0.002) kick = 0;
        const live = calm ? 0 : 1;
        // At the gate the whole world holds its breath until the button goes down.
        const hush = live * (1 - pulse(p, 0.765, 0.79, 0.885, 0.91));
        const fx = focus(p);
        track.position.x = -fx;
        motes.tick(calm ? 0 : t);
        current.shift = calm ? 0.2 : p * 9 + t * 0.25 * hush;

        /* the request */
        const d = along(p), v = (along(p + 0.002) - along(p - 0.002)) * 0.5;
        path.getPointAt(clamp(d / total), q);
        path.getTangentAt(clamp(d / total), tan);
        const yaw = Math.atan2(-tan.z, tan.x);
        const face = yaw * (1 - smooth(seg(p, 0.735, 0.77)));
        const morph = inOut(seg(p, 0.108, 0.15));
        const fall = seg(p, 0.145, 0.168);
        const bounce = p > 0.168 ? Math.abs(Math.sin(seg(p, 0.168, 0.2) * Math.PI * 2)) * (1 - seg(p, 0.168, 0.2)) * 0.22 : 0;
        const squash = pulse(p, 0.166, 0.17, 0.172, 0.185) * 0.28;
        const stampSquash = CHECK_P.reduce((s, c) => s + pulse(p, c - 0.003, c, c + 0.004, c + 0.016), 0) * 0.16;
        const breathe = Math.sin(t * 1.4) * 0.07 * live;

        sled.position.copy(q); sled.position.y = RAIL + 0.05 - squash * 0.2;
        sled.rotation.set(0, yaw, clamp(-v * 0.12, -0.12, 0.12) * 0.6);
        const arrive = outBack(seg(p, -0.03, 0.05), 1.3);
        const size = lerp(lerp(0.74, 1, arrive), 0.29, morph);
        const dip = Math.sin(seg(p, 0.09, 0.115) * Math.PI) * 0.16; // a breath before it goes
        bubble.position.set(q.x, 0, q.z);
        const high = lerp(3.75, 3.95, arrive) + breathe * (1 - morph) + dip;
        bubble.position.y = lerp(lerp(high, 2.75, morph), RAIL + 0.92, fall * fall) + bounce - squash * 0.12 - stampSquash * 0.6;
        bubble.position.z += lerp(1.1, 0, arrive) * (1 - morph) + 0.25 * (1 - morph);
        bubble.rotation.set((1 - arrive) * 0.35, lerp(-0.2 + Math.sin(t * 0.6) * 0.05 * live, face + morph * Math.PI * 2, morph), lerp(0.045, 0, morph) + clamp(-v * 0.35, -0.3, 0.3));
        bubble.scale.set(size * (1 + (squash + stampSquash) * 0.5), size * (1 - squash - stampSquash), size * lerp(1, 1.5, morph));
        words.material.opacity = 1 - seg(morph, 0.05, 0.4);
        words.visible = words.material.opacity > 0.01;
        const dotOn = smooth(seg(morph, 0.6, 1));
        dots.visible = dotOn > 0.01;
        for (let i = 0; i < 3; i++) dots.put(i, { x: (i - 1) * 1.12, y: 0.02 + Math.max(0, Math.sin(t * 3 - i * 0.8)) * 0.16 * hush, z: 0.42, s: dotOn, sz: dotOn * 0.45, sx: dotOn, sy: dotOn });
        dots.done();
        skin.color.copy(white).lerp(violet, morph);
        skin.emissiveIntensity = morph * (0.55 + 0.1 * Math.sin(t * 2.2) * hush);
        lamp.position.set(q.x, bubble.position.y + 0.4, q.z + 1.3);
        lamp.intensity = morph * lerp(5, 2, seg(p, 0.74, 0.77)) * (1 - seg(p, 0.9, 0.925));
        sled.visible = bubble.visible = p < 0.93;
        setGlow(under, 0.35 + morph * 0.9);
        for (let i = 0; i < 3; i++) { const on = smooth(seg(p, CHECK_P[i], CHECK_P[i] + 0.012)); pips.put(i, { x: (i - 1) * 0.36, y: 0.14, z: 0.44, color: col.copy(grey).lerp(green, on), power: 1 + on * 0.4 }); }
        pips.done();
        const landed = p < 0.4 ? seg(p, 0.168, 0.215) : 0;
        ripple.visible = landed > 0 && landed < 1;
        ripple.position.set(q.x, 0.05, 0);
        ripple.scale.setScalar(0.6 + outExpo(landed) * 2.6);
        ripple.material.opacity = (1 - landed) * 0.8;

        /* wall */
        const dim = 1 - pulse(p, 0.765, 0.81, 0.885, 0.92) * 0.45;
        for (let i = 0; i < 150; i++) {
          const w = tiles[i], near = Math.exp(-((w.x - q.x) ** 2) * 0.09);
          const sway = Math.sin(t * 0.7 + w.a) * 0.09 * hush;
          wall.put(i, { x: w.x, y: w.y, z: -7.4 + sway + near * 0.45, ry: sway * 0.5, color: col.copy(slateTint).lerp(lit, near * 0.26), power: w.k * dim });
        }
        wall.done();

        /* 1 */
        s1.visible = p < 0.36;
        if (s1.visible) {
          hoop.position.y = ringY + outBack(seg(p, 0.17, 0.2), 1.6) * 0.92 - Math.sin(seg(p, 0.155, 0.172) * Math.PI) * 0.14;
          setGlow(halo, 0.55 + pulse(p, 0.12, 0.145, 0.16, 0.2) * 1.3 + 0.1 * Math.sin(t * 2) * live);
          others.forEach(([x, y, z, s, c], i) => {
            const k = outBack(seg(p, -0.05 + i * 0.006, 0.03 + i * 0.006), 1.2);
            const yy = y + Math.sin(t * 0.8 + i * 1.9) * 0.12 * live;
            const ry = (x > 0 ? -0.3 : 0.3) + Math.sin(t * 0.5 + i) * 0.06 * live;
            chatter.put(i, { x, y: yy, z, ry, s: s * k, color: c });
            for (let j = 0; j < 2; j++) {
              const len = (j ? 0.95 : 1.45) * s * k, off = (j ? -0.27 : 0) * s, dz = 0.2 * s;
              bars.put(i * 2 + j, { x: x + Math.cos(ry) * off + Math.sin(ry) * dz, y: yy + (0.17 - j * 0.36) * s, z: z - Math.sin(ry) * off + Math.cos(ry) * dz, ry, sx: len, sy: s * k, sz: 1 });
            }
          });
          chatter.done(); bars.done();
        }

        /* 2 */
        s2.visible = p > 0.17 && p < 0.62;
        if (s2.visible) {
          const sweep = seg(p, 0.255, 0.31) * 19 - 2;
          cells.forEach((c, i) => {
            const hot = Math.exp(-((c.j - sweep) ** 2) * 0.5); // the lookup flicks through the shelf
            stock.put(i, { x: c.x, y: c.y - 0.43 * (1 - c.w), z: SZ + 0.12 + hot * 0.26, s: c.w, color: col.set(0x3d4484).lerp(violet, hot), power: 1 + hot * 0.5 });
            tape.put(i, { x: c.x, y: c.y - 0.43 * (1 - c.w), z: SZ + 0.12 + hot * 0.26, s: c.w, color: col.set(0x6a72c4).lerp(white, hot) });
          });
          stock.done(); tape.done();
          const out = outBack(seg(p, 0.292, 0.322), 0.9), settle = pulse(p, 0.32, 0.325, 0.327, 0.34);
          parcel.position.set(0, lerp(0.2, 0.3, seg(p, 0.292, 0.3)) + Math.sin(seg(p, 0.292, 0.322) * Math.PI) * 0.3, lerp(SZ + 0.1, -1.55, out));
          parcel.scale.set(lerp(0.62, 1, out), lerp(0.92, 1, out) * (1 - settle * 0.07), lerp(0.84, 1, out));
          setGlow(plinthEdge, 0.5 + seg(p, 0.32, 0.33) * 0.9);
          flaps.forEach((f, i) => {
            const k = outBack(seg(p, 0.322 + (f.long ? 0 : 0.008) + (i % 2) * 0.003, 0.345 + (f.long ? 0 : 0.008)), 1.6);
            const a = k * (f.long ? 2.35 : 2.2) + (f.long ? 0 : 0.02);
            const reach = (-f.dir * BD) / 4, c = f.off + Math.cos(a) * reach, y = f.y + Math.sin(a) * (BD / 4);
            lids.put(i, f.long ? { y, z: c, rx: f.dir * a, sx: BW, sz: BD / 2, sy: 1 } : { y, x: c, rz: -f.dir * a, sx: BD / 2, sz: BD - 0.05, sy: 1 });
          });
          lids.done();
          const rise = outBack(seg(p, 0.336, 0.378), 0.8), open = smooth(seg(p, 0.338, 0.372));
          shirt.visible = p > 0.336;
          // Pulled up out of the box by its hanger: the hem leaves last.
          shirt.position.set(0, lerp(1.1, 4.72, rise), -1.55);
          shirt.scale.set(lerp(0.55, 1.08, open), Math.max(0.05, (shirt.position.y - 1.62) / 3.04), lerp(0.7, 1.08, open));
          const swing = Math.sin(seg(p, 0.36, 0.44) * Math.PI * 4) * (1 - seg(p, 0.36, 0.44)) * 0.09;
          shirt.rotation.set(0, 0.16 + swing * 3 + Math.sin(t * 0.7) * 0.13 * live + (1 - open) * 1.2, swing + Math.sin(t * 0.9) * 0.02 * live);
          const slip = outBack(seg(p, 0.36, 0.392), 1.1), hit = seg(p, 0.394, 0.41);
          bill.visible = p > 0.36;
          bill.position.set(lerp(9, 2.75, slip), 4.5, -0.75);
          bill.rotation.set(0, -0.14, (1 - slip) * 0.5 + Math.sin(seg(p, 0.385, 0.45) * Math.PI * 3) * (1 - seg(p, 0.385, 0.45)) * 0.05 + Math.sin(t * 1.1) * 0.012 * live - pulse(p, 0.407, 0.411, 0.412, 0.425) * 0.05);
          coupon.visible = hit > 0;
          coupon.position.set(0.32, -2.3, lerp(2, 0.12, hit * hit));
          coupon.rotation.z = lerp(0.32, -0.06, hit * hit);
          coupon.scale.setScalar(lerp(1.35, 1, hit));
        }

        /* 3 */
        s3.visible = p > 0.4 && p < 0.82;
        if (s3.visible) {
          let turn = 0; // gears move only when a rule is being checked
          for (const c of CHECK_P) turn += outBack(seg(p, c - 0.028, c - 0.002), 1.8) * (Math.PI / 4);
          turn += smooth(seg(p, 0.44, 0.535)) * Math.PI * 0.5 + smooth(seg(p, 0.685, 0.75)) * Math.PI * 0.5;
          for (let i = 0; i < 3; i++) gears.put(i, { x: (i - 1) * 2.4, y: 4.28, z: -1.12, rz: i % 2 ? -turn + Math.PI / 16 : turn });
          gears.done();
          checks.forEach((c, i) => {
            const at = CHECK_P[i];
            const down = seg(p, at - 0.012, at), up = smooth(seg(p, at + 0.006, at + 0.03));
            const lift = Math.sin(seg(p, at - 0.028, at - 0.012) * Math.PI) * 0.14;
            const y = lerp(2.05 + lift, 1.6, down * down * (1 - up));
            rams.put(i, { x: c.x, y }); pistons.put(i, { x: c.x, y });
            const on = smooth(seg(p, at + 0.001, at + 0.014)), pop = outBack(seg(p, at + 0.002, at + 0.026), 2.4);
            hubs.put(i, { x: c.x, y: 4.28, z: -0.92, s: 1 + pulse(p, at, at + 0.006, at + 0.008, at + 0.03) * 0.14, color: col.set(0x353b74).lerp(green, on), power: 1 + on * 0.25 + pulse(p, at, at + 0.004, at + 0.008, at + 0.04) * 0.8 });
            ticks.put(i, { x: c.x, y: 4.24, z: -0.7, s: Math.max(0, pop) * 1.25, ry: (1 - pop) * 1.6 });
            const nod = 0.52 + pulse(p, at, at + 0.006, at + 0.01, at + 0.04) * 0.22;
            plates.put(i, { x: c.x, y: 2.74, z: nod });
            c.words.position.z = nod + 0.09;
            col.copy(grey).lerp(green, on);
            strips.put(i, { x: c.x, y: 2.34, z: nod + 0.05, sx: 2.05, sy: 1, sz: 0.06, color: col, power: 0.8 + on * 0.6 });
            strips.put(i + 3, { x: c.x, y: y - 0.15, sx: 1.1, sy: 1, sz: 0.68, color: col, power: 0.8 + on * 0.6 });
          });
          for (const m of [hubs, ticks, plates, strips, rams, pistons]) m.done();
        }

        /* 4 */
        s4.visible = p > 0.64;
        if (s4.visible) {
          const pushed = Math.max(pulse(p, PRESS - 0.014, PRESS, PRESS + 0.012, PRESS + 0.035), Math.min(1, kick * 1.15));
          const wait = live && p < PRESS ? 0.5 + 0.5 * Math.sin(t * 1.9) : 0.5;
          button.position.y = 0.58 - pushed * 0.34;
          capSkin.emissiveIntensity = 0.05 + wait * 0.08 + pushed * 0.45;
          setGlow(edge, 0.65 + wait * 0.55 + pushed * 0.9);
          const ringK = Math.max(p < 0.95 ? seg(p, PRESS - 0.003, PRESS + 0.03) : 0, kick > 0 ? 1 - kick : 0);
          wave.visible = ringK > 0 && ringK < 1;
          wave.scale.setScalar(2 + outExpo(ringK) * 4);
          wave.material.opacity = (1 - ringK) * 0.9;

          const shake = Math.sin(seg(p, 0.747, 0.775) * Math.PI * 4) * (1 - seg(p, 0.747, 0.775)) * 0.05;
          const g = gate(p);
          lock.position.set(-g * 3.9, 2.95, GZ + 0.22 - Math.min(1, g * 4) * 0.12);
          lock.rotation.z = -inOut(seg(p, PRESS + 0.002, 0.9)) * Math.PI * 0.5;
          for (const { d: door, s } of doors) door.position.set(s * g * 2.62 , 0.02, GZ - 0.1 + shake * s * 0.4);
          coral.emissiveIntensity = 0.05 + pushed * 0.2;
          vault.visible = p > 0.89;
          const flood = smooth(seg(p, 0.895, 0.93));
          blaze.intensity = 5 + flood * 26;
          blaze.position.set(lerp(-1.7, 0, flood), lerp(4.4, 2.6, flood), GZ + 1.6);
          blaze.color.copy(coralLight).lerp(warm, flood);
          setGlow(lamps, 0.8 + wait * 0.5 + flood * 0.4);
          const comes = outBack(seg(p, 0.902, 0.955), 0.6);
          amount.visible = p > 0.9;
          amount.position.set(0, lerp(1.9, 2.95, comes), lerp(GZ - 1.3, GZ + 0.75, comes) + Math.sin(t * 0.9) * 0.05 * live);
          amount.scale.setScalar(lerp(0.45, 1, comes));
          amount.rotation.y = Math.sin(t * 0.6) * 0.06 * live;

          coins.visible = p > 0.9;
          if (coins.visible) {
            for (let i = 0; i < N; i++) {
              const c = rests[i], k = seg(p, c.t0, c.t0 + 0.028), b = seg(p, c.t0 + 0.028, c.t0 + 0.04);
              const hop = Math.sin(b * Math.PI) * 0.2 + Math.abs(Math.sin(kick * Math.PI)) * (0.12 + c.level * 0.09);
              const y = lerp(1.6, c.y, k) + Math.sin(k * Math.PI) * c.up * (1 - k * 0.35) + hop;
              coins.put(i, {
                x: lerp(c.from, c.x, k), y, z: lerp(GZ - 1, c.z, k),
                rx: (1 - k) * Math.PI * 2 * c.spin + Math.sin(b * Math.PI) * 0.22, ry: c.ry, rz: Math.sin(kick * Math.PI) * 0.12 * (i % 2 ? 1 : -1),
                s: k > 0 ? 1 : 0,
              });
            }
            coins.done();
          }
        }
      },

      camera(p, out, portrait) {
        const a = inOut(seg(p, 0.22, 0.32)), b = inOut(seg(p, 0.445, 0.545)), c = inOut(seg(p, 0.69, 0.78));
        const creep = seg(p, 0, 0.2), push = smooth(seg(p, 0.775, 0.875)), ease = smooth(seg(p, 0.89, 0.96));
        const mix = (q1, q2, q3, q4) => lerp(lerp(lerp(q1, q2, a), q3, b), q4, c);
        const az = mix(lerp(-0.34, -0.1, creep), lerp(0.2, 0.05, seg(p, 0.32, 0.46)), lerp(-0.24, 0.1, seg(p, 0.54, 0.69)), 0.0);
        const dist = (portrait ? mix(1, 1.2, 1, 1 + ease * 0.12) : 1) * mix(lerp(13.4, 12.6, creep), 12.9, 13.6, 14.6 - push * 1.5 + ease * 1.7);
        const y = mix(lerp(2.95, 2.75, creep), 2.7, 3.0, lerp(2.7, 2.45, push) + ease * 0.15);
        const up = mix(1.0, 1.6, 0.7, 2.9);
        const x = mix(0, 0.35, 0, 0);
        out.look.set(x, y, 0);
        out.pos.set(x + Math.sin(az) * dist, y + up, Math.cos(az) * dist);
        out.fov = 34;
      },
    };
  },
};
