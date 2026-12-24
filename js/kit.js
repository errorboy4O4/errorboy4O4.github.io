// Shared look and motion tools. Every scene builds from these so the world feels like one place.
import * as THREE from '../vendor/three.min.js';

export { THREE };

export const P = {
  night: 0x070812, ink: 0x12142a, slate: 0x23274a, steel: 0x5a628f, mist: 0xa9b1d6, paper: 0xeceefa,
  violet: 0x8b7cff, indigo: 0x5546ff, cyan: 0x3ec6e0, green: 0x4fd195, coral: 0xff8a66, amber: 0xffc061,
};

/** Height in pixels of the picture the scenes are drawn into. Multiply gl_PointSize by viewH / 810 so dots keep their size. */
export const VIEW = { h: { value: 810 } };

/* ---- time and easing ---- */
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
/** Progress of v through the window a..b, clamped to 0..1. */
export const seg = (v, a, b) => clamp((v - a) / (b - a));
export const smooth = (t) => t * t * (3 - 2 * t);
export const inOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const outExpo = (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t));
export const outBack = (t, k = 1.5) => 1 + (k + 1) * (t - 1) ** 3 + k * (t - 1) ** 2;
/** Frame-rate independent chase. */
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
/** Rises over a..b, holds, falls over c..d. */
export const pulse = (v, a, b, c, d) => smooth(seg(v, a, b)) * (1 - smooth(seg(v, c, d)));

export function random(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---- materials (cached, so share them; call .clone() before animating one) ---- */
const cache = new Map();
const once = (key, make) => {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
};

/** Satin plastic: the default surface for solid things. */
export const clay = (color, rough = 0.55) =>
  once(`clay${color}|${rough}`, () => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.05 }));
/** Lacquered, with sharp reflections of the violet and cyan softboxes. */
export const gloss = (color, rough = 0.22) =>
  once(`gloss${color}|${rough}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.12 }));
export const metal = (color, rough = 0.28) =>
  once(`metal${color}|${rough}`, () => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.95 }));
/** Tinted see-through panel. No transmission pass, so it is cheap. */
export const glass = (color = P.violet, opacity = 0.16) =>
  once(`glass${color}|${opacity}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.08, metalness: 0, transparent: true, opacity, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }));
/** Light source. power above 1 blooms. Not cached: animate .color with setGlow. */
export const glow = (color, power = 1.6) => {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) });
  m.userData.base = new THREE.Color(color);
  return m;
};
export const setGlow = (m, power, color) => {
  if (color !== undefined) m.userData.base.set(color);
  m.color.copy(m.userData.base).multiplyScalar(power);
};

/* ---- geometry ---- */
export const roundedBox = (w, h, d, r = 0.08, s = 3) =>
  once(`rb${w}|${h}|${d}|${r}|${s}`, () => new THREE.RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2, h / 2, d / 2)));

export function mesh(geometry, material, { at, shadow = true, name } = {}) {
  const m = new THREE.Mesh(geometry, material);
  if (at) m.position.set(...at);
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  if (name) m.name = name;
  return m;
}
export const box = (w, h, d, material, o = {}) => mesh(roundedBox(w, h, d, o.r ?? 0.08), material, o);

/** Many copies of one shape. put(i, {x,y,z, rx,ry,rz, s | sx,sy,sz, color}); call done() after a batch. */
export function many(geometry, material, count, { shadow = true, colors = false } = {}) {
  const m = new THREE.InstancedMesh(geometry, material, count);
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  m.frustumCulled = false;
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  if (colors) for (let i = 0; i < count; i++) m.setColorAt(i, c.set(0xffffff));
  m.put = (i, v) => {
    o.position.set(v.x ?? 0, v.y ?? 0, v.z ?? 0);
    o.rotation.set(v.rx ?? 0, v.ry ?? 0, v.rz ?? 0);
    const s = Math.max(v.s ?? 1, 1e-4);
    o.scale.set(v.sx ?? s, v.sy ?? s, v.sz ?? s);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    if (v.color !== undefined) m.setColorAt(i, c.set(v.color).multiplyScalar(v.power ?? 1));
  };
  m.done = () => {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  };
  return m;
}

/* ---- pictures and words on surfaces ---- */
export const FONT = '"Mona Sans", "Segoe UI", sans-serif';

/** Plane showing a canvas drawing. draw(ctx, W, H) works in pixels: W = w*px. Call .redraw() to repaint. */
export function panel(w, h, draw, { px = 160, lit = false, transparent = true, at, dense = 2 } = {}) {
  const canvas = document.createElement('canvas');
  // Drawn denser than asked so words stay crisp in close-ups; the drawing code still sees the size it asked for.
  const ow = Math.round(w * px), oh = Math.round(h * px);
  const k = Math.min(dense, 4096 / Math.max(ow, oh));
  canvas.width = Math.round(ow * k);
  canvas.height = Math.round(oh * k);
  const ctx = canvas.getContext('2d');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 16;
  const material = lit
    ? new THREE.MeshStandardMaterial({ map, transparent, roughness: 0.7 })
    : new THREE.MeshBasicMaterial({ map, transparent, toneMapped: false });
  if (transparent) material.depthWrite = false;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  if (at) m.position.set(...at);
  m.receiveShadow = lit;
  m.redraw = (fn = draw) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.scale(k, k);
    fn(ctx, ow, oh);
    ctx.restore();
    map.needsUpdate = true;
  };
  m.redraw();
  return m;
}

/** One line of text sized to fit. h is the height of the plane in world units. */
export function label(text, { h = 0.4, color = '#eceefa', weight = 650, px = 160, at, stretch = 100, lit = false } = {}) {
  const probe = document.createElement('canvas').getContext('2d');
  const size = h * px * 0.72;
  const set = (c) => {
    c.font = `${weight} ${size}px ${FONT}`;
    if ('fontStretch' in c && stretch !== 100) c.fontStretch = stretch > 100 ? 'expanded' : 'condensed';
  };
  set(probe);
  const w = (probe.measureText(text).width + size * 0.3) / px;
  const m = panel(w, h, (c, W, H) => {
    set(c);
    c.fillStyle = color;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, W / 2, H * 0.53);
  }, { px, at, lit });
  m.userData.width = w;
  return m;
}

/** Glowing wire along points with light running through it. Set .flow (0..1) for how much is drawn, .shift to move the light. */
export function wire(points, { radius = 0.025, color = P.cyan, color2 = P.violet, power = 1.5, dashes = 6, segments = 90 } = {}) {
  const curve = points.isCurve ? points : new THREE.CatmullRomCurve3(points.map((v) => (v.isVector3 ? v : new THREE.Vector3(...v))));
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: { flow: { value: 1 }, shift: { value: 0 }, power: { value: power }, dashes: { value: dashes }, a: { value: new THREE.Color(color) }, b: { value: new THREE.Color(color2) }, alpha: { value: 1 } },
    vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 u; uniform float flow,shift,power,dashes,alpha; uniform vec3 a,b;
      void main(){ if(u.x>flow) discard; float d=fract(u.x*dashes-shift); float head=smoothstep(.55,1.,d);
      gl_FragColor=vec4(mix(b,a,u.x)*(.32+head*power), alpha*(.45+head*.55)); }`,
  });
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, 6), material);
  m.curve = curve;
  Object.defineProperties(m, {
    flow: { get: () => material.uniforms.flow.value, set: (v) => { material.uniforms.flow.value = v; m.visible = v > 0.001; } },
    shift: { get: () => material.uniforms.shift.value, set: (v) => { material.uniforms.shift.value = v; } },
    alpha: { get: () => material.uniforms.alpha.value, set: (v) => { material.uniforms.alpha.value = v; } },
  });
  return m;
}

/** Round stage that catches shadows and light, then melts into the fog. */
export function stage(radius = 14, color = P.ink, { y = 0, grid = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0.1, envMapIntensity: 0.5, transparent: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.stageR = { value: radius };
    s.uniforms.stageG = { value: grid };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vStage;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvStage = position.xy;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vStage; uniform float stageR, stageG;')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        if (stageG > 0.) { vec2 g = abs(fract(vStage / stageG - .5) - .5) / fwidth(vStage / stageG); gl_FragColor.rgb += vec3(.10,.12,.28) * (1. - min(min(g.x, g.y), 1.)) * .55; }
        gl_FragColor.a *= 1. - smoothstep(stageR * .45, stageR, length(vStage));`);
  };
  const g = new THREE.Mesh(new THREE.CircleGeometry(radius, 64), m);
  g.rotation.x = -Math.PI / 2;
  g.position.y = y;
  g.receiveShadow = true;
  return g;
}

/** Soft floating motes. Call .tick(t). */
export function dust(count = 160, size = [16, 8, 16], color = P.mist) {
  const r = random(count);
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos.set([(r() - 0.5) * size[0], r() * size[1], (r() - 0.5) * size[2]], i * 3);
    seed[i] = r();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { t: { value: 0 }, c: { value: new THREE.Color(color) }, viewH: VIEW.h },
    vertexShader: `attribute float seed; uniform float t, viewH; varying float v;
      void main(){ vec3 p=position; p.y+=sin(t*.25+seed*40.)*.5; p.x+=cos(t*.18+seed*70.)*.6;
      vec4 q=modelViewMatrix*vec4(p,1.); v=.35+.65*pow(.5+.5*sin(t*.7+seed*90.),3.); gl_PointSize=min((8.+seed*22.)/-q.z*3.,9.)*viewH/810.; gl_Position=projectionMatrix*q; }`,
    fragmentShader: 'uniform vec3 c; varying float v; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(c*v,smoothstep(.5,.05,d)*.35*v); }',
  });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  p.tick = (t) => { m.uniforms.t.value = t; };
  return p;
}
