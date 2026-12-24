// What I work with, as a custom mechanical keyboard. Every cap is one real skill; hover says which project used it.
import { THREE, P, FONT, clamp, lerp, seg, smooth, inOut, damp, pulse, metal, many, roundedBox, stage, dust } from '../kit.js';

/* ---- the keys ---- */
const VIOLET = 0, CYAN = 1, PAPER = 2, CORAL = 3, DARK = 4;
const SKIN = [
  { cap: 0x6553f2, ink: 0xe2e4ff, light: P.violet },
  { cap: 0x3cc0dc, ink: 0x06202c, light: P.cyan },
  { cap: 0xe9ebf8, ink: 0x15183a, light: 0xb9c4ff },
  { cap: 0xff7d58, ink: 0x35100a, light: P.coral },
  { cap: 0x252a52, ink: 0xffffff, light: P.indigo },
];
// text ('|' breaks the line), colour, project note. Only uses checked in the repos are listed.
const KEYS = [
  ['LLM|agents', VIOLET, 'Multi-Agent Support, DataPilot'],
  ['Tool|calling', VIOLET, 'Multi-Agent Support, DataPilot'],
  ['RAG', VIOLET, 'Teacher AI, IndiaMandi'],
  ['Evaluation', VIOLET, 'Multi-Agent Support, Research Agent'],
  ['Guardrails', VIOLET, 'Multi-Agent Support, ChatEDA'],
  ['Prompting', VIOLET, 'Multi-Agent Support, Teacher AI, Research Agent'],
  ['Claude', VIOLET, 'IndiaMandi, CricIQ, DineFlow, ChatEDA'],
  ['Gemini', VIOLET, 'Multi-Agent Support, Teacher AI, Research Agent, DineFlow, DataPilot'],
  ['Python', CYAN, 'Multi-Agent Support, Teacher AI, Research Agent, DineFlow'],
  ['SQL', CYAN, 'BharatCommerce, Multi-Agent Support'],
  ['pandas', CYAN, 'ChatEDA, IndiaMandi, CricIQ, SwarmWatch, BharatCommerce'],
  ['NumPy', CYAN, 'Teacher AI, SwarmWatch, CricIQ, IndiaMandi, ChatEDA'],
  ['scikit-learn', CYAN, 'SwarmWatch, Teacher AI, CricIQ'],
  ['Power|BI', CYAN, 'Sales store dashboard'],
  ['Excel', CYAN, 'Vrinda Store sales analysis'],
  ['Streamlit', CYAN, 'IndiaMandi, CricIQ, BharatCommerce'],
  ['FastAPI', PAPER, 'Multi-Agent Support, Teacher AI'],
  ['Flask', PAPER, 'DineFlow'],
  ['LangGraph', PAPER, 'Multi-Agent Support, Teacher AI'],
  ['PostgreSQL', PAPER, 'Multi-Agent Support'],
  ['Pydantic', PAPER, 'Teacher AI, Research Agent, Multi-Agent Support'],
  ['pytest', PAPER, 'Multi-Agent Support, Teacher AI, Research Agent, DineFlow, ChatEDA'],
  ['Git', PAPER, 'every project here'],
  ['Ship it', CORAL, ''],
  ['', DARK, ''], ['', DARK, ''], ['', DARK, ''],
].map(([text, skin, used]) => ({ text, skin, used, name: text.replace('|', ' ') }));
const SHIP = 23, N = KEYS.length;

// Physical layouts in key units: [key index, width]. Phones get each group folded onto two rows.
const LAYOUTS = [
  { w: 11.5, deep: 1.15, rows: [
    [[0, 1.25], [1, 1.25], [2, 1.25], [3, 1.75], [4, 1.75], [5, 1.75], [6, 1.25], [7, 1.25]],
    [[8, 1.25], [9, 1.25], [10, 1.25], [11, 1.25], [12, 2.25], [13, 1.25], [14, 1.25], [15, 1.75]],
    [[16, 1.25], [17, 1], [18, 1.75], [19, 1.75], [20, 1.75], [21, 1.25], [22, 1], [SHIP, 1.75, 2]],
    [[24, 1.75], [25, 6.25], [26, 1.75]],
  ] },
  { w: 6.25, deep: 1, rows: [
    [[0, 1.5], [1, 1.5], [2, 1.25], [3, 2]], [[4, 1.75], [5, 1.75], [6, 1.5], [7, 1.25]],
    [[8, 1.5], [9, 1.25], [10, 1.75], [11, 1.75]], [[12, 2], [13, 1.25], [14, 1.25], [15, 1.75]],
    [[16, 1.5], [17, 1.25], [18, 1.75], [19, 1.75]], [[20, 1.75], [21, 1.5], [22, 1.25], [SHIP, 1.75, 2]],
    [[25, 4.5]],
  ] },
].map(({ w, deep, rows }) => {
  const at = KEYS.map(() => null), d = rows.length;
  rows.forEach((row, r) => {
    let x = -w / 2;
    for (const [i, kw, kd = 1] of row) { at[i] = { x: x + kw / 2, z: (r - (d - 1) / 2 + (kd - 1) / 2) * deep, w: kw, d: kd * deep, r }; x += kw; }
  });
  return { w, d: d * deep, rows: d, at };
});

/* heights, in key units, when the board is assembled */
const Y = { pcb: 0.5, plate: 0.66, housing: 0.69, stem: 1.02, cap: 1.17, capH: 0.52 };
const U = 0.8; // world units per key unit

/* ---- light, made cheap ---- */
// Shared with research.js. This scene fills the screen with glossy caps, and the stock material prices every pixel for four lamps. This does the same sums with
// a leaner highlight, one shadow rotation instead of five, and the two small lamps as plain soft light. matte is for the desk: no room reflections.
export const TURN = { value: 0 }; // turns the shadow samples a little every frame, so their grain averages out to a smooth edge
export function lean(m, matte = false) {
  const was = m.onBeforeCompile, own = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey() : was;
  m.onBeforeCompile = (s, r) => {
    was.call(m, s, r);
    s.uniforms.shadeTurn = TURN;
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', `
        uniform float shadeTurn;
        float shade(){
          #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
            if (!receiveShadow) return 1.;
            vec3 c = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w; c.z += directionalLightShadows[0].shadowBias;
            if (c.x < 0. || c.x > 1. || c.y < 0. || c.y > 1. || c.z > 1.) return 1.;
            float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + shadeTurn) * 6.2831853;
            vec2 k = vec2(cos(a), sin(a)) * directionalLightShadows[0].shadowRadius / directionalLightShadows[0].shadowMapSize.x; mat2 q = mat2(k.x, k.y, -k.y, k.x);
            return .2 * (texture(directionalShadowMap[0], vec3(c.xy + q * vec2(.316, 0.), c.z)) + texture(directionalShadowMap[0], vec3(c.xy + q * vec2(-.404, .37), c.z))
              + texture(directionalShadowMap[0], vec3(c.xy + q * vec2(.062, -.704), c.z)) + texture(directionalShadowMap[0], vec3(c.xy + q * vec2(.509, .664), c.z)) + texture(directionalShadowMap[0], vec3(c.xy + q * vec2(-.934, -.165), c.z)));
          #else
            return 1.;
          #endif
        }
        void main() {`)
      .replace('#include <lights_physical_fragment>', `
        vec3 lV = normalize(vViewPosition), lD = diffuseColor.rgb * (1. - metalnessFactor), lF = mix(vec3(.04), diffuseColor.rgb, metalnessFactor);
        float lR = clamp(roughnessFactor, .05, 1.), lG = 1.;`)
      .replace('#include <lights_fragment_begin>', `
        { float a2 = lR * lR; a2 *= a2; vec3 sum = getHemisphereLightIrradiance(hemisphereLights[0], normal) + ambientLightColor, high = vec3(0.);
          for (int i = 0; i < 2; i++) {
            vec3 L = directionalLights[i].direction; float nl = saturate(dot(normal, L));
            if (nl > 0.) { vec3 c = directionalLights[i].color * nl; if (i == 0) c *= shade(); sum += c;
              ${matte ? 'float lh = saturate(dot(L, normalize(L + lV))), f = 1. - lh, g = f * f; high += c * (.04 + .96 * g * g * f) * .5 / (nl + saturate(dot(normal, lV)) + .01);' : 'vec3 h = normalize(L + lV); float nh = saturate(dot(normal, h)), lh = saturate(dot(L, h)), d = nh * nh * (a2 - 1.) + 1.; high += c * a2 / (d * d * max(.1, lh * lh) * (lR * 4. + 2.));'} }
            vec3 q = pointLights[i].position + vViewPosition; float r2 = dot(q, q), w = saturate(1. - r2 * r2 / pow4(pointLights[i].distance));
            sum += pointLights[i].color * (w * w * saturate(dot(normal, q) * inversesqrt(r2)) * pow(r2, -.5 * pointLights[i].decay)); }
          sum += getIBLIrradiance(normal);
          reflectedLight.directDiffuse = sum * lD * RECIPROCAL_PI;
          ${matte ? 'reflectedLight.directSpecular = high * RECIPROCAL_PI;' : 'vec2 ab = textureLod(dfgLUT, vec2(lR, saturate(dot(normal, lV))), 0.).rg; reflectedLight.directSpecular = (high * RECIPROCAL_PI * lF + getIBLRadiance(lV, normal, lR) * (lF * ab.x + ab.y)) * lG;'} }`)
      .replace('#include <lights_fragment_maps>', '').replace('#include <lights_fragment_end>', '');
  };
  const key = `lean${matte}${own}`;
  m.customProgramCacheKey = () => key;
  return m;
}

/* ---- geometry ---- */
/** One sculpted 1u cap. Its corners can be pushed apart per instance, so one shape makes every width. */
function capGeometry() {
  const C = 7, ring = (C + 1) * 4;
  const rings = [];
  const add = (half, r, y, top = 0) => rings.push({ half, r, y, top });
  const H = Y.capH;
  add(0.02, 0.01, H * 0.62); add(0.31, 0.1, H * 0.62); add(0.405, 0.07, 0.02); add(0.43, 0.075, 0);
  add(0.462, 0.085, 0); add(0.472, 0.095, 0.012);
  for (let i = 1; i <= 6; i++) { const t = i / 6; add(0.472 - 0.092 * t ** 0.85, 0.095 + 0.03 * t, 0.012 + (H - 0.075) * t); }
  for (let i = 1; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); add(0.38 - 0.05 * (1 - Math.cos(a)), 0.125, H - 0.063 + 0.063 * Math.sin(a), i > 4 ? 1 : 0); }
  for (let i = 1; i <= 8; i++) { const s = 0.33 * (1 - i / 8.2); add(s, Math.min(0.125, s * 0.9), H - 0.045 * (1 - (s / 0.33) ** 2), 1); }
  const pos = [], top = [], idx = [];
  for (const q of rings) for (let c = 0; c < 4; c++) for (let k = 0; k <= C; k++) {
    const a = ((c + k / C) * Math.PI) / 2, sx = c === 0 || c === 3 ? 1 : -1, sz = c < 2 ? 1 : -1;
    pos.push(sx * (q.half - q.r) + Math.cos(a) * q.r + sx * 1e-4, q.y, sz * (q.half - q.r) + Math.sin(a) * q.r + sz * 1e-4);
    top.push(q.top);
  }
  for (let j = 0; j < rings.length - 1; j++) for (let k = 0; k < ring; k++) {
    const a = j * ring + k, b = j * ring + ((k + 1) % ring), c = a + ring, d = b + ring;
    idx.push(a, c, b, b, c, d);
  }
  const last = (rings.length - 1) * ring;
  for (let k = 1; k < ring - 1; k++) idx.push(last, last + k + 1, last + k);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aTop', new THREE.Float32BufferAttribute(top, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const rounded = (Kind, w, d, r) => {
  const s = new Kind(), x = w / 2, y = d / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0);
  s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2);
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI);
  s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
  return s;
};
/** Flat slab, chamfered all round, lying down with its base at y = 0. */
function slab(shape, height, chamfer, segments = 1) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: height - chamfer * 2, bevelEnabled: chamfer > 0, bevelThickness: chamfer, bevelSize: chamfer, bevelOffset: -chamfer, bevelSegments: segments, curveSegments: 8 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, chamfer, 0);
  return g;
}

/** All legends on one sheet, about twice as fine as the closest close-up shows them. One channel, so it stays small. */
function atlas() {
  const SW = 4096, SH = 2048, H = 0.7, GAP = 24;
  const wide = (i) => LAYOUTS[0].at[i].w - 0.31;
  // The largest lettering whose rows still fit. Key widths decide it, not the font, so it fits on every machine.
  const fits = (px) => {
    let x = 0, y = 0;
    KEYS.forEach((k, i) => { if (!k.text) return; const W = Math.floor(wide(i) * px); if (x + W > SW) { x = 0; y += Math.floor(H * px) + GAP; } x += W + GAP; });
    return y + H * px <= SH;
  };
  let PX = 700;
  while (!fits(PX)) PX -= 4;
  const cv = document.createElement('canvas');
  cv.width = SW; cv.height = SH;
  const c = cv.getContext('2d');
  c.fillStyle = '#000'; c.fillRect(0, 0, SW, SH);
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  let x = 0, y = 0;
  const rects = KEYS.map((k, i) => {
    if (!k.text) return { u: 0, v: 0, du: 0, dv: 0, w: 1, h: 1 };
    const w = wide(i), W = Math.floor(w * PX), hh = Math.floor(H * PX);
    if (x + W > SW) { x = 0; y += hh + GAP; }
    const lines = k.text.split('|');
    const set = (n) => { c.font = `760 ${n}px ${FONT}`; if ('fontStretch' in c) c.fontStretch = 'condensed'; };
    let size = PX * (lines.length > 1 ? 0.375 : 0.46);
    set(size);
    const long = Math.max(...lines.map((l) => c.measureText(l).width));
    size = Math.min(size, (size * (W - PX * 0.07)) / long);
    set(size);
    lines.forEach((l, n) => c.fillText(l, x + W / 2, y + hh / 2 + size * 0.33 + (n - (lines.length - 1) / 2) * size * 0.95));
    const r = { u: x / SW, v: y / SH, du: W / SW, dv: hh / SH, w, h: H };
    x += W + GAP;
    return r;
  });
  const map = new THREE.CanvasTexture(cv);
  map.format = THREE.RedFormat;
  map.anisotropy = 16;
  return { map, rects, px: PX };
}

function capMaterials(map, px) {
  const stretch = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aExt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xz += sign(position.xz) * aExt;');
  };
  const skin = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0, envMapIntensity: 1.2 });
  skin.onBeforeCompile = (s) => {
    s.uniforms.legends = { value: map };
    stretch(s);
    s.vertexShader = s.vertexShader
      .replace('attribute vec2 aExt;', `attribute vec2 aExt; attribute float aTop; attribute vec4 aRect; attribute vec2 aLeg; attribute vec3 aInk; attribute vec4 aLit; attribute float aDim;
        varying float vDim; varying vec3 vP; varying float vTop; varying vec4 vRect; varying vec2 vLeg; varying vec3 vInk; varying vec4 vLit;`)
      .replace('#include <project_vertex>', 'vP = transformed; vTop = aTop; vRect = aRect; vLeg = aLeg; vInk = aInk; vLit = aLit; vDim = aDim;\n#include <project_vertex>');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D legends; varying float vDim; varying vec3 vP; varying float vTop; varying vec4 vRect; varying vec2 vLeg; varying vec3 vInk; varying vec4 vLit; float ink;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 q = vP.xz / vLeg + .5; vec2 uv = vec2(vRect.x + clamp(q.x, 0., 1.) * vRect.z, 1. - vRect.y - clamp(q.y, 0., 1.) * vRect.w);
          float a = texture2D(legends, uv, -.6).r, w = clamp(length(fwidth(vP.xz)) * ${px}. * .4, .12, .5);
          ink = smoothstep(.5 - w, .5 + w, a) * step(.5, vTop) * step(abs(q.x - .5), .5) * step(abs(q.y - .5), .5) * step(.001, vRect.z);
          diffuseColor.rgb = mix(diffuseColor.rgb, vInk, ink) * vDim; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 1., ink);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nlG = 1. - ink * .45;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float low = 1. - clamp(vP.y / ${Y.capH.toFixed(2)}, 0., 1.);
          totalEmissiveRadiance += vLit.rgb * vLit.a * (low * low * 1.4 + .13) * (1. - ink) + vInk * ink * vLit.a * .12 * step(.6, vInk.r); }`);
  };
  lean(skin);
  const depth = new THREE.MeshDepthMaterial();
  depth.onBeforeCompile = stretch;
  return { skin, depth };
}

const NOISE_FREE_BOX = 'float sd(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }';
const RAMP = `uniform vec3 cA, cB; uniform float t, wave, waveOn, half_; uniform vec2 from;
  vec3 ramp(float x){ float k = clamp(x / half_ * .5 + .5 + sin(t * .5) * .08, 0., 1.); return mix(cA, cB, smoothstep(.1, .9, k)); }
  float ring(vec2 p, float w){ float d = distance(p, from) - wave; return exp(-d * d / w) * waveOn; }`;

export default {
  id: 'skills',
  side: 'right',
  mood: { bg: 0x090b1c, key: 0xf1f2ff, keyPower: 2.7, keyAt: [-6, 11, 6], rim: P.cyan, rimPower: 1.5, rimAt: [5, 6, -9], fill: 0.6, fogNear: 16, fogFar: 36, bloom: 0.42, exposure: 1.06 },

  create({ calm }) {
    const group = new THREE.Group();
    const desk = stage(40, 0x0e1126);
    desk.material.envMapIntensity = 0.12;
    desk.material.roughness = 1;
    lean(desk.material, true);
    group.add(desk);
    const motes = dust(130, [18, 8, 14]);
    group.add(motes);
    const turn = new THREE.Group();
    const board = new THREE.Group();
    board.scale.setScalar(U);
    turn.add(board);
    group.add(turn);

    const shared = { t: { value: 0 }, wave: { value: 0 }, waveOn: { value: 0 }, cA: { value: new THREE.Color(P.violet) }, cB: { value: new THREE.Color(P.cyan) }, from: { value: new THREE.Vector2() } };

    /* ---- case, plate and circuit board, once per layout ---- */
    const alu = lean(new THREE.MeshStandardMaterial({ color: 0xaeb5dc, roughness: 0.34, metalness: 0.72, envMapIntensity: 1.7 }));
    const aluDark = lean(new THREE.MeshStandardMaterial({ color: 0x4a5190, roughness: 0.36, metalness: 0.75, envMapIntensity: 1.5 }));
    const steel = lean(new THREE.MeshStandardMaterial({ color: 0x6f78b8, roughness: 0.34, metalness: 0.7, envMapIntensity: 1.6 }));
    const fibre = lean(new THREE.MeshStandardMaterial({ color: 0x1d1f63, roughness: 0.5, metalness: 0.05 }));
    const cases = LAYOUTS.map((L) => {
      const W = L.w + 0.8, D = L.d + 0.8, g = new THREE.Group();
      const well = rounded(THREE.Path, L.w + 0.14, L.d + 0.14, 0.14);
      const cast = (m) => { m.castShadow = m.receiveShadow = true; return m; };
      const base = new THREE.Group();
      base.add(cast(new THREE.Mesh(slab(rounded(THREE.Shape, W, D, 0.42), 0.36, 0.09, 2), aluDark)));
      // Frosted acrylic layer the underglow shines through.
      const band = new THREE.Mesh(slab(rounded(THREE.Shape, W - 0.12, D - 0.12, 0.38), 0.12, 0), new THREE.ShaderMaterial({
        toneMapped: false, uniforms: { ...shared, half_: { value: W / 2 }, power: { value: 1 } },
        vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `varying vec3 v; uniform float power; ${RAMP} void main(){ float w = .82 + .18 * sin(v.x * 1.4 + v.z - t * 1.6); gl_FragColor = vec4(ramp(v.x) * w * (power + ring(v.xz, .5) * 1.8), 1.); }`,
      }));
      band.position.y = 0.36;
      base.add(band);
      const rim = rounded(THREE.Shape, W, D, 0.42);
      rim.holes.push(well);
      const frame = new THREE.Group();
      frame.add(cast(new THREE.Mesh(slab(rim, 0.46, 0.085, 2), alu)));
      const screws = many(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 6), metal(0x6a72a8, 0.25), 6, { shadow: false });
      [-1, 0, 1].forEach((sx, i) => [-1, 1].forEach((sz, j) => screws.put(i * 2 + j, { x: sx * (W / 2 - 0.2), y: 0.465, z: sz * (D / 2 - 0.2), ry: i })));
      screws.done();
      frame.add(screws);

      const cut = rounded(THREE.Shape, L.w + 0.1, L.d + 0.1, 0.12);
      for (const k of L.at) if (k) {
        const h = new THREE.Path(), s = 0.29;
        h.moveTo(k.x - s, -k.z - s); h.lineTo(k.x + s, -k.z - s); h.lineTo(k.x + s, -k.z + s); h.lineTo(k.x - s, -k.z + s); h.closePath();
        cut.holes.push(h);
      }
      const plate = cast(new THREE.Mesh(slab(cut, 0.06, 0.012), steel));

      const pcb = new THREE.Group();
      pcb.add(cast(new THREE.Mesh(slab(rounded(THREE.Shape, L.w, L.d, 0.12), 0.06, 0.01), fibre)));
      const trace = document.createElement('canvas');
      trace.width = 1024; trace.height = Math.round((1024 * L.d) / L.w);
      const c = trace.getContext('2d'), px = 1024 / L.w;
      c.lineWidth = px * 0.035; c.lineCap = c.lineJoin = 'round';
      const pts = L.at.filter(Boolean).map((k) => [(k.x + L.w / 2) * px, (k.z + L.d / 2) * px]);
      pts.forEach(([x, y], i) => {
        c.strokeStyle = i % 3 ? '#5f58d8' : '#3f9fc4';
        for (let n = 0; n < 3; n++) { const o = (n - 1) * px * 0.1; c.beginPath(); c.moveTo(x + o, y); c.lineTo(x + o, y + px * 0.28); c.lineTo(x + o + px * 0.17, y + px * 0.45); c.lineTo(x + o + px * (0.5 + (i % 4) * 0.4), y + px * 0.45); c.stroke(); }
        c.fillStyle = '#ffd08a';
        for (const [dx, dy] of [[-0.2, -0.13], [0.16, -0.22]]) { c.beginPath(); c.arc(x + dx * px, y + dy * px, px * 0.06, 0, 7); c.fill(); }
      });
      const tm = new THREE.CanvasTexture(trace);
      tm.colorSpace = THREE.SRGBColorSpace; tm.anisotropy = 8;
      const print = new THREE.Mesh(new THREE.PlaneGeometry(L.w, L.d), lean(new THREE.MeshStandardMaterial({ map: tm, transparent: true, roughness: 0.35, metalness: 0.3 })));
      print.rotation.x = -Math.PI / 2; print.position.y = 0.064;
      pcb.add(print);

      // Light spilling from under the case onto the desk.
      const spill = new THREE.Mesh(new THREE.PlaneGeometry(W + 9, D + 9), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
        uniforms: { ...shared, half_: { value: W / 2 }, power: { value: 1 }, box: { value: new THREE.Vector2(W / 2, D / 2) } },
        vertexShader: 'varying vec2 v; void main(){ v = vec2(position.x, -position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `varying vec2 v; uniform float power; uniform vec2 box; ${RAMP} ${NOISE_FREE_BOX}
          void main(){ float d = max(sd(v, box, .42), 0.); float f = exp(-d * 1.35) * .62 + exp(-d * 5.) * .45; float edge = 1. - smoothstep(3., 4.4, d);
            gl_FragColor = vec4(ramp(v.x) * (f * power + ring(v, .3) * 1.1 * exp(-d * .4)) * edge, 1.); }`,
      }));
      spill.rotation.x = -Math.PI / 2;
      spill.position.y = 0.03;
      spill.scale.setScalar(U);
      turn.add(spill);
      frame.children[0].renderOrder = -2; plate.renderOrder = -1;
      g.add(base, pcb, plate, frame);
      board.add(g);
      return { g, base, pcb, plate, frame, spill, glows: [band.material.uniforms.power, spill.material.uniforms.power], W, D };
    });

    /* ---- coiled cable ---- */
    const lead = new THREE.CatmullRomCurve3([[2.6, 0.32, -2.1], [2.6, 0.3, -3.05], [1.5, 0.3, -3.9], [-0.6, 0.34, -3.95], [-3.2, 0.34, -3.75], [-5.2, 0.32, -4.3], [-6.4, 0.2, -6.2], [-6.6, 0.1, -9.5]].map((v) => new THREE.Vector3(...v)));
    class Coil extends THREE.Curve {
      getPoint(u, out = new THREE.Vector3()) {
        lead.getPoint(u, out);
        const d = lead.getTangent(u, TAN), k = smooth(seg(u, 0.22, 0.27)) * (1 - smooth(seg(u, 0.6, 0.65)));
        SIDE.set(-d.z, 0, d.x).normalize();
        const a = u * 420;
        out.addScaledVector(SIDE, Math.cos(a) * 0.2 * k);
        out.y += Math.sin(a) * 0.2 * k;
        return out;
      }
    }
    const cable = new THREE.Mesh(new THREE.TubeGeometry(new Coil(), 1000, 0.05, 6), lean(new THREE.MeshStandardMaterial({ color: 0x7d6bff, roughness: 0.24, metalness: 0.1, envMapIntensity: 1.3 })));
    cable.castShadow = cable.receiveShadow = true;
    const plug = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.42, 20), metal(0xc9cff0, 0.25));
    plug.rotation.z = Math.PI / 2;
    plug.position.copy(lead.getPoint(0.195));
    plug.castShadow = true;
    { const d = lead.getTangent(0.195); plug.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d); }
    turn.add(cable, plug);

    /* ---- caps, switches, light under each key ---- */
    const { map, rects, px } = atlas();
    const { skin, depth } = capMaterials(map, px);
    const geo = capGeometry();
    const attr = (n) => new THREE.InstancedBufferAttribute(new Float32Array(N * n), n);
    const A = { aExt: attr(2), aRect: attr(4), aLeg: attr(2), aInk: attr(3), aLit: attr(4), aDim: attr(1) };
    A.aDim.setUsage(THREE.DynamicDrawUsage);
    for (const k in A) geo.setAttribute(k, A[k]);
    A.aLit.setUsage(THREE.DynamicDrawUsage);
    // Drawn nearest row first and before everything under them, so covered pixels are never shaded.
    const slot = (i) => N - 1 - i;
    const caps = many(geo, skin, N, { colors: true });
    caps.renderOrder = -3;
    caps.customDepthMaterial = depth;
    const col = new THREE.Color();
    const light = KEYS.map((k) => new THREE.Color(SKIN[k.skin].light));
    KEYS.forEach((k, i) => {
      const r = rects[i];
      caps.setColorAt(slot(i), col.set(SKIN[k.skin].cap));
      A.aRect.setXYZW(slot(i), r.u, r.v, r.du, r.dv);
      col.set(SKIN[k.skin].ink); A.aInk.setXYZ(slot(i), col.r, col.g, col.b);
    });
    const housings = many(roundedBox(0.54, 0.36, 0.54, 0.07, 2), lean(new THREE.MeshStandardMaterial({ color: 0x5059a4, roughness: 0.2, envMapIntensity: 1.6 })), N);
    const stems = many(roundedBox(0.2, 0.34, 0.2, 0.03, 2), lean(new THREE.MeshStandardMaterial({ roughness: 0.4 })), N, { colors: true });
    KEYS.forEach((k, i) => stems.setColorAt(i, col.set(SKIN[k.skin].light)));
    const haloGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const haloLit = attr(4);
    haloLit.setUsage(THREE.DynamicDrawUsage);
    haloGeo.setAttribute('aLit', haloLit);
    const halos = many(haloGeo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      vertexShader: 'attribute vec4 aLit; varying vec4 c; varying vec2 u; void main(){ c = aLit; u = uv - .5; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec4 c; varying vec2 u; void main(){ vec2 q = smoothstep(.5, .12, abs(u)); gl_FragColor = vec4(c.rgb * c.a * q.x * q.y, 1.); }',
    }), N, { shadow: false });
    // Invisible still boxes for the pointer, so a sinking key does not slip out from under it.
    const touch = many(new THREE.BoxGeometry(1, 0.6, 1), new THREE.MeshBasicMaterial(), N, { shadow: false });
    touch.visible = false;
    touch.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 30);
    stems.renderOrder = housings.renderOrder = -2;
    board.add(caps, housings, stems, halos, touch);

    const lampA = new THREE.PointLight(P.violet, 0, 5, 1.8), lampB = new THREE.PointLight(P.coral, 0, 5, 1.8);
    board.add(lampA, lampB);

    /* ---- state ---- */
    const hover = new Float32Array(N), lit = new Float32Array(N);
    const order = KEYS.map((k, i) => (i < 8 ? i : i < 16 ? i - 8 : i < 23 ? i - 16 : 0));
    const groupOf = KEYS.map((k, i) => (i < 8 ? 0 : i < 16 ? 1 : i < 23 ? 2 : -1));
    let mode = -1;
    function arrange(m) {
      mode = m;
      cases.forEach((c, i) => { c.g.visible = c.spill.visible = i === m; });
      const L = LAYOUTS[m];
      KEYS.forEach((k, i) => {
        const a = L.at[i], r = rects[i], s = m && a ? Math.min(k.text.includes('|') ? 0.98 : 1.1, (a.w - 0.31) / r.w) : 1;
        A.aExt.setXY(slot(i), a ? (a.w - 1) / 2 : 0, a ? (a.d - 1) / 2 : 0);
        A.aLeg.setXY(slot(i), r.w * s, r.h * s);
        touch.put(i, a ? { x: a.x, y: Y.cap + 0.2, z: a.z, sx: a.w, sy: 1, sz: a.d } : { y: -50, s: 0 });
      });
      touch.done();
      A.aExt.needsUpdate = A.aLeg.needsUpdate = true;
      shared.from.value.set(L.at[SHIP].x, L.at[SHIP].z);
      cable.position.set(0, 0, m ? -1.15 : 0);
      plug.position.z = lead.getPoint(0.195).z + cable.position.z;
    }
    arrange(typeof innerWidth === 'number' && innerWidth < innerHeight ? 1 : 0);

    const plane = new THREE.Plane(), inv = new THREE.Matrix4(), ray = new THREE.Ray();
    const UP = new THREE.Vector3(0, 1, 0), ON = new THREE.Vector3(0, Y.cap + 0.45, 0), HIT = new THREE.Vector3();
    plane.setFromNormalAndCoplanarPoint(UP, ON);

    /** Falls with weight, sinks past rest, springs back. Returns [height share, dip]. */
    const FALL = [0, 0];
    function drop(v) {
      const a = 0.58;
      if (v <= 0) { FALL[0] = 1; FALL[1] = 0; } else if (v < a) { const k = v / a; FALL[0] = 1 + 0.07 * Math.sin(Math.min(k * 3, 1) * Math.PI) - k ** 2.6; FALL[1] = 0; } else { const k = (v - a) / (1 - a); FALL[0] = 0; FALL[1] = Math.sin(k * Math.PI * 2.5) * Math.exp(-k * 3.6) * (1 - k); }
      return FALL;
    }

    let built = false; // keys still in the air have no place to point at yet
    return {
      group,
      hits: [touch],
      describe(hit) {
        const k = KEYS[hit.instanceId];
        if (!k || !k.text || k.skin === CORAL || !built) return null;
        return k.used ? `${k.name}: ${k.used}` : k.name;
      },
      update({ p, t, dt, pointer }) {
        const T = calm ? 0 : t;
        built = p > 0.15;
        motes.tick(T);
        TURN.value = (TURN.value + 0.618034) % 1;
        shared.t.value = T;
        const L = LAYOUTS[mode], C = cases[mode];

        /* quarter 1: everything apart, turning, then together */
        const apart = 1 - smooth(seg(p, 0.05, 0.15));
        const lay = (a, b) => { const v = seg(p, a, b); drop(v); return FALL[0] - FALL[1] * 0.06; };
        const bob = (n) => (calm ? 0 : Math.sin(T * 0.9 + n * 1.3) * 0.07 * apart);
        turn.rotation.y = (0.52 + (calm ? 0 : Math.sin(T * 0.22) * 0.12)) * apart + smooth(seg(p, 0.9, 1)) * 0.1;
        turn.position.y = 0.12;
        board.rotation.x = lerp(0.09, 0, apart);
        board.position.y = 0.06 + 0.16 * (1 - apart);
        const offPcb = lay(0.045, 0.085) * 0.95 + bob(1), offPlate = lay(0.06, 0.1) * 1.9 + bob(2), offFrame = lay(0.075, 0.12) * 4.0 + bob(3);
        C.pcb.position.y = Y.pcb - 0.02 + offPcb;
        C.plate.position.y = Y.plate + offPlate;
        C.frame.position.y = 0.48 + offFrame;

        // Once the keys are on, nothing under them can cast a shadow anyone sees.
        housings.castShadow = stems.castShadow = C.plate.castShadow = C.pcb.children[0].castShadow = p < 0.21;

        /* the shockwave from Ship it */
        const hit = seg(p, 0.852, 0.866), release = seg(p, 0.878, 0.9);
        const shipDown = -0.35 * pulse(p, 0.838, 0.848, 0.85, 0.856) + smooth(hit) * (1 - smooth(release)) * 1.25;
        const wave = seg(p, 0.862, 0.93);
        const R = wave * (L.w + 5);
        const waveOn = wave > 0 && wave < 1 ? (1 - wave) ** 0.4 : 0;
        shared.wave.value = R;
        shared.waveOn.value = waveOn;
        const done = smooth(seg(p, 0.875, 0.93));

        /* pointer in board space */
        let over = -1;
        if (!calm && p > 0.2 && Math.abs(pointer.ndc.x) <= 1 && Math.abs(pointer.ndc.y) <= 1) {
          ray.copy(pointer.ray.ray).applyMatrix4(inv.copy(board.matrixWorld).invert());
          if (ray.intersectPlane(plane, HIT)) for (let i = 0; i < 24; i++) { const a = L.at[i]; if (a && Math.abs(HIT.x - a.x) < a.w / 2 && Math.abs(HIT.z - a.z) < a.d / 2) over = i; }
        }

        let focus = 0; // how strongly any one key is being pointed at
        for (let i = 0; i < 24; i++) focus = Math.max(focus, hover[i]);
        let lampX = 0, lampZ = 0, lampW = 0.0001, active = 0;
        for (let i = 0; i < N; i++) {
          const a = L.at[i];
          if (!a) { caps.put(slot(i), { y: -50, s: 0 }); housings.put(i, { y: -50, s: 0 }); stems.put(i, { y: -50, s: 0 }); halos.put(i, { y: -50, s: 0 }); continue; }
          const g = groupOf[i], n = order[i];
          hover[i] = damp(hover[i], i === over ? 1 : 0, 14, dt || 0.016);

          /* its row's turn: a ripple of presses, then the row stays lit */
          let press = 0, on = 0, flash = 0;
          if (g >= 0) {
            const q = (p - (g + 1) * 0.25) / 0.25, s = g === 2 ? 0.028 : 0.056, at = (g === 2 ? 0.05 : 0.1) + n * s, w = g === 2 ? 0.055 : 0.1;
            const v = (q - at) / w;
            if (v > 0 && v < 3) { press = v < 1 ? smooth(clamp(v * 1.6)) : Math.cos((v - 1) * 4.2) * Math.exp(-(v - 1) * 2.6); flash = v < 1 ? smooth(clamp(v * 1.6)) : Math.exp(-(v - 1) * 1.6); }
            on = smooth(clamp(v * 1.4)) * (1 - smooth(seg(q, g === 2 ? 1.5 : 1.0, g === 2 ? 2 : 1.14)));
            // While it holds, a soft second ripple keeps walking the row.
            if (!calm && on > 0) { const beat = ((T * 0.42) % 1) * 13 - 1.5, e = Math.exp(-((beat - n) ** 2) * 1.1) * on * smooth(seg(q, 0.55, 0.7)); press += e * 0.42; flash += e * 0.4; }
            const near = flash + 0.001; lampX += a.x * near; lampZ += a.z * near; lampW += near; if (on > 0.02) active = g;
          }
          if (i === SHIP) { press = shipDown; flash = smooth(hit) * (1 - release * 0.6); on = smooth(hit) * 0.9; }
          const dist = Math.hypot(a.x - shared.from.value.x, a.z - shared.from.value.y);
          const crest = waveOn * Math.exp(-((dist - R) ** 2) * 1.1) * (i === SHIP ? 0 : 1);
          const idle = done * (0.32 + (calm ? 0 : 0.12 * Math.sin(T * 1.3 - a.x * 0.7 + a.z * 0.5)));
          lit[i] = clamp(Math.max(on * 0.55, idle) + flash * 0.85 + crest * 1.8 + hover[i] * 1.1, 0, 1.9) * (KEYS[i].skin === PAPER ? 0.42 : 1);
          // While one row plays, the others step back into the dark.
          const mine = g < 0 ? 0 : g === 0 ? 1 - smooth(seg(p, 0.5, 0.53)) : g === 1 ? smooth(seg(p, 0.5, 0.53)) * (1 - smooth(seg(p, 0.75, 0.775))) : smooth(seg(p, 0.75, 0.775));
          const solo = smooth(seg(p, 0.25, 0.29)) * (1 - smooth(seg(p, 0.835, 0.85)));
          A.aDim.setX(slot(i), (1 - solo * (1 - mine) * (KEYS[i].skin === PAPER ? 0.76 : 0.62) * (1 - hover[i])) * (1 - focus * (1 - hover[i]) * 0.45));
          const travel = clamp(press, -0.4, 1.3) * 0.2 + hover[i] * 0.22 - crest * 0.36;

          /* arrival */
          const far = (a.x / L.w + 0.5) * 0.7 + (a.r / L.rows) * 0.3;
          drop(seg(p, 0.085 + far * 0.055, 0.125 + far * 0.06));
          const f = FALL[0], dip = FALL[1];
          const sway = calm ? 0 : Math.sin(T * 0.8 + a.x * 0.7 + a.z * 0.9) * 0.12;
          const y = Y.cap + f * (5.15 + Math.sin(a.x * 0.9 + a.z * 1.3) * 0.28 + sway) - dip * 0.24 - travel;
          const spread = 1 + 0.12 * f;
          const tip = L.rows === 4 ? (a.r - 1.4) * -0.035 : 0;
          caps.put(slot(i), { x: a.x * spread, y, z: a.z * (1 + 0.55 * f), rx: tip + f * Math.sin(i * 2.4 + T * 0.5 * (calm ? 0 : 1)) * 0.16, rz: f * Math.cos(i * 1.7 + T * 0.4 * (calm ? 0 : 1)) * 0.13 });

          drop(seg(p, 0.055 + far * 0.035, 0.09 + far * 0.035));
          const sy = offPlate + FALL[0] * 0.75 - FALL[1] * 0.05;
          housings.put(i, { x: a.x, y: Y.housing + 0.17 + sy, z: a.z });
          stems.put(i, { x: a.x, y: Y.stem + 0.08 + sy - Math.max(travel, 0) * (f > 0.01 ? 0 : 1), z: a.z });
          halos.put(i, { x: a.x, y: Y.plate + 0.075 + offPlate, z: a.z, sx: a.w + 0.5, sz: a.d + 0.5 });
          const c = light[i];
          A.aLit.setXYZW(slot(i), c.r, c.g, c.b, lit[i]);
          haloLit.setXYZW(i, c.r, c.g, c.b, (lit[i] * 1.1 + 0.1) * (1 - apart * 0.8));
        }
        caps.done(); housings.done(); stems.done(); halos.done();
        A.aLit.needsUpdate = A.aDim.needsUpdate = haloLit.needsUpdate = true;

        const under = (0.95 + (calm ? 0 : Math.sin(T * 0.9) * 0.1)) * lerp(0.45, 1, 1 - apart) + done * 0.25 + waveOn * 0.35;
        C.glows[0].value = under * 1.15;
        C.glows[1].value = under * lerp(0.35, 0.72, 1 - apart);
        lampA.color.copy(light[active === 0 ? 0 : active === 1 ? 8 : 16]);
        lampA.position.set(lampX / lampW, Y.cap + 1.7, lampZ / lampW - 0.5);
        lampA.intensity = clamp(lampW, 0, 1.4) * 0.35 * (p > 0.25 ? 1 : 0);
        lampB.position.set(L.at[SHIP].x, Y.cap + 1.8, L.at[SHIP].z);
        lampB.intensity = smooth(hit) * (1.1 - release * 0.7);
      },
      camera(p, out, portrait) {
        const m = portrait ? 1 : 0;
        if (m !== mode) arrange(m);
        const K = SHOTS[m];
        let i = 0;
        while (i < K.length - 2 && p > K[i + 1][0]) i++;
        const a = K[i], b = K[i + 1], e = smooth(seg(p, a[0], b[0]));
        out.pos.set(lerp(a[1], b[1], e), lerp(a[2], b[2], e), lerp(a[3], b[3], e));
        out.look.set(lerp(a[4], b[4], e), lerp(a[5], b[5], e), lerp(a[6], b[6], e));
        out.fov = lerp(a[7], b[7], e);
      },
    };
  },
};

const TAN = new THREE.Vector3(), SIDE = new THREE.Vector3();

// p, camera x y z, look x y z, field of view. [landscape, portrait]
const SHOTS = [
  [
    [0, -3.2, 8.4, 15.6, 0, 2.6, 0, 36],
    [0.1, 0.6, 8.6, 16.4, 0.5, 2.4, 0, 36],
    [0.2, 2.3, 8.4, 13.2, 0.5, 0.6, 0, 36],
    [0.25, 1.5, 8.2, 13.0, 0.5, 0.6, 0, 36],
    [0.315, -5.6, 3.7, 2.3, -2.1, 1.0, -1.35, 38],
    [0.49, -3.2, 3.7, 2.5, 0.9, 1.0, -1.4, 38],
    [0.56, -3.3, 3.5, 3.4, -1.7, 1.05, -0.3, 36],
    [0.74, 1.8, 3.4, 3.7, 2.2, 1.05, -0.3, 36],
    [0.785, 3.4, 3.7, 4.9, 0.9, 1.0, 0.3, 38],
    [0.835, 5.2, 3.9, 5.2, 2.2, 1.0, 0.5, 38],
    [0.865, 5.3, 4.2, 5.4, 2.4, 1.0, 0.5, 38],
    [0.935, 2.6, 13.0, 9.8, 0.5, 0.2, -0.35, 36],
    [1, 1.8, 12.9, 9.7, 0.5, 0.2, -0.35, 36],
  ],
  [
    [0, -1.6, 8.2, 13.2, 0, 2.9, 0, 36],
    [0.1, 0.6, 8.2, 12.6, 0, 2.5, 0, 36],
    [0.2, 1.0, 8.4, 8.4, 0, 0.6, 0, 36],
    [0.25, 0.4, 8.2, 8.0, 0, 0.6, -0.2, 36],
    [0.315, -1.5, 5.3, 2.4, -0.5, 1.0, -1.5, 38],
    [0.49, 1.3, 5.3, 2.4, 0.5, 1.0, -1.5, 38],
    [0.56, -1.4, 5.3, 4.0, -0.5, 1.0, -0.1, 38],
    [0.74, 1.4, 5.3, 4.0, 0.5, 1.0, -0.1, 38],
    [0.785, -0.4, 5.3, 5.6, -0.3, 1.0, 1.2, 38],
    [0.835, 1.6, 5.2, 5.7, 0.6, 1.0, 1.4, 38],
    [0.865, 1.6, 5.3, 5.8, 0.6, 1.0, 1.4, 38],
    [0.935, 0.7, 9.8, 6.2, 0, 0.3, -0.1, 36],
    [1, 0.4, 9.6, 6.0, 0, 0.3, -0.1, 36],
  ],
];
