// Teacher AI Platform: a textbook opens, its pages fly through ten rings of light, every sentence is traced back, three booklets snap shut.
import { THREE, P, clamp, lerp, damp, seg, smooth, inOut, outBack, outExpo, pulse, clay, metal, many, roundedBox, mesh, box, label, wire, dust, random } from '../kit.js';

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
  m.anisotropy = 16;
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

/** Clean paper, a little darker where it dips into the gutter (at = 0 left, 1 right). */
function sheetPaint(c, W, H, at) {
  c.fillStyle = '#eceefa'; c.fillRect(0, 0, W, H);
  const g = c.createLinearGradient(at ? W : 0, 0, at ? W * 0.8 : W * 0.2, 0);
  g.addColorStop(0, 'rgba(70,74,140,.34)'); g.addColorStop(0.35, 'rgba(70,74,140,.1)'); g.addColorStop(1, 'rgba(70,74,140,0)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
}
function drawLeft(c, W, H) {
  sheetPaint(c, W, H, 1);
  c.fillStyle = '#1d2150'; c.font = `750 ${W * 0.15}px "Mona Sans", "Segoe UI", sans-serif`; c.textBaseline = 'middle';
  c.fillText('Plants', W * 0.1, H * 0.13);
  bar(c, W * 0.105, H * 0.2, W * 0.2, H * 0.014, '#6a58f5');
  SOURCE.forEach(([y, w], i) => {
    bar(c, W * 0.11, H * y - H * 0.014, W * w, H * 0.028, '#4a5186');
    bar(c, W * 0.11, H * (y + 0.044) - H * 0.009, W * (0.76 - (i % 3) * 0.13), H * 0.018, '#a3abd0');
  });
}
function drawRight(c, W, H) {
  sheetPaint(c, W, H, 0);
  c.fillStyle = '#cfd6f3'; c.beginPath(); c.roundRect(W * 0.09, H * 0.06, W * 0.82, H * 0.62, W * 0.05); c.fill();
  leaf(c, W * 0.27, H * 0.62, H * 0.5, W * 0.23, 0.42);
  c.strokeStyle = '#2b2f5c'; c.lineWidth = W * 0.008; c.setLineDash([W * 0.02, W * 0.02]);
  c.beginPath(); c.moveTo(W * 0.46, H * 0.4); c.lineTo(W * 0.63, H * 0.47); c.stroke(); c.setLineDash([]);
  c.save();
  c.beginPath(); c.arc(W * 0.71, H * 0.53, W * 0.17, 0, 7); c.fillStyle = '#bfeaf5'; c.fill(); c.clip();
  stoma(c, W * 0.67, H * 0.52, W * 0.085, 0.3); stoma(c, W * 0.8, H * 0.575, W * 0.055, -0.5); stoma(c, W * 0.76, H * 0.46, W * 0.045, 1);
  c.restore();
  c.strokeStyle = '#2b2f5c'; c.lineWidth = W * 0.014; c.beginPath(); c.arc(W * 0.71, H * 0.53, W * 0.17, 0, 7); c.stroke();
  [0.8, 0.72, 0.76, 0.5].forEach((w, i) => bar(c, W * 0.1, H * (0.745 + i * 0.055), W * w, H * 0.02, i ? '#a3abd0' : '#4a5186'));
}
function drawText(c, W, H) {
  c.fillStyle = '#e9ecf9'; c.fillRect(0, 0, W, H);
  bar(c, W * 0.1, H * 0.075, W * 0.5, H * 0.036, '#3d4478');
  for (let i = 0; i < 13; i++) if (i < 4 || i > 7) bar(c, W * 0.1, H * (0.165 + i * 0.058), W * (0.8 - ((i * 7) % 5) * 0.06), H * 0.02, '#8d96c2');
  bar(c, W * 0.1, H * 0.405, W * 0.8, H * 0.2, '#c5cdf0', W * 0.03);
  leaf(c, W * 0.26, H * 0.572, H * 0.15, W * 0.085, 0.75);
  for (let i = 0; i < 3; i++) bar(c, W * 0.52, H * (0.445 + i * 0.05), W * [0.3, 0.24, 0.28][i], H * 0.02, i ? '#8d96c2' : '#6a58f5');
}

/** Eleven looks of one page: raw, then one more finished detail after each ring. */
const CW = 256, CH = 332, DENSE = 2;
function drawStates(c) {
  c.scale(DENSE, DENSE);
  const mix = (a, b, k) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], k))).join()})`;
  for (let k = 0; k <= 10; k++) {
    const x = (k % 4) * CW, y = Math.floor(k / 4) * CH;
    c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, CW, CH); c.clip();
    const f = k / 10;
    c.fillStyle = mix([176, 182, 214], [240, 242, 252], Math.sqrt(f)); c.fillRect(0, 0, CW, CH);
    const dull = mix([98, 104, 146], [168, 176, 210], f);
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
/** 1 while the visitor scrolls, 0 at rest. Drives how finely pictures are read and how soft the rims of moving sheets are. */
let haste = 0;
/** At rest pictures are read sharper than usual, because the frames added up by the renderer smooth them again. In motion there is less to add up. */
const FINE = { value: -0.7 };
const crisp = (m, glow = 0) => {
  m.onBeforeCompile = (s) => {
    s.uniforms.fine = FINE;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float fine;').replace('#include <map_fragment>', 'diffuseColor*=texture2D(map,vMapUv,fine);')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=diffuseColor.rgb*${glow.toFixed(2)};`);
  };
  m.customProgramCacheKey = () => `crisp${glow}`;
  return m;
};
/**
 * n sheets of real paper in one mesh: a printed front, a printed back and a rim, so each has a thickness that catches light.
 * set() places the middle of the sheet, done() builds the two faces and the rim around it. The rim is marked by uv.x = 2.
 * soft is the same paper for a hair-thin fading fringe around each sheet, which keeps the outline smooth while it moves.
 */
function sheets(n, nx, ny, material, soft) {
  const row = nx + 1, grid = row * (ny + 1), loop = 2 * (nx + ny), per = 2 * grid + 2 * loop;
  const g = new THREE.BufferGeometry();
  const mid = new Float32Array(n * grid * 3), pos = new Float32Array(n * per * 3), nor = new Float32Array(n * per * 3), uv = new Float32Array(n * per * 2), extra = new Float32Array(n * per);
  const thick = new Float32Array(n).fill(0.016), idx = [];
  // The edge of the grid, walked once around, each point with its neighbour further in.
  const edge = [], inside = [];
  const walk = (i, j) => { edge.push(j * row + i); inside.push(clamp(j, 1, ny - 1) * row + clamp(i, 1, nx - 1)); };
  for (let i = 0; i < nx; i++) walk(i, 0);
  for (let j = 0; j < ny; j++) walk(nx, j);
  for (let i = nx; i > 0; i--) walk(i, ny);
  for (let j = ny; j > 0; j--) walk(0, j);
  for (let k = 0; k < n; k++) {
    const f = k * per, b = f + grid, e = b + grid;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const a = j * row + i;
      uv.set([i / nx, j / ny], (f + a) * 2);
      uv.set([1 - i / nx, j / ny], (b + a) * 2);
      if (i < nx && j < ny) idx.push(f + a, f + a + 1, f + a + row + 1, f + a, f + a + row + 1, f + a + row, b + a, b + a + row + 1, b + a + 1, b + a, b + a + row, b + a + row + 1);
    }
    for (let i = 0; i < loop; i++) {
      const q = (i + 1) % loop;
      uv.set([2, 0], (e + i) * 2); uv.set([2, 0], (e + loop + i) * 2);
      idx.push(e + i, e + loop + i, e + loop + q, e + i, e + loop + q, e + q);
    }
  }
  const attr = (name, a, size) => g.setAttribute(name, new THREE.BufferAttribute(a, size));
  attr('position', pos, 3); attr('normal', nor, 3); attr('uv', uv, 2); attr('extra', extra, 1);
  g.setIndex(idx);
  const m = mesh(g, material);
  m.frustumCulled = false;
  const each = idx.length / n;
  const f3 = () => new Float32Array(n * loop * 6), fringe = { pos: f3(), nor: f3(), uv: new Float32Array(n * loop * 4), extra: new Float32Array(n * loop * 2), fade: new Float32Array(n * loop * 2), idx: [] };
  for (let k = 0; k < n; k++) for (let i = 0; i < loop; i++) {
    const a = (k * loop + i) * 2, b = (k * loop + (i + 1) % loop) * 2;
    fringe.uv.set([2, 0, 2, 0], a * 2);
    fringe.fade[a] = 1;
    fringe.idx.push(a, a + 1, b + 1, a, b + 1, b);
  }
  const fg = new THREE.BufferGeometry();
  for (const [name, size] of [['pos', 3], ['nor', 3], ['uv', 2], ['extra', 1], ['fade', 1]]) fg.setAttribute({ pos: 'position', nor: 'normal' }[name] ?? name, new THREE.BufferAttribute(fringe[name], size));
  fg.setIndex(fringe.idx);
  const rim = new THREE.Mesh(fg, soft);
  rim.frustumCulled = false;
  rim.renderOrder = 5;
  m.add(rim);
  return {
    m, nx, ny, thick,
    /** Draw only sheets a..b. */
    only(a, b) { g.setDrawRange(a * each, Math.max(0, b - a + 1) * each); fg.setDrawRange(a * loop * 6, Math.max(0, b - a + 1) * loop * 6); },
    set(k, i, j, x, y, z, e = 0, behind = e) {
      const a = j * row + i, c = (k * grid + a) * 3;
      mid[c] = x; mid[c + 1] = y; mid[c + 2] = z;
      extra[k * per + a] = e; extra[k * per + grid + a] = behind;
    },
    done(from = 0, to = n - 1) {
      const wide = 0.016 * haste;
      rim.visible = haste > 0.05;
      for (let k = from; k <= to; k++) {
        const o = k * grid * 3, f = k * per, h = thick[k] / 2;
        for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
          const a = j * row + i, c = o + a * 3;
          const l = o + (j * row + Math.max(i - 1, 0)) * 3, q = o + (j * row + Math.min(i + 1, nx)) * 3, d = o + (Math.max(j - 1, 0) * row + i) * 3, u = o + (Math.min(j + 1, ny) * row + i) * 3;
          const ax = mid[q] - mid[l], ay = mid[q + 1] - mid[l + 1], az = mid[q + 2] - mid[l + 2], bx = mid[u] - mid[d], by = mid[u + 1] - mid[d + 1], bz = mid[u + 2] - mid[d + 2];
          let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
          const s = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
          x *= s; y *= s; z *= s;
          const p = (f + a) * 3, r = (f + grid + a) * 3;
          nor[p] = x; nor[p + 1] = y; nor[p + 2] = z; nor[r] = -x; nor[r + 1] = -y; nor[r + 2] = -z;
          pos[p] = mid[c] + x * h; pos[p + 1] = mid[c + 1] + y * h; pos[p + 2] = mid[c + 2] + z * h;
          pos[r] = mid[c] - x * h; pos[r + 1] = mid[c + 1] - y * h; pos[r + 2] = mid[c + 2] - z * h;
        }
        for (let i = 0; i < loop; i++) {
          const c = o + edge[i] * 3, q = o + inside[i] * 3;
          const x = mid[c] - mid[q], y = mid[c + 1] - mid[q + 1], z = mid[c + 2] - mid[q + 2], s = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
          for (let w = 0; w < 2; w++) {
            const t = (f + 2 * grid + w * loop + i) * 3, v = (f + w * grid + edge[i]) * 3;
            pos[t] = pos[v]; pos[t + 1] = pos[v + 1]; pos[t + 2] = pos[v + 2];
            extra[f + 2 * grid + w * loop + i] = thick[k] * 55;
            nor[t] = x * s; nor[t + 1] = y * s; nor[t + 2] = z * s;
            if (!rim.visible) continue;
            const o2 = (k * loop + i) * 2 + w, h2 = o2 * 3, up = (f + edge[i]) * 3;
            fringe.pos[h2] = mid[c] + x * s * wide * w; fringe.pos[h2 + 1] = mid[c + 1] + y * s * wide * w; fringe.pos[h2 + 2] = mid[c + 2] + z * s * wide * w;
            fringe.nor[h2] = nor[up]; fringe.nor[h2 + 1] = nor[up + 1]; fringe.nor[h2 + 2] = nor[up + 2];
            fringe.extra[o2] = thick[k] * 55;
          }
        }
      }
      if (rim.visible) fg.attributes.position.needsUpdate = fg.attributes.normal.needsUpdate = fg.attributes.extra.needsUpdate = true;
      g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.extra.needsUpdate = true;
    },
  };
}

/**
 * The shared floor look, made light: only the middle disc looks up shadows, the outer ring has none to show.
 * Lit without reflections, which nobody can see on a surface this dark and rough.
 */
function ground(radius, inner, color, grid) {
  const group = new THREE.Group();
  const add = (geometry, shadow) => {
    const m = new THREE.MeshLambertMaterial({ color, emissive: 0x141333, transparent: true });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vStage;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvStage = position.xy;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vStage;')
        .replace('#include <dithering_fragment>', `vec2 q = vStage / ${grid.toFixed(2)}; vec2 g = abs(fract(q - .5) - .5) / fwidth(q);
          gl_FragColor.rgb += vec3(.055,.066,.154) * (1. - min(min(g.x, g.y), 1.));
          gl_FragColor.a *= 1. - smoothstep(${(radius * 0.45).toFixed(2)}, ${radius.toFixed(2)}, length(vStage));`);
    };
    m.customProgramCacheKey = () => `ground${radius}|${grid}`;
    const f = new THREE.Mesh(geometry, m);
    f.rotation.x = -PI / 2;
    f.receiveShadow = shadow;
    group.add(f);
  };
  add(new THREE.CircleGeometry(inner, 64), true);
  add(new THREE.RingGeometry(inner, radius * 0.95, 64, 1), false);
  return group;
}

/* ---- the textbook ---- */
const W = 2.7, D = 3.5, TH = 0.4, G = 0.4, COVER = 0.09;
/** Height of the open page above the cover, x measured from the gutter. */
const rise = (x, o) => { const X = x / W; return TH * lerp(1, 0.2 + 0.92 * (1 - Math.exp(-X * 8)) - 0.34 * X * X, o); };
/** Steps along the width, shared by the block and the pages that turn so a landed page lies exactly on the block. */
const BN = 24;

function blockGeometry(flip) {
  const N = BN;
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
    group.add(ground(15, 6.2, 0x10132b, 1.4));
    const motes = dust(80, [17, 7, 6]);
    motes.position.z = -5;
    group.add(motes);

    const stripes = canvasMap(256, 8, (c, w, h) => {
      // About twenty gatherings of pages: lines wide enough to stay lines on screen.
      const r = random(5), n = 20;
      c.fillStyle = '#e6e8f6'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < n; i++) { const v = 128 + r() * 44; c.fillStyle = `rgb(${v},${v + 4},${v + 34})`; c.fillRect((i + 0.2 + r() * 0.3) * (w / n), 0, w / n * (0.24 + r() * 0.14), h); }
    });
    const edgeMat = crisp(new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.85, side: THREE.DoubleSide }), 0.08);
    const paper = (map, side = THREE.FrontSide) => crisp(new THREE.MeshStandardMaterial({ map, roughness: 0.72, side, envMapIntensity: 0.7 }), 0.04);

    /* ---- textbook on its stand ---- */
    const rig = new THREE.Group();
    const book = new THREE.Group();
    book.position.set(0, 0.98, 0);
    book.rotation.x = 0.36;
    rig.add(book);
    group.add(rig);
    const slab = box(6.9, 0.14, 3.95, new THREE.MeshStandardMaterial({ color: 0x1b1f40, roughness: 0.34, metalness: 0.2 }), { at: [0, -0.16, 0], r: 0.06 });
    const lip = box(6.9, 0.2, 0.12, metal(0x5a628f, 0.3), { at: [0, -0.04, 1.96], r: 0.05 });
    book.add(slab, lip);
    // Mostly hidden by the pages, so let the pages claim the pixels first.
    slab.renderOrder = 2;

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
    coverR.renderOrder = coverL.renderOrder = 1;
    // Their shadows fall inside those of bigger neighbours.
    lip.renderOrder = spine.renderOrder = 1;
    lip.castShadow = spine.castShadow = coverR.castShadow = false;
    // Front board artwork faces out, away from the pages.
    const board = mesh(new THREE.PlaneGeometry(W - 0.1, D), crisp(new THREE.MeshStandardMaterial({ roughness: 0.9, map: canvasMap(1184, 1536, (c, w, h) => {
      c.fillStyle = '#4a3bd0'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#8b7cff'; c.lineWidth = 13; c.beginPath(); c.roundRect(68, 68, w - 136, h - 136, 48); c.stroke();
      leaf(c, w * 0.4, h * 0.86, h * 0.5, w * 0.24, 0.35, { a: '#8ff0ff', b: '#3ec6e0', vein: '#3427a8' });
      c.fillStyle = '#f3f2ff'; c.font = `750 ${w * 0.2}px "Mona Sans", "Segoe UI", sans-serif`; c.fillText('Science', w * 0.13, h * 0.21);
    }) })), { shadow: false });
    board.receiveShadow = true;
    board.rotation.set(-PI / 2, 0, 0);
    board.position.set((W + 0.14) / 2, COVER + 0.004, 0);
    hingeL.add(board);

    const leftMap = canvasMap(1580, 2048, drawLeft), rightMap = canvasMap(1580, 2048, drawRight), textMap = canvasMap(1184, 1536, drawText);
    const R = blockGeometry(false), L = blockGeometry(true);
    const rightTop = mesh(R.top, paper(rightMap, THREE.DoubleSide)), leftTop = mesh(L.top, paper(leftMap, THREE.DoubleSide));
    book.add(...[mesh(R.side, edgeMat), rightTop].map((m) => { m.position.x = G; m.frustumCulled = false; return m; }));
    const inner = new THREE.Group();
    inner.scale.y = -1;
    inner.add(mesh(L.side, edgeMat), leftTop);
    inner.children.forEach((m) => { m.frustumCulled = false; });
    leftTop.renderOrder = rightTop.renderOrder = 1;
    hingeL.add(inner);

    /* the pages that turn */
    /** One page material twice: solid, and as the fading fringe. prepare edits the shader. */
    const pair = (name, map, prepare) => [false, true].map((soft) => {
      const m = paper(map, soft ? THREE.DoubleSide : THREE.FrontSide);
      Object.assign(m, { transparent: soft, depthWrite: !soft });
      m.customProgramCacheKey = () => name + soft;
      m.onBeforeCompile = (s) => {
        s.uniforms.fine = FINE;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float extra, fade; varying float vX, vFade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvX=extra; vFade=fade;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float fine; varying float vX, vFade;');
        if (soft) s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a*=vFade;');
        prepare(s);
      };
      return m;
    });
    // extra: 0..1 how much this side does without shadows, plus 2 where the chapter's first page is printed.
    const turnMat = pair('turning', textMap, (s) => {
      s.uniforms.back = { value: leftMap };
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D back;')
        .replace('#include <map_fragment>', 'if(vMapUv.x>1.5) diffuseColor.rgb*=mix(vec3(.9),vec3(.5,.52,.72),min(vX,1.)); else diffuseColor*=vX>1.5 ? texture2D(back,vMapUv,fine) : texture2D(map,vMapUv,fine);')
        // Shadows are a frame behind, which would smear over a sheet that is swinging past; it takes them back as it lands.
        .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replaceAll('directionalLightShadow.shadowIntensity', '(directionalLightShadow.shadowIntensity*(1.-min(1.,vX-(vX>1.5 ? 2. : 0.))))'))
        // Light shines through a single sheet a little, so its shaded side stays readable.
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*(vMapUv.x>1.5 ? .15 : .07);');
    });
    const TURN = 8;
    const turning = sheets(TURN, BN, 5, ...turnMat);
    book.add(turning.m);

    /* source lines on the left page that light up during the check */
    const bandN = 20;
    const band = new THREE.PlaneGeometry(1, 1, bandN, SOURCE.length * 2 - 1);
    {
      const idx = [];
      const q = band.attributes.position;
      SOURCE.forEach(([y, w], k) => {
        for (let r = 0; r < 2; r++) for (let i = 0; i <= bandN; i++) {
          const u = 0.095 + (i / bandN) * (w + 0.03), x = (1 - u) * W;
          q.setXYZ((k * 2 + r) * (bandN + 1) + i, -x, rise(x, 1) + 0.012, (y - 0.5 + (r ? 0.027 : -0.027)) * D);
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
    const leafMat = new THREE.MeshStandardMaterial({ roughness: 0.5, envMapIntensity: 0.6, side: THREE.DoubleSide, map: canvasMap(512, 1024, (c, w, h) => {
      const g = c.createLinearGradient(0, h, 0, 0); g.addColorStop(0, '#5546ff'); g.addColorStop(0.55, '#2aa7c8'); g.addColorStop(1, '#6fe4f5');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(225,250,255,.85)'; c.lineWidth = 9;
      for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { c.beginPath(); c.moveTo(w / 2, h * (0.95 - i * 0.13)); c.lineTo(w / 2 + s * w * 0.5, h * (0.95 - i * 0.13) - h * 0.15); c.stroke(); }
      c.lineWidth = 22; c.beginPath(); c.moveTo(w / 2, h); c.lineTo(w / 2, 0); c.stroke();
    }) });
    const sprout = mesh(leafGeo, leafMat);
    book.add(sprout);

    /* ---- ten rings on an arch ---- */
    const arch = [];
    for (let i = 0; i <= 14; i++) { const a = PI * (1.02 - (i / 14) * 1.04); arch.push(V(Math.cos(a) * 3.62, 1.2 + Math.sin(a) * 3.2, 0)); }
    const HERO = V(1.7, 3.2, 0.7), PILE = V(3.5, 0.78, 1.25);
    const curve = new THREE.CatmullRomCurve3([V(-1.55, 1.42, 0.1), V(-2.15, 1.65, 1.0), V(-3.0, 1.0, 1.0), ...arch, PILE], false, 'centripetal');
    curve.arcLengthDivisions = 600;
    const LEN = curve.getLength(), STEPS = 300;
    const track = Array.from({ length: STEPS + 1 }, (_, i) => ({ at: curve.getPointAt(i / STEPS), dir: curve.getTangentAt(i / STEPS) }));
    const nearest = (v) => track.reduce((b, s, i) => (s.at.distanceToSquared(v) < track[b].at.distanceToSquared(v) ? i : b), 0) / STEPS * LEN;
    const first = nearest(arch[0]) + 0.42, last = nearest(arch[14]) - 0.42;
    const GAP = (last - first) / 9;
    const RR = 0.76;
    const shellMat = metal(0x7f88c0, 0.25).clone(), shellColor = new THREE.Color(0x7f88c0);
    const ringShell = many(new THREE.TorusGeometry(RR + 0.035, 0.05, 10, 64), shellMat, 10, { shadow: false });
    const ringLight = many(new THREE.TorusGeometry(RR - 0.02, 0.034, 8, 64), new THREE.MeshBasicMaterial({ toneMapped: false }), 10, { shadow: false, colors: true });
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
    const numerals = new THREE.Mesh(nums, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, map: canvasMap(2000, 200, (c) => {
      c.scale(2, 2);
      c.fillStyle = '#dfe3ff'; c.font = '700 74px "Mona Sans", "Segoe UI", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      for (let k = 0; k < 10; k++) c.fillText(String(k + 1), k * 100 + 50, 54);
    }) }));
    halo.add(numerals);

    /* ---- pages in flight ---- */
    const states = canvasMap(2048, 2048, drawStates);
    states.wrapS = states.wrapT = THREE.ClampToEdgeWrapping;
    // extra: how many rings this part of the sheet has passed. Past ring n it shows look n, so each ring visibly rewrites the page.
    const flyMat = pair('flying', states, (s) => {
      s.fragmentShader = s.fragmentShader
        .replace('#include <map_fragment>', `float look=clamp(floor(vX),0.,10.); vec2 cell=vec2(mod(look,4.),floor(look/4.)); vec2 size=vec2(${CW}.,${CH}.)/1024.;
          vec2 q=clamp(vec2(vMapUv.x,1.-vMapUv.y),.004,.996); vec2 at=(cell+q)*size; at.y=1.-at.y; vec2 step2=size*exp2(fine);
          if(vMapUv.x<1.5) diffuseColor*=textureGrad(map,at,dFdx(vMapUv)*step2,dFdy(vMapUv)*step2);`)
        .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=diffuseColor.rgb*(vMapUv.x>1.5 ? .3 : .1);
          float past=vX-floor(vX+.02); if(vX>.98 && vX<10.6) totalEmissiveRadiance+=mix(vec3(.55,.48,1.),vec3(.25,.8,.95),vX/10.)*exp(-past*past*3600.)*1.5;`);
    });
    const N = 9, PW = 0.94, PH = PW * D / W;
    const flying = sheets(N, 10, 6, ...flyMat);
    group.add(flying.m);

    /* ---- the page under test and its sentences ---- */
    const hero = new THREE.Group();
    const HW = 2.1, HH = HW * D / W;
    hero.add(box(HW, HH, 0.07, clay(0xd9ddf0, 0.7), { r: 0.03 }));
    const face = mesh(new THREE.PlaneGeometry(HW - 0.03, HH - 0.03), paper(canvasMap(1024, 1328, drawHero)));
    face.castShadow = false;
    face.position.z = 0.037;
    hero.add(face);
    group.add(hero);

    const S = 6, BAD = 3, SW = HW * 0.86, SH = 0.235;
    const strip = many(roundedBox(SW, SH, 0.06, 0.028), new THREE.MeshStandardMaterial({ roughness: 0.45 }), S, { shadow: false, colors: true });
    const words = many(roundedBox(1, 0.066, 0.02, 0.01, 2), clay(0x23274a, 0.6), S * 2, { shadow: false });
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
      // Solid thread with light running along it: a see-through one smears over the page.
      w.material.fragmentShader = w.material.fragmentShader.replace('.45+head*.55', '.85+head*.15');
      w.castShadow = false;
      w.frustumCulled = false;
      group.add(w);
      return w;
    });
    const verdict = label('No source found', { h: 0.42, color: '#ff8a66', weight: 750, px: 260 });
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
      const art = mesh(new THREE.PlaneGeometry(BW - 0.04, BH - 0.04), crisp(new THREE.MeshStandardMaterial({ roughness: 0.55, envMapIntensity: 0.6, map: canvasMap(1024, 1400, drawCover(k)) }), k === 2 ? 0.15 : 0.26), { at: [BW / 2, 0, BC + 0.003] });
      art.castShadow = false;
      art.userData.k = k;
      hinge.add(front, art);
      const sheet = mesh(sheetGeo, sheetMat, { at: [0, 0, BT / 2 + 0.003] });
      sheet.castShadow = false;
      block.castShadow = sp.castShadow = false;
      // Prints first, then what they cover, so covered boards cost nothing.
      front.renderOrder = back.renderOrder = sp.renderOrder = 0.6;
      block.renderOrder = 0.4;
      g.add(back, block, sheet, sp, hinge);
      group.add(g);
      return { g, hinge, art, sheet, late: [0.008, 0, 0.016][k], b, home: V(b.at[0], BH / 2 + 0.02, b.at[1]), now: V(0, 0, 0), k };
    });

    let drift = 0, before = -1;
    const Q = new THREE.Quaternion(), QB = new THREE.Quaternion().setFromEuler(new THREE.Euler(-PI / 2 + 0.36, 0, 0)), QT = new THREE.Quaternion(), E = new THREE.Euler();
    const piece = new Float32Array(BN * 2);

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
      // Where the pages are held: the inner edge of the right block and of the left one.
      const rx = G - G * o + slide, ry = g0;
      const lx = hx - Math.cos(dC) * G * o + Math.sin(dC) * g0 + slide, ly = hy - Math.sin(dC) * G * o - Math.cos(dC) * g0;
      // Page tops as short straight pieces: the same ones the block is made of.
      for (let i = 0; i < BN; i++) {
        const dx = W / BN, dy = rise((i + 1) * dx, o) - rise(i * dx, o);
        piece[i * 2] = Math.hypot(dx, dy); piece[i * 2 + 1] = Math.atan2(dy, dx);
      }
      const rest = smooth(seg(p, 0.16, 0.2));
      let lo = 0, hi = TURN - 1;
      for (let k = 0; k < TURN; k++) {
        // The last page (k = 0) carries the chapter's first page on its back and is the one that settles.
        const j = TURN - 1 - k;
        let turn = seg(p, 0.032 + j * 0.0085, 0.1 + j * 0.0085);
        // Sheets under another sheet on either side cannot be seen.
        if (turn <= 0) lo = k;
        if (turn >= 1) hi = Math.min(hi, k);
        if (turn >= 1) turn = 1 - (k === 0 ? amb * 0.03 * (0.5 + 0.5 * Math.sin(t * 0.9)) * (1 - seg(p, 0.23, 0.27)) : 0);
        const up = Math.sin(smooth(turn) * PI), root = smooth(clamp(turn * 1.62));
        turning.thick[k] = 0.002 + 0.016 * Math.min(1, up * 3);
        const front = seg(turn, 0.3, 0.6), behind = 1 - seg(turn, 0.9, 1);
        for (let r = 0; r <= turning.ny; r++) {
          const z = (0.5 - r / turning.ny) * D;
          let x = lerp(rx, lx, root), y = lerp(ry, ly, root);
          for (let i = 0; i <= BN; i++) {
            const sN = i / BN;
            const e = smooth(clamp(turn * 1.62 - 0.62 * (sN * 0.8 + (r / turning.ny) * 0.2)));
            const lift = 0.004 + 0.003 * lerp(k, (TURN - k) * (1 - rest), e);
            turning.set(k, i, r, x, y + lift, z, front, k === 0 ? behind + 2 : behind);
            if (i === BN) break;
            // A slow swell: fast flutter would never look sharp.
            const fly = Math.sin(e * PI) * Math.sin(sN * 4.2 - t * 1.1 * amb + k * 0.5) * 0.07;
            const s1 = piece[i * 2 + 1], phi = lerp(s1, dC - s1, e) + fly;
            x += Math.cos(phi) * piece[i * 2];
            y += Math.sin(phi) * piece[i * 2];
          }
        }
      }
      // Once the last page has settled it is the block's own top page.
      const landed = hi === 0 && (!amb || p >= 0.27);
      turning.m.visible = !landed;
      leftTop.material.map = landed ? leftMap : textMap;
      leftTop.visible = landed || hi === TURN - 1 && seg(p, 0.032, 0.1) < 1;
      if (!landed) { turning.only(lo, hi); turning.done(lo, hi); }
      board.visible = o < 0.7;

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
      const front = smooth(seg(p, 0.252, 0.4)) * LEN, tail = seg(p, 0.452, 0.5) ** 1.3 * LEN;
      const split = seg(p, 0.79, 0.885);
      const show = p > 0.25 && (p < 0.5 || (split > 0 && p < 0.905));
      flying.m.visible = show;
      for (const r of rings) r.hit = 0;
      if (show) for (let k = 0; k < N; k++) {
        let size = 1, s0 = 99, wave = 1;
        if (split > 0) {
          // Two sheets for each booklet, one after the other, each in its own lane.
          const b = booklets[k % 3], late = b.late + Math.floor(k / 3) * 0.022, f = k < 6 ? seg(p, 0.797 + late, 0.845 + late) : 0;
          const e = inOut(f), side = k % 3 - 1, up = Math.sin(e * PI);
          A.lerpVectors(HERO, b.now, e);
          A.x += Math.sin(e ** 0.6 * PI) * side * 1.15;
          A.y += up * (k % 3 === 1 ? 1.75 : 1.1);
          A.z += up * 0.7;
          const near = e * (BT / 2 + 0.03) + (k > 2 ? 0.05 + 0.35 * up : 0);
          A.x += Math.sin(b.b.yaw) * near; A.z += Math.cos(b.b.yaw) * near;
          X.set(1, 0, 0);
          Q.setFromEuler(E.set(up * -0.35, lerp(0, b.b.yaw, e) + up * side * 0.35, up * side * -0.22));
          size = lerp(1.1, 1.9, e * e) * smooth(seg(f, 0, 0.15));
          s0 = 99; wave = Math.sin(e * PI);
        } else {
          // Evenly spaced all the way: sheets leave the book one by one, and at the end the last ones simply run out.
          const arc = clamp(((k / N + drift) % 1) * LEN - LEN + front + tail, 0, LEN);
          const i = clamp((arc / LEN) * STEPS, 0, STEPS - 0.001), i0 = Math.floor(i);
          A.lerpVectors(track[i0].at, track[i0 + 1].at, i - i0);
          X.lerpVectors(track[i0].dir, track[i0 + 1].dir, i - i0).normalize();
          const leave = smooth(seg(arc, 0, 2.4));
          const land = smooth(seg(arc, LEN - 1.7, LEN));
          const lean = clamp(Math.atan2(X.y, X.x), -1.7, 1.7) * 0.42 * (1 - land);
          QT.setFromEuler(E.set(-0.08, amb * Math.sin(t * 0.6 + k * 2) * 0.06, lean));
          Q.slerpQuaternions(QB, QT, leave);
          size = lerp(1.6, 1, smooth(seg(arc, 0, 1.6))) * smooth(seg(arc, 0.02, 0.35)) * (1 - 0.35 * land);
          if (arc > LEN - 0.03) size = 0;
          s0 = (arc - first) / GAP + 1;
          for (const r of rings) r.hit = Math.max(r.hit, Math.exp(-(((arc - r.arc) / 0.42) ** 2)));
          wave = leave * (1 - land);
        }
        for (let j = 0; j <= flying.ny; j++) for (let i = 0; i <= flying.nx; i++) {
          const x = (i / flying.nx - 0.5) * PW * size, y = (j / flying.ny - 0.5) * PH * size;
          const curl = (Math.sin(x * 2.6 + k * 1.7 + t * 0.9 * amb) * 0.075 + x * x * 0.2 + y * x * 0.1) * wave;
          B.set(x, y, curl).applyQuaternion(Q);
          const s = s0 > 90 ? 10.9 : s0 + (B.x * X.x + B.y * X.y) / GAP;
          flying.set(k, i, j, A.x + B.x, A.y + B.y, A.z + B.z, s);
        }
      }
      if (show) flying.done();

      /* rings */
      const quiet = smooth(seg(p, 0.49, 0.54)), home = smooth(seg(p, 0.84, 0.9));
      // During the check the arch steps back and dims so the sentences own the frame.
      halo.position.set(0, -0.35 * quiet, quiet * -5.2 + home * 4.0);
      halo.scale.setScalar(1 + (quiet - home) * 0.2);
      // The metal dims with them: polished rings would still shine through the words.
      const dim = lerp(1, 0.1, quiet * (1 - home));
      shellMat.color.copy(shellColor).multiplyScalar(dim);
      shellMat.envMapIntensity = dim;
      rings.forEach((r, k) => {
        const born = outBack(seg(p, 0.232 + k * 0.003, 0.268 + k * 0.003), 1.6);
        const lit = smooth(seg(front, r.arc - 0.35, r.arc + 0.35));
        const idle = amb * Math.sin(t * 1.6 - k * 0.55) * 0.12;
        let power = 0.12 + lit * (1.35 + idle) + r.hit * 0.8;
        power = lerp(power, 0.07, quiet);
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
      const gone = smooth(seg(p, 0.772, 0.8));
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
          for (let i = 0; i < (bandN + 1) * 2; i++) col.setXYZW(n * (bandN + 1) * 2 + i, tint.r, tint.g, tint.b, on * 0.5);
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
        const s = b.late;
        const come = inOut(seg(p, 0.762 + s, 0.835 + s));
        const snap = seg(p, 0.862 + s, 0.888 + s);
        b.sheet.visible = snap < 1;
        const settle = pulse(p, 0.884 + s, 0.893 + s, 0.893 + s, 0.915 + s);
        b.g.visible = come > 0.002;
        if (!b.g.visible) continue;
        A.lerpVectors(HERO, b.home, come);
        A.y += Math.sin(come * PI) * 1.0 + settle * 0.12;
        // They come out from behind the checked page.
        A.z += Math.sin(come * PI) * 0.8 - 0.7 * (1 - smooth(seg(come, 0, 0.2)));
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
        haste = amb && before >= 0 ? damp(haste, clamp(Math.abs(p - before) / Math.max(dt, 0.004) / 0.03), 12, Math.max(dt, 0.008)) : 0;
        before = p;
        FINE.value = -0.65 + 0.6 * haste;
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
