// Teacher AI Platform: a textbook opens, its pages fly through ten rings of light, every sentence is traced back, three booklets snap shut.
import { THREE, P, clamp, lerp, seg, smooth, inOut, outBack, outExpo, pulse, gloss, clay, metal, many, roundedBox, mesh, box, label, wire, stage, dust, random } from '../kit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const PI = Math.PI;

const STAGES = [
  ['Document intelligence', 'finds the headings, tables and figures'],
  ['Classification', 'works out subject, grade and difficulty'],
  ['Knowledge extraction', 'collects concepts, definitions and formulae, each with its source'],
  ['Teaching planner', 'splits the chapter into class periods'],
  ['Classroom content', 'writes the script, board notes and homework for each period'],
  ['Activities', 'designs classroom activities with materials and steps'],
  ['Assessment', 'writes the graded paper and the answer keys'],
  ['Learning gaps', 'predicts misconceptions and how to fix them'],
  ['Validation', 'checks claims against the source chapter'],
  ['Publishing', 'prints the three booklets'],
];
const BOOKLETS = [
  { name: 'Lesson plan', words: ['Lesson', 'plan'], paper: '#7565f0', ink: '#f4f3ff', soft: '#a79cff', edge: 0x5b4bd6, at: [-2.42, 2.1], yaw: 0.46 },
  { name: 'Teacher guide', words: ['Teacher', 'guide'], paper: '#1fa3c0', ink: '#f1fdff', soft: '#83e3f4', edge: 0x15829b, at: [0, 2.9], yaw: 0.3 },
  { name: 'Assessment book', words: ['Assessment', 'book'], paper: '#fff8ea', ink: '#23274a', soft: '#ffc061', edge: 0xe9a840, at: [2.42, 2.1], yaw: 0.16 },
];

/* ---- drawings ---- */
function canvasMap(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const m = new THREE.CanvasTexture(c);
  m.colorSpace = THREE.SRGBColorSpace;
  m.anisotropy = 8;
  return m;
}
const bar = (c, x, y, w, h, color, r = h / 2) => { c.fillStyle = color; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };

function leafPath(c, len, wide) {
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(wide * 1.25, -len * 0.18, wide * 0.95, -len * 0.72, 0, -len);
  c.bezierCurveTo(-wide * 0.95, -len * 0.72, -wide * 1.25, -len * 0.18, 0, 0);
}
function leaf(c, x, y, len, wide, turn, { a = '#1f8fb0', b = '#5546ff', vein = '#d9f6ff', line = 0.012 } = {}) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  const g = c.createLinearGradient(0, 0, 0, -len);
  g.addColorStop(0, b); g.addColorStop(1, a);
  c.fillStyle = g;
  leafPath(c, len, wide); c.fill();
  c.save(); c.clip();
  c.fillStyle = 'rgba(255,255,255,.10)';
  c.fillRect(0, -len, wide * 2, len);
  c.strokeStyle = vein; c.lineCap = 'round';
  c.lineWidth = len * line;
  for (let i = 1; i < 7; i++) {
    const v = -len * (0.08 + i * 0.125);
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, v); c.quadraticCurveTo(s * wide * 0.45, v - len * 0.05, s * wide, v - len * 0.17); c.stroke(); }
  }
  c.restore();
  c.strokeStyle = vein; c.lineWidth = len * line * 2; c.lineCap = 'round';
  c.beginPath(); c.moveTo(0, len * 0.13); c.lineTo(0, -len * 0.94); c.stroke();
  c.restore();
}
/** Two guard cells around an open pore. */
function stoma(c, x, y, r, turn) {
  c.save(); c.translate(x, y); c.rotate(turn);
  c.strokeStyle = '#0f6d8b'; c.lineWidth = r * 0.36; c.lineCap = 'round';
  for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, -r); c.quadraticCurveTo(s * r * 1.05, 0, 0, r); c.stroke(); }
  c.strokeStyle = '#66d5ea'; c.lineWidth = r * 0.16;
  for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, -r); c.quadraticCurveTo(s * r * 1.05, 0, 0, r); c.stroke(); }
  c.fillStyle = '#12142a'; c.beginPath(); c.ellipse(0, 0, r * 0.2, r * 0.62, 0, 0, 7); c.fill();
  c.restore();
}

/** The five source lines the check looks for, as fractions of the left page: y, width. */
const SOURCE = [[0.33, 0.7], [0.45, 0.74], [0.57, 0.66], [0.69, 0.72], [0.81, 0.6]];

function drawLeft(c, W, H) {
  c.fillStyle = '#e9ebf7'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#2b2f5c'; c.font = `750 ${W * 0.15}px "Mona Sans", "Segoe UI", sans-serif`; c.textBaseline = 'middle';
  c.fillText('Plants', W * 0.1, H * 0.13);
  bar(c, W * 0.105, H * 0.2, W * 0.2, H * 0.012, '#8b7cff');
  SOURCE.forEach(([y, w], i) => {
    bar(c, W * 0.11, H * y - H * 0.014, W * w, H * 0.028, '#6a7196');
    bar(c, W * 0.11, H * (y + 0.044) - H * 0.009, W * (0.76 - (i % 3) * 0.13), H * 0.018, '#b9bfda');
  });
}
function drawRight(c, W, H) {
  c.fillStyle = '#e9ebf7'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#d3d9f2'; c.beginPath(); c.roundRect(W * 0.09, H * 0.06, W * 0.82, H * 0.62, W * 0.05); c.fill();
  leaf(c, W * 0.27, H * 0.62, H * 0.5, W * 0.23, 0.42);
  c.strokeStyle = '#2b2f5c'; c.lineWidth = W * 0.008; c.setLineDash([W * 0.02, W * 0.02]);
  c.beginPath(); c.moveTo(W * 0.46, H * 0.4); c.lineTo(W * 0.63, H * 0.47); c.stroke(); c.setLineDash([]);
  c.save();
  c.beginPath(); c.arc(W * 0.71, H * 0.53, W * 0.17, 0, 7); c.fillStyle = '#bfeaf5'; c.fill(); c.clip();
  stoma(c, W * 0.67, H * 0.52, W * 0.085, 0.3); stoma(c, W * 0.8, H * 0.575, W * 0.055, -0.5); stoma(c, W * 0.76, H * 0.46, W * 0.045, 1);
  c.restore();
  c.strokeStyle = '#2b2f5c'; c.lineWidth = W * 0.014; c.beginPath(); c.arc(W * 0.71, H * 0.53, W * 0.17, 0, 7); c.stroke();
  [0.8, 0.72, 0.76, 0.5].forEach((w, i) => bar(c, W * 0.1, H * (0.745 + i * 0.055), W * w, H * 0.02, i ? '#b9bfda' : '#6a7196'));
}
function drawText(c, W, H) {
  c.fillStyle = '#e2e5f4'; c.fillRect(0, 0, W, H);
  bar(c, W * 0.1, H * 0.08, W * 0.5, H * 0.035, '#6a7196');
  for (let i = 0; i < 13; i++) if (i < 4 || i > 7) bar(c, W * 0.1, H * (0.17 + i * 0.057), W * (0.8 - ((i * 7) % 5) * 0.06), H * 0.018, '#b4bad7');
  bar(c, W * 0.1, H * 0.4, W * 0.8, H * 0.2, '#ccd2ec', W * 0.03);
  leaf(c, W * 0.42, H * 0.56, H * 0.13, W * 0.07, 0.9);
}

/** Eleven looks of one page: raw, then one more finished detail after each ring. */
const CW = 256, CH = 332;
function drawStates(c) {
  const mix = (a, b, k) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], k))).join()})`;
  for (let k = 0; k <= 10; k++) {
    const x = (k % 4) * CW, y = Math.floor(k / 4) * CH;
    c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, CW, CH); c.clip();
    const f = k / 10;
    c.fillStyle = mix([112, 119, 156], [240, 242, 252], Math.sqrt(f)); c.fillRect(0, 0, CW, CH);
    const dull = mix([84, 90, 126], [178, 185, 214], f);
    if (k >= 10) { c.fillStyle = '#5546ff'; c.fillRect(0, 0, CW, 58); }
    bar(c, 22, 18, 120, 24, k >= 10 ? '#ffffff' : k >= 1 ? '#5546ff' : dull);
    bar(c, 186, 18, 48, 24, k >= 2 ? '#3ec6e0' : dull);
    for (let i = 0; i < 4; i++) bar(c, 22, 74 + i * 21, [205, 180, 196, 150][i], 11, k >= 5 ? '#565e8c' : dull);
    if (k >= 3) { bar(c, 60, 72, 66, 15, '#8b7cff'); bar(c, 118, 114, 56, 15, '#8b7cff'); }
    if (k >= 4) for (let i = 0; i < 4; i++) bar(c, 22 + i * 54, 160, 46, 9, i % 2 ? '#3ec6e0' : '#8b7cff');
    c.fillStyle = k >= 6 ? '#ffc061' : dull; c.beginPath(); c.roundRect(22, 184, 100, 126, 12); c.fill();
    if (k >= 6) leaf(c, 56, 292, 96, 30, 0.35, k >= 10 ? {} : { a: '#23274a', b: '#23274a', vein: '#ffc061' });
    for (let i = 0; i < 4; i++) {
      c.fillStyle = c.strokeStyle = k >= 7 ? '#5546ff' : dull; c.lineWidth = 4;
      c.beginPath(); c.roundRect(138, 188 + i * 32, 18, 18, 4); if (k >= 7) c.stroke(); else c.fill();
      bar(c, 166, 192 + i * 32, 68 - (i % 2) * 16, 10, k >= 7 ? '#565e8c' : dull);
    }
    if (k >= 8) { c.fillStyle = '#3ec6e0'; for (const i of [0, 2]) { c.beginPath(); c.arc(147, 197 + i * 32, 7, 0, 7); c.fill(); } }
    if (k >= 9) {
      c.fillStyle = '#2fae74'; c.beginPath(); c.arc(214, 292, 27, 0, 7); c.fill();
      c.strokeStyle = '#fff'; c.lineWidth = 7; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(202, 293); c.lineTo(211, 302); c.lineTo(227, 283); c.stroke();
    }
    c.restore();
  }
}
function drawHero(c, W, H) {
  c.fillStyle = '#eef0fb'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#5546ff'; c.fillRect(0, 0, W, H * 0.17);
  bar(c, W * 0.08, H * 0.055, W * 0.46, H * 0.06, '#ffffff');
  bar(c, W * 0.72, H * 0.055, W * 0.2, H * 0.06, '#3ec6e0');
  for (let i = 0; i < 6; i++) bar(c, W * 0.07, H * (0.225 + i * 0.128), W * 0.86, H * 0.096, '#cfd5ec', H * 0.02);
}
function drawCover(k) {
  const b = BOOKLETS[k];
  return (c, W, H) => {
    c.fillStyle = b.paper; c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(0,0,0,.14)'; c.fillRect(0, 0, W * 0.055, H);
    const x = W * 0.13;
    c.save(); c.beginPath(); c.rect(W * 0.055, 0, W, H); c.clip();
    if (k === 0) {
      // A week of periods, some filled.
      for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++) {
        c.globalAlpha = [1, 0.45, 0.22][(r * 3 + q * 2) % 3];
        bar(c, x + q * W * 0.2, H * (0.47 + r * 0.117), W * 0.17, H * 0.093, (r + q) % 4 === 1 ? '#3ec6e0' : b.soft, W * 0.03);
      }
    } else if (k === 1) {
      c.globalAlpha = 0.5; c.strokeStyle = b.soft; c.lineWidth = W * 0.035;
      for (let r = 1; r < 5; r++) { c.beginPath(); c.arc(W * 0.56, H * 0.98, W * (0.14 + r * 0.15), PI, 2 * PI); c.stroke(); }
      c.globalAlpha = 1;
      leaf(c, W * 0.5, H * 0.93, H * 0.44, W * 0.2, 0.22, { a: '#f1fdff', b: '#a6ecf8', vein: '#15829b' });
    } else {
      for (let r = 0; r < 4; r++) {
        const y = H * (0.485 + r * 0.118), done = r < 3;
        bar(c, x, y, W * 0.15, W * 0.15, done ? '#ffb648' : '#d5cfc2', W * 0.035);
        if (done) { c.strokeStyle = '#23274a'; c.lineWidth = W * 0.026; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(x + W * 0.038, y + W * 0.078); c.lineTo(x + W * 0.066, y + W * 0.106); c.lineTo(x + W * 0.114, y + W * 0.046); c.stroke(); }
        bar(c, x + W * 0.21, y + W * 0.045, W * [0.5, 0.4, 0.46, 0.34][r], W * 0.06, done ? '#7f86a8' : '#c6c1b7');
      }
    }
    c.restore();
    c.fillStyle = b.ink; c.textBaseline = 'alphabetic';
    let size = W * 0.225;
    do { size -= 2; c.font = `750 ${size}px "Mona Sans", "Segoe UI", sans-serif`; } while (c.measureText(b.words[0]).width > W * 0.79);
    c.fillText(b.words[0], x, H * 0.19);
    c.fillText(b.words[1], x, H * 0.19 + size * 1.02);
    bar(c, x, H * 0.405, W * 0.22, H * 0.014, b.soft);
  };
}

/* ---- paper that bends ---- */
/** n sheets of paper in one mesh. Each is a grid whose corners are set by hand every frame. */
function sheets(n, nx, ny, material) {
  const row = nx + 1, per = row * (ny + 1);
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(n * per * 3), uv = new Float32Array(n * per * 2), extra = new Float32Array(n * per);
  const idx = [];
  for (let k = 0; k < n; k++) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const a = k * per + j * row + i;
    uv.set([i / nx, j / ny], a * 2);
    if (i < nx && j < ny) idx.push(a, a + 1, a + row + 1, a, a + row + 1, a + row);
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * per * 3), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('extra', new THREE.BufferAttribute(extra, 1));
  g.setIndex(idx);
  const m = mesh(g, material);
  m.frustumCulled = false;
  return {
    m, pos, extra, per, row, nx, ny,
    set(k, i, j, x, y, z, e) { const a = k * per + j * row + i; pos[a * 3] = x; pos[a * 3 + 1] = y; pos[a * 3 + 2] = z; if (e !== undefined) extra[a] = e; },
    done() { g.attributes.position.needsUpdate = g.attributes.extra.needsUpdate = true; g.computeVertexNormals(); },
  };
}

/* ---- the textbook ---- */
const W = 2.7, D = 3.5, TH = 0.4, G = 0.4, COVER = 0.09;
/** Height of the open page above the cover, x measured from the gutter. */
const rise = (x, o) => { const X = x / W; return TH * lerp(1, 0.2 + 0.92 * (1 - Math.exp(-X * 8)) - 0.34 * X * X, o); };
const slope = (x, o) => { const X = x / W; return (TH / W) * o * (0.92 * 8 * Math.exp(-X * 8) - 0.68 * X); };

function blockGeometry(flip) {
  const N = 26;
  const top = new THREE.PlaneGeometry(1, 1, N, 1);
  const uv = top.attributes.uv;
  for (let i = 0; i < uv.count; i++) if (flip) uv.setX(i, 1 - uv.getX(i));
  // Sides: front and back strips, then the fore-edge. u runs down through the pages so the stripes read as sheets.
  const side = new THREE.BufferGeometry();
  const pos = new Float32Array(((N + 1) * 4 + 4) * 3), suv = [], idx = [];
  for (let s = 0; s < 2; s++) for (let i = 0; i <= N; i++) {
    const a = s * (N + 1) * 2 + i * 2;
    suv.push(0, i / N, 1, i / N);
    if (i < N) s ? idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) : idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const b = (N + 1) * 4;
  suv.push(0, 0, 1, 0, 0, 1, 1, 1);
  idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
  side.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  side.setAttribute('uv', new THREE.Float32BufferAttribute(suv, 2));
  side.setIndex(idx);
  const shape = (o) => {
    const x0 = -G * o, tp = top.attributes.position;
    for (let i = 0; i <= N; i++) {
      const x = (i / N) * W, y = rise(x, o), out = 0.12 * o * (i / N);
      tp.setXYZ(i, x0 + x, y, -D / 2);
      tp.setXYZ(N + 1 + i, x0 + x, y, D / 2);
      for (let s = 0; s < 2; s++) {
        const a = (s * (N + 1) * 2 + i * 2) * 3, z = s ? -D / 2 : D / 2;
        pos.set([x0 + x + out, 0, z, x0 + x, y, z], a);
      }
    }
    const yE = rise(W, o), xE = x0 + W;
    pos.set([xE + 0.12 * o, 0, D / 2, xE, yE, D / 2, xE + 0.12 * o, 0, -D / 2, xE, yE, -D / 2], b * 3);
    tp.needsUpdate = side.attributes.position.needsUpdate = true;
    top.computeVertexNormals(); side.computeVertexNormals();
  };
  return { top, side, shape };
}

const keys = [
  // p, position, look, fov
  [0, [3.4, 5.9, 13.4], [0.25, 1.55, 0], 32],
  [0.13, [0.6, 9.2, 10.8], [0.25, 0.85, 0.1], 33],
  [0.225, [-0.9, 8.4, 10.9], [0.3, 0.95, 0.1], 33],
  [0.29, [-1.7, 3.9, 15.6], [0, 2.62, 0], 34],
  [0.465, [1.5, 3.5, 15.2], [0, 2.62, 0], 34],
  [0.56, [0.6, 5.0, 13.6], [0.1, 2.42, 0.5], 33],
  [0.7, [-0.7, 4.8, 13.0], [0.1, 2.42, 0.5], 33],
  [0.86, [-0.6, 3.1, 15.6], [0, 2.55, 0.5], 33],
  [1, [1.0, 2.8, 13.7], [0.2, 2.4, 0.5], 33],
];

export default {
  id: 'teacher',
  side: 'right',
  mood: { bg: 0x090a1c, key: 0xf1f0ff, keyPower: 2.3, keyAt: [-5, 10, 9], rim: P.violet, rimPower: 3.2, rimAt: [7, 6, -8], fill: 0.45, fogNear: 18, fogFar: 46, bloom: 0.42, exposure: 1.0 },

  create({ calm: still }) {
    const group = new THREE.Group();
    group.add(stage(15, 0x10132b, { grid: 1.4 }));
    const motes = dust(130, [15, 7, 10]);
    group.add(motes);

    const stripes = canvasMap(128, 8, (c, w, h) => {
      const r = random(5);
      for (let i = 0; i < w; i++) { const v = 176 + r() * 58; c.fillStyle = `rgb(${v},${v + 2},${v + 14})`; c.fillRect(i, 0, 1, h); }
    });
    const edgeMat = new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.85, side: THREE.DoubleSide });
    const paper = (map, tint = 0xffffff) => new THREE.MeshStandardMaterial({ map, color: tint, roughness: 0.72, side: THREE.DoubleSide, envMapIntensity: 0.7 });

    /* ---- textbook on its stand ---- */
    const rig = new THREE.Group();
    const book = new THREE.Group();
    book.position.set(0, 0.98, 0);
    book.rotation.x = 0.36;
    rig.add(book);
    group.add(rig);
    const slab = box(6.9, 0.14, 3.95, gloss(0x1b1f40, 0.3), { at: [0, -0.16, 0], r: 0.06 });
    const lip = box(6.9, 0.2, 0.12, metal(0x5a628f, 0.3), { at: [0, -0.04, 1.96], r: 0.05 });
    book.add(slab, lip);
    rig.add(mesh(new THREE.CylinderGeometry(1.0, 1.7, 0.95, 48), clay(0x181c3a, 0.5), { at: [0, 0.3, -0.35] }));

    const skin = clay(0x4a3bd0, 0.6);
    const coverGeo = roundedBox(W + 0.14, COVER, D + 0.24, 0.04);
    const coverR = mesh(coverGeo, skin);
    const coverL = mesh(coverGeo, skin);
    const spine = mesh(roundedBox(G * 2 + COVER, COVER, D + 0.24, 0.04), skin);
    coverR.position.set(G + (W + 0.14) / 2, -COVER / 2, 0);
    const hingeL = new THREE.Group();
    coverL.position.set((W + 0.14) / 2, COVER / 2, 0);
    hingeL.add(coverL);
    book.add(coverR, spine, hingeL);
    // Front board artwork faces out, away from the pages.
    const board = mesh(new THREE.PlaneGeometry(W - 0.1, D), new THREE.MeshStandardMaterial({ roughness: 0.9, map: canvasMap(592, 768, (c, w, h) => {
      c.fillStyle = '#4a3bd0'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#8b7cff'; c.lineWidth = 6; c.beginPath(); c.roundRect(34, 34, w - 68, h - 68, 24); c.stroke();
      leaf(c, w * 0.4, h * 0.86, h * 0.5, w * 0.24, 0.35, { a: '#8ff0ff', b: '#3ec6e0', vein: '#3427a8' });
      c.fillStyle = '#f3f2ff'; c.font = `750 ${w * 0.2}px "Mona Sans", "Segoe UI", sans-serif`; c.fillText('Science', w * 0.13, h * 0.21);
    }) }), { shadow: false });
    board.receiveShadow = true;
    board.rotation.set(-PI / 2, 0, 0);
    board.position.set((W + 0.14) / 2, COVER + 0.004, 0);
    hingeL.add(board);

    const leftMap = canvasMap(790, 1024, drawLeft), rightMap = canvasMap(790, 1024, drawRight), textMap = canvasMap(512, 664, drawText);
    const R = blockGeometry(false), L = blockGeometry(true);
    book.add(...[mesh(R.side, edgeMat), mesh(R.top, paper(rightMap))].map((m) => { m.position.x = G; m.frustumCulled = false; return m; }));
    const inner = new THREE.Group();
    inner.scale.y = -1;
    inner.add(mesh(L.side, edgeMat), mesh(L.top, paper(leftMap)));
    inner.children.forEach((m) => { m.frustumCulled = false; });
    hingeL.add(inner);

    /* the pages that turn */
    const turnMat = paper(textMap);
    turnMat.onBeforeCompile = (s) => {
      s.uniforms.back = { value: leftMap };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float extra; varying float vArt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvArt=extra;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D back; varying float vArt;')
        .replace('#include <map_fragment>', `vec2 q=vMapUv; if(!gl_FrontFacing) q.x=1.-q.x;
          diffuseColor*= (!gl_FrontFacing && vArt>.5) ? texture2D(back,q) : texture2D(map,q);`);
    };
    const TURN = 8;
    const turning = sheets(TURN, 18, 5, turnMat);
    book.add(turning.m);

    /* source lines on the left page that light up during the check */
    const bandN = 14;
    const band = new THREE.PlaneGeometry(1, 1, bandN, SOURCE.length * 2 - 1);
    {
      const idx = [];
      const q = band.attributes.position;
      SOURCE.forEach(([y, w], k) => {
        for (let r = 0; r < 2; r++) for (let i = 0; i <= bandN; i++) {
          const u = 0.095 + (i / bandN) * (w + 0.03), x = (1 - u) * W;
          q.setXYZ((k * 2 + r) * (bandN + 1) + i, -x, rise(x, 1) + 0.045, (y - 0.5 + (r ? 0.026 : -0.026)) * D);
        }
        for (let i = 0; i < bandN; i++) { const a = k * 2 * (bandN + 1) + i, b = a + bandN + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
      });
      band.setIndex(idx);
      band.setAttribute('color', new THREE.BufferAttribute(new Float32Array(q.count * 4), 4));
    }
    const bands = new THREE.Mesh(band, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    bands.frustumCulled = false;
    book.add(bands);

    /* the leaf that lifts out of the picture */
    const leafGeo = new THREE.PlaneGeometry(1, 1, 12, 22);
    {
      const q = leafGeo.attributes.position;
      for (let i = 0; i < q.count; i++) {
        const v = q.getY(i) + 0.5, u = q.getX(i) * 2, wide = 0.56 * Math.sin(PI * Math.pow(v, 0.72)) ** 0.85 + 0.012;
        const vein = Math.abs(Math.sin((v * 7 - Math.abs(u) * 1.1) * PI)) * 0.018;
        q.setXYZ(i, u * wide, v * 2.1, Math.abs(u) ** 1.6 * 0.24 * wide + Math.sin(v * 2.6) * 0.3 - v * v * 0.34 + vein);
      }
      leafGeo.computeVertexNormals();
    }
    const leafMat = new THREE.MeshPhysicalMaterial({ roughness: 0.55, clearcoat: 0.15, envMapIntensity: 0.6, side: THREE.DoubleSide, map: canvasMap(256, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, h, 0, 0); g.addColorStop(0, '#5546ff'); g.addColorStop(0.55, '#2aa7c8'); g.addColorStop(1, '#6fe4f5');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(225,250,255,.85)'; c.lineWidth = 5;
      for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { c.beginPath(); c.moveTo(w / 2, h * (0.95 - i * 0.13)); c.lineTo(w / 2 + s * w * 0.5, h * (0.95 - i * 0.13) - h * 0.15); c.stroke(); }
      c.lineWidth = 12; c.beginPath(); c.moveTo(w / 2, h); c.lineTo(w / 2, 0); c.stroke();
    }) });
    const sprout = mesh(leafGeo, leafMat);
    book.add(sprout);

    /* ---- ten rings on an arch ---- */
    const arch = [];
    for (let i = 0; i <= 14; i++) { const a = PI * (1.02 - (i / 14) * 1.04); arch.push(V(Math.cos(a) * 3.62, 1.2 + Math.sin(a) * 3.2, 0)); }
    const HERO = V(1.7, 3.2, 0.7), PILE = V(3.5, 0.78, 1.25);
    const curve = new THREE.CatmullRomCurve3([V(-1.55, 1.2, 0.1), V(-2.15, 1.55, 1.0), V(-3.0, 1.0, 1.0), ...arch, PILE], false, 'centripetal');
    curve.arcLengthDivisions = 600;
    const LEN = curve.getLength(), STEPS = 300;
    const track = Array.from({ length: STEPS + 1 }, (_, i) => ({ at: curve.getPointAt(i / STEPS), dir: curve.getTangentAt(i / STEPS) }));
    const nearest = (v) => track.reduce((b, s, i) => (s.at.distanceToSquared(v) < track[b].at.distanceToSquared(v) ? i : b), 0) / STEPS * LEN;
    const first = nearest(arch[0]) + 0.42, last = nearest(arch[14]) - 0.42;
    const GAP = (last - first) / 9;
    const RR = 0.76;
    const ringShell = many(new THREE.TorusGeometry(RR + 0.035, 0.05, 10, 56), metal(0x7f88c0, 0.25), 10);
    const ringLight = many(new THREE.TorusGeometry(RR - 0.02, 0.034, 8, 56), new THREE.MeshBasicMaterial({ toneMapped: false }), 10, { shadow: false, colors: true });
    const ringHit = many(new THREE.CircleGeometry(RR, 20), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 10, { shadow: false });
    ringHit.visible = false;
    ringHit.boundingSphere = new THREE.Sphere(V(0, 2.5, 0), 6);
    const O = new THREE.Object3D(), M = new THREE.Matrix4(), X = V(0, 0, 0), Y = V(0, 0, 0), Z = V(0, 0, 0), A = V(0, 0, 0), B = V(0, 0, 0);
    const tint = new THREE.Color(), violet = new THREE.Color(P.violet), cyan = new THREE.Color(P.cyan), green = new THREE.Color(P.green), coral = new THREE.Color(P.coral), white = new THREE.Color(0xe6e9f8), pass = new THREE.Color(0x35c983), reject = new THREE.Color(0xff6c42);
    const rings = Array.from({ length: 10 }, (_, k) => {
      const arc = first + k * GAP, s = track[Math.round((arc / LEN) * STEPS)];
      const n = V(-s.dir.y, s.dir.x, 0).normalize();
      if (n.dot(V(s.at.x, s.at.y - 1.2, 0)) < 0) n.negate();
      const z = s.dir.clone().multiplyScalar(0.88).add(V(0, 0, 0.47)).normalize();
      const y = new THREE.Vector3().crossVectors(z, n).normalize();
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(n, y, z));
      return { arc, at: s.at.clone(), n, q, color: violet.clone().lerp(cyan, k / 9), power: 0 };
    });
    const halo = new THREE.Group();
    group.add(halo);
    halo.add(ringShell, ringLight, ringHit);
    /* numerals outside the arch: one mesh, one picture */
    const nums = new THREE.BufferGeometry();
    {
      const q = [], u = [], idx = [];
      rings.forEach((r, k) => {
        const c = r.at.clone().addScaledVector(r.n, RR + 0.3), h = 0.21;
        q.push(c.x - h, c.y - h, 0, c.x + h, c.y - h, 0, c.x + h, c.y + h, 0, c.x - h, c.y + h, 0);
        u.push(k / 10, 0, (k + 1) / 10, 0, (k + 1) / 10, 1, k / 10, 1);
        idx.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3);
      });
      nums.setAttribute('position', new THREE.Float32BufferAttribute(q, 3));
      nums.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
      nums.setIndex(idx);
    }
    const numerals = new THREE.Mesh(nums, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, map: canvasMap(1000, 100, (c) => {
      c.fillStyle = '#dfe3ff'; c.font = '700 74px "Mona Sans", "Segoe UI", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      for (let k = 0; k < 10; k++) c.fillText(String(k + 1), k * 100 + 50, 54);
    }) }));
    halo.add(numerals);

    /* ---- pages in flight ---- */
    const states = canvasMap(1024, 1024, drawStates);
    states.wrapS = states.wrapT = THREE.ClampToEdgeWrapping;
    const flyMat = paper(states);
    flyMat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float extra; varying float vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=extra;');
      // The part of a sheet that is already through ring n shows look n, so each ring visibly rewrites the page as it passes.
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vS;')
        .replace('#include <map_fragment>', `float look=clamp(floor(vS),0.,10.); vec2 cell=vec2(mod(look,4.),floor(look/4.)); vec2 size=vec2(${CW}.,${CH}.)/1024.;
          vec2 q=clamp(vec2(vMapUv.x,1.-vMapUv.y),.006,.994); vec2 at=(cell+q)*size; at.y=1.-at.y;
          diffuseColor*=textureGrad(map,at,dFdx(vMapUv)*size,dFdy(vMapUv)*size);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float past=vS-floor(vS+.02); if(vS>.98 && vS<10.6) totalEmissiveRadiance+=mix(vec3(.55,.48,1.),vec3(.25,.8,.95),vS/10.)*(exp(-past*past*1600.)*1.0+exp(-past*8.)*.22);`);
    };
    const N = 9, PW = 0.94, PH = PW * D / W;
    const flying = sheets(N, 10, 6, flyMat);
    group.add(flying.m);

    /* ---- the page under test and its sentences ---- */
    const hero = new THREE.Group();
    const HW = 2.1, HH = HW * D / W;
    hero.add(box(HW, HH, 0.07, clay(0xd9ddf0, 0.7), { r: 0.03 }));
    const face = mesh(new THREE.PlaneGeometry(HW - 0.03, HH - 0.03), paper(canvasMap(512, 664, drawHero)));
    face.castShadow = false;
    face.position.z = 0.037;
    hero.add(face);
    group.add(hero);

    const S = 6, BAD = 3, SW = HW * 0.86, SH = 0.235;
    const strip = many(roundedBox(SW, SH, 0.06, 0.028), new THREE.MeshStandardMaterial({ roughness: 0.45 }), S, { colors: true });
    const words = many(roundedBox(1, 0.062, 0.012, 0.006, 2), clay(0x23274a, 0.6), S * 2, { shadow: false });
    const tickShape = new THREE.Shape([[-0.085, 0.005], [-0.05, 0.04], [-0.02, 0.008], [0.06, 0.09], [0.093, 0.056], [-0.02, -0.06]].map((v) => new THREE.Vector2(...v)));
    const ticks = many(new THREE.ExtrudeGeometry(tickShape, { depth: 0.02, bevelEnabled: false }), clay(0x0c3d29, 0.5), S, { shadow: false });
    const cross = many(roundedBox(0.19, 0.045, 0.02, 0.01, 2), clay(0x4d1a0c, 0.5), 2, { shadow: false });
    group.add(strip, words, ticks, cross);
    const sentences = Array.from({ length: S }, (_, k) => ({
      slot: V(0, HH * (0.5 - 0.225 - 0.048 - k * 0.128), 0.07),
      up: V(-1.25 + (k % 2) * 0.1, 4.85 - k * 0.42, 1.0),
      at: V(0, 0, 0), q: new THREE.Quaternion(),
      w: [0.86, 1.02, 0.74, 0.95, 0.82, 0.98][k],
    }));

    /* threads from each sentence back to its line in the chapter */
    book.updateMatrixWorld(true);
    const onPage = (k) => { const [y] = SOURCE[k], x = W * 0.9; return V(-x, rise(x, 1) + 0.03, (y - 0.5) * D).applyMatrix4(book.matrix); };
    const threads = sentences.map((s, k) => {
      const from = s.up.clone().add(V(-SW * 0.6, 0, 0));
      const source = k > BAD ? k - 1 : k;
      let to = onPage(source);
      const out = -2.85 - (S - k) * 0.1;
      let pts = [from, V(from.x - 0.28, from.y - 0.03, 1.1), V(out, lerp(from.y, to.y, 0.4), 1.2), V(out + 0.08, to.y + 0.5, lerp(1.2, to.z, 0.7)), to];
      if (k === BAD) pts = [from, V(from.x - 0.3, from.y - 0.02, 1.35), V(from.x - 0.75, from.y - 0.3, 1.7), V(from.x - 0.5, from.y - 0.72, 2.0), V(from.x - 0.85, from.y - 0.95, 2.1)];
      const w = wire(pts, { radius: 0.022, color: P.cyan, color2: P.violet, power: 1.5, dashes: 3, segments: 60 });
      w.castShadow = false;
      w.frustumCulled = false;
      group.add(w);
      return w;
    });
    const verdict = label('No source found', { h: 0.4, color: '#ff8a66', weight: 700, px: 220 });
    verdict.position.copy(sentences[BAD].up).add(V(0.05, 0, 0));
    group.add(verdict);

    /* ---- three booklets ---- */
    const BW = 2.0, BH = 2.72, BT = 0.32, BC = 0.05;
    const blockGeo = new THREE.BoxGeometry(BW - 0.09, BH - 0.12, BT);
    { // Turn the stripes on the top and bottom so sheets run the right way.
      const u = blockGeo.attributes.uv;
      for (let i = 8; i < 16; i++) { const x = u.getX(i); u.setXY(i, u.getY(i), x); }
    }
    const sheetGeo = new THREE.PlaneGeometry(BW - 0.11, BH - 0.14), sheetMat = paper(textMap);
    const booklets = BOOKLETS.map((b, k) => {
      const g = new THREE.Group();
      const mat = clay(b.edge, 0.6);
      const board2 = roundedBox(BW, BH, BC, 0.022);
      const back = mesh(board2, mat, { at: [0, 0, -BT / 2 - BC / 2] });
      const block = mesh(blockGeo, edgeMat, { at: [-0.015, 0, 0] });
      const sp = mesh(roundedBox(BC, BH, BT + BC * 2, 0.022), mat, { at: [-BW / 2 + BC / 2, 0, 0] });
      const hinge = new THREE.Group();
      hinge.position.set(-BW / 2, 0, BT / 2);
      const front = mesh(board2, mat, { at: [BW / 2, 0, BC / 2] });
      const art = mesh(new THREE.PlaneGeometry(BW - 0.04, BH - 0.04), new THREE.MeshPhysicalMaterial({ roughness: 0.6, clearcoat: 0.22, clearcoatRoughness: 0.5, envMapIntensity: 0.6, map: canvasMap(660, 900, drawCover(k)) }), { at: [BW / 2, 0, BC + 0.003] });
      art.castShadow = false;
      // A little of the print shows by itself so the titles stay crisp in the dark.
      art.material.emissive.set(0xffffff);
      art.material.emissiveMap = art.material.map;
      art.material.emissiveIntensity = 0.26;
      art.userData.k = k;
      hinge.add(front, art);
      const sheet = mesh(sheetGeo, sheetMat, { at: [0, 0, BT / 2 + 0.003] });
      sheet.castShadow = false;
      g.add(back, block, sheet, sp, hinge);
      group.add(g);
      return { g, hinge, art, b, home: V(b.at[0], BH / 2 + 0.02, b.at[1]), now: V(0, 0, 0), k };
    });

    let drift = 0;
    const Q = new THREE.Quaternion(), QB = new THREE.Quaternion().setFromEuler(new THREE.Euler(-PI / 2 + 0.36, 0, 0)), QT = new THREE.Quaternion(), E = new THREE.Euler();
    const dirs = new Float32Array(TURN);

    function poseBook(p, t, amb) {
      const o = inOut(seg(p, 0.012, 0.105));
      const dS = lerp(PI / 2, PI, o), dC = lerp(0, PI, o);
      const hx = G + Math.cos(dS) * G * 2, hy = Math.sin(dS) * G * 2;
      hingeL.position.set(hx, hy, 0);
      hingeL.rotation.z = dC;
      spine.position.set((G + hx) / 2 + Math.sin(dS) * -COVER / 2, hy / 2 + Math.cos(dS) * COVER / 2, 0);
      spine.rotation.z = dS;
      R.shape(o); L.shape(o);
      // Slide so the closed book sits centred on its stand.
      const slide = lerp(-(G + W / 2), 0, o);
      coverR.position.x = G + (W + 0.14) / 2 + slide;
      spine.position.x += slide;
      hingeL.position.x += slide;
      for (const m of book.children) if (m.geometry === R.side || m.geometry === R.top) m.position.x = G + slide;

      const g0 = rise(0, o);
      const bx = (G - G * o + hx + Math.cos(dC) * -G * o + Math.sin(dC) * g0) / 2 + slide;
      const by = (g0 + hy + Math.sin(dC) * -G * o - Math.cos(dC) * g0) / 2;
      for (let k = 0; k < TURN; k++) {
        // The last page (k = 0) carries the chapter's first page on its back and is the one that settles.
        const j = TURN - 1 - k;
        let turn = seg(p, 0.032 + j * 0.0085, 0.1 + j * 0.0085);
        if (turn >= 1) turn = 1 - (k === 0 ? amb * 0.03 * (0.5 + 0.5 * Math.sin(t * 1.1)) * (1 - seg(p, 0.23, 0.27)) : 0);
        for (let r = 0; r <= turning.ny; r++) {
          const z = (0.5 - r / turning.ny) * D;
          let x = bx, y = by + 0.004;
          const ds = W / turning.nx;
          for (let i = 0; i <= turning.nx; i++) {
            const sN = i / turning.nx;
            const e = smooth(clamp(turn * 1.62 - 0.62 * (sN * 0.8 + (r / turning.ny) * 0.2)));
            const s1 = Math.atan(slope(sN * W, o));
            const lift = 0.006 + 0.0026 * lerp(k, TURN - k, e);
            const fly = Math.sin(e * PI) * Math.sin(sN * 5 - t * 5 * amb + k) * 0.09;
            const phi = lerp(s1, dC - s1, e) + fly;
            turning.set(k, i, r, x, y + lift, z, k === 0 ? 1 : 0);
            x += Math.cos(phi) * ds;
            y += Math.sin(phi) * ds;
          }
        }
      }
      turning.done();

      const grow = outBack(seg(p, 0.152, 0.19), 1.2) * (1 - smooth(seg(p, 0.228, 0.262)));
      sprout.visible = grow > 0.01;
      if (sprout.visible) {
        sprout.position.set(0.85, lerp(0.3, 1.0, clamp(grow)), 0.62);
        sprout.rotation.set(lerp(-PI / 2 + 0.1, -0.78 + amb * Math.sin(t * 0.9) * 0.04, clamp(grow)), amb * Math.sin(t * 0.7) * 0.12, -0.42 + amb * Math.sin(t * 0.8) * 0.03);
        sprout.scale.setScalar(Math.max(0.01, grow));
      }
    }

    function poseStream(p, t, amb, dt) {
      drift = (drift + dt * 0.032 * amb) % 1;
      const front = smooth(seg(p, 0.252, 0.4)) * LEN, tail = smooth(seg(p, 0.465, 0.515)) * LEN;
      const split = seg(p, 0.784, 0.88);
      const show = p > 0.25 && (p < 0.52 || (split > 0 && p < 0.905));
      flying.m.visible = show;
      for (const r of rings) r.hit = 0;
      if (show) for (let k = 0; k < N; k++) {
        let size = 1, s0 = 99, wave = 1;
        if (split > 0) {
          const b = booklets[k % 3], f = seg(split, 0.02 + Math.floor(k / 3) * 0.13, 0.55 + Math.floor(k / 3) * 0.17);
          const e = inOut(f);
          A.lerpVectors(HERO, b.now, e);
          A.y += Math.sin(e * PI) * (0.9 + (k % 3 === 1 ? 0.5 : 0));
          A.x += Math.sin(e * PI) * (k % 3 - 1) * 0.7;
          A.z += Math.sin(e * PI) * (0.9 + Math.floor(k / 3) * 0.25);
          const near = e * (BT / 2 + 0.03 + Math.floor(k / 3) * 0.012);
          A.x += Math.sin(b.b.yaw) * near; A.z += Math.cos(b.b.yaw) * near;
          X.set(1, 0, 0);
          Q.setFromEuler(E.set(Math.sin(e * PI) * -0.5, lerp(0, b.b.yaw, e) + Math.sin(e * PI) * (k % 3 - 1) * 0.6, Math.sin(e * PI) * (1 - k % 3) * 0.35));
          size = lerp(1.7, 1.9, e) * smooth(seg(f, 0, 0.12));
          s0 = 99; wave = Math.sin(e * PI);
        } else {
          const u = ((k / N + drift) % 1) ** 0.82;
          const arc = lerp(tail, front, u);
          const i = clamp((arc / LEN) * STEPS, 0, STEPS - 0.001), i0 = Math.floor(i);
          A.lerpVectors(track[i0].at, track[i0 + 1].at, i - i0);
          X.lerpVectors(track[i0].dir, track[i0 + 1].dir, i - i0).normalize();
          const leave = smooth(seg(arc, 0, 2.4));
          const land = smooth(seg(arc, LEN - 1.7, LEN));
          const lean = clamp(Math.atan2(X.y, X.x), -1.7, 1.7) * 0.42 * (1 - land);
          QT.setFromEuler(E.set(-0.08, amb * Math.sin(t * 0.9 + k * 2) * 0.08, lean));
          Q.slerpQuaternions(QB, QT, leave);
          size = lerp(1.9, 1, smooth(seg(arc, 0, 1.6))) * smooth(seg(arc, 0.02, 0.35)) * (1 - 0.35 * land);
          if (arc > LEN - 0.03) size = 0;
          s0 = (arc - first) / GAP + 1;
          for (const r of rings) r.hit = Math.max(r.hit, Math.exp(-(((arc - r.arc) / 0.42) ** 2)));
          wave = leave * (1 - land);
        }
        for (let j = 0; j <= flying.ny; j++) for (let i = 0; i <= flying.nx; i++) {
          const x = (i / flying.nx - 0.5) * PW * size, y = (j / flying.ny - 0.5) * PH * size;
          const curl = (Math.sin(x * 2.6 + k * 1.7 + t * 2.2 * amb) * 0.075 + x * x * 0.2 + y * x * 0.1) * wave;
          B.set(x, y, curl).applyQuaternion(Q);
          const s = s0 > 90 ? 10.9 : s0 + (B.x * X.x + B.y * X.y) / GAP;
          flying.set(k, i, j, A.x + B.x, A.y + B.y, A.z + B.z, s);
        }
      }
      if (show) flying.done();

      /* rings */
      const quiet = smooth(seg(p, 0.49, 0.54)), home = smooth(seg(p, 0.84, 0.9));
      // During the check the arch steps back and dims so the sentences own the frame.
      halo.position.set(0, -0.35 * quiet, quiet * -3.4 + home * 2.2);
      halo.scale.setScalar(1 + (quiet - home) * 0.14);
      rings.forEach((r, k) => {
        const born = outBack(seg(p, 0.232 + k * 0.003, 0.268 + k * 0.003), 1.6);
        const lit = smooth(seg(front, r.arc - 0.35, r.arc + 0.35));
        const idle = amb * Math.sin(t * 1.6 - k * 0.55) * 0.12;
        let power = 0.12 + lit * (1.35 + idle) + r.hit * 0.8;
        power = lerp(power, 0.28 + idle * 0.4, quiet);
        power = lerp(power, 1.5 + idle, home);
        O.position.copy(r.at);
        O.position.y -= (1 - clamp(born)) * 1.2;
        O.quaternion.copy(r.q);
        O.scale.setScalar(Math.max(0.0001, born * (1 + r.hit * 0.05 * (1 - quiet))));
        O.updateMatrix();
        ringShell.setMatrixAt(k, O.matrix); ringLight.setMatrixAt(k, O.matrix); ringHit.setMatrixAt(k, O.matrix);
        ringLight.setColorAt(k, tint.copy(r.color).multiplyScalar(power));
      });
      ringShell.done(); ringLight.done(); ringHit.done();
      ringShell.visible = ringLight.visible = numerals.visible = p > 0.232;
      numerals.material.opacity = smooth(seg(p, 0.27, 0.295)) * (1 - quiet);
    }

    function poseCheck(p, t, amb) {
      const land = smooth(seg(p, 0.375, 0.4));
      const rise2 = inOut(seg(p, 0.475, 0.522));
      const gone = smooth(seg(p, 0.775, 0.81));
      hero.visible = land > 0.01 && gone < 0.99;
      A.lerpVectors(PILE, HERO, rise2);
      A.y += Math.sin(rise2 * PI) * 0.5 + amb * Math.sin(t * 1.1) * 0.035;
      hero.position.copy(A);
      hero.rotation.set(-0.06, lerp(-0.22, -0.2, rise2) + Math.sin(rise2 * PI) * 0.9 + amb * Math.sin(t * 0.6) * 0.03, 0);
      hero.scale.setScalar(Math.max(0.001, lerp(0.3, 1, rise2) * land * (1 - gone)));
      hero.updateMatrix();

      const col = band.attributes.color;
      const back = (k) => inOut(seg(p, 0.7 + k * 0.004, 0.73 + k * 0.004));
      for (let k = 0; k < S; k++) {
        const s = sentences[k], bad = k === BAD;
        const lift = outBack(seg(p, 0.512 + k * 0.004, 0.545 + k * 0.004), 0.9) * (bad ? 1 : 1 - back(k));
        const link = inOut(seg(p, 0.54 + k * 0.005, 0.578 + k * 0.005));
        const ok = bad ? 0 : outExpo(seg(p, 0.584 + k * 0.004, 0.61 + k * 0.004));
        const no = bad ? smooth(seg(p, 0.592, 0.604)) : 0;
        const fall = bad ? seg(p, 0.616, 0.655) : 0;
        A.copy(s.slot).applyMatrix4(hero.matrix);
        s.at.lerpVectors(A, s.up, lift);
        s.at.z += Math.sin(clamp(lift) * PI) * 0.35;
        const seat = pulse(ok, 0.05, 0.35, 0.35, 1);
        s.at.z += seat * 0.14;
        s.at.y += amb * Math.sin(t * 1.2 + k) * 0.018 * clamp(lift);
        QT.setFromEuler(E.set(-0.05, 0.05, 0));
        s.q.copy(hero.quaternion).slerp(QT, clamp(lift));
        let size = lerp(hero.scale.x, 1.2, clamp(lift));
        if (bad) {
          // Shiver, tip, then gravity.
          const shiver = pulse(p, 0.592, 0.6, 0.61, 0.62) * Math.sin(p * 2600) * 0.03;
          s.at.x += shiver;
          s.at.y = lerp(s.at.y, 0.1, fall * fall);
          s.at.x -= fall * 0.55;
          s.at.z += fall * 1.75;
          Q.setFromEuler(E.set(-PI / 2 * smooth(seg(fall, 0.25, 1)) , 0, -0.16 * Math.min(1, fall * 3) - 0.1 * fall));
          s.q.copy(QT).slerp(Q, clamp(fall * 1.4));
          size *= 1 - smooth(seg(p, 0.735, 0.765));
        }
        tint.copy(white).lerp(pass, ok).lerp(reject, no);
        strip.setColorAt(k, tint);
        M.compose(s.at, s.q, B.setScalar(Math.max(0.0001, size)));
        strip.setMatrixAt(k, M);
        // words, tick or cross ride on the strip
        const w1 = s.w, w2 = 1.32 - s.w;
        const bit = (im, i, x, y, z, sx, sy, rz) => {
          O.position.set(x, y, z); O.rotation.set(0, 0, rz); O.scale.set(Math.max(sx, 1e-4), Math.max(sy, 1e-4), 1); O.updateMatrix();
          im.setMatrixAt(i, O.matrix.premultiply(M));
        };
        bit(words, k * 2, -SW / 2 + 0.36 + w1 / 2, 0, 0.034, w1, 1, 0);
        bit(words, k * 2 + 1, -SW / 2 + 0.44 + w1 + w2 / 2, 0, 0.034, Math.max(0.05, w2 - 0.12), 1, 0);
        const pop = bad ? 0 : outBack(seg(p, 0.588 + k * 0.004, 0.608 + k * 0.004), 2.4);
        bit(ticks, k, -SW / 2 + 0.19, -0.01, 0.032, pop, pop, 0);
        if (bad) for (const d of [0, 1]) bit(cross, d, -SW / 2 + 0.19, 0, 0.036, no, no, d ? PI / 4 : -PI / 4);

        const th = threads[k];
        const drop = bad ? smooth(seg(p, 0.6, 0.618)) : smooth(seg(p, 0.69, 0.703));
        th.flow = link * (1 - (bad ? drop : 0));
        th.alpha = 1 - drop;
        th.visible = link > 0.001 && drop < 0.99;
        th.shift = -t * 0.35 * amb;
        const uni = th.material.uniforms;
        uni.a.value.copy(cyan).lerp(bad ? coral : green, bad ? no : ok);
        uni.b.value.copy(violet).lerp(bad ? coral : green, bad ? no : ok);
        uni.power.value = 1.5 - 0.4 * ok;
        if (!bad) {
          const n = k > BAD ? k - 1 : k;
          const on = smooth(seg(link, 0.85, 1)) * (1 - smooth(seg(p, 0.735, 0.765)));
          tint.copy(cyan).lerp(green, ok);
          for (let i = 0; i < (bandN + 1) * 2; i++) col.setXYZW(n * (bandN + 1) * 2 + i, tint.r, tint.g, tint.b, on * 0.8);
        }
      }
      col.needsUpdate = true;
      bands.visible = p > 0.5 && p < 0.78;
      strip.visible = words.visible = p > 0.375 && p < 0.81;
      ticks.visible = p > 0.58 && p < 0.81;
      cross.visible = p > 0.58 && p < 0.77;
      strip.done(); words.done(); ticks.done(); cross.done();
      verdict.material.opacity = smooth(seg(p, 0.632, 0.65)) * (1 - smooth(seg(p, 0.7, 0.72)));
      verdict.visible = verdict.material.opacity > 0.01;
    }

    function poseBooklets(p, t, amb) {
      rig.position.z = -1.5 * inOut(seg(p, 0.76, 0.84));
      for (const b of booklets) {
        const s = b.k === 1 ? 0 : b.k === 0 ? 0.008 : 0.016;
        const come = inOut(seg(p, 0.762 + s, 0.835 + s));
        const snap = seg(p, 0.862 + s, 0.888 + s);
        const settle = pulse(p, 0.884 + s, 0.893 + s, 0.893 + s, 0.915 + s);
        b.g.visible = come > 0.002;
        if (!b.g.visible) continue;
        A.lerpVectors(HERO, b.home, come);
        A.y += Math.sin(come * PI) * 1.0 + settle * 0.12;
        A.z += Math.sin(come * PI) * 0.8;
        b.g.position.copy(A);
        b.now.copy(A);
        b.g.scale.setScalar(lerp(0.05, 1, smooth(seg(come, 0, 0.8))));
        b.g.rotation.set(Math.sin(come * PI) * -0.25, b.b.yaw + (1 - come) * (b.k - 1 || 0.6) * 2.2 + settle * 0.06 + amb * Math.sin(t * 0.5 + b.k * 1.4) * 0.025, Math.sin(come * PI) * (1 - b.k) * 0.25);
        const wide = lerp(0.25, 1.95, smooth(seg(come, 0.35, 1))) + amb * Math.sin(t * 1.6 + b.k) * 0.03;
        b.hinge.rotation.y = -wide * (1 - snap ** 2.4) - settle * 0.07;
      }
    }

    return {
      group,
      hits: [ringHit, ...booklets.map((b) => b.art)],
      describe(hit) {
        if (hit.object === ringHit) {
          if (!ringShell.visible) return null;
          const s = STAGES[hit.instanceId];
          return s ? `Stage ${hit.instanceId + 1} of 10, ${s[0].toLowerCase()}: ${s[1]}.` : null;
        }
        const b = booklets[hit.object.userData.k];
        return b?.g.visible ? `${b.b.name}: one of the three printable booklets.` : null;
      },
      update({ p, t, dt, calm }) {
        const amb = calm || still ? 0 : 1;
        motes.tick(amb ? t : 0);
        poseBook(p, t, amb);
        poseBooklets(p, t, amb);
        poseStream(p, t, amb, dt);
        poseCheck(p, t, amb);
      },
      camera(p, out, portrait) {
        let i = 0;
        while (i < keys.length - 2 && p > keys[i + 1][0]) i++;
        const a = keys[i], b = keys[i + 1], e = smooth(seg(p, a[0], b[0]));
        out.pos.set(lerp(a[1][0], b[1][0], e), lerp(a[1][1], b[1][1], e), lerp(a[1][2], b[1][2], e));
        out.look.set(lerp(a[2][0], b[2][0], e), lerp(a[2][1], b[2][1], e), lerp(a[2][2], b[2][2], e));
        out.fov = lerp(a[3], b[3], e);
        if (portrait) {
          // Tall windows: centre the subject and step back until the whole arch fits.
          out.look.x = p < 0.75 ? 0 : lerp(0, 0.2, seg(p, 0.75, 1));
          out.pos.sub(out.look).multiplyScalar(lerp(1.16, 1.32, smooth(seg(p, 0.2, 0.3)))).add(out.look);
        }
      },
    };
  },
};
