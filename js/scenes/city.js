// The opening: my real GitHub year as a city at night, one tower per day, one lit window per contribution.
// The same contributions, as loose cubes, fly in from the dark and are forged into my name.
import { THREE, P, clamp, lerp, seg, smooth, inOut, outBack, damp, many, label, random, VIEW } from '../kit.js';

const load = (f) => fetch(new URL(`../../assets/${f}`, import.meta.url)).then((r) => r.json());
const [glyphs, year] = await Promise.all([load('glyphs.json'), load('year.json')]);

const GAP = 0.345;
const WIDE = 0.28;
const STEP = 3.6 / Math.max(...year.days); // height of one contribution
const WEEKS = Math.ceil(year.days.length / 7);
const HIGH = Math.max(...year.days);
const dayAt = (i) => new Date(Date.parse(year.from) + i * 864e5);
const DEEP = 1.5; // the name stands this far in front of the year
const FORGE = [1.27, 0.68]; // when the light starts to run through the cubes, and how long it takes

/* ---- shapes ---- */

function outline(ch, path) {
  for (const [op, ...v] of glyphs[ch].d) {
    if (op === 'M') path.moveTo(...v);
    else if (op === 'L') path.lineTo(...v);
    else if (op === 'Q') path.quadraticCurveTo(...v);
    else if (op === 'C') path.bezierCurveTo(...v);
    else if (path.closePath) path.closePath();
    else path.currentPath?.closePath();
  }
  return path;
}

/** Extruded letter. Faces stay dead flat, bevels and curves are shaded round, so light glides along the edges. */
function letter(ch) {
  const raw = new THREE.ExtrudeGeometry(outline(ch, new THREE.ShapePath()).toShapes(), { depth: 0.19, curveSegments: 9, bevelEnabled: true, bevelThickness: 0.028, bevelSize: 0.022, bevelOffset: -0.009, bevelSegments: 3 });
  raw.translate(-glyphs[ch].w / 2, 0, -0.095);
  const at = raw.attributes.position, tris = at.count / 3;
  const spots = new Map(), key = (i) => `${Math.round(at.getX(i) * 2e4)},${Math.round(at.getY(i) * 2e4)},${Math.round(at.getZ(i) * 2e4)}`;
  const faces = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < tris; t++) {
    a.fromBufferAttribute(at, t * 3); b.fromBufferAttribute(at, t * 3 + 1).sub(a); c.fromBufferAttribute(at, t * 3 + 2).sub(a);
    const n = b.cross(c).clone(), area = n.length();
    if (area < 1e-10) { faces.push(null); continue; }
    const f = { n: n.divideScalar(area), area, flat: Math.abs(n.z) > 0.999 };
    faces.push(f);
    for (let k = 0; k < 3; k++) { const q = key(t * 3 + k); if (!spots.has(q)) spots.set(q, []); spots.get(q).push(f); }
  }
  const pos = [], nor = [], index = [], known = new Map(), sum = new THREE.Vector3();
  faces.forEach((f, t) => {
    if (!f) return;
    for (let k = 0; k < 3; k++) {
      const i = t * 3 + k, q = key(i);
      sum.copy(f.n);
      if (!f.flat) {
        const near = spots.get(q).filter((g) => g.n.dot(f.n) > 0.78);
        const cap = near.find((g) => g.flat);
        if (cap) sum.copy(cap.n);
        else { sum.set(0, 0, 0); near.forEach((g) => sum.addScaledVector(g.n, g.area)); sum.normalize(); }
      }
      const id = `${q}|${Math.round(sum.x * 200)},${Math.round(sum.y * 200)},${Math.round(sum.z * 200)}`;
      if (!known.has(id)) { known.set(id, pos.length / 3); pos.push(at.getX(i), at.getY(i), at.getZ(i)); nor.push(sum.x, sum.y, sum.z); }
      index.push(known.get(id));
    }
  });
  raw.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(index);
  return g;
}

/** A tower one unit high with cut corners and no underside: 28 triangles. The shader keeps the cut the same size at any height. */
function tower(w, cut) {
  const r = w / 2, s = r - cut, pos = [], nor = [];
  const oct = (y, o) => [[o, s], [s, o], [-s, o], [-o, s], [-o, -s], [-s, -o], [s, -o], [o, -s]].map(([x, z]) => [x, y, z]);
  const low = oct(0, r), mid = oct(1 - cut, r), top = oct(1, r - cut).map(([x, y, z]) => [clamp(x, -s, s), y, clamp(z, -s, s)]);
  const face = (p, q, u, v) => {
    const n = new THREE.Vector3().subVectors(q, p).cross(new THREE.Vector3().subVectors(u, p)).normalize();
    const list = v ? [p, q, u, p, u, v] : [p, q, u];
    if (n.x * (p.x + u.x) + n.z * (p.z + u.z) + n.y < 0) { n.negate(); list.reverse(); }
    for (const o of list) { pos.push(o.x, o.y, o.z); nor.push(n.x, n.y, n.z); }
  };
  const V = (l) => l.map((o) => new THREE.Vector3(...o));
  const L = V(low), M = V(mid), T = V(top);
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    face(L[j], L[i], M[i], M[j]);
    if (T[i].distanceTo(T[j]) < 1e-5) face(M[j], M[i], T[i]);
    else face(M[j], M[i], T[i], T[j]);
  }
  const C = [[s, s], [-s, s], [-s, -s], [s, -s]].map(([x, z]) => new THREE.Vector3(x, 1, z));
  face(C[3], C[2], C[1], C[0]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

/** Where the cubes sit inside each letter, chosen so there are exactly as many as contributions. */
function cells(chars, total) {
  const px = 90, ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  ctx.canvas.width = px * 1.1; ctx.canvas.height = px * 1.2;
  const maps = {};
  for (const ch of new Set(chars)) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, 999, 999);
    ctx.setTransform(px, 0, 0, -px, px * 0.1, px);
    ctx.beginPath();
    outline(ch, ctx);
    ctx.fill();
    maps[ch] = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  }
  const at = (step) => chars.flatMap((ch, k) => {
    const w = glyphs[ch].w, m = maps[ch], out = [], cols = Math.ceil(w / step), rows = Math.ceil(0.95 / step);
    for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
      const x = w / 2 + (q - (cols - 1) / 2) * step, y = (r + 0.5) * step;
      let sum = 0;
      for (let j = 0; j < 25; j++) {
        const u = Math.round((x + ((j % 5) - 2) * step * 0.2 + 0.1) * px), v = Math.round((1 - y - (Math.floor(j / 5) - 2) * step * 0.2) * px);
        if (u >= 0 && v >= 0 && u < m.width && v < m.height) sum += m.data[(v * m.width + u) * 4 + 3];
      }
      if (sum > 0) out.push({ k, x: x - w / 2, y, full: sum / 6375 });
    }
    return out;
  });
  let lo = 0.04, hi = 0.2;
  for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (at(mid).filter((c) => c.full > 0.5).length > total) lo = mid; else hi = mid; }
  return { step: hi, list: at(hi).sort((a, b) => b.full - a.full).slice(0, total) };
}

/* ---- shaders ---- */

// One lit window per contribution, two to a floor. b = place on the tower in world units, n = which way the wall faces.
const WINDOWS = `
float windows(vec3 b, vec3 n, float count){
  if (count < .5 || abs(n.y) > .3 || max(abs(n.x), abs(n.z)) < .9) return 0.;
  vec2 q = vec2(abs(n.x) > .5 ? b.z * -sign(n.x) : b.x * sign(n.z), b.y - .07);
  vec2 pitch = vec2(.114, ${(STEP * 2).toFixed(5)}), id = vec2(step(0., q.x), floor(q.y / pitch.y));
  if (id.y < 0. || id.y * 2. + id.x > count - .5) return 0.;
  vec2 d = abs(vec2(abs(q.x) - .057, (fract(q.y / pitch.y) - .5) * pitch.y)) - vec2(.034, .068), w = fwidth(b.xy) + fwidth(b.zy) + 1e-4;
  vec2 k = clamp(.5 - d / w, 0., 1.);
  return k.x * k.y;
}`;
// While the name stands there, the walls right behind it go dark, so every letter keeps a clean outline. hush = where the
// letters still stand (from x to x).
const HUSH = `uniform vec2 hush;
float behind(float x, float y){ return mix(1., .13, smoothstep(hush.x - .5, hush.x + .5, x) * (1. - smoothstep(hush.y - .1, hush.y + .5, x)) * (1. - smoothstep(1.15, 1.9, y))); }`;
const TOWER_HEAD = 'attribute float count; varying vec3 vB, vN0; varying vec4 vDay;';
// Keeps the bevel its true size however tall the tower is, and hands the picture part what it needs.
const TOWER_PLACE = `float tall = length(instanceMatrix[1].xyz);
  transformed.y = position.y > .5 ? 1. - (1. - position.y) / tall : position.y;
  vB = vec3(position.x, transformed.y * tall, position.z); vN0 = normal; vDay = vec4(count, tall, instanceMatrix[3].x, instanceMatrix[3].z);`;

// A ring of light that runs outward over the city. ring = where it started (x, z), how far it is, how strong.
const RING = 'float ringAt(vec2 q, vec4 ring){ float d = distance(q, ring.xy) - ring.z; return ring.w * exp(-d * d * 2.2); }';

const SKY = `precision highp float; varying vec2 u; uniform float t, power;
float veil(vec2 p, float h, float s){ float d = p.y - h; return d < 0. ? exp(d * 34.) : exp(-d * s); }
void main(){
  vec2 p = vec2(u.x, u.y * 1.4 - .4); float x = p.x * 6.283; // the horizon lies at p.y = 0
  float low = p.y > 0. ? exp(-p.y * 9.) : exp(p.y * 14.), side = smoothstep(.2, .85, p.x);
  vec3 c = mix(vec3(.10,.075,.42), vec3(.02,.24,.36), side) * low * .42;
  float h1 = .20 + .045 * sin(x * 1.3 + t * .06) + .02 * sin(x * 3.1 - t * .09);
  float h2 = .27 + .05 * sin(x * .9 - t * .05 + 2.) + .018 * sin(x * 4.3 + t * .07);
  float ray1 = .62 + .24 * sin(x * 9. + sin(x * 2.3 + t * .11) * 2.6 + t * .10) + .14 * sin(x * 23. - t * .13);
  float ray2 = .62 + .24 * sin(x * 7. + sin(x * 3.1 - t * .08) * 3.1 - t * .09) + .14 * sin(x * 19. + t * .12);
  c += vec3(.03,.30,.34) * veil(p, h1, 9.) * ray1 * smoothstep(.30, .62, p.x) * .30;
  c += vec3(.20,.10,.52) * veil(p, h2, 7.) * ray2 * (1. - .6 * side) * .26;
  float rim = smoothstep(0., .16, p.x) * smoothstep(1., .84, p.x) * smoothstep(1., .55, p.y);
  gl_FragColor = vec4(c * rim * power, 1.);
}`;

const FLOOR = `precision highp float; varying vec3 vP; uniform vec3 eye; uniform vec4 spot, ring; uniform float front, heat, top, name, radius, grown, t;
${RING}
// Night traffic: every street has a light or two of its own, with a short tail. q = across the street, along it.
float car(float q, float along, float seed){
  float id = floor(q + .5), h = fract(sin(id * 12.9898 + seed) * 43758.5453), way = h > .5 ? 1. : -1.;
  float s = fract(along * way * .034 - t * (.035 + .03 * h) + h * 7.), d = abs(q - id), w = max(.012, fwidth(q) * .8);
  return exp(-d * d / (w * w)) * (exp(-s * 26.) * smoothstep(0., .004, s));
}
void main(){
  vec3 v = normalize(eye - vP);
  float r = length(vP.xz), far = smoothstep(radius * .40, radius * .96, r);
  float grazing = pow(1. - clamp(v.y, 0., 1.), 3.);
  vec3 c = vec3(.0042, .0055, .0155);
  c += mix(vec3(.022,.016,.085), vec3(.004,.050,.075), smoothstep(-9., 9., vP.x)) * exp(-pow((vP.z + 3.) * .19, 2.)) * (.35 + .65 * grazing); // the sky, seen in the polish
  float city = exp(-dot(vec2(vP.x - 8.6, vP.z * 1.2), vec2(vP.x - 8.6, vP.z * 1.2)) * .045);
  c += vec3(.006,.085,.115) * city * grown * mix(1., .4, top);
  float under = exp(-abs(vP.z - 1.75) * 1.5) * smoothstep(name + 1.2, name - .8, abs(vP.x));
  c += vec3(.050,.052,.105) * under * min(name * .3, 1.) * smoothstep(-1., 1., front - vP.x);
  c += vec3(.25,.55,.8) * heat * exp(-pow(vP.x - front, 2.) * .9 - pow(vP.z - 1.7, 2.) * .22);
  c += vec3(.030,.034,.10) * spot.w * exp(-dot(vP.xz - spot.xz, vP.xz - spot.xz) * .55);
  vec2 g = vP.xz / ${(GAP * 7).toFixed(3)}, w = fwidth(g) * 1.15; vec2 l = abs(fract(g - .5) - .5) / w;
  float line = (1. - min(min(l.x, l.y), 1.)) * clamp(.10 / max(w.x, w.y), 0., 1.);
  c += vec3(.030,.038,.095) * line * (1. - far);
  float busy = grown * (1. - .65 * top) * (1. - far) * smoothstep(7.5, 4., vP.z + top * 2.5); // no traffic behind the words
  c += (vec3(.30,1.05,1.25) * car(g.x, vP.z, 3.) + vec3(.70,.50,1.5) * car(g.y, vP.x, 8.)) * busy;
  c += vec3(.030,.055,.13) * ringAt(vP.xz, ring);
  float a = mix(mix(.90, .50, grazing), 1., top);
  gl_FragColor = vec4(c, a * (1. - far));
}`;

export default {
  id: 'city',
  side: 'center',
  mood: { bg: 0x05060f, key: 0xe6e8ff, keyPower: 3.7, keyAt: [-3, 9, 11], rim: P.cyan, rimPower: 3, rimAt: [8, 5, -9], fill: 0.3, fogNear: 19, fogFar: 46, bloom: 0.24 },

  create({ calm }) {
    const group = new THREE.Group();
    const under = new THREE.Group(); // everything here is the world upside down, seen through the polished floor
    under.scale.y = -1;
    group.add(under);
    const U = {
      front: { value: 99 }, sweep: { value: 99 }, clock: { value: 0 }, heat: { value: 0 }, wave: { value: 99 }, hush: { value: new THREE.Vector2(99, 0) },
      finger: { value: new THREE.Vector4() }, tap: { value: new THREE.Vector4() }, ring: { value: new THREE.Vector4() }, home: { value: group.position }, dim: { value: 1 },
    };

    /* sky and floor */
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(92, 35), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: U.clock, power: { value: 1 } },
      vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: SKY,
    }));
    sky.position.set(0, 7.2, -25);
    sky.renderOrder = -5;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(27, 48), new THREE.ShaderMaterial({
      transparent: true,
      uniforms: { eye: { value: new THREE.Vector3() }, spot: U.tap, ring: U.ring, t: U.clock, front: U.front, heat: U.heat, top: { value: 0 }, name: { value: 7.4 }, radius: { value: 27 }, grown: { value: 1 } },
      vertexShader: 'varying vec3 vP; void main(){ vP=vec3(position.x,0.,-position.y); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: FLOOR,
    }));
    floor.rotation.x = -Math.PI / 2;
    floor.renderOrder = -4;
    floor.onBeforeRender = (r, s, cam) => { floor.material.uniforms.eye.value.setFromMatrixPosition(cam.matrixWorld).sub(group.position); };
    // Stars stay put and only breathe: anything that drifts would leave faint trails in the built-up picture.
    const sown = random(150), starAt = [], starSeed = [];
    for (let i = 0; i < 170; i++) { starAt.push((sown() - 0.5) * 76, 3 + sown() * 17, -24 + sown() * 3); starSeed.push(sown()); }
    const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(starAt, 3)).setAttribute('seed', new THREE.Float32BufferAttribute(starSeed, 1)), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: U.clock, viewH: VIEW.h, power: sky.material.uniforms.power },
      vertexShader: 'attribute float seed; uniform float t, viewH, power; varying float v; void main(){ v=(.25+.75*seed*seed)*(.75+.25*sin(t*.5+seed*90.))*power; gl_PointSize=(2.2+seed*3.)*viewH/810.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying float v; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(.62,.70,1.)*smoothstep(.5,.1,d)*v*.55,1.); }',
    }));
    stars.frustumCulled = false;
    group.add(sky, floor, stars);

    /* the year */
    const days = year.days.map((n, i) => ({
      n, i, x: (Math.floor(i / 7) - (WEEKS - 1) / 2) * GAP, z: ((i % 7) - 3) * GAP, lift: 0,
      h: n ? 0.16 + n * STEP : 0.05,
    }));
    const busy = days.filter((d) => d.n), quiet = days.filter((d) => !d.n);
    const best = busy.reduce((a, b) => (b.n > a.n ? b : a));
    const lo = new THREE.Color(P.indigo), hi = new THREE.Color(P.cyan), gold = new THREE.Color(P.amber), c = new THREE.Color();

    const shape = tower(WIDE, 0.028);
    shape.setAttribute('count', new THREE.InstancedBufferAttribute(new Float32Array(busy.map((d) => d.n)), 1));
    const body = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.35 });
    body.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { clock: U.clock, tap: U.tap, ring: U.ring, hush: U.hush });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${TOWER_HEAD}`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal; objectNormal.y *= length(instanceMatrix[1].xyz);')
        .replace('#include <begin_vertex>', `vec3 transformed = position; ${TOWER_PLACE}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vB, vN0; varying vec4 vDay; uniform float clock; uniform vec4 tap, ring; ${RING} ${HUSH} ${WINDOWS}`)
        .replace('#include <emissivemap_fragment>', `
          vec3 tone = vColor.rgb; float big = clamp(vDay.x / ${HIGH.toFixed(1)}, 0., 1.);
          float lamp = windows(vB, vN0, vDay.x) * (.86 + .14 * sin(clock * .5 + floor(vB.y / ${(STEP * 2).toFixed(4)}) * 2.4 + vDay.z * 3.));
          float roof = smoothstep(vDay.y - .032, vDay.y - .022, vB.y) * smoothstep(.06, .3, vDay.y);
          float touch = tap.w * exp(-dot(vDay.zw - tap.xz, vDay.zw - tap.xz) * 1.1);
          diffuseColor.rgb = tone * .30;
          totalEmissiveRadiance += mix(tone, vec3(.85,.95,1.), .30) * lamp * (.80 + .35 * big + touch * .5);
          totalEmissiveRadiance += tone * (roof * (1.0 + .75 * big) + .05 + .10 * vB.y / vDay.y + touch * .22);
          totalEmissiveRadiance += tone * ringAt(vDay.zw, ring) * (.35 + .5 * vB.y / vDay.y + lamp * .5);
          float quiet = behind(vDay.z, vB.y); totalEmissiveRadiance *= quiet; diffuseColor.rgb *= quiet;`);
    };
    const towers = many(shape, body, busy.length, { colors: true });
    busy.forEach((d, j) => towers.setColorAt(j, d === best ? c.copy(gold) : c.copy(lo).lerp(hi, Math.sqrt(d.n / HIGH))));

    const stone = new THREE.MeshStandardMaterial({ color: 0x252b58, roughness: 0.42, metalness: 0.3 });
    stone.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { wave: U.wave, tap: U.tap, ring: U.ring });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vDay;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDay = instanceMatrix[3].xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vDay; uniform float wave; uniform vec4 tap, ring; ' + RING)
        .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += vec3(.10,.22,.60) * (exp(-pow(vDay.x - wave, 2.) * .8) * .9 + ringAt(vDay, ring) * .8 + tap.w * .55 * exp(-dot(vDay - tap.xz, vDay - tap.xz) * 1.1));`);
    };
    const slab = tower(WIDE, 0.028);
    const pads = many(slab, stone, quiet.length);
    pads.castShadow = false;
    pads.boundingSphere = towers.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.5, 0), 11.5);
    group.add(towers, pads);

    // Their mirror image: no lights, just the glow, gone after a short way down.
    const twin = new THREE.InstancedMesh(shape, new THREE.ShaderMaterial({
      uniforms: { dim: U.dim, hush: U.hush },
      vertexShader: `${TOWER_HEAD} varying vec3 vC; void main(){ vec3 transformed = position; ${TOWER_PLACE} vC = instanceColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(transformed, 1.); }`,
      fragmentShader: `precision highp float; varying vec3 vB, vN0, vC; varying vec4 vDay; uniform float dim; ${HUSH} ${WINDOWS}
        void main(){ float lamp = windows(vB, vN0, vDay.x), roof = smoothstep(vDay.y - .032, vDay.y - .022, vB.y);
        vec3 c = vC * (.05 + .05 * max(vN0.z, 0.)) + mix(vC, vec3(.85,.95,1.), .3) * lamp * 1.1 + vC * roof * 1.4;
        gl_FragColor = vec4(c * dim * behind(vDay.z, vB.y) * exp(-vB.y * .75), 1.); }`,
    }), busy.length);
    twin.instanceMatrix = towers.instanceMatrix;
    twin.instanceColor = towers.instanceColor;
    twin.frustumCulled = false;
    under.add(twin);

    // The best day sends a soft light up into the night.
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.85).translate(0, 0.425, 0), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { power: { value: 0 }, c: { value: gold } },
      vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 u; uniform float power; uniform vec3 c; void main(){ float x=abs(u.x-.5)*2., w=.16+u.y*.55; float k=exp(-x*x/(w*w)*2.6)*pow(1.-u.y,1.7)*smoothstep(1.,.8,x); gl_FragColor=vec4(c*k*power,1.); }',
    }));
    group.add(beam);

    /* month names on the floor, for the view from above */
    const months = new THREE.Group();
    let last = -1;
    days.forEach((d) => {
      const m = dayAt(d.i).getUTCMonth();
      if (d.i % 7 === 0 && m !== last) {
        if (last !== -1 || dayAt(d.i).getUTCDate() < 15) {
          const t = label(dayAt(d.i).toLocaleString('en', { month: 'short', timeZone: 'UTC' }), { h: 0.74, color: '#f1f3ff', weight: 700 });
          t.rotation.x = -Math.PI / 2;
          t.position.set(d.x + 0.4, 0.03, 4.1 * GAP + 0.24);
          months.add(t);
        }
        last = m;
      }
    });
    // The best day gets a word of its own, in its own colour.
    const top1 = label(`Best day: ${best.n} contributions`, { h: 0.74, color: '#ffcb78', weight: 700 });
    top1.rotation.x = -Math.PI / 2;
    top1.position.set(9.3 - top1.userData.width / 2, 0.03, 4.1 * GAP + 0.98);
    months.add(top1);
    group.add(months);

    // On the opening screen the gold tower carries a sign of its own, turned toward the visitor.
    // It hangs on the side with more sky, because the tower moves left as the year goes by.
    const sign = new THREE.Group(), side = best.x < 0 ? 1 : -1;
    const date = dayAt(best.i).toLocaleString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
    [label('My best day', { h: 0.36, color: '#ffcb78', weight: 750, px: 260 }), label(`${best.n} contributions on ${date}`, { h: 0.27, color: '#f1f3ff', weight: 600, px: 260 })].forEach((m, k) => {
      m.position.set((side * m.userData.width) / 2, k ? 0 : 0.29, 0);
      m.material.depthWrite = false;
      sign.add(m);
    });
    sign.position.set(best.x + side * 0.3, best.h + 0.12, best.z);
    sign.rotation.y = -0.5 * clamp(best.x / 8, -1, 1);
    group.add(sign);

    /* the name */
    const skin = new THREE.MeshPhysicalMaterial({ color: 0xdcdff2, roughness: 0.26, metalness: 0.08, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 1.25 });
    // Shared by the letters and their reflection: forging light, travelling gleam, warmth near the pointer.
    const SHINE = `
      float bevel(vec3 n){ float z = abs(n.z); return smoothstep(.04, .3, z) * (1. - smoothstep(.93, .995, z)); }
      vec3 shine(vec3 q, vec3 n){
        float e = bevel(n), d = q.x + q.y * .55 - sweep, hot = max(front - q.x, 0.);
        float side = 1. - smoothstep(.02, .35, abs(n.z));
        vec3 c = vec3(.80,.92,1.1) * (exp(-d * d * 1.3) * (e * 2.0 + .2 + side * .4) + exp(-d * d * .16) * e * .35);
        c += vec3(.55,.85,1.15) * (exp(-hot * 1.15) * 1.5 + exp(-hot * 5.) * 2.);
        float near = finger.w * exp(-dot(q.xy - finger.xy, q.xy - finger.xy) * .55);
        return c + mix(vec3(.42,.32,1.), vec3(.20,.75,.95), smoothstep(-5., 5., q.x)) * near * (e * 1.1 + .10);
      }`;
    const SHINE_IN = 'uniform float sweep, front; uniform vec4 finger;';
    skin.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { sweep: U.sweep, front: U.front, finger: U.finger, home: U.home });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vQ, vN0; uniform vec3 home;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvN0 = normal; vQ = (modelMatrix * vec4(position, 1.)).xyz - home;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vQ, vN0; ${SHINE_IN} ${SHINE}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          if (vQ.x > front) discard;
          float side = 1. - smoothstep(.02, .35, abs(vN0.z)); // the sides are darker glass, so every letter stands clear of the next
          float up = smoothstep(0., 1.25, vQ.y), edge = bevel(vN0);
          diffuseColor.rgb *= mix(mix(vec3(.74,.74,.96), vec3(1.), up), vec3(.12,.09,.36), side);`)
        // Satin white: the fronts carry most of their own light, so they stay the brightest thing here from any angle.
        .replace('#include <emissivemap_fragment>', `vec3 lean = normalize(vN0);
          totalEmissiveRadiance += (1. - side) * (1. - edge) * mix(vec3(.10,.10,.17), vec3(.215,.22,.245), up) * (1. - .55 * smoothstep(1.7, 3.4, vQ.y)) * (1. + .35 * smoothstep(3., 8., abs(vQ.x)));
          totalEmissiveRadiance += edge * (vec3(.75,.80,.95) * max(lean.y * .8 - lean.x * .35, 0.) + vec3(.10,.06,.34) * max(-lean.y, 0.));
          totalEmissiveRadiance += shine(vQ, lean);`);
    };
    const wet = new THREE.ShaderMaterial({
      uniforms: { sweep: U.sweep, front: U.front, finger: U.finger, home: U.home, dim: U.dim },
      vertexShader: 'varying vec3 vQ, vN0; uniform vec3 home; void main(){ vN0 = normal; vec4 q = modelMatrix * vec4(position, 1.); vQ = q.xyz - home; vQ.y = -vQ.y; gl_Position = projectionMatrix * viewMatrix * q; }',
      fragmentShader: `precision highp float; varying vec3 vQ, vN0; uniform float dim; ${SHINE_IN} ${SHINE}
        void main(){ if (vQ.x > front) discard; vec3 n = normalize(vN0);
        float side = 1. - smoothstep(.02, .35, abs(n.z));
        vec3 c = mix(vec3(.56,.60,.82), vec3(.07,.06,.24), side) * (.15 + .85 * max(dot(n, vec3(-.36,.55,.70)), 0.)) + vec3(.10,.06,.36) * max(-n.x, 0.) + vec3(.01,.18,.26) * max(n.x, 0.);
        gl_FragColor = vec4((c + shine(vQ, n)) * dim * exp(-max(vQ.y, 0.) * 2.), 1.); }`,
    });

    const words = ['Kaushik', 'Gaur'].map((word) => [...word]);
    const TRACK = 0.05;
    const letters = [], shapes = {};
    words.forEach((chars, w) => {
      const total = chars.reduce((s, ch) => s + glyphs[ch].w + TRACK, -TRACK);
      let x = -total / 2;
      chars.forEach((ch) => {
        shapes[ch] ??= letter(ch);
        const m = new THREE.Mesh(shapes[ch], skin);
        m.castShadow = m.receiveShadow = true;
        const r = new THREE.Mesh(shapes[ch], wet);
        r.matrixAutoUpdate = false;
        r.matrix = m.matrix;
        group.add(m);
        under.add(r);
        letters.push({ m, r, word: w, at: x + glyphs[ch].w / 2, total, tilt: 0, turn: 0, k: letters.length });
        x += glyphs[ch].w + TRACK;
      });
    });

    /* the contributions as loose cubes, one each, before they become the name */
    const plan = cells(words.flat(), year.total);
    const roll = random(41);
    // Two streams, one from each side, wind around each other and close in on the name.
    const bits = plan.list.map((q) => ({ ...q, way: roll() < 0.5 ? -1 : 1, a: (roll() - 0.5) * 0.7, r: roll(), far: roll(), late: roll(), hue: roll(), rx: roll() * 6 - 3, ry: roll() * 6 - 3 }));
    const cubeSkin = new THREE.ShaderMaterial({
      uniforms: { dim: { value: 1 } },
      vertexShader: 'varying vec2 u; varying vec3 vC, vN0; varying float deep; void main(){ u=uv; vC=instanceColor; vec4 q=instanceMatrix*vec4(position,1.); deep=q.y; vN0=mat3(instanceMatrix)*normal; gl_Position=projectionMatrix*modelViewMatrix*q; }',
      fragmentShader: `precision highp float; varying vec2 u; varying vec3 vC, vN0; varying float deep; uniform float dim;
        void main(){ vec2 d=.5-abs(u-.5), w=fwidth(u); float e=1.-smoothstep(.09,.09+max(w.x,w.y)*1.5,min(d.x,d.y)); vec3 n=normalize(vN0);
        float l=.34+.36*max(n.y,0.)+.30*max(n.z,0.); gl_FragColor=vec4(vC*(l+e*.75)*(dim<1. ? dim*exp(-max(deep,0.)*1.5) : 1.),1.); }`,
    });
    const cubes = many(new THREE.BoxGeometry(1, 1, 1), cubeSkin, bits.length, { shadow: false, colors: true });
    const wetCubes = new THREE.InstancedMesh(cubes.geometry, cubeSkin.clone(), bits.length);
    wetCubes.material.uniforms.dim.value = 0.6;
    wetCubes.instanceMatrix = cubes.instanceMatrix;
    wetCubes.instanceColor = cubes.instanceColor;
    wetCubes.frustumCulled = false;
    group.add(cubes);
    under.add(wetCubes);
    const violet = new THREE.Color(P.violet), white = new THREE.Color(0xdff4ff);

    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), wall = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const spot = new THREE.Vector3(0, 0, 0), aim = new THREE.Vector3(0, 0.8, DEEP);
    let stacked = false, age = 0, was = 0, near = 0;
    let redo = null, way = 1; // a click takes the name apart: its own clock runs back, then forward again
    let ringAge = -2, ringFar = 0;

    return {
      group,
      hits: [towers, pads, ...letters.map((l) => l.m)],
      /** What to say about the tower under the pointer. */
      describe(hit) {
        const d = (hit.object === pads ? quiet : busy)[hit.instanceId];
        if (letters.some((l) => l.m === hit.object)) return calm ? null : `${bits.length} cubes, one for each contribution. Click to build it again.`;
        if (!d) return null;
        return `${dayAt(d.i).toLocaleString('en', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}: ${d.n || 'no'} contribution${d.n === 1 ? '' : 's'}`;
      },
      /** A click on the name rebuilds it; a click on a day sends a ring of light out from there. */
      press(hit) {
        if (calm) return 'stay';
        if (letters.some((l) => l.m === hit.object)) { if (redo === null && age > 4) { redo = FORGE[0] + FORGE[1] + 0.6; way = -1; } }
        else {
          const d = (hit.object === pads ? quiet : busy)[hit.instanceId];
          if (d) { ringAge = 0; U.ring.value.set(d.x, d.z, 0, 0); }
        }
        return 'stay';
      },
      update({ p, t, dt, seen, pointer, fly = 0 }) {
        // The arrival runs on its own clock. Scrolling hurries it along, and once over it stays over until the scene is left.
        if (seen < was) age = 0;
        was = seen;
        age = calm ? 99 : Math.max(age, seen + p * 14);

        if (redo !== null) {
          redo += dt * (way < 0 ? -1.9 : 1);
          if (redo < 0.3) { redo = 0.3; way = 1; }
          if (redo > 4 || p > 0.08 || seen < 1) redo = null;
        }
        const made = redo ?? age;

        // Every few seconds a ring of light runs out from the best day.
        if (!calm) {
          ringAge += dt;
          if (ringAge > 8 && age > 4) { ringAge = 0; U.ring.value.set(best.x, best.z, 0, 0); }
          ringFar = Math.max(ringAge, 0) * 5.2;
          U.ring.value.z = ringFar;
          U.ring.value.w = ringAge < 0 || age < 4 ? 0 : Math.exp(-ringFar * 0.16) * smooth(seg(ringAge, 0, 0.15));
        }

        U.clock.value = t;
        const top = smooth(seg(p, 0.15, 0.75));
        const half = stacked ? 3.2 : 7.6;
        const front = made > 4 ? 99 : lerp(-half - 0.4, half + 0.4, (made - FORGE[0]) / FORGE[1]);
        U.front.value = front;
        U.heat.value = made > 4 ? 0 : smooth(seg(made, FORGE[0] - 0.1, FORGE[0] + 0.1)) * (1 - smooth(seg(made, FORGE[0] + FORGE[1] - 0.05, FORGE[0] + FORGE[1] + 0.35)));
        // Every nine seconds a gleam travels along the edges.
        U.sweep.value = calm || age < 3.4 || redo !== null ? 99 : lerp(-half - 3, half + 4, ((age - 3.4) % 9) / 3.4);

        // Where the pointer is, on the floor and on the name.
        const here = !calm && Math.abs(pointer.ndc.x) <= 1;
        near = damp(near, here ? 1 : 0, 4, dt);
        if (here) {
          const ray = pointer.ray.ray;
          wall.constant = -DEEP - group.position.z;
          if (ray.intersectPlane(wall, TMP)) aim.lerp(TMP.sub(group.position), 1 - Math.exp(-7 * dt));
          ground.constant = -group.position.y;
          if (ray.intersectPlane(ground, TMP) && TMP.sub(group.position).lengthSq() < 500) spot.lerp(TMP, 1 - Math.exp(-7 * dt));
          else spot.lerp(TMP.set(aim.x * 1.15, 0, 0), 1 - Math.exp(-7 * dt));
        }

        /* the year rises in a wave from January to today */
        U.wave.value = age > 4 ? 99 : lerp(-13, 14, seg(age, 0.55, 2.1));
        const ripple = (d) => {
          const far2 = (d.x - spot.x) ** 2 + (d.z - spot.z) ** 2;
          d.lift = damp(d.lift, near * Math.exp(-far2 * 0.9) * (0.8 + 0.2 * Math.cos(Math.sqrt(far2) * 5 - t * 2.4)), 8, dt);
          return clamp((age - 0.75 - ((d.x + 9.4) / 18.8) * 0.85) / 0.95);
        };
        busy.forEach((d, j) => {
          const g = ripple(d);
          const breathe = calm ? 0 : Math.sin(t * 0.8 + d.x * 0.9 + d.z) * 0.012;
          towers.put(j, { x: d.x, y: 0, z: d.z, sx: 1, sy: Math.max(0.04, d.h * (g ? outBack(g, 1.1) : 0) * (1 + breathe) + d.lift * 0.3), sz: 1 });
        });
        towers.done();
        quiet.forEach((d, j) => { ripple(d); pads.put(j, { x: d.x, y: 0, z: d.z, sx: 1, sy: d.h + d.lift * 0.26, sz: 1 }); });
        pads.done();
        beam.position.set(best.x, best.h, best.z);
        beam.rotation.y = -0.45;
        beam.material.uniforms.power.value = 0.42 * smooth(seg(age, 2.2, 3.2)) * (1 - smooth(seg(p, 0.12, 0.4)));
        beam.visible = beam.material.uniforms.power.value > 0.002;

        const told = stacked || innerHeight < 500 ? 0 : // no room for it under the menu on a phone held sideways
          smooth(seg(age, 2.8, 3.6)) * (1 - smooth(seg(p, 0.05, 0.2)));
        sign.visible = told > 0.004;
        sign.children.forEach((m) => { m.material.opacity = told; });

        /* the name */
        const size = stacked ? 1.3 : 1.88;
        U.hush.value.set(lerp(-half - 2.5, half + 2, seg(p, 0.1, 0.46)), stacked ? 3.4 : half * 1.13);
        for (const l of letters) {
          const wide = stacked ? 0 : (l.word ? 1 : -1) * ((l.word ? letters[0].total : letters[7].total) / 2 + 0.2);
          const x = (l.at + wide) * size;
          const y0 = stacked && !l.word ? size * 0.92 : 0.045;
          // The word stands on a gentle curve, every letter turned a little toward the visitor.
          const z0 = DEEP + (stacked && l.word ? 0.5 : 0) + x * x * 0.012;
          const face = Math.atan((x + 1) / 14) * -0.6;
          const pull = near * Math.exp(-((x - aim.x) ** 2) * 0.32 - Math.max(0, Math.abs(aim.y - y0 - 0.6) - 0.8) ** 2 * 0.5) * (1 - top);
          l.tilt = damp(l.tilt, pull, 6, dt);
          l.turn = damp(l.turn, pull * clamp((aim.x - x) * 0.55, -1, 1), 6, dt);
          // On scroll the letters let go one by one and sail up past the camera.
          const go = seg(p, 0.05 + l.k * 0.022, 0.34 + l.k * 0.022);
          const g = go * go;
          l.m.position.set(x * (1 + g * 0.9), y0 + g * 11, z0 + g * 9 + l.tilt * 0.22); // in front of the year, so no tower hides a letter
          l.m.rotation.set(l.tilt * -0.15 - g * 1.5, face * (1 - g) + l.turn * 0.34 + g * (l.k % 2 ? 1.4 : -1.4) + (calm ? 0 : Math.sin(t * 0.45 + l.k * 0.5) * 0.018), g * (l.k - 5) * 0.12);
          l.m.scale.setScalar(size);
          l.m.visible = go < 1;
          l.m.updateMatrix();
          l.r.visible = g < 0.2 && top < 0.98;
          l.r.matrixWorldNeedsUpdate = true;
        }
        U.finger.value.set(aim.x, aim.y, 0, near);
        U.tap.value.set(spot.x, 0, spot.z, near);

        /* contributions fly in on a long spiral around the name and lock into place */
        const loose = made < FORGE[0] + FORGE[1] + 0.6;
        cubes.visible = wetCubes.visible = loose;
        if (loose) {
          const unit = plan.step * size * 0.86;
          bits.forEach((b, j) => {
            const l = letters[b.k];
            SPOT.set(b.x, b.y, 0.05).applyMatrix4(l.m.matrix);
            const e = clamp((made - (b.way > 0 ? 1 - b.k / 10 : b.k / 10) * 0.26 - b.late * 0.18) / 0.9);
            const k = (1 - e) ** 2.1;
            const R = k * (2.5 + b.r * 0.8), a = b.a + (b.way > 0 ? Math.PI : 0) + k * 3.4 + SPOT.x * 0.62;
            const done = seg(front - SPOT.x, 0, 0.9);
            const heat = Math.exp(-((front - SPOT.x) ** 2) * 1.6);
            const s = unit * smooth(seg(e, 0, 0.14)) * (1 + k * 0.25) * (1 - done);
            cubes.put(j, {
              x: SPOT.x + b.way * k * (8 + b.far * 1.5), y: SPOT.y + R * (1.02 + Math.sin(a)), z: SPOT.z + R * Math.cos(a) * 1.7 - k * 1.5,
              rx: b.rx * k * 2, ry: b.ry * k * 2, s,
            });
            c.copy(b.way > 0 ? hi : violet).lerp(lo, b.hue * 0.45).multiplyScalar(1.1).lerp(white, heat * 0.8).multiplyScalar(1 + heat * 1.2);
            cubes.setColorAt(j, c);
          });
          cubes.done();
        }

        const f = floor.material.uniforms;
        f.top.value = top;
        f.name.value = half * (1 - smooth(seg(p, 0.05, 0.4)));
        f.grown.value = smooth(seg(age, 1.4, 2.6));
        U.dim.value = 1 - smooth(seg(top, 0.3, 0.95));
        under.visible = U.dim.value > 0.01;
        sky.material.uniforms.power.value = smooth(seg(age, 0, 1.4)) * (1 - top) * (1 - smooth(seg(fly, 0, 0.3)));
        sky.visible = sky.material.uniforms.power.value > 0.004;
        months.visible = p > 0.44;
        months.children.forEach((m) => { m.material.opacity = smooth(seg(p, 0.45, 0.72)); });
        if (stacked) top1.material.opacity = smooth(seg(p, 0.74, 0.92)); // on a phone it would be cut off on the way
      },
      camera(p, out, portrait) {
        stacked = portrait;
        const e = inOut(seg(p, 0.12, 0.92));
        const settle = (1 - seg(age, 0, 2.6)) ** 3; // starts low and further back, comes to rest as the name locks
        if (portrait) {
          // A phone is too narrow for the whole year side on, so look down its length instead.
          out.pos.set(lerp(-0.6, 12, e), lerp(2.2, 7.5, e) - settle * 0.9, lerp(14, 4.6, e) + settle * 2);
          out.look.set(lerp(0, 4.6, e), lerp(1.2, 0.2, e), 0);
          out.fov = lerp(32, 40, e);
          return;
        }
        // Street level, then up until the city reads as the contribution graph it is.
        const mid = Math.sin(e * Math.PI), pan = mid * 0.5 + 0.12; // keeps the tall towers of the last weeks in the picture on the way up
        out.pos.set(lerp(-1.2, 6.5, e) + pan - settle * 2.5, lerp(1.75, 10.6, e) - settle * 1.1, lerp(15.3, 11, e) + settle * 2.2);
        out.look.set(lerp(0, 1.85, e) + pan, lerp(0.35, 0, e), lerp(0, 0.9, e));
        out.fov = lerp(39.2, 40, e) + mid * 2.7;
      },
    };
  },
};
const TMP = new THREE.Vector3(), SPOT = new THREE.Vector3();
