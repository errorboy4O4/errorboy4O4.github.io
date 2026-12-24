// One world, one camera, one clock. Scenes describe themselves; the engine lights them and flies between them.
import { THREE, P, clamp, lerp, damp, smooth, inOut, random, many, roundedBox } from './kit.js';

// dpr: pixel density cap. samples: hardware edge smoothing, only worth it on a real graphics card.
const TIERS = [
  { dpr: 0.75, shadow: 1024, bloom: false, samples: 0, shadowEvery: 4 },
  { dpr: 1, shadow: 1024, bloom: true, samples: 0, shadowEvery: 3 },
  { dpr: 1.25, shadow: 2048, bloom: true, samples: 0, shadowEvery: 2 },
  { dpr: 2, shadow: 2048, bloom: true, samples: 4, shadowEvery: 1 },
];

// Everything after the 3D render in one pass: edge smoothing, speed blur, film tone curve, vignette, grain.
const Finish = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, rush: { value: 0 }, aspect: { value: 1 }, exposure: { value: 1 }, px: { value: new THREE.Vector2() }, fxaa: { value: 1 } },
  vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: `varying vec2 u; uniform sampler2D tDiffuse; uniform float time,rush,aspect,exposure,fxaa; uniform vec2 px;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+time)*43758.5453); }
    vec3 film(vec3 c){ // ACES fit by Stephen Hill, as in three.js
      c*=exposure/.6;
      c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c;
      c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);
      c=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c;
      c=clamp(c,0.,1.);
      return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); }
    vec3 at(vec2 p){ return film(texture2D(tDiffuse,p).rgb); }
    float l(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
    void main(){ vec2 d=u-.5; vec3 c;
      if(rush>.01){ c=vec3(0.); float j=h(u)*.12; vec2 s=d*rush*.010;
        for(int i=0;i<7;i++){ vec2 q=.5+d*(1.-rush*.16*(float(i)/6.+j)*dot(d,d)*3.2);
          c+=vec3(texture2D(tDiffuse,q+s).r,texture2D(tDiffuse,q).g,texture2D(tDiffuse,q-s).b); }
        c=film(c/7.); }
      else { c=at(u);
        if(fxaa>.5){ float nw=l(at(u-px)),ne=l(at(u+vec2(px.x,-px.y))),sw=l(at(u+vec2(-px.x,px.y))),se=l(at(u+px)),m=l(c);
          float lo=min(m,min(min(nw,ne),min(sw,se))),hi=max(m,max(max(nw,ne),max(sw,se)));
          if(hi-lo>max(.04,hi*.12)){ vec2 g=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se));
            g=clamp(g/(min(abs(g.x),abs(g.y))+max((nw+ne+sw+se)*.03125,.0078125)),-8.,8.)*px;
            vec3 a=.5*(at(u-g*.16667)+at(u+g*.16667)); vec3 b=a*.5+.25*(at(u-g*.5)+at(u+g*.5)); float k=l(b);
            c=(k<lo||k>hi)?a:b; } } }
      c*=1.-smoothstep(.35,1.05,length(d*vec2(min(aspect,1.4),1.)))*.55; c+=(h(u*1.7)-.5)*.022;
      gl_FragColor=vec4(c,1.); }`,
};

const strong = (renderer) => {
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return /NVIDIA|GeForce|RTX|Radeon (RX|Pro)|Apple M|Apple GPU/i.test(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '');
};

/** A dark room with violet, cyan and white softboxes: what every glossy surface reflects. */
function studio(renderer) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x0a0b16);
  const lamp = (color, power, w, h, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  lamp(0xffffff, 5, 6, 3, 1, 9, 3);
  lamp(P.violet, 7, 3, 9, -9, 2, 2);
  lamp(P.cyan, 6, 3, 9, 9, 2, -2);
  lamp(0xbfc8ff, 1.6, 12, 3, 0, 3, 11);
  lamp(P.indigo, 2, 12, 5, 0, -2, -11);
  const g = new THREE.PMREMGenerator(renderer);
  const t = g.fromScene(s, 0.03).texture;
  g.dispose();
  return t;
}

const blank = () => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 34 });

export function createEngine(canvas, defs, { calm = false, onSlow } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.NoToneMapping; // the finishing pass does it

  const world = new THREE.Scene();
  world.environment = studio(renderer);
  world.environmentIntensity = 0.55;
  world.background = new THREE.Color(P.night);
  world.fog = new THREE.Fog(P.night, 14, 60);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 160);

  const key = new THREE.DirectionalLight(0xffffff, 2);
  key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 50 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 4;
  const rim = new THREE.DirectionalLight(P.cyan, 1.5);
  const hemi = new THREE.HemisphereLight(0x9aa4ff, 0x0a0a18, 0.6);
  world.add(key, key.target, rim, rim.target, hemi);

  const scenes = defs.map((def, i) => {
    const at = new THREE.Vector3(Math.sin(i * 1.9) * 26, Math.sin(i * 1.1) * 7, -i * 62);
    const made = def.create({ renderer, calm });
    made.group.position.copy(at);
    made.group.visible = false;
    world.add(made.group);
    const m = def.mood ?? {};
    return {
      def, at, ...made, seen: 0,
      side: def.side ?? 'right',
      mood: {
        bg: new THREE.Color(m.bg ?? P.night), fogNear: m.fogNear ?? 14, fogFar: m.fogFar ?? 46,
        key: new THREE.Color(m.key ?? 0xffffff), keyPower: m.keyPower ?? 2.4, keyAt: new THREE.Vector3(...(m.keyAt ?? [-6, 10, 7])),
        rim: new THREE.Color(m.rim ?? P.cyan), rimPower: m.rimPower ?? 2, rimAt: new THREE.Vector3(...(m.rimAt ?? [7, 4, -8])),
        fill: m.fill ?? 0.5, bloom: m.bloom ?? 0.45, exposure: m.exposure ?? 1.05,
      },
      cam: blank(),
    };
  });

  // Blocks that race alongside the camera while it flies from one project to the next.
  const N = 260;
  const r = random(7);
  const seeds = Array.from({ length: N }, () => ({ a: r() * 6.283, d: 3 + r() * 9, o: r(), s: 0.12 + r() * 0.42, w: r() - 0.5 }));
  const stream = many(roundedBox(1, 1, 1, 0.1, 2), new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.2 }), N, { shadow: false, colors: true });
  const tint = new THREE.Color();
  stream.visible = false;
  world.add(stream);

  let tier = innerWidth < 760 || !strong(renderer) ? 2 : 3; // drops by itself if frames run slow
  let composer, bloom, grade, tickCount = 0;
  const size = { w: 1, h: 1 };
  function build() {
    const q = TIERS[tier];
    renderer.setPixelRatio(Math.min(devicePixelRatio, q.dpr * (innerWidth < 760 ? 1.4 : 1)));
    renderer.setSize(size.w, size.h, false);
    key.shadow.mapSize.setScalar(q.shadow);
    key.shadow.map?.dispose();
    key.shadow.map = null;
    composer?.dispose();
    const d = renderer.getDrawingBufferSize(new THREE.Vector2());
    composer = new THREE.EffectComposer(renderer, new THREE.WebGLRenderTarget(d.x, d.y, { type: THREE.HalfFloatType, samples: q.samples }));
    composer.addPass(new THREE.RenderPass(world, camera));
    bloom = new THREE.UnrealBloomPass(new THREE.Vector2(d.x / 2, d.y / 2), 0.45, 0.6, 0.95);
    bloom.enabled = q.bloom;
    composer.addPass(bloom);
    bloom.setSize(d.x / 2, d.y / 2); // it halves this again, so the glow costs a sixteenth of the pixels
    grade = new THREE.ShaderPass(Finish);
    grade.uniforms.px.value.set(1 / d.x, 1 / d.y);
    grade.uniforms.fxaa.value = q.samples ? 0 : 1;
    composer.addPass(grade);
  }
  function resize() {
    size.w = canvas.clientWidth || innerWidth;
    size.h = canvas.clientHeight || innerHeight;
    camera.aspect = size.w / size.h;
    build();
  }

  const A = blank(), B = blank(), C = blank();
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, ray: new THREE.Raycaster(), ndc: new THREE.Vector2(9, 9) };
  const state = { u: 0, target: 0, t: 0, rush: 0, side: 0.5, down: 0 };

  // Narrow screens see less width, so step the camera back until the subject still fits.
  // Step back on narrow windows so nothing runs off the sides. Centred scenes fill the width, side scenes share it with the words.
  const back = (s) => {
    const a = camera.aspect;
    if (a < 1) return clamp(1.02 / a, 1, 1.95);
    if (s?.side === 'center') return clamp(1.74 / a, 1, 1.75);
    return a >= 1.15 ? clamp(1.98 / a, 1.08, 1.45) : 1;
  };

  function pose(s, p, out) {
    s.cam.fov = 34;
    s.camera(p, s.cam, camera.aspect < 1);
    out.pos.copy(s.cam.pos).sub(s.cam.look).multiplyScalar(back(s)).add(s.cam.look).add(s.at);
    out.look.copy(s.cam.look).add(s.at);
    out.fov = s.cam.fov;
  }

  /** u = scene index + progress. The first 0..1 part is split by the page into local progress and flight. */
  function frame(dt) {
    state.t += calm ? 0 : dt;
    const t = state.t;
    const i = clamp(Math.floor(state.target.i), 0, scenes.length - 1);
    const from = scenes[i];
    const to = scenes[Math.min(i + 1, scenes.length - 1)];
    const { p, fly, next = 0 } = state.target;
    state.p = state.i === i ? damp(state.p ?? p, p, calm ? 1e3 : 7, dt) : p;
    state.fly = state.i === i ? damp(state.fly ?? fly, fly, calm ? 1e3 : 7, dt) : fly;
    state.i = i;
    pointer.x = damp(pointer.x, pointer.tx, 3, dt);
    pointer.y = damp(pointer.y, pointer.ty, 3, dt);

    const f = from === to ? 0 : calm ? (state.fly > 0.5 ? 1 : 0) : state.fly;
    const e = inOut(f);
    for (const s of scenes) {
      const on = (s === from && f < 0.72) || (s === to && f > 0.28);
      s.group.visible = on;
      s.seen = on ? s.seen + dt : 0;
      if (on) s.update({ p: s === from ? state.p : next, t, dt, seen: s.seen, pointer, calm, fly: s === from ? f : 1 - f });
    }

    pose(from, state.p, A);
    if (f > 0) {
      pose(to, next, B);
      // Arc up and over instead of cutting straight through the floor.
      C.pos.lerpVectors(A.pos, B.pos, e);
      C.pos.y += Math.sin(e * Math.PI) * 9;
      C.look.lerpVectors(A.look, B.look, smooth(clamp(f * 1.25)));
      C.fov = lerp(A.fov, B.fov, e) + Math.sin(e * Math.PI) * 16;
    } else { C.pos.copy(A.pos); C.look.copy(A.look); C.fov = A.fov; }

    camera.position.copy(C.pos);
    camera.up.set(0, 1, 0);
    camera.lookAt(C.look);
    if (!calm) {
      camera.translateX(pointer.x * 0.5 + Math.sin(t * 0.23) * 0.06);
      camera.translateY(-pointer.y * 0.3 + Math.sin(t * 0.31) * 0.05);
      camera.lookAt(C.look);
      camera.rotateZ(Math.sin(e * Math.PI) * 0.12 * (i % 2 ? -1 : 1));
    }
    camera.fov = C.fov;

    // Slide the picture sideways (or up, on phones) so the subject clears the words.
    const shift = (s) => (s.side === 'right' ? 1 : s.side === 'left' ? -1 : 0);
    const sx = lerp(shift(from), shift(to), e);
    const w = size.w, h = size.h;
    if (camera.aspect >= 1) camera.setViewOffset(w, h, -sx * w * 0.215, 0, w, h);
    else camera.setViewOffset(w, h, 0, h * (from.side === 'center' ? 0.1 : 0.21), w, h);
    camera.updateProjectionMatrix();

    const m = from.mood, n = to.mood, k = smooth(f);
    world.background.copy(m.bg).lerp(n.bg, k);
    world.fog.color.copy(world.background);
    const dist = C.pos.distanceTo(C.look);
    const push = lerp(0, 1, Math.sin(k * Math.PI)) * 30 + Math.max(0, back(from) - 1) * 14;
    world.fog.near = lerp(m.fogNear, n.fogNear, k) + push;
    world.fog.far = lerp(m.fogFar, n.fogFar, k) + push * 1.6;
    const centre = f < 0.5 ? from.at : to.at;
    key.color.copy(m.key).lerp(n.key, k);
    key.intensity = lerp(m.keyPower, n.keyPower, k);
    key.position.copy(m.keyAt).lerp(n.keyAt, k).add(centre);
    key.target.position.copy(centre);
    rim.color.copy(m.rim).lerp(n.rim, k);
    rim.intensity = lerp(m.rimPower, n.rimPower, k);
    rim.position.copy(m.rimAt).lerp(n.rimAt, k).add(centre);
    rim.target.position.copy(centre);
    hemi.intensity = lerp(m.fill, n.fill, k);
    grade.uniforms.exposure.value = lerp(m.exposure, n.exposure, k);
    renderer.shadowMap.needsUpdate = calm || tickCount++ % TIERS[tier].shadowEvery === 0;

    const speed = Math.sin(e * Math.PI);
    stream.visible = speed > 0.02;
    if (stream.visible) {
      const dir = tmp.subVectors(to.at, from.at).normalize();
      side.crossVectors(dir, camera.up).normalize();
      for (let j = 0; j < N; j++) {
        const q = seeds[j];
        const along = ((q.o + f * 1.6 + q.w * 0.1) % 1) * 1.2 - 0.1;
        spot.lerpVectors(from.at, to.at, along).addScaledVector(side, Math.cos(q.a + f * 2) * q.d);
        spot.y += Math.sin(q.a + f * 2) * q.d * 0.7 + 4 + Math.sin(clamp(along) * Math.PI) * 7;
        const g = q.s * speed;
        stream.put(j, { x: spot.x, y: spot.y, z: spot.z, rx: f * 9 * q.w, ry: q.a + f * 5, sx: g, sy: g, sz: g * (1 + speed * 3), color: tint.set(P.violet).lerp(cy, q.o), power: 1.5 });
      }
      stream.done();
    }

    state.rush = calm ? 0 : speed;
    bloom.strength = lerp(m.bloom, n.bloom, k);
    grade.uniforms.time.value = calm ? 0 : t % 10;
    grade.uniforms.rush.value = state.rush;
    grade.uniforms.aspect.value = camera.aspect;
    state.dist = dist;
    composer.render(dt);
  }
  const tmp = new THREE.Vector3(), side = new THREE.Vector3(), spot = new THREE.Vector3(), cy = new THREE.Color(P.cyan);

  // Drop quality when frames run long for a while. Never climbs back, so it cannot flicker.
  let slow = 0;
  function govern(ms) {
    slow = ms > 24 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 45 && tier > 0) { tier--; slow = 0; build(); } else if (slow > 160 && tier === 0) { slow = -1e9; onSlow?.(); }
  }

  const api = {
    renderer, world, camera, scenes, state, pointer,
    get composer() { return composer; },
    get tier() { return tier; },
    set tier(v) { tier = v; build(); },
    resize,
    /** i: scene index, p: 0..1 inside it, fly: 0..1 on the way to the next. */
    go(i, p, fly = 0) { state.target = { i, p, fly, next: 0 }; },
    jump() { state.i = -1; },
    frame, govern,
    /** Which named object is under the pointer in the current scene, if any. */
    pick() {
      const s = scenes[state.i];
      if (!s?.hits?.length) return null;
      pointer.ray.setFromCamera(pointer.ndc, camera);
      return pointer.ray.intersectObjects(s.hits, true)[0] ?? null;
    },
    async warm() {
      for (const s of scenes) s.group.visible = true;
      // Compile against the composer's target: programs are keyed by the target's colour space.
      renderer.setRenderTarget(composer.readBuffer);
      const ready = renderer.compileAsync(world, camera);
      renderer.setRenderTarget(null);
      try { await ready; } catch { /* older drivers: compile on first use */ }
      for (const s of scenes) s.group.visible = false;
    },
  };
  state.target = { i: 0, p: 0, fly: 0 };
  resize();
  return api;
}
