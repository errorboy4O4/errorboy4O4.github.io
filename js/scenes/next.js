// The ending: a keepsake from every project drops into one envelope, which folds itself into a paper plane and flies to the sunrise.
//
// The envelope and the plane are one sheet of geometry. Every fold is a real bend around a small radius, applied in order,
// so any moment between the two is a shape paper could make. Everything is worked out from p (scroll) and t (seconds).
import { THREE, P, VIEW, FONT, clamp, lerp, seg, smooth, inOut, outBack, pulse, random, mesh } from '../kit.js';

const { PI, sin, cos, abs, sqrt, min, max, exp, hypot } = Math;

/* ---- when things happen ---- */
const DROP = 0.015, GAP = 0.043, LONG = 0.1; // six keepsakes, one after another
const lands = (i) => DROP + i * GAP + LONG * 0.8;
const T = { flap: [0.29, 0.385], seal: [0.365, 0.435], flat: [0.41, 0.465], tilt: [0.44, 0.56], f1: [0.455, 0.55], f2: [0.53, 0.625], half: [0.605, 0.69], wing: [0.665, 0.735], go: [0.735, 0.98], rest: [0.87, 0.99], dawn: [0.5, 0.95] };

/* ---- the sheet ---- */
const HX = 2.3, HY = 1.55, TIP = -0.66; // half size, and how far down the flap reaches
const W1 = 0.09, W2 = 0.16, WW = 0.15, WC = 0.12, WH = 0.1; // paper used up by each bend
const S45 = Math.SQRT1_2, S22 = sin(PI / 8), C22 = cos(PI / 8);
const wingAt = (x) => 0.1 + 0.055 * (HX - x);

const q3 = { s: 0, z: 0 };
/** Bend the part of the sheet beyond a crease. s: distance past the crease, z: height above the sheet. */
function bend(s, z, w, a) {
  if (s <= 0 || a < 1e-3) { q3.s = s; q3.z = z; return; }
  const r = w / a, f = s < w ? s / r : a, more = s < w ? 0 : s - w, rho = max(r - z, 0.004);
  q3.s = rho * sin(f) + more * cos(f);
  q3.z = r - rho * cos(f) + more * sin(f);
}

/** Split every polygon along a line. f gives the signed distance of a vertex [x, y, foldedX, foldedY]. */
function cut(polys, f) {
  const out = [];
  for (const a of polys) {
    const d = a.map(f);
    if (d.every((v) => v > -1e-6) || d.every((v) => v < 1e-6)) { out.push(a); continue; }
    const L = [], R = [];
    a.forEach((v, i) => {
      const w = a[(i + 1) % a.length], p = d[i], q = d[(i + 1) % a.length];
      if (p >= -1e-6) R.push(v);
      if (p <= 1e-6) L.push(v);
      if ((p > 1e-6 && q < -1e-6) || (p < -1e-6 && q > 1e-6)) { const k = p / (p - q), n = v.map((c, j) => c + (w[j] - c) * k); L.push(n); R.push(n); }
    });
    if (L.length > 2) out.push(L);
    if (R.length > 2) out.push(R);
  }
  return out;
}

/** One layer of paper, cut wherever it will ever have to bend. */
function layer(shapes) {
  let polys = shapes.map((s) => s.map(([x, y]) => [x, y, x, y]));
  polys = cut(polys, (v) => v[1]);
  for (let x = -HX + 0.4; x < HX; x += 0.42) polys = cut(polys, (v) => v[0] - x);
  for (const y of [0.42, 0.8, 1.18]) for (const s of [-1, 1]) polys = cut(polys, (v) => v[1] - s * y);
  for (let k = 0; k < 4; k++) polys = cut(polys, (v) => v[1] - HY - (WH * k) / 4);
  const after = (dist, w, nx, ny) => {
    for (const a of polys) for (const v of a) {
      const s = dist(v);
      if (s <= 0) continue;
      const up = v[1] < 0 ? -1 : 1, sharp = s < w ? 0 : w - s;
      v[2] += nx * (sharp - s); v[3] += up * ny * (sharp - s);
    }
  };
  const f1 = (v) => (v[2] - HX + abs(v[3])) * S45, f2 = (v) => (v[2] - HX) * S22 + abs(v[3]) * C22;
  // Crease lines are straight on each side of the middle, never across it.
  for (let k = 0; k <= 4; k++) polys = cut(polys, (v) => f1(v) - (W1 * k) / 4);
  polys = polys.map((a) => a.map((v) => v.slice()));
  after(f1, W1, S45, S45);
  for (let k = 0; k <= 4; k++) polys = cut(polys, (v) => f2(v) - (W2 * k) / 4);
  polys = polys.map((a) => a.map((v) => v.slice()));
  after(f2, W2, S22, C22);
  for (let k = 0; k <= 4; k++) polys = cut(polys, (v) => abs(v[3]) - wingAt(v[2]) - (WW * k) / 4);
  for (let k = 1; k <= 4; k++) polys = cut(polys, (v) => abs(v[3]) - (WC * k) / 4);
  // weld
  const ids = new Map(), at = [], tri = [];
  const id = (v) => {
    const key = `${Math.round(v[0] * 5e3)}|${Math.round(v[1] * 5e3)}`;
    if (!ids.has(key)) { ids.set(key, at.length / 2); at.push(v[0], v[1]); }
    return ids.get(key);
  };
  for (const a of polys) {
    const n = a.map(id).filter((v, i, l) => v !== l[(i + 1) % l.length]);
    for (let i = 1; i < n.length - 1; i++) if (n[0] !== n[i] && n[i] !== n[i + 1] && n[0] !== n[i + 1]) tri.push(n[0], n[i], n[i + 1]);
  }
  const seen = new Map();
  for (let i = 0; i < tri.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = tri[i + k], b = tri[i + ((k + 1) % 3)], back = `${b}|${a}`;
    if (seen.has(back)) seen.delete(back); else seen.set(`${a}|${b}`, [a, b]);
  }
  return { at, tri, rim: [...seen.values()], n: at.length / 2, mid: new Float32Array(at.length / 2 * 3), nor: new Float32Array(at.length / 2 * 3) };
}

/** Everything the paper can be told to do. */
const pose = { bulge: 0, gap: 0.04, th: 0.028, shut: 0, curl: 0, f1: 0, f2: 0, half: 0, wing: 0, press: 0, flex: 0 };

function makePaper() {
  const flapShape = [[-HX, HY + WH], [-HX, HY - 0.03]], n = 7;
  // straight edges into a soft tip
  const ex = HX, ey = HY - 0.03 - TIP, k = 0.24;
  for (let i = 0; i <= n; i++) { // quadratic round-off
    const u = i / n, ax = -ex * k, ay = TIP + ey * k;
    flapShape.push([(1 - u) ** 2 * ax + u * u * -ax, (1 - u) ** 2 * ay + 2 * u * (1 - u) * TIP + u * u * ay]);
  }
  flapShape.push([HX, HY - 0.03], [HX, HY + WH]);
  const low = [[-HX, -HY], [HX, -HY]], by = 0.02;
  for (let i = 0; i <= 5; i++) { const u = 1 - i / 5, a = 0.1; low.push([-HX * a * (1 - 2 * u), by - (HY + by) * a * ((1 - 2 * u) ** 2 * 0.5 + 0.5)]); }
  const V = -0.36;
  // Which face shows what: 0 pocket, 1 lining, 2 edge, 3 flap, 4 address side, 5 bottom fold
  const layers = [
    { ...layer([[[-HX, -HY], [HX, -HY], [HX, HY], [-HX, HY]]]), kind: 'back', up: 1, down: 4 },
    { ...layer([[[-HX, HY], [-HX, -HY], [0, -HY], [0, V]], [[HX, -HY], [HX, HY], [0, V], [0, -HY]]]), kind: 'pocket', up: 0, down: 1 },
    { ...layer([low]), kind: 'low', up: 5, down: 1 },
    { ...layer([flapShape]), kind: 'flap', up: 3, down: 1 },
  ];
  let nv = 0, ni = 0;
  for (const l of layers) { l.v0 = nv; nv += l.n * 2 + l.rim.length * 4; ni += l.tri.length * 2 + l.rim.length * 6; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), flat = new Float32Array(nv * 2), kind = new Float32Array(nv), idx = new Uint16Array(ni);
  let w = 0;
  for (const l of layers) {
    for (let i = 0; i < l.n; i++) for (const s of [0, 1]) { const j = l.v0 + s * l.n + i; flat[j * 2] = l.at[i * 2]; flat[j * 2 + 1] = l.at[i * 2 + 1]; kind[j] = s ? l.down : l.up; }
    for (let i = 0; i < l.tri.length; i += 3) { const [a, b, c] = [l.tri[i], l.tri[i + 1], l.tri[i + 2]].map((v) => v + l.v0); idx.set([a, b, c, a + l.n, c + l.n, b + l.n], w); w += 6; }
    l.rim.forEach(([a, b], i) => {
      const j = l.v0 + l.n * 2 + i * 4;
      [a, b, a, b].forEach((v, m) => { flat[(j + m) * 2] = l.at[v * 2]; flat[(j + m) * 2 + 1] = l.at[v * 2 + 1]; kind[j + m] = 2; });
      idx.set([j, j + 2, j + 1, j + 1, j + 2, j + 3], w); w += 6;
    });
  }
  const g = new THREE.BufferGeometry();
  const aPos = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage), aNor = new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', aPos); g.setAttribute('normal', aNor);
  g.setAttribute('aFlat', new THREE.BufferAttribute(flat, 2)); g.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 4.6);

  // The flap is a curve that rolls: a tight bend at the hinge, then the slow curl of moving paper.
  const N = 60, SPAN = HY + WH - TIP + 0.02, fy = new Float32Array(N + 1), fz = new Float32Array(N + 1);
  function rollFlap(P0) {
    let y = HY, z = 0;
    const ds = SPAN / N, open = -0.42;
    const turn = lerp(open, PI, P0.shut);
    for (let i = 0; i <= N; i++) {
      fy[i] = y; fz[i] = z;
      const v = (i + 0.5) * ds, a = turn * min(v / WH, 1) + P0.curl * smooth(min(v / SPAN, 1)) * v;
      y += cos(a) * ds; z += sin(a) * ds;
    }
  }
  const o = { x: 0, y: 0, z: 0 };
  /** Where a point of the flat sheet is now. h: height above the back sheet, in layers. */
  function place(l, x, y, h, P0) {
    let z = h * P0.gap;
    const full = (1 - (x / HX) ** 2);
    if (l === 'flap') {
      const v = clamp((HY + WH - y) / SPAN) * N, i = min(N - 1, v | 0), f = v - i;
      const Y = fy[i] + (fy[i + 1] - fy[i]) * f, Z = fz[i] + (fz[i + 1] - fz[i]) * f, d = HY + WH - y;
      const done = P0.shut > 0.6 ? smooth((P0.shut - 0.6) / 0.4) : 0;
      y = Y;
      const settle = done * smooth(clamp(d / 0.35));
      z = Z + settle * (3 * P0.gap - (2 * WH) / PI + P0.bulge * full * (y > 0 ? 1 - (y / HY) ** 2 : 1 - (y / HY) ** 2)) + (h - 3) * P0.gap;
    } else if (l === 'back') z -= P0.bulge * 0.35 * full * (1 - (y / HY) ** 2);
    else {
      const top = y > 0 ? lerp(1, 1 - (y / HY) ** 2, P0.shut) : 1 - (y / HY) ** 2;
      z += P0.bulge * full * top;
    }
    if (P0.press > 0) { const d = hypot(x, y - TIP); z -= P0.press * exp(-d * d * 2.2); }
    // corners to the middle, twice, away from the viewer
    const up = y < 0 ? -1 : 1;
    let a = abs(y);
    if (P0.f1 > 0) { const s = (x - HX + a) * S45; if (s > 0) { bend(s, -z, W1, P0.f1); x += S45 * (q3.s - s); a += S45 * (q3.s - s); z = -q3.z; if (z < 0) z *= P0.flat1; } }
    if (P0.f2 > 0) { const s = (x - HX) * S22 + a * C22; if (s > 0) { bend(s, -z, W2, P0.f2); x += S22 * (q3.s - s); a += C22 * (q3.s - s); z = -q3.z; if (z < 0) z *= P0.flat2; } }
    // the wings give a little, most at the tail
    if (P0.flex) { const e = max(0, a - 0.35); z += P0.flex * e * e * (0.45 + 0.25 * (HX - x) * 0.4); }
    if (P0.wing > 0) { const s = a - wingAt(x); if (s > 0) { bend(s, -z, WW, P0.wing); a += q3.s - s; z = -q3.z; } }
    if (P0.half > 0) { bend(a, z, WC, P0.half); a = q3.s; z = q3.z; }
    o.x = x; o.y = up * a; o.z = z;
    return o;
  }
  const LEVEL = { back: 0, pocket: 1, low: 2, flap: 3 };
  let last = '';
  return {
    geometry: g,
    place: (x, y, h, l = 'flap') => place(l, x, y, h, pose),
    update() {
      const key = Object.values(pose).map((v) => v.toFixed(4)).join();
      if (key === last) return;
      last = key;
      rollFlap(pose);
      const th = pose.th / 2;
      for (const l of layers) {
        const { mid: m, nor: q, at, tri } = l, h = LEVEL[l.kind];
        for (let i = 0; i < l.n; i++) { const e = place(l.kind, at[i * 2], at[i * 2 + 1], h, pose); m[i * 3] = e.x; m[i * 3 + 1] = e.y; m[i * 3 + 2] = e.z; }
        q.fill(0);
        for (let i = 0; i < tri.length; i += 3) {
          const a = tri[i] * 3, b = tri[i + 1] * 3, c = tri[i + 2] * 3;
          const ux = m[b] - m[a], uy = m[b + 1] - m[a + 1], uz = m[b + 2] - m[a + 2], vx = m[c] - m[a], vy = m[c + 1] - m[a + 1], vz = m[c + 2] - m[a + 2];
          const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
          q[a] += nx; q[a + 1] += ny; q[a + 2] += nz; q[b] += nx; q[b + 1] += ny; q[b + 2] += nz; q[c] += nx; q[c + 1] += ny; q[c + 2] += nz;
        }
        const top = l.v0 * 3, low = (l.v0 + l.n) * 3;
        for (let i = 0; i < l.n * 3; i += 3) {
          const d = 1 / (sqrt(q[i] * q[i] + q[i + 1] * q[i + 1] + q[i + 2] * q[i + 2]) || 1);
          for (let k = 0; k < 3; k++) {
            const n = (q[i + k] *= d), c = m[i + k];
            pos[top + i + k] = c + n * th; pos[low + i + k] = c - n * th; nor[top + i + k] = n; nor[low + i + k] = -n;
          }
        }
        let j = (l.v0 + l.n * 2) * 3;
        for (const [a, b] of l.rim) {
          const A = a * 3, B = b * 3, ex = m[B] - m[A], ey = m[B + 1] - m[A + 1], ez = m[B + 2] - m[A + 2];
          let nx = ey * q[A + 2] - ez * q[A + 1], ny = ez * q[A] - ex * q[A + 2], nz = ex * q[A + 1] - ey * q[A];
          const d = 1 / (hypot(nx, ny, nz) || 1); nx *= d; ny *= d; nz *= d;
          for (const [v, s] of [[A, 1], [B, 1], [A, -1], [B, -1]]) {
            for (let k = 0; k < 3; k++) pos[j + k] = m[v + k] + s * th * q[v + k];
            nor[j] = nx; nor[j + 1] = ny; nor[j + 2] = nz; j += 3;
          }
        }
      }
      aPos.needsUpdate = aNor.needsUpdate = true;
    },
  };
}

/* ---- air: one description of the sky, used by the sky itself and by the haze over the clouds ---- */
const SKY = `uniform vec3 sun; uniform float dawn;
float toward(vec3 d){ float n=max(dot(normalize(d.xz+1e-4),normalize(sun.xz)),0.); n*=n; n*=n; return n*n; }
vec3 air(vec3 d){
  float h=max(d.y,0.);
  vec3 night=mix(vec3(.021,.025,.098),vec3(.0032,.0042,.020),smoothstep(0.,.36,h));
  float near=toward(d); // the dawn belongs to one side of the sky, so the words keep a dark ground
  vec3 low=mix(vec3(.052,.024,.105),vec3(.74,.205,.062),near), rose=mix(vec3(.034,.019,.092),vec3(.30,.062,.145),near);
  vec3 day=mix(low,rose,smoothstep(0.,.10,h)); day=mix(day,mix(vec3(.018,.014,.068),vec3(.062,.026,.155),near),smoothstep(.06,.22,h)); day=mix(day,vec3(.008,.009,.044),smoothstep(.16,.46,h));
  float s=max(dot(d,sun),0.), s2=s*s, s8=s2*s2*s2*s2; float s64=s8*s8; s64*=s64; s64*=s64;
  day+=vec3(.9,.34,.10)*(s64*.42)+vec3(1.,.60,.26)*pow(s64,8.)*.7;
  return mix(night,day,dawn);
}`;

/** Heights of a bank of clouds, repeating: big domes, smaller ones on their backs, and small ones on those. */
function cloudMap(n = 512) {
  const r = random(41), H = new Float32Array(n * n);
  const gen = (count, r0, r1, sink) => {
    const base = H.slice();
    for (let i = 0; i < count; i++) {
      const cx = r() * n, cy = r() * n, R = lerp(r0, r1, r() ** 1.6) * n, R0 = Math.ceil(R);
      const c0 = base[(cy | 0) * n + (cx | 0)] * n - R * sink;
      for (let y = -R0; y <= R0; y++) for (let x = -R0; x <= R0; x++) {
        const d = R * R - x * x - y * y;
        if (d <= 0) continue;
        const j = (((cy + y) | 0) + n) % n * n + (((cx + x) | 0) + n) % n, v = (c0 + sqrt(d)) / n, a = H[j], k = 0.026;
        const e = clamp(0.5 + (0.5 * (v - a)) / k); // soft join
        H[j] = lerp(a, v, e) + k * e * (1 - e);
      }
    }
  };
  gen(30, 0.1, 0.2, 0.3); gen(150, 0.045, 0.085, 0.42); gen(260, 0.022, 0.04, 0.45);
  for (let k = 0; k < 3; k++) { // soften the seams between puffs
    const S = H.slice();
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = ((y + 1) % n) * n, d = ((y + n - 1) % n) * n, l = (x + n - 1) % n, e = (x + 1) % n; H[y * n + x] = (S[y * n + x] * 2 + S[y * n + l] + S[y * n + e] + S[u + x] + S[d + x]) / 6; }
  }
  let top = 0;
  for (const v of H) top = max(top, v);
  const px = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const j = y * n + x, h = H[j];
    const dx = (H[y * n + ((x + 1) % n)] - H[y * n + ((x + n - 1) % n)]) * n * 0.5, dy = (H[((y + 1) % n) * n + x] - H[((y + n - 1) % n) * n + x]) * n * 0.5;
    px[j * 4] = (h / top) * 255; px[j * 4 + 1] = clamp(dx * 0.25 + 0.5) * 255; px[j * 4 + 2] = clamp(dy * 0.25 + 0.5) * 255; px[j * 4 + 3] = 255;
  }
  const map = new THREE.DataTexture(px, n, n, THREE.RGBAFormat);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true; map.anisotropy = 4; map.needsUpdate = true;
  map.userData = { top };
  return map;
}

/* ---- keepsakes ---- */
const M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), E3 = new THREE.Euler(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3();
/** Collects painted shapes into one mesh. light: how much a part shines by itself. */
class Batch {
  parts = [];
  add(geometry, color, x = 0, y = 0, z = 0, { rx = 0, ry = 0, rz = 0, s = 1, sx = s, sy = s, sz = s, light = 0 } = {}) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(M4.compose(V1.set(x, y, z), Q4.setFromEuler(E3.set(rx, ry, rz)), V2.set(sx, sy, sz)));
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b, light], i * 4);
    g.setAttribute('aPaint', new THREE.BufferAttribute(a, 4));
    this.parts.push(g);
    return this;
  }
  box(w, h, d, color, x, y, z, o = {}) {
    const r = o.r ?? 0.03;
    return this.add(r ? new THREE.RoundedBoxGeometry(w, h, d, o.seg ?? 2, min(r, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d), color, x, y, z, o);
  }
  mesh(material) { const m = mesh(THREE.mergeGeometries(this.parts), material); m.receiveShadow = false; return m; }
}
const extrude = (shape, depth, bevel, n = 3, curveSegments = 10) =>
  new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: n, curveSegments }).translate(0, 0, -depth / 2);

function keepsakes(paint) {
  const white = 0xf1f2fb;
  /* the question that started a refund */
  const bubble = new Batch(), s = new THREE.Shape(), r = 0.23, x = -0.6, y = -0.32;
  s.moveTo(x + 0.3, y); s.quadraticCurveTo(x + 0.27, y - 0.16, x + 0.1, y - 0.27); s.quadraticCurveTo(x + 0.44, y - 0.24, x + 0.62, y);
  s.lineTo(0.6 - r, y); s.absarc(0.6 - r, y + r, r, -PI / 2, 0); s.absarc(0.6 - r, 0.4 - r, r, 0, PI / 2); s.absarc(x + r, 0.4 - r, r, PI / 2, PI); s.absarc(x + r, y + r, r, PI, PI * 1.5);
  bubble.add(extrude(s, 0.12, 0.06, 4), white);
  for (const k of [-1, 0, 1]) bubble.add(new THREE.SphereGeometry(0.085, 18, 12), P.indigo, k * 0.27, 0.04, 0.115, { sz: 0.5 });

  /* the open textbook */
  const book = new Batch();
  for (const k of [-1, 1]) {
    book.box(0.68, 0.045, 0.94, 0x5a4be0, k * 0.34, -0.07, 0, { rz: k * 0.1, r: 0.02 });
    const page = new THREE.Shape();
    page.moveTo(0, -0.03); page.lineTo(0.62, 0.015); page.lineTo(0.62, 0.07); page.bezierCurveTo(0.42, 0.13, 0.16, 0.21, 0, 0.04);
    const g = new THREE.ExtrudeGeometry(page, { depth: 0.84, bevelEnabled: false, curveSegments: 12 }).translate(0, 0, -0.42);
    if (k < 0) book.add(g, white, 0, -0.02, 0, { ry: PI }); else book.add(g, white, 0, -0.02, 0);
  }
  for (let i = 0; i < 4; i++) book.box([0.4, 0.34, 0.4, 0.26][i], 0.014, 0.05, i ? 0x9aa2cf : P.indigo, -0.33 - (i === 3 ? 0.06 : i === 1 ? 0.03 : 0), 0.118, -0.27 + i * 0.16, { rz: 0.16, r: 0 });
  const leaf = new THREE.Shape();
  leaf.moveTo(0, -0.3); leaf.bezierCurveTo(0.3, -0.12, 0.22, 0.2, 0, 0.36); leaf.bezierCurveTo(-0.22, 0.2, -0.3, -0.12, 0, -0.3);
  book.add(extrude(leaf, 0.03, 0.02, 2), 0x2fb4d2, 0.33, 0.36, 0.02, { rx: -0.25, rz: -0.18, light: 0.12 });
  book.box(0.022, 0.6, 0.02, 0xd8f6ff, 0.33, 0.34, 0.052, { rx: -0.25, rz: -0.18, r: 0 });

  /* the checked one-page brief */
  const brief = new Batch();
  brief.box(0.86, 1.14, 0.07, white, 0, 0, 0, { r: 0.03 }).box(0.86, 0.2, 0.08, P.indigo, 0, 0.47, 0, { r: 0.03 }).box(0.42, 0.05, 0.02, 0xffffff, -0.14, 0.47, 0.04, { r: 0 });
  [0.16, 0.24, 0.34].forEach((h, i) => brief.box(0.075, h, 0.03, i === 2 ? P.cyan : P.violet, -0.29 + i * 0.11, 0.0 + h / 2, 0.045, { r: 0.01, seg: 1 }));
  for (let i = 0; i < 3; i++) brief.box([0.3, 0.3, 0.2][i], 0.045, 0.02, 0xa4acd6, 0.2 - (i === 2 ? 0.05 : 0), 0.29 - i * 0.11, 0.04, { r: 0 });
  for (let i = 0; i < 3; i++) brief.box([0.66, 0.66, 0.36][i], 0.045, 0.02, 0xa4acd6, i === 2 ? -0.15 : 0, -0.13 - i * 0.12, 0.04, { r: 0 });
  brief.add(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 30), 0x1fa567, 0.3, -0.42, 0.06, { rx: PI / 2, light: 0.2 });
  const tick = new THREE.Shape();
  [[-0.5, 0.02], [-0.34, 0.2], [-0.12, -0.03], [0.36, 0.46], [0.53, 0.29], [-0.12, -0.38]].forEach(([a, b], k) => tick[k ? 'lineTo' : 'moveTo'](a * 0.22, b * 0.22));
  brief.add(extrude(tick, 0.03, 0.008, 1), 0xffffff, 0.3, -0.425, 0.125, { light: 0.4 });

  /* the little restaurant */
  const cafe = new Batch();
  cafe.box(1.28, 0.1, 1.02, 0x2a2d66, 0, -0.5, 0.04, { r: 0.04 }).box(1.06, 0.56, 0.72, 0xf6e6cf, 0, -0.17, 0, { r: 0.02 });
  const gable = new THREE.Shape(); gable.moveTo(-0.4, 0); gable.lineTo(0.4, 0); gable.lineTo(0, 0.38);
  cafe.add(new THREE.ExtrudeGeometry(gable, { depth: 1.04, bevelEnabled: false }).rotateY(PI / 2).translate(-0.52, 0, 0), 0xf6e6cf, 0, 0.1, 0);
  for (const k of [-1, 1]) for (let i = 0; i < 4; i++) cafe.box(1.22, 0.045, 0.17, i % 2 ? 0x5a50c8 : 0x483fae, 0, 0.115 + i * 0.106, k * (0.42 - i * 0.112), { rx: k * 0.83, r: 0.015, seg: 1 });
  cafe.box(1.24, 0.06, 0.09, 0x7a70e8, 0, 0.515, 0, { r: 0.025 }).box(0.13, 0.3, 0.13, 0xb4754e, -0.32, 0.5, -0.14, { r: 0.015 }).box(0.17, 0.045, 0.17, 0x2a2d66, -0.32, 0.65, -0.14, { r: 0.01 });
  for (const [a, w] of [[-0.29, 0.32], [0.12, 0.3]]) cafe.box(w + 0.06, 0.3, 0.05, 0x2a2d66, a, -0.23, 0.355, { r: 0.01, seg: 1 }).box(w, 0.24, 0.05, 0xffb14a, a, -0.23, 0.365, { r: 0, light: 1.5 }).box(0.025, 0.24, 0.02, 0x2a2d66, a, -0.23, 0.395, { r: 0 });
  cafe.box(0.2, 0.4, 0.05, 0x1f8f8f, 0.4, -0.25, 0.36, { r: 0.015 }).box(0.05, 0.24, 0.4, 0xffb14a, 0.515, -0.2, 0, { r: 0, light: 1.3 });
  for (let i = 0; i < 9; i++) cafe.box(0.121, 0.03, 0.24, i % 2 ? white : 0x5546ff, -0.484 + i * 0.121, 0.035, 0.46, { rx: 0.5, r: 0 }).add(new THREE.CylinderGeometry(0.0605, 0.0605, 0.03, 10, 1, false, -PI / 2, PI), i % 2 ? white : 0x5546ff, -0.484 + i * 0.121, -0.025, 0.565, { rx: PI / 2 + 0.2 });

  /* the planet of orders */
  const planet = new Batch(), ball = new THREE.SphereGeometry(0.44, 40, 28).toNonIndexed();
  planet.add(ball, P.violet);
  { // bands of violet and cyan, melted into each other
    const g = planet.parts[0], p = g.attributes.position, c = g.attributes.aPaint, a = new THREE.Color(0x5a48e6), b = new THREE.Color(0x35c3e2), k = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const u = p.getY(i) / 0.44, v = smooth(clamp(0.5 + 0.62 * sin(u * 6.2 + 0.7 * sin(Math.atan2(p.getZ(i), p.getX(i)) * 2) + 0.5))); k.copy(a).lerp(b, v); c.setXYZW(i, k.r, k.g, k.b, 0.1); }
  }
  planet.add(new THREE.TorusGeometry(0.72, 0.05, 10, 72), 0xffc061, 0, 0, 0, { rx: PI / 2, sz: 0.35, light: 0.25 }).add(new THREE.TorusGeometry(0.6, 0.022, 8, 72), 0xffdf9f, 0, 0, 0, { rx: PI / 2, sz: 0.5, light: 0.2 });

  /* one key from the keyboard */
  const key = new Batch(), rings = 9, cap = [];
  for (let i = 0; i <= rings; i++) { const u = i / rings; cap.push(i < 6 ? [0.5 - 0.1 * (i / 5) ** 0.85, -0.28 + 0.5 * (i / 5), 0.1 + 0.03 * (i / 5)] : [0.4 - 0.06 * (1 - cos(((i - 5) / 4) * PI / 2)) - (i === rings ? 0.02 : 0), 0.22 + 0.07 * sin(((i - 5) / 4) * PI / 2), 0.13]); u; }
  for (let i = 1; i <= 4; i++) cap.push([0.32 * (1 - i / 4.05), 0.29 - 0.045 * (1 - (1 - i / 4) ** 2), 0.12 * (1 - i / 4.05)]);
  const pos = [], idx = [], C = 6, R = (C + 1) * 4;
  for (const [h, yy, rr] of cap) for (let c = 0; c < 4; c++) for (let k = 0; k <= C; k++) { const a = ((c + k / C) * PI) / 2, sx = c === 0 || c === 3 ? 1 : -1, sz = c < 2 ? 1 : -1; pos.push(sx * (h - rr) + cos(a) * rr, yy, sz * (h - rr) + sin(a) * rr); }
  for (let j = 0; j < cap.length - 1; j++) for (let k = 0; k < R; k++) { const a = j * R + k, b = j * R + ((k + 1) % R); idx.push(a, a + R, b, b, a + R, b + R); }
  const kg = new THREE.BufferGeometry();
  kg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); kg.setIndex(idx); kg.computeVertexNormals();
  key.add(kg, 0x34bedc).box(0.86, 0.08, 0.86, 0x1b1f45, 0, -0.27, 0, { r: 0.03 });
  key.box(0.1, 0.03, 0.34, 0xffffff, 0, 0.262, 0, { ry: -0.75, r: 0.014, seg: 1, sx: 0.8 }).parts.pop(); // a plain cap reads better than a mark
  return [bubble, book, brief, cafe, planet, key].map((b) => b.mesh(paint));
}
/** How each one likes to be held: tilt, spin speed, size. */
const HOLD = [
  { rx: 0, ry: 0.25, rz: 0.06, s: 1.02 }, { rx: 0.5, ry: -0.2, rz: -0.08, s: 1.0 }, { rx: -0.08, ry: 0.35, rz: -0.12, s: 0.92 },
  { rx: 0.14, ry: -0.5, rz: 0.05, s: 0.98 }, { rx: 0.35, ry: 0, rz: 0.38, s: 0.98 }, { rx: 0.55, ry: 0.5, rz: -0.1, s: 0.86 },
];

/* ---- the seal ---- */
function makeSeal() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 768;
  const c = cv.getContext('2d');
  c.fillStyle = '#f0704c'; c.fillRect(0, 0, 768, 768);
  const press = (draw) => { // pressed into wax: shade on one side, light on the other
    for (const [dx, dy, col] of [[-7, -8, 'rgba(92,20,14,.75)'], [7, 8, 'rgba(255,214,190,.95)'], [0, 0, '#c4472b']]) { c.save(); c.translate(dx, dy); c.fillStyle = c.strokeStyle = col; draw(); c.restore(); }
  };
  press(() => { c.lineWidth = 15; c.beginPath(); c.arc(384, 384, 262, 0, 7); c.stroke(); });
  press(() => { c.font = `820 262px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('KG', 384, 400); });
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 16;
  // a poured disc with an uneven lip
  const prof = [[0, 0.045], [0.12, 0.045], [0.225, 0.045], [0.24, 0.05], [0.255, 0.075], [0.285, 0.086], [0.318, 0.074], [0.338, 0.04], [0.336, 0]], A = 56, pos = [], uv = [], idx = [];
  for (const [r, z] of prof) for (let i = 0; i < A; i++) {
    const a = (i / A) * PI * 2, wob = 1 + smooth(clamp((r - 0.2) / 0.14)) * (0.05 * sin(a * 3 + 0.6) + 0.035 * sin(a * 5 + 2) + 0.02 * sin(a * 9));
    pos.push(cos(a) * r * wob, sin(a) * r * wob, z); uv.push(0.5 + cos(a) * r * 1.45, 0.5 + sin(a) * r * 1.45);
  }
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < A; i++) { const a = j * A + i, b = j * A + ((i + 1) % A); idx.push(a, a + A, b, b, a + A, b + A); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return mesh(g, new THREE.MeshPhysicalMaterial({ map, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25, emissive: P.coral, emissiveIntensity: 0.1 }));
}

/* ---- flight ---- */
const REST = new THREE.Vector3(0.1, 0.75, 0.2), AHEAD = new THREE.Vector3(0.82, 0.02, -0.66).normalize(), WIND = 1.35;
const ROUTE = new THREE.CatmullRomCurve3([[0, 0.3, 0], [1.5, 0.12, 0.35], [2.95, -0.25, 1.9], [1.7, -0.5, 3.9], [-0.9, -0.25, 4.0], [-2.75, 0.2, 2.5], [-1.7, 0.6, 1.1]].map((v) => new THREE.Vector3(...v)).concat(REST), false, 'centripetal');
ROUTE.arcLengthDivisions = 300;
const START = ROUTE.points[0];
const swing = (t, o) => o.set(sin(t * 0.43) * 1.0 + sin(t * 0.21 + 1) * 0.35, sin(t * 0.61 + 0.8) * 0.3, sin(t * 0.33 + 2) * 0.5);
const along = (p) => { const u = seg(p, ...T.go); return lerp(u, smooth(u), 0.75); };
const V3 = () => new THREE.Vector3();
const sw = V3();
/** Where the plane is at scroll p and time t. */
function route(p, t, out) {
  ROUTE.getPointAt(clamp(along(p)), out);
  return out.addScaledVector(swing(t, sw), smooth(seg(p, ...T.rest)));
}

/* ---- camera ---- */
const SHOTS = [
  [0, -2.4, 2.9, 14.8, 0, 0.95, 0], [0.3, -1.2, 2.7, 13.3, 0, 0.6, 0], [0.45, 0.5, 1.9, 11.4, 0, 0.25, 0], [0.56, 1.1, 3.1, 11.6, 0.1, 0.3, 0],
  [0.7, 1.3, 3.3, 11.9, 0.2, 0.35, 0], [0.84, -0.6, 2.5, 15.2, 0, 0.5, 0.6], [1, -1.0, 2.7, 10.6, 0.0, 1.2, 0],
];
function shot(p, j) {
  let i = 0;
  while (i < SHOTS.length - 2 && p > SHOTS[i + 1][0]) i++;
  const a = SHOTS[i], b = SHOTS[i + 1], z = SHOTS[i - 1] ?? a, n = SHOTS[i + 2] ?? b, w = b[0] - a[0], u = clamp((p - a[0]) / w);
  const m0 = i ? ((b[j] - z[j]) / (b[0] - z[0])) * w : 0, m1 = i < SHOTS.length - 2 ? ((n[j] - a[j]) / (n[0] - a[0])) * w : 0, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * a[j] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b[j] + (u3 - u2) * m1;
}

export default {
  id: 'next',
  side: 'right',
  mood: { bg: 0x0a0c24, key: 0xdfe3ff, keyPower: 2.3, keyAt: [-7, 9, 8], rim: P.violet, rimPower: 2.2, rimAt: [7, 3, -8], fill: 0.55, fogNear: 60, fogFar: 150, bloom: 0.42, exposure: 1.05 },
  create({ calm }) {
    const group = new THREE.Group();
    const sunAt = new THREE.Vector3(0.245, 0, -1);
    const air = { sun: { value: new THREE.Vector3(0.4, 0, -1) }, dawn: { value: 0 } };

    /* ---- sky, always behind everything ---- */
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, transparent: true, toneMapped: false, uniforms: { ...air, on: { value: 1 } },
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position*50.,1.); gl_Position.z=gl_Position.w*.999999; }',
      fragmentShader: `varying vec3 d; uniform float on; ${SKY}
        void main(){ vec3 q=normalize(d); vec3 c=air(q); float s=dot(q,sun); c+=vec3(4.2,2.3,.85)*smoothstep(.99872,.99892,s)*dawn; c*=1.+(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)*.03; gl_FragColor=vec4(c,on); }`,
    }));
    sky.frustumCulled = false;
    sky.renderOrder = 5;
    group.add(sky);

    /* ---- stars ---- */
    const r = random(12), NS = 190, sp = new Float32Array(NS * 3), ss = new Float32Array(NS);
    for (let i = 0; i < NS; i++) { const a = -PI / 2 + (r() - 0.5) * 2.6, e = 0.05 + r() ** 1.3 * 0.75; sp.set([cos(a) * cos(e), sin(e), sin(a) * cos(e)], i * 3); ss[i] = r(); }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('seed', new THREE.BufferAttribute(ss, 1));
    const stars = new THREE.Points(sg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { t: { value: 0 }, on: { value: 1 }, viewH: VIEW.h },
      vertexShader: 'attribute float seed; uniform float t,on,viewH; varying float v; void main(){ v=on*(.35+.65*pow(seed,3.))*(.75+.25*sin(t*.8+seed*80.)); gl_PointSize=(2.6+3.2*pow(seed,6.))*viewH/810.; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position*50.,1.); gl_Position.z=gl_Position.w*.99999; }',
      fragmentShader: 'varying float v; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(.72,.78,1.)*v,smoothstep(1.,.1,d)); }',
    }));
    stars.frustumCulled = false;
    stars.renderOrder = 6;
    group.add(stars);

    /* ---- sea of clouds: one sheet, pushed up into billows ---- */
    const GX = 170, GZ = 130, gp = new Float32Array((GX + 1) * (GZ + 1) * 3), gi = [];
    for (let j = 0; j <= GZ; j++) for (let i = 0; i <= GX; i++) {
      const v = j / GZ, d = 1.2 * 105 ** v, x = ((i / GX) * 2 - 1) * (6 + d * 0.92);
      gp.set([x, 0, 17 - d], (j * (GX + 1) + i) * 3);
      if (i < GX && j < GZ) { const a = j * (GX + 1) + i, b = a + GX + 1; gi.push(a, a + 1, b, b, a + 1, b + 1); }
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.BufferAttribute(gp, 3)); cg.setIndex(gi);
    const cu = { ...air, map: { value: cloudMap() }, roll: { value: new THREE.Vector2() }, drift: { value: 0 }, on: { value: 1 }, shade: { value: new THREE.Vector4(0, 0, 0, 0) } };
    const CLOUD = `uniform sampler2D map; uniform vec2 roll; uniform float drift;
      vec2 ua(vec2 p){ return (p+roll)*.034; } vec2 ub(vec2 p){ p+=roll*1.06+vec2(drift,0.); return vec2(p.x*.0716+p.y*.0402,p.y*.0716-p.x*.0402); }`;
    const clouds = new THREE.Mesh(cg, new THREE.ShaderMaterial({
      toneMapped: false, transparent: true, uniforms: cu,
      vertexShader: `varying vec3 w; varying vec2 q; varying float hh; ${CLOUD}
        void main(){ vec3 p=position; q=p.xz; float far=17.-p.z, l=max(0.,log2(far*.02*512.*.034/1.2));
          float a=textureLod(map,ua(q),l).r, b=textureLod(map,ub(q),l+1.).r; hh=a*.78+b*.3; p.y=hh*3.4-6.1; p.y+=max(0.,1.-far/13.)*-1.1;
          w=(modelMatrix*vec4(p,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `varying vec3 w; varying vec2 q; varying float hh; uniform float on; uniform vec4 shade; ${CLOUD} ${SKY}
        void main(){
          vec2 ga=texture2D(map,ua(q)).gb*4.-2., gb=texture2D(map,ub(q)).gb*4.-2.; gb=vec2(gb.x*.0716-gb.y*.0402,gb.x*.0402+gb.y*.0716)/.0821;
          vec2 g=ga*.62+gb*.26; vec3 n=normalize(vec3(-g.x,1.05,-g.y)), v=cameraPosition-w; float d=length(v); v/=d;
          float body=smoothstep(.3,.95,hh), wrap=dot(n,normalize(vec3(-.5,.62,.45)))*.5+.5; wrap*=wrap;
          vec3 night=mix(vec3(.007,.009,.038),vec3(.075,.084,.29),body*.45+.55*wrap*body)+vec3(.085,.11,.30)*wrap*wrap*body;
          vec3 s=normalize(vec3(sun.x,.22,sun.z)); float lit=clamp(dot(n,s)*.62+.42,0.,1.); lit*=lit;
          float near=toward(-v); vec3 day=mix(vec3(.018,.014,.066),mix(vec3(.090,.062,.215),vec3(.20,.080,.215),near),body*.6+wrap*.4*body); day+=vec3(.92,.30,.11)*lit*body*(.10+.95*near);
          float edge=1.-max(dot(n,v),0.); edge*=edge; float at=max(dot(-v,normalize(sun)),0.); at*=at; at*=at;
          day+=vec3(1.25,.52,.20)*edge*at*body*.85; night+=vec3(.08,.075,.30)*edge*body*.5;
          vec3 c=mix(night,day,dawn);
          vec2 k=(q-shade.xy)/shade.z; c*=1.-shade.w*exp(-dot(k,k));
          vec3 dir=-v; dir.y=max(dir.y,0.)*.5; float f=1.-exp(-d*d*.00030); c=mix(c,air(normalize(dir)),f);
          gl_FragColor=vec4(c,on); }`,
    }));
    clouds.frustumCulled = false;
    clouds.renderOrder = 4;
    group.add(clouds);

    /* ---- the envelope ---- */
    const paper = makePaper();
    const pu = { dawn: air.dawn, sunV: { value: new THREE.Vector3() }, shut: { value: 0 }, folded: { value: 0 }, inner: { value: 0 }, spot: { value: 0 } };
    const stock = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, envMapIntensity: 0.7 });
    stock.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, pu);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aFlat; attribute float aKind; varying vec2 vFlat; varying float vKind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlat=aFlat; vKind=aKind;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec2 vFlat; varying float vKind; uniform float dawn,shut,folded,inner,spot; uniform vec3 sunV; float thick;
          float line(float d){ return clamp(.5+d/fwidth(d),0.,1.); }
          vec3 stripes(vec3 c,float d,float a){ // airmail edge
            float w=fwidth(d)+1e-5, band=clamp(.5+(d-.055)/w,0.,1.)*clamp(.5+(.185-d)/w,0.,1.);
            float u=(a+d*.8)/.46, f=fract(u), e=fwidth(u)+1e-5; float one=clamp(.5+(.13-abs(f-.25))/e,0.,1.), two=clamp(.5+(.13-abs(f-.75))/e,0.,1.);
            c=mix(c,vec3(.16,.10,.86),one*band); return mix(c,vec3(.045,.50,.72),two*band); }`)
        .replace('#include <color_fragment>', `
          vec2 f=vFlat; vec3 c=vec3(.90,.885,.86); c*=.985+.015*sin(f.x*3.1+sin(f.y*2.3))*sin(f.y*4.1+f.x); thick=1.;
          vec2 to=vec2(${HX}-abs(f.x),${HY}-abs(f.y)); float slope=${((HY - TIP) / HX).toFixed(4)};
          float flap=(f.y-(${TIP.toFixed(2)})-abs(f.x)*slope)/sqrt(1.+slope*slope); // distance inside the flap
          if(vKind<.5||vKind>3.5){ // outside faces
            if(to.x<to.y) c=stripes(c,to.x,f.y*sign(f.x)); else if(f.y<0.||vKind<4.5&&vKind>3.5) c=stripes(c,to.y,f.x);
            if(vKind<.5||vKind>4.5){ c*=1.-.42*shut*exp(flap*9.)*step(flap,0.); thick=mix(.55,.3,smoothstep(-.02,.02,flap)); }
            if(vKind<.5){ float low=(-f.y-abs(f.x)*${(HY / HX).toFixed(4)}); c*=1.-.3*exp(low*13.)*step(low,0.); }
          } else if(vKind>2.5){ c=stripes(c,flap,f.x*1.05); thick=.42; }
          else if(vKind<1.5){ // lining
            c=mix(vec3(.13,.075,.62),vec3(.05,.34,.66),smoothstep(-1.2,1.7,f.y+f.x*.25));
            vec2 g=f/.27; g.x+=.5*mod(floor(g.y),2.); g=fract(g)-.5; float m=.115-length(g); c=mix(c,vec3(.62,.66,1.),clamp(.5+m/(fwidth(g.x)+1e-5),0.,1.)*.75); thick=.35; }
          float under=smoothstep(-.03,.03,f.x-.11+abs(f.y))*folded; thick*=1.-.5*under;
          diffuseColor.rgb=c*mix(vec3(1.),vec3(.74,.62,.72),dawn);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float back=max(dot(-normal,sunV),0.);
          totalEmissiveRadiance+=c*vec3(1.,.42,.15)*back*thick*dawn*1.7;
          vec2 h=(vFlat-vec2(spot,-.25))*vec2(.62,.8); totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.66,.36)*inner*exp(-dot(h,h)*1.5)*(vKind<1.5&&vKind>.5?1.5:.75);`);
    };
    const sheet = mesh(paper.geometry, stock);
    const craft = new THREE.Group(), body = new THREE.Group();
    const seal = makeSeal();
    body.add(sheet, seal);
    craft.add(body);
    group.add(craft);

    /* ---- keepsakes ---- */
    const paint = new THREE.MeshStandardMaterial({ roughness: 0.36, metalness: 0.02 });
    paint.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aPaint; varying vec4 vPaint;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaint=aPaint;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vPaint;').replace('#include <color_fragment>', 'diffuseColor.rgb=vPaint.rgb;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vPaint.rgb*vPaint.a;');
    };
    const things = keepsakes(paint);
    group.add(...things);

    /* ---- sparks thrown up by each landing ---- */
    const NP = 150, ps = new Float32Array(NP * 4), pi = new Float32Array(NP);
    for (let i = 0; i < NP; i++) { ps.set([r(), r(), r(), r()], i * 4); pi[i] = i % 7; }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NP * 3), 3)); pg.setAttribute('seed', new THREE.BufferAttribute(ps, 4)); pg.setAttribute('which', new THREE.BufferAttribute(pi, 1));
    const sparks = new THREE.Points(pg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      uniforms: { age: { value: new Float32Array(7) }, from: { value: Array.from({ length: 7 }, V3) }, viewH: VIEW.h },
      vertexShader: `attribute vec4 seed; attribute float which; uniform float age[7]; uniform vec3 from[7]; uniform float viewH; varying float v; varying vec3 c;
        void main(){ int i=int(which+.5); float a=age[i], k=clamp(a*(1.+seed.w*.5),0.,1.); float e=1.-pow(1.-k,2.5); float g=seed.x*6.283;
          vec3 d=i==6?vec3(cos(g)*(1.1+seed.y),sin(g)*(1.1+seed.y),.35+seed.z*.7):vec3(cos(g)*(.35+seed.y*1.25),1.+seed.z*1.5,sin(g)*.6*seed.y+.25);
          vec3 p=from[i]+d*e; p.y-=k*k*.8; v=k>0.&&k<1.?pow(1.-k,1.4):0.; c=mix(vec3(1.,.72,.38),vec3(.62,.6,1.),step(.62,seed.w));
          vec4 m=modelViewMatrix*vec4(p,1.); gl_PointSize=v>0.?(26.+70.*seed.y*seed.y)*viewH/810./-m.z*2.2*(.4+.6*v):0.; gl_Position=projectionMatrix*m; }`,
      fragmentShader: 'varying float v; varying vec3 c; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(c*(1.+1.6*smoothstep(.5,0.,d)),smoothstep(1.,.15,d)*v); }',
    }));
    sparks.frustumCulled = false;
    sparks.renderOrder = 8;
    group.add(sparks);

    /* ---- ribbon ---- */
    const NR = 120, rp = new Float32Array((NR + 1) * 6), ru = new Float32Array((NR + 1) * 4), ri = [];
    for (let i = 0; i <= NR; i++) { ru.set([i / NR, 1, i / NR, -1], i * 4); if (i < NR) { const a = i * 2; ri.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }
    const rg = new THREE.BufferGeometry(), rAt = new THREE.BufferAttribute(rp, 3).setUsage(THREE.DynamicDrawUsage);
    rg.setAttribute('position', rAt); rg.setAttribute('uv', new THREE.BufferAttribute(ru, 2)); rg.setIndex(ri);
    const ribbon = new THREE.Mesh(rg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, uniforms: { t: { value: 0 }, on: { value: 0 }, from: { value: V3() } },
      vertexShader: 'varying vec2 u; varying float off; uniform vec3 from; void main(){ u=uv; off=distance(position,from); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 u; varying float off; uniform float t,on; void main(){
        vec3 c=mix(vec3(1.,.46,.10),vec3(.86,.12,.30),smoothstep(.12,.4,u.x)); c=mix(c,vec3(.26,.15,.95),smoothstep(.35,.68,u.x)); c=mix(c,vec3(.05,.50,.85),smoothstep(.62,1.,u.x));
        float e=abs(u.y), core=1.-smoothstep(.0,.9,e), rim=smoothstep(.62,.8,e)*(1.-smoothstep(.86,1.,e));
        float run=pow(.5+.5*sin(u.x*17.+t*2.2),4.);
        float a=(.5+core*.3+rim*.4)*smoothstep(1.,.92,e)*smoothstep(1.,.6,u.x)*smoothstep(1.35,2.1,off)*on;
        gl_FragColor=vec4(c*(.75+.55*run+.35*core)+rim*(.18+.25*run)*vec3(1.,.8,.75),a); }`,
    }));
    ribbon.frustumCulled = false;
    ribbon.renderOrder = 7;
    group.add(ribbon);

    /* ---- lamps: the light inside the envelope, and the dawn ---- */
    const hearth = new THREE.PointLight(0xffc27a, 0, 5, 1.6), dawnLight = new THREE.PointLight(0xff9a5c, 0, 0, 0);
    dawnLight.position.set(22, 5, -44);
    group.add(hearth, dawnLight);

    const touch = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.1, 0.9), new THREE.MeshBasicMaterial());
    touch.visible = false;
    craft.add(touch);

    const at = V3(), a0 = V3(), a1 = V3(), f = V3(), up = V3(), sideways = V3(), acc = V3(), X = V3(), Y = V3(), Z = V3(), eye = V3(), prev = V3(), here = V3(), nextAt = V3(), tan = V3(), wide = V3();
    const basis = new THREE.Matrix4(), qFold = new THREE.Quaternion(), qFly = new THREE.Quaternion(), spin = new THREE.Quaternion(), eul = new THREE.Euler();
    let now = 0, rolled = -99, wantRoll = false, P1 = 0, gone = 0;

    function camera(p, out) {
      out.pos.set(shot(p, 1), shot(p, 2), shot(p, 3));
      out.look.set(shot(p, 4), shot(p, 5), shot(p, 6));
      out.fov = 34;
    }
    const view = { pos: V3(), look: V3(), fov: 34 };

    return {
      group, camera,
      hits: [touch],
      describe: () => (P1 > 0.95 ? 'Everything above, on its way to you.' : P1 < 0.7 ? 'Press to send it' : null),
      press() { if (P1 > 0.95 && !calm) wantRoll = true; },
      update({ p, t, dt, calm, fly = 0 }) {
        if (calm) t = 14.2;
        now = t; P1 = p;
        const dawn = smooth(seg(p, ...T.dawn)), rest = smooth(seg(p, ...T.rest)), away = seg(p, ...T.go);

        /* sky and clouds */
        air.dawn.value = dawn;
        air.sun.value.set(sunAt.x, lerp(-0.12, -0.004, smooth(seg(p, 0.58, 0.97))), sunAt.z).normalize();
        const on = 1 - smooth(seg(fly, 0.12, 0.7));
        sky.material.uniforms.on.value = cu.on.value = on;
        stars.material.uniforms.t.value = t;
        stars.material.uniforms.on.value = on * (1 - dawn * 0.92);
        if (!calm) gone += min(dt, 0.05) * lerp(0.28, WIND, rest);
        cu.roll.value.set(AHEAD.x * gone, AHEAD.z * gone);
        cu.drift.value = t * 0.05;

        /* what the paper is doing */
        let squash = 0, light = 0, spot = 0, lean = 0, dropped = 0;
        const ages = sparks.material.uniforms.age.value;
        for (let i = 0; i < 6; i++) {
          const since = (p - lands(i)) / 0.05;
          ages[i] = clamp(since / 1.7);
          if (since > 0) { dropped = i + 1; const ring = exp(-since * 1.9) * sin(since * 5.2); squash += ring * 0.075; lean += ring * 0.03 * (i % 2 ? 1 : -1); }
          const l = since > -0.25 ? exp(-abs(since - 0.12) * (since > 0.12 ? 1.6 : 7)) : 0;
          if (l > light) { light = l; spot = (i % 2 ? 1 : -1) * 0.35; }
        }
        const shut = seg(p, ...T.flap), stamp = seg(p, ...T.seal), hit = (p - lerp(...T.seal, 0.62)) / 0.03;
        ages[6] = clamp(hit / 2.2);
        const flat = smooth(seg(p, ...T.flat));
        const full = dropped / 6;
        const e1 = smooth(seg(p, ...T.f1)), e2 = smooth(seg(p, ...T.f2)), eh = smooth(seg(p, ...T.half)), ew = seg(p, ...T.wing), spread = ew <= 0 ? 0 : outBack(ew, 1.1);
        pose.bulge = (lerp(0.6, 0.34, smooth(shut)) + 0.03 * full + squash * 0.7) * (1 - flat);
        pose.gap = lerp(0.045, 0.015, flat);
        pose.th = lerp(0.03, 0.013, flat);
        const fall = shut * shut * (3 - 2 * shut);
        pose.shut = shut < 1 ? fall * (1 + 0.0) : 1;
        pose.curl = -0.95 * sin(PI * shut) * (1 - shut * 0.35) - 0.05 * (1 - smooth(shut)) + (calm ? 0 : sin(t * 0.8) * 0.025 * (1 - smooth(shut)));
        pose.press = hit > 0 ? 0.13 * exp(-hit * 1.3) * cos(hit * 2.6) * (1 - flat) : 0;
        pose.f1 = e1 * PI * 0.985; pose.f2 = e2 * PI * 0.975;
        pose.flat1 = 1 - 0.5 * e2 * e1; pose.flat2 = 1 - 0.35 * eh;
        pose.half = eh * lerp(1.5, 1.36, clamp(spread)); pose.wing = max(0, spread) * 1.24;
        pose.flex = spread > 0 ? 0.05 + (calm ? 0 : 0.03 * sin(t * 1.15) * rest) + 0.12 * pulse(p, 0.73, 0.8, 0.84, 0.95) : 0;
        paper.update();
        pu.shut.value = smooth(shut); pu.folded.value = e2;
        pu.inner.value = light * 0.8 + 0.1 * (1 - smooth(shut)) + pulse(p, 0.3, 0.37, 0.42, 0.52) * 0.45 + pulse(p, 0.6, 0.67, 0.69, 0.75) * 0.35;
        pu.spot.value = lerp(spot, 0, smooth(shut));

        /* where it is */
        const windup = pulse(p, 0.71, 0.745, 0.745, 0.78);
        route(p, t, at);
        const bob = (calm ? 0 : sin(t * 0.9) * 0.07) * (1 - away);
        craft.position.copy(at);
        craft.position.y += bob - squash * 1.2 - (hit > 0 ? 0.1 * exp(-hit * 1.1) * cos(hit * 2.4) * (1 - flat) : 0) + 0.25 * smooth(seg(p, 0.6, 0.7)) * (1 - smooth(seg(p, 0.74, 0.8)));
        craft.position.x -= windup * 0.4;
        const s = 0.88 * lerp(1, 0.96, rest);
        body.scale.set(s * (1 + squash * 0.35), s * (1 - squash * 0.8), s);
        const tilt = smooth(seg(p, ...T.tilt));
        eul.set(lerp(-0.1 + lean, -0.8, tilt), lerp(0.16, 0.3, tilt) + (calm ? 0 : sin(t * 0.5) * 0.04) * (1 - away), lerp(lean, 0.06, tilt), 'YXZ');
        qFold.setFromEuler(eul);
        qFold.multiply(spin.setFromAxisAngle(X.set(1, 0, 0), -0.06 * smooth(seg(p, 0.62, 0.71))));
        if (away > 0) {
          // point along the flight, lean into the turn
          const h = 0.006, w = 1 - rest * 0.98;
          route(p - h, t, a0); route(p + h, t, a1);
          const c = along(p);
          ROUTE.getTangentAt(clamp(c - 0.03), a0); ROUTE.getTangentAt(clamp(c + 0.03), a1);
          f.copy(a0).add(a1).normalize();
          acc.copy(a1).sub(a0).multiplyScalar(4.2 * (1 - rest));
          swing(t + 0.05, a1); swing(t - 0.05, a0);
          a1.sub(a0).multiplyScalar(10); // speed of the drift
          f.lerp(tan.copy(AHEAD).multiplyScalar(WIND * 1.25).add(a1).normalize(), rest).normalize();
          swing(t + 0.5, a1); swing(t - 0.5, a0); swing(t, X);
          acc.addScaledVector(a1.add(a0).addScaledVector(X, -2), rest * 3.4);
          f.y += lerp(0.05, 0.3, rest); f.normalize(); // nose up a little, so the wings show
          sideways.crossVectors(f, up.set(0, 1, 0)).normalize();
          const bank = clamp(acc.dot(sideways), -1.05, 1.05) + rest * 0.34;
          if (wantRoll) { wantRoll = false; if (t - rolled > 1.6) rolled = t; }
          const roll = t - rolled < 1.6 ? inOut(clamp((t - rolled) / 1.6)) * PI * 2 : 0;
          up.crossVectors(sideways, f).normalize();
          Z.copy(up).multiplyScalar(cos(bank + roll)).addScaledVector(sideways, sin(bank + roll));
          Y.crossVectors(Z, f);
          basis.makeBasis(f, Y, Z);
          qFly.setFromRotationMatrix(basis);
          w; qFold.slerp(qFly, smooth(seg(p, T.go[0], T.go[0] + 0.07)));
        }
        craft.quaternion.copy(qFold);
        touch.scale.set(1, 1, lerp(1, 1.3, away));

        /* the seal rides on the paper */
        seal.visible = stamp > 0;
        if (seal.visible) {
          const o = paper.place(0, TIP, 3); X.set(o.x, o.y, o.z);
          const b = paper.place(0.1, TIP, 3); Y.set(b.x, b.y, b.z).sub(X).normalize();
          const c = paper.place(0, TIP - 0.1, 3); Z.set(c.x, c.y, c.z).sub(X).normalize().negate();
          up.crossVectors(Y, Z).normalize(); Z.crossVectors(up, Y);
          basis.makeBasis(Y, Z, up);
          seal.quaternion.setFromRotationMatrix(basis);
          const come = seg(stamp, 0, 0.62), left = 1 - come * come * come;
          seal.position.copy(X).addScaledVector(up, pose.th / 2 + left * 3.4);
          seal.position.x += left * 1.5; seal.position.y += left * 1.7;
          seal.quaternion.multiply(spin.setFromAxisAngle(a0.set(0.4, 1, 0.3).normalize(), left * 1.5));
          const wax = hit > 0 ? 1 + 0.1 * exp(-hit * 1.6) * cos(hit * 3) : 1.0;
          const k = smooth(clamp(come * 4)) * lerp(1.12, 1, clamp(hit));
          seal.scale.set(k * wax, k * wax, k * lerp(1, 0.8, flat) * (hit > 0 ? 1 - 0.25 * exp(-hit * 1.6) : 1));
        }
        sparks.material.uniforms.from.value[6].set(0, TIP * s, 0.5).applyQuaternion(craft.quaternion).add(craft.position);

        /* keepsakes in orbit, then in they go */
        const turn = calm ? 0.35 : t * 0.13 + 0.35;
        things.forEach((m, i) => {
          const g = seg(p, DROP + i * GAP, DROP + i * GAP + LONG), h = HOLD[i];
          m.visible = g < 0.93;
          if (!m.visible) return;
          // Which one goes next is always the one coming round the front.
          const come = smooth(clamp(g / 0.62)), a = turn - i * (PI / 3) + come * 2.3 + 0.7, rx = lerp(3.45, 0, come ** 1.4), rz = lerp(2.3, 0, come ** 1.4);
          const mouth = (i % 2 ? 1 : -1) * 0.35;
          const drop = seg(g, 0.6, 0.93), y0 = 0.72 - 1.75 * sin(a) + 0.35 * cos(a);
          m.position.set(cos(a) * rx + mouth * come, lerp(y0, 2.75, come) - 3.4 * drop * drop, sin(a) * rz + 0.14 * come);
          m.position.y += calm ? 0 : sin(t * 0.7 + i * 2) * 0.06 * (1 - come);
          const small = h.s * lerp(1.18, 0.62, come) * (1 - 0.25 * drop);
          m.scale.set(small * (1 - 0.12 * drop), small * (1 + 0.16 * sin(PI * drop)), small);
          const sway = calm ? 0 : sin(t * 0.55 + i * 1.3) * 0.22;
          m.rotation.set(h.rx + come * 0.5 * (i % 2 ? 1 : -1), h.ry + sway + come * 5.6, h.rz + come * 0.25);
          const spin0 = i === 4 && !calm ? t * 0.0 : 0; spin0;
          sparks.material.uniforms.from.value[i].set(mouth, 1.15, 0.2);
        });
        for (let i = 0; i < 6; i++) sparks.material.uniforms.from.value[i].set((i % 2 ? 1 : -1) * 0.3, 1.1, 0.25);
        sparks.visible = p > DROP && p < 0.52;

        /* light */
        hearth.position.set(spot, 0.75, 0.3).applyQuaternion(craft.quaternion).add(craft.position);
        hearth.intensity = (light * 3.2) * on;
        dawnLight.intensity = dawn * 2.1;
        dawnLight.position.copy(air.sun.value).multiplyScalar(60); dawnLight.position.y += 9;

        /* plane's shadow slides over the clouds */
        cu.shade.value.set(craft.position.x + 0.6, craft.position.z + 0.5, 2.1, 0.42);

        /* ribbon: where the plane has been, carried back by the wind */
        ribbon.visible = away > 0.01;
        if (ribbon.visible) {
          camera(p, view); eye.copy(view.pos);
          const reach = lerp(0.22, 0.004, rest), secs = 5 * rest;
          const back = 0.95;
          const spotAt = (k, out) => {
            route(max(p - k * reach, T.go[0]), t - k * secs, out).addScaledVector(AHEAD, -WIND * k * secs);
            out.y -= k * k * 1.1 * rest;
            return out;
          };
          tan.set(1, 0, 0).applyQuaternion(craft.quaternion);
          for (let i = 0; i <= NR; i++) {
            const k = i / NR;
            if (!i) { spotAt(0, here); prev.copy(here); } else { prev.copy(here); here.copy(nextAt); }
            spotAt(min(1, (i + 1) / NR), nextAt);
            wide.subVectors(nextAt, prev);
            sideways.subVectors(eye, here).cross(wide);
            const len = sideways.length();
            const w = (0.05 + 0.12 * smooth(clamp(k * 5))) * (0.45 + 0.55 * abs(cos(k * 7 - t * 0.35))) * (1 + k * 0.6) * smooth(clamp((1 - k) * 6));
            sideways.multiplyScalar(len > 1e-7 ? w / len : 0);
            // leave from the tail, not from the middle of the wings
            const tail = (1 - k) ** 14 * back * 0, j = i * 6;
            a0.copy(here).addScaledVector(tan, -tail);
            rp[j] = a0.x + sideways.x; rp[j + 1] = a0.y + sideways.y; rp[j + 2] = a0.z + sideways.z;
            rp[j + 3] = a0.x - sideways.x; rp[j + 4] = a0.y - sideways.y; rp[j + 5] = a0.z - sideways.z;
          }
          rAt.needsUpdate = true;
          ribbon.material.uniforms.t.value = t;
          ribbon.material.uniforms.from.value.copy(craft.position);
          ribbon.material.uniforms.on.value = smooth(seg(away, 0.02, 0.15));
        }

        /* the sun as the paper sees it */
        camera(p, view);
        Z.copy(view.pos).sub(view.look).normalize(); X.crossVectors(up.set(0, 1, 0), Z).normalize(); Y.crossVectors(Z, X);
        const q = air.sun.value;
        pu.sunV.value.set(q.dot(X), q.dot(Y) + 0.12, q.dot(Z)).normalize();
        now;
      },
    };
  },
};
