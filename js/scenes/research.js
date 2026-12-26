// Research agent: loose documents settle into a wall, a sheet of light lifts facts out of them,
// every fact is checked against its source line, and only the ones that hold become the brief.
import { THREE, P, FONT, clamp, lerp, seg, smooth, inOut, outBack, outExpo, pulse, random, metal, glow, setGlow, many, mesh, box, roundedBox, stage, dust } from '../kit.js';
import { lean, TURN } from './skills.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const COLS = 7, ROWS = 4, DOCS = COLS * ROWS, SPARE = 12, SHEETS = DOCS + SPARE;
const DW = 1.02, DH = 1.36;
const FLOOR = 0.02;

/* ---------------- drawings ---------------- */

/** Twelve different page designs in one picture. */
function pageAtlas() {
  const c = document.createElement('canvas');
  c.width = c.height = 2048; // twice as fine as the drawing below counts
  const g = c.getContext('2d');
  g.scale(2, 2);
  const W = 256, H = 1024 / 3, r = random(21);
  const papers = ['#eef0fa', '#e4e9f6', '#f1ece0', '#e9e6f8', '#eef0fa', '#dfeaf2', '#f0eee8', '#e6e8f4', '#eceefa', '#efe6da', '#e2e6f5', '#eef1f8'];
  const inks = ['#5546ff', '#26304f', '#8a5a33', '#7a5cf0', '#1f7f97', '#2a86a0', '#394068', '#5b62a0', '#6a54e8', '#a0673a', '#2f3a6b', '#1f7f97'];
  for (let i = 0; i < 12; i++) {
    g.save();
    g.beginPath();
    g.rect((i % 4) * W, Math.floor(i / 4) * H, W, H);
    g.clip();
    g.translate((i % 4) * W, Math.floor(i / 4) * H);
    g.fillStyle = papers[i];
    g.fillRect(0, 0, W, H);
    const ink = inks[i];
    const bar = (x, y, w, h = 6, col = '#8b92b4') => { g.fillStyle = col; g.beginPath(); g.roundRect(x, y, w, h, Math.min(3, h / 2)); g.fill(); };
    const lines = (x, y, w, n, gap = 14, col) => { for (let k = 0; k < n; k++) bar(x, y + k * gap, w * (k === n - 1 ? 0.55 : 0.86 + r() * 0.14), 6, col); };
    const M = 24, IW = W - M * 2;
    switch (i % 6) {
      case 0: // report with a colour band
        bar(M, 24, IW, 58, ink); bar(M + 12, 40, 110, 10, '#ffffff'); bar(M + 12, 58, 70, 6, '#ffffffaa');
        lines(M, 102, IW, 6); [0.5, 0.8, 0.62, 1, 0.74].forEach((h, k) => bar(M + 8 + k * 40, 290 - h * 76, 26, h * 76, k === 3 ? ink : '#b9bfdb')); bar(M, 294, IW, 3, '#9aa1c4');
        break;
      case 1: // newspaper
        bar(M, 26, IW, 20, ink); bar(M, 54, IW, 2, ink); bar(M, 66, IW * 0.8, 12, '#3b4266'); lines(M, 96, 94, 14); bar(M + 112, 96, 96, 74, '#a8b0d2'); lines(M + 112, 184, 96, 8);
        break;
      case 2: // letter with a round stamp
        bar(M, 28, 60, 26, ink); lines(M + 128, 30, 80, 3, 11, '#a9aec8'); lines(M, 92, IW, 5); lines(M, 176, IW, 4); bar(M, 262, 70, 4, ink); bar(M, 276, 50, 5);
        g.strokeStyle = ink; g.globalAlpha = 0.75; g.lineWidth = 5; g.beginPath(); g.arc(188, 268, 30, 0, 7); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(188, 268, 21, 0, 7); g.stroke();
        g.translate(188, 268); g.rotate(-0.3); bar(-17, -4, 34, 8, ink);
        break;
      case 3: // table
        bar(M, 28, 130, 13, ink); bar(M, 50, 84, 6);
        for (let k = 0; k < 9; k++) { if (k % 2 === 0) bar(M, 76 + k * 25, IW, 25, k ? '#d3d8ec' : ink); const cc = k ? '#8088ad' : '#ffffff'; bar(M + 8, 85 + k * 25, 58 + r() * 20, 7, cc); bar(M + 112, 85 + k * 25, 34, 7, cc); bar(M + 164, 85 + k * 25, 34, 7, cc); }
        break;
      case 4: // web page print-out
        bar(M, 22, IW, 16, '#cbd1e8'); g.fillStyle = ink; g.beginPath(); g.arc(M + 11, 30, 4, 0, 7); g.fill(); bar(M, 50, IW, 84, ink); g.fillStyle = '#ffffff55'; g.beginPath(); g.moveTo(M, 134); g.lineTo(M + 74, 82); g.lineTo(M + 118, 112); g.lineTo(M + 160, 74); g.lineTo(M + IW, 134); g.fill();
        bar(M, 150, 150, 12, '#3b4266'); lines(M, 176, IW, 8);
        break;
      default: // memo with a line chart
        bar(M, 28, 9, 46, ink); bar(M + 20, 30, 130, 13, '#3b4266'); bar(M + 20, 54, 90, 6); lines(M, 92, IW, 5);
        bar(M, 172, IW, 90, '#cfd6ec'); g.strokeStyle = ink; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath(); [80, 58, 66, 38, 46, 18].forEach((y, k) => g[k ? 'lineTo' : 'moveTo'](M + 12 + k * 37, 172 + y)); g.stroke(); lines(M, 278, IW, 3);
    }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

/** What is printed on a fact: red channel = ink, green channel = accent. */
function mask(w, h, draw) {
  const c = document.createElement('canvas');
  const px = Math.min(420, 2048 / w);
  c.width = Math.round(w * px);
  c.height = Math.round(h * px);
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  g.scale(px, px);
  const pen = {
    g, w, h,
    bar(x, y, bw, bh = 0.075, accent = false, a = 1) { g.globalAlpha = a; g.fillStyle = accent ? '#0f0' : '#f00'; g.beginPath(); g.roundRect(x, y, bw, bh, Math.min(bh, bw) * 0.45); g.fill(); g.globalAlpha = 1; },
    dot(x, y, r, accent = false) { g.fillStyle = accent ? '#0f0' : '#f00'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); },
    text(s, x, y, size, align = 'left', weight = 700) { g.fillStyle = '#f00'; g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, x, y); },
  };
  draw(pen);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 16;
  return t;
}

/* ---------------- surfaces ---------------- */

const shared = { uT: { value: 0 }, uScan: { value: -9 }, uScanOn: { value: 0 } };

const BEND_HEAD = `#include <common>
  attribute vec2 aCell; attribute vec4 aBend; uniform float uT;
  float bendZ(vec2 q){ return aBend.x*q.x*q.x + aBend.y*q.x*q.y + aBend.z*q.y*q.y + aBend.w*.045*sin(q.x*4.+q.y*3.+uT*2.6+aCell.x*2.+aCell.y); }
  vec2 bendD(vec2 q){ float c=aBend.w*.045*cos(q.x*4.+q.y*3.+uT*2.6+aCell.x*2.+aCell.y); return vec2(2.*aBend.x*q.x+aBend.y*q.y+4.*c, aBend.y*q.x+2.*aBend.z*q.y+3.*c); }`;

function paperMaterials(map) {
  const face = new THREE.MeshStandardMaterial({ map, roughness: 0.82, metalness: 0, envMapIntensity: 0.55 });
  face.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `${BEND_HEAD}\nvarying float vX;`)
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vec2(uv.x + aCell.x, uv.y + aCell.y) / vec2(4., 3.);')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize(objectNormal - vec3(bendD(position.xy) * objectNormal.z, 0.));')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += bendZ(position.xy); vX = (instanceMatrix * vec4(transformed, 1.)).x;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vX; uniform float uScan, uScanOn;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float q = vX - uScan;
        totalEmissiveRadiance += vec3(.10,.62,.80) * diffuseColor.rgb * uScanOn * (exp(-q*q*60.)*.95 + (q < 0. ? exp(q*1.5)*.42 : 0.));`)
      .replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, vMapUv, -.6);');
  };
  lean(face);
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (s) => {
    s.uniforms.uT = shared.uT;
    s.vertexShader = s.vertexShader.replace('#include <common>', BEND_HEAD).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += bendZ(position.xy);');
  };
  return { face, depth };
}

function sheetGeometry() {
  const g = new THREE.BoxGeometry(DW, DH, 0.022, 10, 12, 1);
  const uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) if (n.getZ(i) < 0.5) uv.setXY(i, 0.03, 0.5); // edges and backs are blank paper
  return g;
}

const SHARD_HEAD = `#include <common>
  attribute vec3 aC, aS; uniform float uCrack, uFall, uFloor;
  mat3 turn(float x, float z){ float a=cos(x),b=sin(x),c=cos(z),d=sin(z); return mat3(1.,0.,0., 0.,a,b, 0.,-b,a) * mat3(c,d,0., -d,c,0., 0.,0.,1.); }
  float landing(){ return sqrt(max(aC.y - uFloor - .06, .01) / 3.); }
  float flight(){ return clamp(uFall - aS.z * .5, 0., landing()); }
  mat3 tumble(){ float k = flight() / landing(); return turn(k * (-1.5708 + 6.2832 * floor(aS.x * 3. - 1.)), k * (aS.y - .5) * 7.); }`;
const SHARD_BODY = `float f = flight(); vec3 off = position - aC;
  transformed = tumble() * (off * (1. - .10 * uCrack)) + aC * vec3(1. + .05 * uCrack, 1. + .07 * uCrack, 1.) + vec3((aS.x - .5) * 1.5 * f, -3. * f * f, (aS.y - .15) * 1.7 * f + (aS.z - .5) * .16 * uCrack);`;

function factMaterial(w, h, a, b, shards) {
  const u = {
    uA: { value: a }, uB: { value: b ?? a }, uSwap: { value: 0 }, uSize: { value: new THREE.Vector2(w, h) },
    uBody: { value: new THREE.Color() }, uInk: { value: new THREE.Color() }, uAccent: { value: new THREE.Color() }, uLift: { value: 0 },
    uCrack: { value: 0 }, uFall: { value: 0 }, uFloor: { value: -4 },
  };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.02, envMapIntensity: 0.8 });
  m.customProgramCacheKey = () => (shards ? 'fact-shards' : 'fact');
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `${shards ? SHARD_HEAD : '#include <common>'}\nvarying vec2 vP; varying float vF; uniform vec2 uSize;`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${shards ? 'objectNormal = tumble() * objectNormal;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvP = position.xy / uSize + .5; vF = step(.7, normal.z);\n${shards ? SHARD_BODY : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vP; varying float vF; uniform sampler2D uA, uB; uniform vec3 uBody, uInk, uAccent; uniform float uSwap, uLift;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 mk = mix(texture2D(uA, vP, -.6).rg, texture2D(uB, vP, -.6).rg, uSwap) * step(.5, vF);
        diffuseColor.rgb = mix(mix(uBody, uInk, mk.r), uAccent, mk.g);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uLift;');
  };
  lean(m);
  m.u = u;
  return m;
}
function shardDepth(u) {
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  d.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', SHARD_HEAD).replace('#include <begin_vertex>', `#include <begin_vertex>\n${SHARD_BODY}`);
  };
  return d;
}

/** A slab cut into irregular convex pieces (nearest-point cells), as one geometry. */
function shardGeometry(w, h, d, n, seed) {
  const r = random(seed);
  const sites = Array.from({ length: n }, (_, i) => [((i + 0.5) / n - 0.5) * w + (r() - 0.5) * w * 0.2, (r() - 0.5) * h]);
  const pos = [], nor = [], cen = [], sd = [];
  sites.forEach(([sx, sy], i) => {
    let poly = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
    sites.forEach(([ox, oy], j) => {
      if (i === j) return;
      const nx = ox - sx, ny = oy - sy, c = (nx * (ox + sx) + ny * (oy + sy)) / 2;
      const side = (q) => q[0] * nx + q[1] * ny - c;
      const out = [];
      poly.forEach((a, k) => {
        const b = poly[(k + 1) % poly.length], da = side(a), db = side(b);
        if (da <= 0) out.push(a);
        if (da * db < 0) { const t = da / (da - db); out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]); }
      });
      poly = out;
    });
    if (poly.length < 3) return;
    const cx = poly.reduce((s, q) => s + q[0], 0) / poly.length, cy = poly.reduce((s, q) => s + q[1], 0) / poly.length;
    const s3 = [r(), r(), r()], z = d / 2;
    const push = (x, y, zz, nx, ny, nz) => { pos.push(x, y, zz); nor.push(nx, ny, nz); cen.push(cx, cy, 0); sd.push(...s3); };
    poly.forEach((a, k) => {
      const b = poly[(k + 1) % poly.length];
      push(cx, cy, z, 0, 0, 1); push(...a, z, 0, 0, 1); push(...b, z, 0, 0, 1);
      push(cx, cy, -z, 0, 0, -1); push(...b, -z, 0, 0, -1); push(...a, -z, 0, 0, -1);
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l;
      push(...a, z, nx, ny, 0); push(...a, -z, nx, ny, 0); push(...b, -z, nx, ny, 0);
      push(...a, z, nx, ny, 0); push(...b, -z, nx, ny, 0); push(...b, z, nx, ny, 0);
    });
  });
  const g = new THREE.BufferGeometry();
  [['position', pos], ['normal', nor], ['aC', cen], ['aS', sd]].forEach(([k, v]) => g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3)));
  return g;
}

/** Glowing threads whose two ends can move: one draw call for all of them, one for their halo. */
function threads(count) {
  const tube = new THREE.CylinderGeometry(1, 1, 1, 6, 44, true);
  const g = new THREE.InstancedBufferGeometry();
  g.index = tube.index;
  g.setAttribute('position', tube.attributes.position);
  g.instanceCount = count;
  const attr = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(count * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const A = { a0: attr(3), a1: attr(3), a2: attr(3), a3: attr(3), aFx: attr(3), aCol: attr(3) };
  Object.entries(A).forEach(([k, v]) => g.setAttribute(k, v));
  const make = (radius, halo) => {
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: !halo, toneMapped: false, blending: halo ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { R: { value: radius } },
      vertexShader: `attribute vec3 a0,a1,a2,a3,aFx,aCol; uniform float R; varying float s; varying vec3 fx,col; varying float rim;
        void main(){ s=position.y+.5; fx=aFx; col=aCol; float i=1.-s;
        vec3 c=i*i*i*a0+3.*i*i*s*a1+3.*i*s*s*a2+s*s*s*a3; vec3 T=normalize(3.*i*i*(a1-a0)+6.*i*s*(a2-a1)+3.*s*s*(a3-a2)+vec3(1e-4));
        vec3 N=normalize(cross(T,vec3(.13,.98,.11))); vec3 B=cross(T,N); vec3 o=N*position.x+B*position.z;
        vec4 q=modelViewMatrix*vec4(c+o*R,1.); rim=abs(normalize(normalMatrix*o).z); gl_Position=projectionMatrix*q; }`,
      fragmentShader: `varying float s,rim; varying vec3 fx,col; void main(){ if(s>fx.x||fx.y<.01) discard;
        float d=fract(s*3.-fx.z); float run=smoothstep(.7,1.,d); float tip=smoothstep(.10,0.,fx.x-s)*step(fx.x,.995);
        ${halo ? 'gl_FragColor=vec4(col*(.5+run+tip*2.),fx.y*rim*rim*.22);' : 'gl_FragColor=vec4(col*(.85+run*.9+tip*1.6),fx.y);'} }`,
    });
    const o = new THREE.Mesh(g, m);
    o.frustumCulled = false;
    return o;
  };
  const group = new THREE.Group();
  group.add(make(0.03, false), make(0.13, true));
  return {
    group,
    put(i, a, b, bow, flow, alpha, shift, color) {
      A.a0.setXYZ(i, a.x, a.y, a.z);
      A.a1.setXYZ(i, a.x + (b.x - a.x) * 0.1, a.y + bow * 0.5, a.z + (b.z - a.z) * 0.55 + 0.25);
      A.a2.setXYZ(i, b.x + (a.x - b.x) * 0.35, b.y + bow, b.z - (b.z - a.z) * 0.25);
      A.a3.setXYZ(i, b.x, b.y, b.z);
      A.aFx.setXYZ(i, flow, alpha, shift);
      A.aCol.setXYZ(i, color.r, color.g, color.b);
    },
    done() { for (const k in A) A[k].needsUpdate = true; },
  };
}

/* ---------------- the facts ---------------- */

const W = 3.56, HW = 1.76;
const chart = (p) => { [0.35, 0.55, 0.48, 0.8].forEach((v, k) => p.bar(0.16 + k * 0.2, p.h - 0.16 - v * 0.62, 0.13, v * 0.62, k === 3)); p.bar(1.05, 0.26, 0.3, 0.1); p.bar(1.05, 0.46, 0.48, 0.07, false, 0.5); p.bar(1.05, 0.62, 0.48, 0.07, false, 0.5); };
const people = (p) => { [0.3, 0.62, 0.94].forEach((x, k) => { p.dot(x, 0.28, 0.1, k === 1); p.bar(x - 0.13, 0.42, 0.26, 0.17, k === 1); }); p.bar(0.16, 0.72, 1.2, 0.075, false, 0.55); };
const list = (p) => { [0.2, 0.42, 0.64].forEach((y, k) => { p.dot(0.24, y + 0.04, 0.055, true); p.bar(0.4, y, [1.0, 0.8, 0.92][k], 0.08, false, k ? 0.55 : 1); }); };
const place = (p) => { const g = p.g; g.fillStyle = '#0f0'; g.beginPath(); g.arc(0.36, 0.36, 0.17, Math.PI * 0.9, Math.PI * 2.1); g.lineTo(0.36, 0.74); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.arc(0.36, 0.35, 0.065, 0, 7); g.fill(); p.bar(0.7, 0.24, 0.6, 0.1); p.bar(0.7, 0.45, 0.62, 0.07, false, 0.5); p.bar(0.7, 0.6, 0.5, 0.07, false, 0.5); };
const steps = (p) => { p.bar(0.2, 0.33, 2.7, 0.035, false, 0.45); [0.3, 1.1, 1.9, 2.8].forEach((x, k) => { p.dot(x, 0.35, 0.085, k === 3); p.bar(x - 0.12, 0.52, 0.46, 0.065, false, 0.5); p.bar(x - 0.12, 0.13, 0.3, 0.07); }); };
const quote = (p) => { p.bar(0.16, 0.13, 0.06, p.h - 0.26, true); p.bar(0.36, 0.15, 2.4, 0.08); p.bar(0.36, 0.31, 1.7, 0.07, false, 0.5); };
const money = (s) => (p) => p.text(s, 0.2, p.h * 0.53, 0.5, 'left', 760);
const verdict = (s) => (p) => p.text(s, p.w / 2, p.h * 0.53, 0.37, 'center', 720);

// tile: place on the finished page. src: [column,row,line height on that page]. at: where it hovers. size: how big while hovering.
const FACTS = [
  { w: HW, h: 0.96, draw: chart, tile: [-0.9, 0.25], src: [0, 1, 0.3], at: [-2.75, 5.35, 2.0], size: 0.86, bow: 0.3 },
  { w: W, h: 0.71, draw: steps, tile: [0, -0.625], src: [0, 0, 0.55], at: [0.1, 5.5, 1.7], size: 0.6, bow: 0.35 },
  { w: HW, h: 0.96, draw: people, tile: [0.9, 0.25], src: [6, 1, 0.25], at: [2.85, 5.35, 2.0], size: 0.86, bow: 0.3 },
  { w: HW, h: 0.91, draw: place, tile: [-0.9, -1.475], src: [0, 2, -0.2], at: [-2.75, 1.2, 2.2], size: 0.86, bow: -0.2 },
  { w: W, h: 0.51, draw: quote, tile: [0, -2.225], src: [0, 3, -0.5], at: [0, 1.05, 2.0], size: 0.62, bow: -0.35 },
  { w: HW, h: 0.91, draw: list, tile: [0.9, -1.475], src: [6, 2, -0.1], at: [2.85, 1.2, 2.2], size: 0.86, bow: -0.2 },
  { w: W, h: 0.91, draw: money('₹1,248 crore'), tile: [0, 1.225], src: [5, 0, -0.25], at: [1.25, 3.95, 1.7], size: 0.52, duel: [1.6, 3.3, 3.6, -0.42], bow: 0.9 },
  { w: W, h: 0.91, draw: money('₹1,428 crore'), src: [1, 0, -0.3], at: [-1.2, 3.95, 1.7], size: 0.52, duel: [-1.6, 3.3, 3.6, 0.42], why: 'clashes with the company’s own filing, which outranks it, so it loses.', fail: 0.636, breaks: 0.668, falls: 0.71 },
  { w: 2.5, h: 0.86, draw: list, verdict: 'Out of date', why: 'comes from an old document, so it is not used as current.', src: [1, 2, 0.2], at: [-2.7, 2.72, 2.3], size: 0.74, fail: 0.516, breaks: 0.558, falls: 0.572 },
  { w: 3.2, h: 0.86, draw: chart, verdict: 'Wrong company', why: 'is about a different company, so it is thrown out.', src: [5, 3, 0.35], at: [2.55, 2.72, 2.3], size: 0.68, fail: 0.524, breaks: 0.566, falls: 0.582 },
];
const KEEP = 7, DEPTH = 0.17;
const STAYS = 'has a matching quote in its source, so it stays.';

export default {
  id: 'research',
  side: 'right',
  mood: { bg: 0x080b1f, key: 0xf3f2ff, keyPower: 2.1, keyAt: [-6, 11, 11], rim: P.cyan, rimPower: 2.6, rimAt: [8, 6, -9], fill: 0.42, fogNear: 17, fogFar: 42, bloom: 0.42, exposure: 1.0 },

  create() {
    const group = new THREE.Group();
    const ground = stage(17, 0x10142e, { grid: 1.4 });
    lean(ground.material, true);
    group.add(ground);
    const haze = new THREE.Mesh(new THREE.PlaneGeometry(34, 20), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 u; void main(){ u=uv-.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 u; void main(){ float a=exp(-dot(u*vec2(4.2,4.6),u*vec2(4.2,4.6))); float edge=smoothstep(.5,.3,abs(u.x))*smoothstep(.5,.3,abs(u.y));
        gl_FragColor=vec4(mix(vec3(.10,.10,.42),vec3(.04,.24,.36),clamp(u.x*2.2+.5,0.,1.))*a*edge*.5,1.); }`,
    }));
    haze.position.set(0, 4.4, -6);
    haze.renderOrder = -2;
    group.add(haze);
    const motes = dust(150, [16, 8, 12]);
    group.add(motes);
    const r = random(5);

    /* papers */
    const { face, depth } = paperMaterials(pageAtlas());
    const sheet = sheetGeometry();
    const cells = new Float32Array(SHEETS * 2);
    const bend = new THREE.InstancedBufferAttribute(new Float32Array(SHEETS * 4), 4);
    bend.setUsage(THREE.DynamicDrawUsage);
    sheet.setAttribute('aBend', bend);
    const papers = many(sheet, face, SHEETS, { colors: true });
    papers.customDepthMaterial = depth;
    papers.renderOrder = 1; // after everything that stands in front of the wall
    group.add(papers);
    const sources = new Set(FACTS.slice(0, KEEP).map((f) => f.src[1] * COLS + f.src[0]));
    const docs = Array.from({ length: SHEETS }, (_, i) => {
      const spare = i >= DOCS;
      const j = spare ? Math.floor(((i - DOCS) * DOCS) / SPARE) + 1 : i;
      const col = j % COLS, row = Math.floor(j / COLS), th = (col - 3) * 0.118;
      const k = Math.floor(r() * 12);
      cells.set([k % 4, 2 - Math.floor(k / 4)], i * 2);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -th, (r() - 0.5) * (spare ? 0.34 : 0.05)));
      return {
        i, col, row, spare, source: !spare && sources.has(j),
        home: V(Math.sin(th) * 10, 5.42 - row * 1.47, 10 - Math.cos(th) * 10 - (spare ? 0.07 : 0)), homeQ: q,
        ang: r() * 6.283, rad: 1.3 + Math.sqrt(r()) * 3.1, y: 0.9 + ((i * 0.618) % 1) * 5.6, speed: 0.16 + r() * 0.1, bob: r() * 6.283,
        ax: V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), spin: (r() < 0.5 ? -1 : 1) * (0.25 + r() * 0.45), turn: r() * 6.283,
        b: [(r() < 0.5 ? -1 : 1) * (0.28 + r() * 0.35), (r() - 0.5) * 0.55, (r() - 0.5) * 0.3], tone: 0.95 + r() * 0.12,
        wait: (col / COLS) * 0.034 + (row / ROWS) * 0.014 + r() * 0.012 + (spare ? 0.005 : 0),
        pos: V(), quat: new THREE.Quaternion(), mat: new THREE.Matrix4(),
      };
    });
    sheet.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2));

    /* the lit lines on the pages */
    const marks = many(roundedBox(0.8, 0.085, 0.03, 0.015, 2), new THREE.MeshBasicMaterial({ toneMapped: false }), FACTS.length, { shadow: false, colors: true });
    group.add(marks);

    /* the scanner: a sheet of light held between two rails */
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 6.7, 1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
      uniforms: { a: { value: 0 }, t: shared.uT },
      vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 u; uniform float a,t; void main(){ float e=smoothstep(0.,.10,u.x)*smoothstep(1.,.55,u.x);
        float l=.72+.28*sin(u.y*150.-t*5.); float ends=pow(abs(u.y-.5)*2.,7.); float core=exp(-pow((u.x-.36)*20.,2.));
        gl_FragColor=vec4(vec3(.10,.66,.88)*(l*.36+ends*.5+core*.25),a*e); }`,
    }));
    beam.rotation.y = -Math.PI / 2;
    beam.renderOrder = 4;
    const rails = many(roundedBox(0.17, 0.15, 5.0, 0.06, 3), metal(0x8f97c6, 0.3), 2);
    const strips = many(roundedBox(0.07, 0.03, 4.7, 0.012, 2), glow(P.cyan, 2.1), 2, { shadow: false });
    group.add(beam, rails, strips);
    const lamp = new THREE.PointLight(P.cyan, 0, 7, 1.6);
    group.add(lamp);

    /* facts */
    const facts = FACTS.map((f, i) => {
      const a = mask(f.w, f.h, f.draw);
      const b = f.verdict ? mask(f.w, f.h, verdict(f.verdict)) : a;
      const m = mesh(roundedBox(f.w, f.h, DEPTH, 0.05, 3), factMaterial(f.w, f.h, a, b, false));
      group.add(m);
      const o = { ...f, i, m, ok: i < KEEP, at: V(...f.at), doc: docs[f.src[1] * COLS + f.src[0]], from: V(), tie: V(), e: 0, u: [m.material.u], phase: i * 1.7 };
      if (!o.ok) {
        const mat = factMaterial(f.w, f.h, a, b, true);
        mat.side = THREE.DoubleSide;
        o.sh = mesh(shardGeometry(f.w, f.h, DEPTH, 13, 31 + i), mat);
        o.sh.customDepthMaterial = shardDepth(mat.u);
        o.sh.frustumCulled = false;
        o.u.push(mat.u);
        group.add(o.sh);
      }
      m.userData.fact = o;
      return o;
    });
    const order = [4, 3, 5, 1, 0, 2, 6]; // the page builds from the bottom up
    const lines = threads(KEEP);
    group.add(lines.group);

    /* pass marks */
    const tick = new THREE.Shape();
    [[-0.5, 0.02], [-0.34, 0.2], [-0.12, -0.03], [0.36, 0.46], [0.53, 0.29], [-0.12, -0.38]].forEach(([x, y], k) => tick[k ? 'lineTo' : 'moveTo'](x, y));
    const tickG = new THREE.ExtrudeGeometry(tick, { depth: 0.16, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 });
    const discG = new THREE.CylinderGeometry(1, 1, 0.3, 32).rotateX(Math.PI / 2);
    const discs = many(discG, new THREE.MeshStandardMaterial({ color: 0x23a86d, roughness: 0.35, emissive: P.green, emissiveIntensity: 0.32 }), KEEP, { shadow: false });
    const ticks = many(tickG, new THREE.MeshBasicMaterial({ color: 0xffffff }), KEEP, { shadow: false });
    group.add(discs, ticks);

    /* the brief */
    const page = new THREE.Group();
    page.position.set(0, 2.92, 3.0);
    const back = box(3.78, 5.2, 0.12, lean(new THREE.MeshStandardMaterial({ color: 0xc3c8e6, roughness: 0.5 })), { r: 0.06 });
    back.receiveShadow = false; // the pieces sit almost on it, so their shadows would only speckle
    const titleMask = mask(W, 0.76, (p) => { p.text('Company brief', 0.2, 0.41, 0.42, 'left', 780); p.bar(0.2, 0.69, 3.16, 0.03, true); });
    const title = mesh(roundedBox(W, 0.76, DEPTH, 0.05, 3), factMaterial(W, 0.76, titleMask, null, false));
    const plinth = box(4.5, 0.3, 1.5, lean(new THREE.MeshStandardMaterial({ color: 0x1a1e42, roughness: 0.2, metalness: 0.1, envMapIntensity: 1.4 })), { r: 0.1 });
    const edge = box(4.1, 0.035, 0.03, glow(P.cyan, 1.5), { r: 0.012, shadow: false });
    page.add(back, title);
    group.add(page, plinth, edge);
    const burst = new THREE.Mesh(new THREE.PlaneGeometry(9, 10.5), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { k: { value: 0 } },
      vertexShader: 'varying vec2 u; void main(){ u=(uv-.5)*vec2(9.,10.5); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 u; uniform float k; void main(){ vec2 q=abs(u)-vec2(1.8,2.5); float d=length(max(q,0.))+min(max(q.x,q.y),0.);
        float ring=exp(-pow((d-k*1.7)*7.,2.))*(1.-k)*step(.001,k); float halo=exp(-max(d,0.)*1.9)*step(0.,d)*.16*smoothstep(0.,.25,k);
        gl_FragColor=vec4(mix(vec3(.25,.8,1.),vec3(.6,.55,1.),clamp(d,0.,1.)),1.)*(ring*.9+halo); }`,
    }));
    burst.renderOrder = -1;
    page.add(burst);
    burst.position.z = -0.12;

    /* scratch */
    const q1 = new THREE.Quaternion(), e1 = new THREE.Euler(), v1 = V(), v2 = V(), v3 = V(), one = V(1, 1, 1), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), scl = V();
    const cRaw = new THREE.Color(0x3b3aa6), cPaper = new THREE.Color(0xf6f7ff), cInk = new THREE.Color(0x1b2046), cWhite = new THREE.Color(0xf4f5ff), cGrey = new THREE.Color(0x565b78), cCoral = new THREE.Color(P.coral).multiplyScalar(0.92), cDeep = new THREE.Color(0x3a0f0a), cCyan = new THREE.Color(P.cyan), cViolet = new THREE.Color(0x6a58ff), cGreen = new THREE.Color(P.green), col = new THREE.Color();
    title.material.u.uBody.value.copy(cPaper);
    title.material.u.uInk.value.copy(cInk);
    title.material.u.uAccent.value.copy(cViolet);

    return {
      group,
      hits: facts.map((f) => f.m),
      describe(hit) {
        const f = hit.object.userData.fact;
        return f && f.m.visible && f.judged ? `This fact ${f.ok ? STAYS : f.why}` : null;
      },

      update({ p, t }) {
        motes.tick(t);
        TURN.value = (TURN.value + 0.618034) % 1;
        shared.uT.value = t;

        /* scanner */
        const run = seg(p, 0.262, 0.405);
        const scan = lerp(-5.3, 5.3, lerp(run, smooth(run), 0.5));
        const on = pulse(p, 0.25, 0.275, 0.4, 0.425);
        shared.uScan.value = scan;
        shared.uScanOn.value = on;
        beam.visible = rails.visible = strips.visible = on > 0.002;
        beam.material.uniforms.a.value = on;
        beam.position.set(scan, 3.25, 0.85);
        const open = 3.42 + (1 - on) * 3;
        for (let k = 0; k < 2; k++) {
          const y = 3.25 + (k ? -1 : 1) * open;
          rails.put(k, { x: scan, y: Math.max(y, -0.2), z: 0.85 });
          strips.put(k, { x: scan, y: Math.max(y, -0.2) + (k ? 0.08 : -0.08), z: 0.85 });
        }
        rails.done(); strips.done();

        const build = smooth(seg(p, 0.745, 0.8));
        const snap = seg(p, 0.892, 0.905);
        const after = seg(p, 0.9, 0.955);

        lamp.color.copy(cCyan);
        lamp.position.set(on > 0.01 ? scan : 0, on > 0.01 ? 3.2 : 3, on > 0.01 ? 1.6 : 1.4);
        lamp.intensity = on * 5 + smooth(snap) * lerp(20, 6, after);

        /* papers: vortex -> wall */
        const hero = seg(p, 0.86, 0.91);
        const quiet = smooth(seg(p, 0.47, 0.54));
        for (const d of docs) {
          const k = seg(p, 0.035 + d.wait, 0.112 + d.wait);
          const e = inOut(k);
          const a = d.ang + t * d.speed + p * 7;
          const w = 1 - 0.25 * smooth(k);
          v1.set(Math.cos(a) * d.rad * 1.12 * w, d.y + Math.sin(t * 0.5 + d.bob) * 0.22, Math.sin(a) * d.rad * w * 0.95 + 0.3);
          q1.setFromAxisAngle(d.ax, d.turn + t * d.spin + p * 9 * Math.sign(d.spin));
          // Each sheet overshoots toward the viewer, then presses back into its slot.
          v2.copy(d.home);
          v2.z += Math.sin(clamp(k * 1.05) * Math.PI) * 1.5 - Math.sin(seg(k, 0.8, 1) * Math.PI) * 0.16;
          v2.z += Math.sin(t * 0.8 + d.col * 0.7 + d.row * 0.5) * 0.035;
          // For the last act the wall opens behind the page; pages nobody quoted fall back.
          const wide = 1 + build * 0.03;
          v2.x *= wide;
          v2.z += build * (Math.abs(d.col - 3) * 0.12 - (d.source ? 0.5 : 1.9));
          d.pos.lerpVectors(v1, v2, e);
          d.quat.copy(q1).slerp(d.homeQ, smooth(seg(k, 0.1, 0.95)));
          d.mat.compose(d.pos, d.quat, one);
          papers.setMatrixAt(d.i, d.mat);
          const loose = 1 - smooth(seg(k, 0.35, 1));
          const flick = Math.sin(seg(k, 0.75, 1) * Math.PI) * 0.35;
          bend.setXYZW(d.i, d.b[0] * (loose + 0.12) + flick * Math.sign(d.b[0]), d.b[1] * (loose + 0.12), d.b[2] * (loose + 0.1), loose + 0.12);
          const dim = lerp(1, d.source ? 0.7 : 0.26, quiet) * lerp(1, d.source ? 1.3 : 0.7, build);
          papers.setColorAt(d.i, col.setRGB(d.tone * dim * lerp(1, 0.86, quiet), d.tone * dim * lerp(1, 0.9, quiet), d.tone * dim * lerp(1, 1.12, quiet)));
        }
        bend.needsUpdate = true;
        papers.done();

        /* the page pieces that are not facts */
        const rise = outBack(seg(p, 0.745, 0.785), 1.1);
        plinth.position.set(0, lerp(-0.4, 0.15, rise), 3.0);
        edge.position.set(0, plinth.position.y, 3.76);
        plinth.visible = edge.visible = page.visible = p > 0.744;
        const thump = Math.sin(snap * Math.PI) * 0.16;
        page.position.z = 3.0 + thump;
        page.position.y = 2.92;
        page.rotation.x = -0.035;
        const slam = snap * snap;
        back.position.set(0, 0, lerp(-1.6, -0.1, slam));
        back.scale.setScalar(lerp(0.86, 1, slam));
        back.visible = p > 0.86 && snap > 0;
        const drop = seg(p, 0.855, 0.895);
        title.position.set(0, lerp(5.2, 2.12, drop * drop * (3 - 2 * drop)) + (1 - snap) * 0.12, lerp(1.2, 0, smooth(drop)));
        title.rotation.x = Math.sin(drop * Math.PI) * -0.5;
        title.visible = drop > 0;
        title.material.u.uLift.value = 0.1 + hero * 0.1;
        burst.material.uniforms.k.value = after;
        page.updateMatrix();

        /* facts */
        for (const f of facts) {
          // 1. the line on its page
          v3.set(0.02, f.src[2], 0.05).applyMatrix4(f.doc.mat);
          f.from.copy(v3);
          const x0 = f.doc.home.x;
          const lit = smooth(seg(scan, x0 - 0.3, x0 + 0.25)) * (p > 0.25 ? 1 : 0);
          const lift = clamp((scan - Math.max(x0, f.at.x - 0.9)) / 2.6 + (p > 0.405 ? 1 : 0));
          const up = p > 0.25 ? outBack(lift, 1.2) : 0;
          // 2. up and out of the page
          const float = Math.sin(t * 0.9 + f.phase) * 0.055;
          v1.copy(f.from).lerp(f.at, up);
          v1.z = lerp(f.from.z + 0.05, f.at.z, up);
          v1.y += float * up;
          let size = lerp(0.42, f.size, smooth(lift)), ry = lerp(f.doc.col - 3, 0, smooth(lift)) * -0.118 + Math.sin(t * 0.6 + f.phase) * 0.05 * up, rx = Math.sin(lift * Math.PI) * -0.45;
          // 3. two figures square up
          if (f.duel) {
            const k = inOut(seg(p, 0.57, 0.618));
            const lean = pulse(p, 0.612, 0.626, 0.63, 0.645) * 0.24;
            v2.set(f.duel[0] - Math.sign(f.duel[0]) * lean, f.duel[1] + float * 0.6, f.duel[2]);
            v1.lerp(v2, k);
            size = lerp(size, 0.82, k);
            ry = lerp(ry, f.duel[3], k);
            if (f.ok) { // the winner takes the centre
              const c = inOut(seg(p, 0.7, 0.742));
              v1.x = lerp(v1.x, 0.35, c); v1.z += c * 0.25; ry = lerp(ry, 0, c); size = lerp(size, 0.94, c);
            }
          }
          const judge = f.ok ? (f.duel ? 0.632 : 0.505 + f.i * 0.009) : f.fail;
          const grown = f.ok ? inOut(seg(p, judge, judge + 0.035)) : 0;
          const pass = f.ok ? smooth(seg(p, judge + 0.028, judge + 0.045)) : 0;
          f.judged = p > judge + 0.03;
          size *= 1 + Math.sin(seg(p, judge + 0.026, judge + 0.055) * Math.PI) * (f.ok ? 0.09 : 0);
          // 4. home on the page
          let e = 0;
          if (f.ok) {
            const n = order.indexOf(f.i);
            const k = seg(p, 0.762 + n * 0.0125, 0.808 + n * 0.0125);
            e = inOut(k);
            v2.set(f.tile[0] * lerp(1.06, 1, snap), f.tile[1] * lerp(1.05, 1, snap), (1 - snap) * 0.05 + Math.sin(k * Math.PI) * 1.5 - Math.sin(seg(k, 0.82, 1) * Math.PI) * 0.12);
            v2.applyMatrix4(page.matrix);
            v1.lerp(v2, e);
            size = lerp(size, 1, e);
            ry = lerp(ry, 0, e) + Math.sin(e * Math.PI) * (f.at.x > 0 ? -0.7 : 0.7);
            rx = lerp(rx, page.rotation.x, e) + Math.sin(e * Math.PI) * 0.35;
          }
          const bad = f.ok ? 0 : smooth(seg(p, judge, judge + 0.02));
          const grey = f.ok ? 0 : smooth(seg(p, judge - 0.018, judge));
          f.m.position.copy(v1);
          f.m.rotation.set(rx, ry, f.ok ? 0 : Math.sin(seg(p, judge, judge + 0.03) * Math.PI * 5) * 0.035 * (1 - seg(p, judge, judge + 0.03)));
          f.m.scale.set(size, size, size * lerp(0.35, 1, smooth(lift)));
          const crack = f.ok ? 0 : outExpo(seg(p, f.breaks, f.breaks + 0.014));
          f.m.visible = p > 0.25 && lit > 0.02 && crack <= 0;
          f.m.layers.mask = f.m.visible ? 1 : 0; // hidden slabs must not catch the pointer
          for (const u of f.u) {
            u.uBody.value.copy(cRaw).lerp(cPaper, pass).lerp(cGrey, grey).lerp(cCoral, bad);
            u.uInk.value.copy(cWhite).lerp(cInk, seg(pass, 0.35, 0.6)).lerp(cDeep, f.ok ? 0 : seg(p, judge - 0.004, judge + 0.004));
            u.uAccent.value.copy(cCyan).lerp(cViolet, pass).lerp(cDeep, bad);
            u.uSwap.value = smooth(seg(p, judge, judge + 0.015)) * (f.verdict ? 1 : 0);
            u.uLift.value = lerp(0.35, f.ok ? 0.1 + hero * 0.1 : 0.1, Math.max(pass, bad)) + Math.sin(seg(p, judge + 0.026, judge + 0.06) * Math.PI) * 0.25 + bad * 0.12;
          }
          if (f.sh) {
            f.sh.visible = crack > 0;
            f.sh.position.copy(f.m.position); f.sh.rotation.copy(f.m.rotation); f.sh.scale.copy(f.m.scale);
            const u = f.u[1];
            u.uCrack.value = crack;
            u.uFall.value = seg(p, f.falls, f.falls + 0.055) * 2.6;
            u.uFloor.value = (FLOOR - v1.y) / size;
            u.uLift.value *= lerp(1, 0.25, seg(p, f.falls + 0.03, 0.8));
            u.uBody.value.multiplyScalar(lerp(1, 0.42, smooth(seg(p, 0.74, 0.8))));
          }

          // the lit line stays lit only while something stands on it
          const keepLit = lit * (1 - bad);
          m1.makeTranslation(0.02, f.src[2], 0.035).premultiply(f.doc.mat);
          m1.scale(scl.set(Math.max(keepLit, 1e-4), Math.max(keepLit, 1e-4), 1));
          marks.setMatrixAt(f.i, m1);
          marks.setColorAt(f.i, col.copy(cCyan).multiplyScalar(1.25 + 0.2 * Math.sin(t * 2 + f.phase)));

          if (f.ok) {
            // tether end: on the back while hovering, on the outer edge once it is part of the page
            const sideways = Math.sign(f.from.x - (f.tile[0] * e)) || 1;
            v2.set(sideways * f.w * 0.5 * smooth(e) + (1 - smooth(e)) * clamp((f.from.x - v1.x) / size, -f.w * 0.4, f.w * 0.4), 0, -DEPTH * 0.45);
            f.m.updateMatrix();
            v2.applyMatrix4(f.m.matrix);
            const c = col.copy(cCyan).lerp(f.duel ? cGreen : cCyan, f.duel ? 1 : 0);
            lines.put(f.i, f.from, v2, f.bow * lerp(1, 0.6, e), grown, grown > 0 ? 1 : 0, t * 0.35 + f.phase, c);
            const pop = outBack(seg(p, judge + 0.032, judge + 0.055), 2.4) * 0.135;
            m2.makeScale(1, 1, 1).setPosition(f.w / 2 - (e > 0 ? lerp(0.02, 0.19, e) : 0.02), f.h / 2 - lerp(0.02, f.h > 0.6 ? 0.19 : f.h / 2, e), DEPTH / 2 + 0.02);
            m2.premultiply(f.m.matrix);
            const s = Math.max(pop, 1e-4) * lerp(1.25 / size, 0.85, e);
            m1.copy(m2).scale(scl.set(s, s, s));
            discs.setMatrixAt(f.i, m1);
            m2.scale(scl.set(s * 1.05, s * 1.05, s)); 
            v3.set(0, -0.04, 0.16).applyMatrix4(m2);
            m2.setPosition(v3);
            ticks.setMatrixAt(f.i, m2);
          }
        }
        marks.done(); lines.done(); discs.done(); ticks.done();
        marks.visible = p > 0.25;
      },

      camera(p, out, portrait) {
        // chaos (front) -> scan (from the right, so the sheet of light has a face) -> duel (push in) -> brief (slow half-orbit)
        const a = inOut(seg(p, 0.13, 0.29)), b = inOut(seg(p, 0.43, 0.6)), c = inOut(seg(p, 0.73, 0.86));
        const turn = lerp(lerp(lerp(-0.3, 0.54, a), -0.16, b), 0.44, c) + seg(p, 0.29, 0.43) * 0.08 * (1 - b) + smooth(seg(p, 0.86, 1)) * -0.24;
        const far = lerp(lerp(lerp(15.2, 14.2, a), 13.2, b), 14.4, c) - smooth(seg(p, 0.0, 0.13)) * 0.6 * (1 - a) + smooth(seg(p, 0.9, 1)) * -0.5 + (portrait ? 1.9 : 0);
        out.look.set(portrait ? 0 : 0.22 * b + 0.08 * c, lerp(lerp(3.2, 3.25, b), 2.95, c), lerp(lerp(0.2, 1.6, b), 2.0, c));
        out.pos.set(Math.sin(turn) * far, out.look.y + lerp(lerp(lerp(0.7, 1.5, a), 0.45, b), 0.9, c), Math.cos(turn) * far + out.look.z);
        out.fov = 34;
      },
    };
  },
};
