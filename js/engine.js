// One world, one camera, one clock. Scenes describe themselves; the engine lights them and flies between them.
import { THREE, P, VIEW, clamp, lerp, damp, smooth, inOut, random, many, roundedBox } from './kit.js';
import { createPipeline } from './pipeline.js';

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

/** Phones have little memory: halve the big drawings, which are far finer than a small screen can show. */
function slim(o) {
  for (const m of [o.material].flat()) {
    if (!m) continue;
    for (const t of [...Object.values(m), ...Object.values(m.uniforms ?? {}).map((u) => u?.value)]) {
      const c = t?.isCanvasTexture && t.image;
      if (!c?.getContext || Math.max(c.width, c.height) <= 1024 || c.slim) continue;
      const small = document.createElement('canvas');
      small.width = c.width >> 1; small.height = c.height >> 1; small.slim = true;
      const pen = small.getContext('2d');
      pen.imageSmoothingQuality = 'high';
      pen.drawImage(c, 0, 0, small.width, small.height);
      t.image = small;
      t.needsUpdate = true;
      c.width = c.height = 1;
    }
  }
}

const blank = () => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 34 });

export async function createEngine(canvas, defs, { calm = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.debug.checkShaderErrors = location.hash === '#check'; // asking the driver for its error log stops the page for seconds in total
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
  key.shadow.mapSize.setScalar(2048);
  // Scenes ask for small lamps of their own. Two real ones are shared between them, because every change in the number of
  // lights makes the graphics chip rebuild every material, which froze the page for up to a second in mid-flight.
  const lamps = [0, 1].map(() => new THREE.PointLight(0xffffff, 0, 8, 1.6));
  world.add(key, key.target, rim, rim.target, hemi, ...lamps);

  const build = (def, i) => {
    const at = new THREE.Vector3(Math.sin(i * 1.9) * 26, Math.sin(i * 1.1) * 7, -i * 62);
    const made = def.create({ renderer, calm });
    made.group.position.copy(at);
    made.group.visible = false;
    world.add(made.group);
    const wants = [];
    made.group.traverse((o) => { if (o.isPointLight) { o.layers.set(30); wants.push(o); } });
    const m = def.mood ?? {};
    return {
      def, at, ...made, lamps: wants, seen: 0,
      side: def.side ?? 'right',
      mood: {
        bg: new THREE.Color(m.bg ?? P.night), fogNear: m.fogNear ?? 14, fogFar: m.fogFar ?? 46,
        key: new THREE.Color(m.key ?? 0xffffff), keyPower: m.keyPower ?? 2.4, keyAt: new THREE.Vector3(...(m.keyAt ?? [-6, 10, 7])),
        rim: new THREE.Color(m.rim ?? P.cyan), rimPower: m.rimPower ?? 2, rimAt: new THREE.Vector3(...(m.rimAt ?? [7, 4, -8])),
        fill: m.fill ?? 0.5, bloom: m.bloom ?? 0.45, exposure: m.exposure ?? 1.05,
      },
      cam: blank(),
    };
  };
  // The pictures are drawn into a target like this one, so materials are prepared for it.
  const tiny = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType });
  tiny.depthTexture = new THREE.DepthTexture(8, 8, THREE.UnsignedIntType);
  const usable = (o) => o.isMesh || o.isPoints || o.isLine || o.isSprite;
  const pending = [], known = new Set();
  /** Hand every new kind of material to the graphics driver, which prepares them side by side while we carry on. */
  async function prepare(group, turn) {
    const all = [];
    group.traverse((o) => { if (usable(o)) all.push(o); });
    for (const o of all) {
      const kinds = [].concat(o.material).map((m) => `${m.uuid}${!!o.isInstancedMesh}${!!o.instanceColor}${o.receiveShadow}`);
      if (kinds.every((k) => known.has(k))) continue;
      kinds.forEach((k) => known.add(k));
      const below = o.children; // this object alone, not what hangs from it
      o.children = [];
      renderer.setRenderTarget(tiny);
      try { pending.push(renderer.compileAsync(o, camera, world).catch(() => 0)); } finally { o.children = below; renderer.setRenderTarget(null); }
      await turn();
    }
  }
  const pacer = () => {
    let since = performance.now();
    return async () => {
      if (performance.now() - since < 10) return;
      await new Promise((f) => setTimeout(f));
      since = performance.now();
    };
  };
  // One scene at a time with a breath in between, so the page keeps answering while they are built.
  const scenes = [];
  for (const [i, def] of defs.entries()) {
    scenes.push(build(def, i));
    await new Promise((f) => setTimeout(f));
    await prepare(scenes[i].group, pacer());
  }
  if (innerWidth < 760) world.traverse(slim);

  // Blocks that race alongside the camera while it flies from one project to the next.
  const N = 260;
  const r = random(7);
  const seeds = Array.from({ length: N }, () => ({ a: r() * 6.283, d: 3 + r() * 9, o: r(), s: 0.12 + r() * 0.42, w: r() - 0.5 }));
  const stream = many(roundedBox(1, 1, 1, 0.1, 2), new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.2 }), N, { shadow: false, colors: true });
  const tint = new THREE.Color();
  stream.visible = false;
  world.add(stream);

  const size = { w: 1, h: 1 };
  const fast = strong(renderer);
  const pipe = createPipeline(renderer, world, camera);
  let tickCount = 0;
  let shape = '';
  function resize() {
    size.w = canvas.clientWidth || innerWidth;
    size.h = canvas.clientHeight || innerHeight;
    const now = `${size.w} ${size.h} ${devicePixelRatio}`;
    if (now === shape) return; // phones report a resize every time the address bar slides
    shape = now;
    camera.aspect = size.w / size.h;
    // One picture pixel per screen pixel. Only very large or very dense screens on small graphics chips get fewer.
    const room = fast ? 8.4e6 : innerWidth < 760 ? 1.7e6 : 3.2e6;
    pipe.resize(size.w, size.h, Math.min(devicePixelRatio, 3, Math.sqrt(room / (size.w * size.h))));
  }

  const A = blank(), B = blank(), C = blank();
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, ray: new THREE.Raycaster(), ndc: new THREE.Vector2(9, 9) };
  const state = { u: 0, target: 0, t: 0, rush: 0, side: 0.5, down: 0 };

  // Narrow screens see less width, so step the camera back until the subject still fits.
  // Step back on narrow windows so nothing runs off the sides. Centred scenes fill the width, side scenes share it with the words.
  // On tall screens the subject sits in the gap between the menu and the words; the page measures where the words start.
  const free = (s) => clamp(((s.words || size.h * 0.48) - 60) / size.h, 0.16, 0.6);
  const back = (s) => {
    const a = camera.aspect;
    if (a < 1) {
      const wide = clamp(1.02 / a, 1, 1.95);
      return s && s.side !== 'center' ? wide * clamp((0.78 / wide / free(s)) ** 0.75, 1, 1.6) : wide;
    }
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
  function frame(dt, run = true) {
    state.t += calm || !run ? 0 : dt;
    const t = state.t;
    const i = clamp(Math.floor(state.target.i), 0, scenes.length - 1);
    const from = scenes[i];
    const to = scenes[Math.min(i + 1, scenes.length - 1)];
    const { p, fly, next = 0 } = state.target;
    state.p = state.i === i ? damp(state.p ?? p, p, calm ? 1e3 : 13, dt) : p;
    state.fly = state.i === i ? damp(state.fly ?? fly, fly, calm ? 1e3 : 13, dt) : fly;
    state.i = i;
    pointer.x = damp(pointer.x, pointer.tx, 3, dt);
    pointer.y = damp(pointer.y, pointer.ty, 3, dt);

    const f = from === to ? 0 : calm ? (state.fly > 0.5 ? 1 : 0) : state.fly;
    const e = inOut(f);
    for (const s of scenes) {
      const on = (s === from && f < 0.72) || (s === to && f > 0.28);
      s.group.visible = on;
      s.seen = !on ? 0 : run ? s.seen + dt : Math.max(s.seen, 30); // with motion paused, arrivals are simply over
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
      camera.translateX(pointer.x * 0.5);
      camera.translateY(-pointer.y * 0.3);
      camera.lookAt(C.look);
      camera.rotateZ(Math.sin(e * Math.PI) * 0.12 * (i % 2 ? -1 : 1));
    }
    camera.fov = C.fov;

    // Slide the picture sideways (or up, on phones) so the subject clears the words.
    const shift = (s) => (s.side === 'right' ? 1 : s.side === 'left' ? -1 : 0);
    const sx = lerp(shift(from), shift(to), e);
    const w = size.w, h = size.h;
    const lift = (s) => (s.side === 'center' ? 0.1 : clamp(0.5 - 60 / h - free(s) / 2, 0.14, 0.36));
    const ox = camera.aspect >= 1 ? -sx * w * 0.215 : 0;
    const oy = camera.aspect >= 1 ? 0 : h * lerp(lift(from), lift(to), e);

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
    const lit = f < 0.5 ? from : to;
    lamps.forEach((l, j) => {
      const q = lit.lamps[j];
      l.intensity = q ? q.intensity * Math.abs(1 - 2 * f) : 0;
      if (!q) return;
      q.getWorldPosition(l.position);
      l.color.copy(q.color); l.distance = q.distance; l.decay = q.decay;
    });
    renderer.shadowMap.needsUpdate = calm || fast || tickCount++ % 2 === 0 || relight;
    relight = false;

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

    // At rest: nothing left to chase, so the picture may take its time and sharpen fully.
    const moving = Math.abs(state.p - p) + Math.abs(state.fly - fly) > 0.0004 || Math.abs(pointer.x - pointer.tx) + Math.abs(pointer.y - pointer.ty) > 0.004;
    state.still = moving ? 0 : Math.min(1, (state.still ?? 0) + dt * 6 + (calm ? 1 : 0));
    pipe.budget = state.still ? 13.5 : 12.5;
    VIEW.h.value = pipe.size[1] * pipe.scale;
    pipe.render({ ox, oy, still: state.still, bloom: lerp(m.bloom, n.bloom, k), exposure: lerp(m.exposure, n.exposure, k), time: calm ? 0 : t % 10 });
  }
  let relight = false;
  const tmp = new THREE.Vector3(), side = new THREE.Vector3(), spot = new THREE.Vector3(), cy = new THREE.Color(P.cyan);

  const api = {
    renderer, world, camera, scenes, state, pointer,
    pipe, resize,
    /** i: scene index, p: 0..1 inside it, fly: 0..1 on the way to the next. */
    go(i, p, fly = 0) { state.target = { i, p, fly, next: 0 }; },
    jump() { state.i = -1; },
    frame,
    /** Which named object is under the pointer in the current scene, if any. */
    pick() {
      const s = scenes[state.i];
      if (!s?.hits?.length) return null;
      pointer.ray.setFromCamera(pointer.ndc, camera);
      return pointer.ray.intersectObjects(s.hits, true)[0] ?? null;
    },
    /**
     * Hand every scene to the graphics chip before the 3D shows, a few objects at a time and with the page free in between,
     * so nothing has to be prepared in the middle of a scroll.
     */
    async warm(stop = () => false) {
      const gl = renderer.getContext();
      // Work in short turns, so the page keeps scrolling and answering in between.
      const turn = pacer();
      const jobs = [];
      stream.visible = true;
      for (const s of [null, ...scenes]) (s ? s.group : stream).traverse((o) => { if (usable(o)) jobs.push([o, s]); });
      await prepare(stream, turn);
      await Promise.all(pending);

      // Then draw each object once into a tiny picture: that sends its shape and its images to the graphics chip.
      const eye = new THREE.PerspectiveCamera(60, 1, 0.1, 400);
      eye.layers.set(31);
      [key, rim, hemi, ...lamps].forEach((l) => l.layers.enable(31));
      // A handful at a time: every drawing has a fixed cost of its own.
      for (let n = 0; n < jobs.length;) {
        const s = jobs[n][1], few = [];
        while (n < jobs.length && few.length < 5 && jobs[n][1] === s) few.push(jobs[n++][0]);
        const was = new Map();
        for (const o of few) {
          for (let q = o; q && q !== world; q = q.parent) { if (!was.has(q)) was.set(q, [q.visible, q.frustumCulled]); q.visible = true; }
          o.frustumCulled = false;
          o.layers.enable(31);
        }
        eye.position.copy(s ? s.at : camera.position);
        renderer.shadowMap.needsUpdate = relight = few.some((o) => o.castShadow || o.receiveShadow);
        renderer.setRenderTarget(tiny);
        renderer.render(world, eye);
        renderer.setRenderTarget(null);
        few.forEach((o) => o.layers.disable(31));
        was.forEach(([v, c], q) => { q.visible = v; q.frustumCulled = c; });
        // Wait for the chip with the page free, instead of letting the next drawing wait for it with the page stuck.
        const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        do await new Promise((f) => setTimeout(f)); while (!stop() && gl.clientWaitSync(done, 0, 0) === gl.TIMEOUT_EXPIRED);
        gl.deleteSync(done);
        if (stop()) break;
      }
      relight = true;
      stream.visible = false;
      tiny.depthTexture.dispose();
      tiny.dispose();
      api.warmed = true;
    },
  };
  state.target = { i: 0, p: 0, fly: 0 };
  resize();
  pipe.check();
  return api;
}
