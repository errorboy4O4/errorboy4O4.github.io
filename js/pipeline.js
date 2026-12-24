// Turns the 3D scene into the final picture.
//
// The scene is drawn a little below full size, shifted by a fraction of a pixel each frame. A second pass follows every
// pixel back to where it was last frame and adds the new samples to it, so detail builds up beyond what any single frame
// holds. When the camera rests, the picture sharpens to better than native. Render size floats with the measured GPU time,
// so slow machines stay smooth without the canvas itself ever getting coarser.
import { THREE } from './kit.js';

// Written for small laptop chips: 32-bit buffers only, few texture reads, almost no arithmetic per read.
const quad = 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }';

const RESOLVE = `precision highp float; varying vec2 u;
uniform sampler2D now, depth, past; uniform vec2 area, texel, full, jitter; uniform mat4 back; uniform float rate, rest, fresh, dense;
vec3 pack(vec3 c){ return c/(1.+max(c.r,max(c.g,c.b))); }
void main(){
  vec2 p=u*area-jitter, mid=floor(p)+.5, m=min(mid,area-1.5)*texel; // the sample of this frame that landed nearest
  vec3 c=pack(texture2D(now,m).rgb);
  vec3 n=pack(texture2D(now,m+vec2(0.,texel.y)).rgb), s=pack(texture2D(now,m-vec2(0.,texel.y)).rgb), e=pack(texture2D(now,m+vec2(texel.x,0.)).rgb), w=pack(texture2D(now,m-vec2(texel.x,0.)).rgb);
  vec3 lo=min(c,min(min(n,s),min(e,w))), hi=max(c,max(max(n,s),max(e,w)));
  vec4 q=back*vec4(u*2.-1.,texture2D(depth,m).r*2.-1.,1.); vec2 was=q.xy/q.w*.5+.5; // where this point was a frame ago
  vec2 go=abs(was-u)*full; float quiet=rest*step(max(go.x,go.y),.04);
  vec3 old=texture2D(past,mix(was,u,quiet)).rgb; old*=old;
  // The past may only hold colours that are around here now. A little looser at rest, so hairlines survive.
  vec3 slack=(hi-lo)*.2*quiet+.004*quiet, was3=old; old=clamp(old,lo-slack,hi+slack);
  // Where the past did not fit, something moved: lean on a smooth blend of this frame's samples, so its edge never shows steps.
  vec2 t=p-mid, a=.5*(.5+t)*(.5+t), b=.5*(.5-t)*(.5-t); vec3 miss=abs(was3-old); float off=clamp((miss.r+miss.g+miss.b)*9.,0.,1.);
  c=mix(c,c*(1.-a.x-a.y-b.x-b.y)+e*a.x+w*b.x+n*a.y+s*b.y,max(off,.6-.6*quiet));
  vec2 o=(mid-p)*dense; float near=exp(-1.6*dot(o,o));
  float k=max(clamp(near*mix(.3,rate,quiet),.03,1.),off*.62);
  if(fresh>.5||was.x<0.||was.y<0.||was.x>1.||was.y>1.) k=1.;
  gl_FragColor=vec4(sqrt(mix(old,c,k)),1.);
}`;

const LIGHT = 'vec3 light(vec3 c){ c*=c; return c/max(1.-max(c.r,max(c.g,c.b)),.03); }';

const BRIGHT = `precision highp float; varying vec2 u; uniform sampler2D src; uniform vec2 px; ${LIGHT}
vec3 pick(vec2 p){ vec3 c=light(texture2D(src,p).rgb); float l=dot(c,vec3(.2126,.7152,.0722)); return c*smoothstep(.95,1.05,l)/(1.+l*.12); }
void main(){ gl_FragColor=vec4(.25*(pick(u+px*vec2(-1.,-1.))+pick(u+px*vec2(1.,-1.))+pick(u+px*vec2(-1.,1.))+pick(u+px)),1.); }`;
const DOWN = `precision highp float; varying vec2 u; uniform sampler2D src; uniform vec2 px;
void main(){ vec4 c=texture2D(src,u)*4.; c+=texture2D(src,u+px*vec2(-1.,-1.))+texture2D(src,u+px*vec2(1.,-1.))+texture2D(src,u+px*vec2(-1.,1.))+texture2D(src,u+px); gl_FragColor=c/8.; }`;
const UP = `precision highp float; varying vec2 u; uniform sampler2D src; uniform vec2 px; uniform float gain;
void main(){ vec4 c=(texture2D(src,u+px*vec2(-1.,-1.))+texture2D(src,u+px*vec2(1.,-1.))+texture2D(src,u+px*vec2(-1.,1.))+texture2D(src,u+px))*2.;
  c+=texture2D(src,u+px*vec2(-2.,0.))+texture2D(src,u+px*vec2(2.,0.))+texture2D(src,u+px*vec2(0.,-2.))+texture2D(src,u+px*vec2(0.,2.)); gl_FragColor=c/12.*gain; }`;

const FINISH = `precision highp float; varying vec2 u; uniform sampler2D src, halo; uniform vec2 px; uniform float glow, exposure, aspect, sharp, time; ${LIGHT}
void main(){
  vec3 c=texture2D(src,u).rgb, n=texture2D(src,u+vec2(0.,px.y)).rgb, s=texture2D(src,u-vec2(0.,px.y)).rgb, e=texture2D(src,u+vec2(px.x,0.)).rgb, w=texture2D(src,u-vec2(px.x,0.)).rgb;
  vec3 lo=min(c,min(min(n,s),min(e,w))), hi=max(c,max(max(n,s),max(e,w))), r=(hi-lo)*.06;
  c=clamp(c+(c*4.-n-s-e-w)*sharp,max(lo-r,0.),min(hi+r,.985));
  c=(light(c)+texture2D(halo,u).rgb*glow)*exposure*1.6667; // then ACES, fit by Stephen Hill, as in three.js
  c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c;
  c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);
  c=clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);
  vec3 g=sqrt(c); c=clamp(.585122381*g+.783140355*sqrt(g)-.368262736*sqrt(sqrt(g)),0.,1.); // sRGB curve without pow
  vec2 d=(u-.5)*vec2(min(aspect,1.4),1.); c*=1.-.62*clamp(dot(d,d)*1.25-.12,0.,1.);
  gl_FragColor=vec4(c+(fract(52.9829189*fract(dot(gl_FragCoord.xy+time*7.,vec2(.06711056,.00583715))))-.5)*.008,1.); }`;

const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const SPOTS = Array.from({ length: 32 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);

export function createPipeline(renderer, world, camera, { budget = 12.5 } = {}) {
  const gl = renderer.getContext();
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const tri = new THREE.Mesh(new THREE.BufferGeometry());
  tri.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  tri.geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  tri.frustumCulled = false;
  const shader = (fragmentShader, uniforms, extra) => new THREE.ShaderMaterial({ vertexShader: quad, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])), ...extra });
  const v2 = () => new THREE.Vector2();
  const resolve = shader(RESOLVE, { now: null, depth: null, past: null, area: v2(), texel: v2(), full: v2(), jitter: v2(), back: new THREE.Matrix4(), rate: 0.2, rest: 0, fresh: 1, dense: 1 });
  const bright = shader(BRIGHT, { src: null, px: v2() });
  const down = shader(DOWN, { src: null, px: v2() });
  const up = shader(UP, { src: null, px: v2(), gain: 1 }, { blending: THREE.AdditiveBlending, transparent: true });
  const finish = shader(FINISH, { src: null, halo: null, px: v2(), glow: 0.45, exposure: 1, aspect: 1, sharp: 0.1, time: 0 });
  const pass = (material, target) => { tri.material = material; renderer.setRenderTarget(target); renderer.render(tri, flat); };

  let raw, hist = [], chain = [], W = 1, H = 1, turn = 0, fresh = true, tick = 0, held = 0;
  let scale = 0.8, force = 0;
  const target = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, depthBuffer: false, ...o });
  const size = { w: 1, h: 1 };
  function resize(w, h, dpr) {
    size.w = w; size.h = h;
    W = Math.max(2, Math.round(w * dpr)); H = Math.max(2, Math.round(h * dpr));
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    [raw, ...hist, ...chain].forEach((t) => { t?.depthTexture?.dispose(); t?.dispose(); });
    raw = target(W, H, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    raw.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
    raw.scissorTest = true;
    // Ten bits a channel: eight would leave bands where frames are averaged. three.js has no name for it, but passes GL names through.
    hist = [0, 1].map(() => target(W, H, { type: 'UNSIGNED_INT_2_10_10_10_REV', format: THREE.RGBAFormat, internalFormat: 'RGB10_A2' }));
    chain = [];
    for (let i = 0, a = W >> 2, b = H >> 2; i < 4 && a > 4 && b > 4; i++, a >>= 1, b >>= 1) chain.push(target(a, b));
    fresh = true;
  }
  /** Some old or unusual browsers cannot draw into these formats. Better to know at once than to show a black page. */
  function check() {
    for (const t of [raw, hist[0], ...chain.slice(0, 1)]) {
      renderer.setRenderTarget(t);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('This browser cannot draw the 3D picture');
    }
    renderer.setRenderTarget(null);
  }

  /* How long the graphics chip really took, read back a few frames late so nothing waits. */
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const asked = [];
  let cost = 0, open = null;
  function poll() {
    while (asked.length) {
      const q = asked[0];
      if (!gl.getQueryParameter(q.id, gl.QUERY_RESULT_AVAILABLE)) break;
      asked.shift();
      const ms = gl.getQueryParameter(q.id, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(q.id);
      if (!gl.getParameter(timer.GPU_DISJOINT_EXT) && ms > 0 && ms < 400) steer(Math.min(ms, 60), q.scale);
    }
  }
  /** Pixels cost roughly in proportion to area, so aim the area at the time we are allowed. */
  function steer(ms, was) {
    cost = cost ? cost + (ms - cost) * 0.12 : ms;
    if (was !== scale || force) return;
    const k = budget / cost;
    if (k > 0.92 && k < 1.12) return;
    const next = Math.min(1, Math.max(0.55, scale * Math.sqrt(Math.min(1.12, Math.max(0.72, k)))));
    if (Math.abs(next - scale) < 0.01) return;
    cost *= (0.35 + 0.65 * (next / scale) ** 2);
    scale = next;
  }
  /* Without a timer, judge by missed frames. Some screens (a phone saving power) only ever show 30 a second: once drawing
     less has not helped at all, that is taken as the screen's own pace and the detail comes back. */
  let missed = 0, good = 0, beat = 17, mean = 17;
  function pace(gap) {
    if (timer || force) return;
    mean += (gap - mean) * 0.05;
    if (mean < beat * 0.75) beat = 17;
    if (gap > beat * 1.25) { missed++; good = 0; } else { good++; missed = Math.max(0, missed - 0.25); }
    if (missed > 12) {
      missed = 0;
      if (scale <= 0.6) { beat = Math.min(50, mean); scale = 0.85; } else scale = Math.max(0.55, scale * 0.88);
    } else if (good > 240) { scale = Math.min(1, scale * 1.05); good = 0; }
  }

  const VP = new THREE.Matrix4(), inv = new THREE.Matrix4(), last = new THREE.Matrix4();
  const view = { ox: 0, oy: 0 };
  return {
    resize, pace, check,
    get scale() { return scale; }, set scale(v) { scale = v; }, set force(v) { force = v; if (v) scale = v; },
    get cost() { return cost; }, get size() { return [W, H]; }, get raw() { return raw; },
    set budget(v) { budget = v; }, get timed() { return !!timer; },
    forget() { fresh = true; },
    /** ox, oy: where the camera's window sits (see setViewOffset). still: 1 when the visitor is not scrolling. */
    render({ ox, oy, still = 0, bloom = 0.45, exposure = 1, time = 0, spots = 16 }) {
      if (timer) { poll(); if (asked.length < 4) { open = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, open); } }
      const rw = Math.max(2, Math.round(W * scale)), rh = Math.max(2, Math.round(H * scale));
      const [jx, jy] = SPOTS[tick++ % spots];
      camera.setViewOffset(size.w, size.h, ox, oy, size.w, size.h);
      camera.updateMatrixWorld();
      VP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      camera.setViewOffset(size.w, size.h, ox + (jx * size.w) / rw, oy - (jy * size.h) / rh, size.w, size.h);

      raw.viewport.set(0, 0, rw, rh);
      raw.scissor.set(0, 0, rw, rh);
      renderer.setRenderTarget(raw);
      renderer.render(world, camera);

      const r = resolve.uniforms, prev = hist[turn], next = hist[(turn ^= 1)];
      r.now.value = raw.texture; r.depth.value = raw.depthTexture; r.past.value = prev.texture;
      r.area.value.set(rw, rh); r.texel.value.set(1 / W, 1 / H); r.full.value.set(W, H); r.dense.value = W / rw; r.jitter.value.set(jx, jy);
      r.back.value.multiplyMatrices(last, inv.copy(VP).invert());
      held = still >= 1 ? held + 1 : 0;
      r.rest.value = still; r.rate.value = Math.max(0.09, 0.3 / (1 + held * 0.12)); r.fresh.value = fresh ? 1 : 0;
      pass(resolve, next);
      last.copy(VP);
      fresh = false;

      if (chain.length && bloom > 0.01) {
        bright.uniforms.src.value = next.texture; bright.uniforms.px.value.set(1 / W, 1 / H);
        pass(bright, chain[0]);
        for (let i = 1; i < chain.length; i++) { down.uniforms.src.value = chain[i - 1].texture; down.uniforms.px.value.set(0.5 / chain[i].width, 0.5 / chain[i].height); pass(down, chain[i]); }
        const auto = renderer.autoClear;
        renderer.autoClear = false;
        for (let i = chain.length - 1; i > 0; i--) { up.uniforms.src.value = chain[i].texture; up.uniforms.px.value.set(0.5 / chain[i].width, 0.5 / chain[i].height); up.uniforms.gain.value = 0.9; pass(up, chain[i - 1]); }
        renderer.autoClear = auto;
      }
      const f = finish.uniforms;
      f.src.value = next.texture; f.halo.value = chain[0]?.texture ?? null; f.px.value.set(1 / W, 1 / H);
      f.glow.value = bloom; f.exposure.value = exposure; f.aspect.value = W / H; f.time.value = time;
      f.sharp.value = (0.1 + (1 - scale) * 0.22) * (0.4 + 0.6 * still); // sharpening a moving edge only shows its steps
      pass(finish, null);
      camera.setViewOffset(size.w, size.h, ox, oy, size.w, size.h);
      if (open) { gl.endQuery(timer.TIME_ELAPSED_EXT); asked.push({ id: open, scale }); open = null; }
    },
  };
}
