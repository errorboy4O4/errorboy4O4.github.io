// BharatCommerce: one point per delivered order, flying between a galaxy, a month skyline, a globe of customers and segment columns.
import { THREE, P, clamp, lerp, seg, smooth, inOut, pulse, random, panel, stage, dust, FONT, VIEW } from '../kit.js';

const N = 96478;          // delivered orders (exact)
const PEOPLE = 93358;     // customers (exact)
const BACK = 2801;        // customers who ordered more than once (exact)
// Read off a chart, so each is only good to about 50 orders. The months before 2017 are not charted.
const MONTHS = [750, 1650, 2550, 2300, 3550, 3150, 3900, 4200, 4150, 4500, 7250, 5550, 7050, 6550, 7000, 6800, 6750, 6100, 6150, 6350];
// Share of customers in percent. Only two exact counts are published; the rest follow the rounded shares.
const SEGMENTS = [
  { name: 'At risk', pct: 23.4, n: 21823, color: 0xc9c4ee, x: -2.55, z: -0.75 },
  { name: 'Loyal customers', pct: 20.2, color: P.cyan, x: 0.95, z: -1.35 },
  { name: 'Hibernating', pct: 16.5, color: P.indigo, x: 2.95, z: -0.55 },
  { name: 'Champions', pct: 16.2, n: 15149, color: P.violet, x: -0.8, z: -1.9 },
  { name: 'Others', pct: 11.8, color: P.steel, x: -1.0, z: 0.35 },
  { name: 'New customers', pct: 7.8, color: 0x7fe3e0, x: 0.75, z: 0.85 },
  { name: 'Need attention', pct: 3.94, color: 0xb6a8ff, x: 2.35, z: 1.35 },
  { name: 'Potential loyalists', pct: 0.103, color: P.mist, x: -2.35, z: 1.4 },
  { name: 'About to sleep', pct: 0.0471, color: P.mist, x: -0.6, z: 2.1 },
];
SEGMENTS.forEach((s) => { s.count = s.n ?? Math.round((s.pct / 100) * PEOPLE); });
SEGMENTS[4].count += PEOPLE - SEGMENTS.reduce((a, s) => a + s.count, 0); // rounding remainder

const FLOOR = -2.7;
const BAR = 0.31, PITCH = 0.415, TALL = 4.5 / 7250;
const RAD = 0.66, RISE = 4.2 / 21823;
const HERO = new THREE.Vector3(1.0, 0.16, 2.5);
const GLOBE_Y = 0.35;
const barX = (m) => (m - (MONTHS.length - 1) / 2) * PITCH;
const barZ = (m) => -0.045 * barX(m) ** 2 + 0.35;
const monthName = (m) => new Date(Date.UTC(2017, m, 1)).toLocaleString('en', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Indices 0..n-1 ordered by key(i) in 0..1. Packs key and index in one number so the native sort does the work. */
function order(ids, key) {
  const a = new Float64Array(ids.length);
  for (let k = 0; k < ids.length; k++) a[k] = Math.floor(clamp(key(ids[k])) * 1e6) * 131072 + ids[k];
  a.sort();
  return Uint32Array.from(a, (v) => v % 131072);
}

function layouts() {
  const r = random(96478);
  const F = (k) => new Float32Array(N * k), B = () => new Uint8Array(N * 4), S = () => new Int8Array(N * 4);
  const a1 = F(3), a2 = F(4), a3 = F(4), a4 = F(4), seed = F(3);
  const c1 = B(), c2 = B(), c3 = B(), c4 = B(), n2 = S(), n3 = S(), n4 = S();
  const c = new THREE.Color(), d = new THREE.Color();
  // Stored as square roots, squared again in the shader: keeps dark tones smooth in 8 bits.
  const paint = (to, i, k = 1) => { to[i * 4] = Math.sqrt(clamp(c.r * k)) * 255; to[i * 4 + 1] = Math.sqrt(clamp(c.g * k)) * 255; to[i * 4 + 2] = Math.sqrt(clamp(c.b * k)) * 255; };
  const face = (to, i, x, y, z, w = 0) => { to[i * 4] = x * 127; to[i * 4 + 1] = y * 127; to[i * 4 + 2] = z * 127; to[i * 4 + 3] = w * 127; };
  const gauss = () => (r() + r() + r() + r() - 2) * 0.85;
  const hex = (v) => new THREE.Color(v);
  const paper = hex(0xfff3e2), violet = hex(P.violet), indigo = hex(P.indigo), cyan = hex(P.cyan), amber = hex(P.amber);

  /* 1. spiral galaxy: a bulge and three winding arms */
  const turn = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    seed[i * 3] = r(); seed[i * 3 + 1] = r(); seed[i * 3 + 2] = r();
    const bulge = r() < 0.17;
    let x, y, z, rad;
    if (bulge) {
      rad = 1.15 * r() ** 0.7;
      const u = r() * 2 - 1, a = r() * 6.2832, q = Math.sqrt(1 - u * u);
      x = rad * q * Math.cos(a); z = rad * q * Math.sin(a); y = rad * u * 0.72;
    } else {
      rad = 0.5 + 3.95 * r() ** 0.72;
      const loose = r() < 0.2 ? 1 : 0.23;
      const a = Math.floor(r() * 3) * 2.0944 + Math.log(rad + 0.35) * 2.5 + gauss() * loose * (0.65 + 0.9 / rad);
      x = Math.cos(a) * rad; z = Math.sin(a) * rad;
      y = gauss() * (0.09 + 0.42 * Math.exp(-rad * 0.8)) + Math.sin(a * 2 + rad) * 0.05;
    }
    a1.set([x, y, z], i * 3);
    turn[i] = (Math.atan2(z, x) / 6.2832 + 1) % 1;
    const k = rad / 4.45;
    c.copy(paper).lerp(violet, smooth(seg(k, 0.06, 0.42))).lerp(r() < 0.5 ? cyan : indigo, smooth(seg(k, 0.38, 0.95)) * 0.85);
    if (r() < 0.05) c.lerp(amber, 0.6);
    paint(c1, i, 0.55 + r() * 0.45);
  }
  a1.set([HERO.x, HERO.y, HERO.z], 0);
  c.copy(amber); paint(c1, 0);

  /* 2. skyline: the galaxy unwinds by angle, so each slice pours into its own month */
  const all = Uint32Array.from({ length: N }, (_, i) => i);
  const byTurn = order(all, (i) => turn[i]);
  const column = new Float32Array(N);
  let k = 0;
  MONTHS.forEach((count, m) => {
    const h = count * TALL, cap = BAR / (4 * h + BAR);
    for (let j = 0; j < count; j++, k++) {
      const i = byTurn[k];
      const u = (j * 0.7548777 + m * 0.37 + r() * 0.012) % 1, v = (j * 0.5698403 + 0.5 + r() * 0.012) % 1;
      const top = j / count > 1 - cap;
      const side = Math.floor(u * 4), s = (u * 4 - side - 0.5) * BAR, e = BAR / 2;
      let x = s, y = v * h, z = e, nx = 0, ny = 0, nz = 0;
      if (top) { y = h; z = (v - 0.5) * BAR; x = (u - 0.5) * BAR; ny = 1; }
      else if (side === 0) nz = 1;
      else if (side === 1) { x = e; z = s; nx = 1; }
      else if (side === 2) { z = -e; nz = -1; }
      else { x = -e; z = s; nx = -1; }
      const up = y / h;
      a2.set([barX(m) + x, FLOOR + 0.03 + y, barZ(m) + z, (m / 20) * 0.42 + up * 0.5 + r() * 0.025], i * 4);
      face(n2, i, nx, ny, nz);
      c.copy(indigo).lerp(violet, smooth(seg(m / 19, 0, 0.55))).lerp(cyan, smooth(seg(m / 19, 0.45, 1)) * 0.95);
      const edge = !top && Math.abs(Math.abs(s) - e) < 0.018;
      if (top) c.lerp(paper, 0.72); else if (edge) c.lerp(paper, 0.3);
      paint(c2, i, top ? 1 : lerp(0.3, 1, up ** 0.8));
      column[i] = (m + up * 0.98) / 21;
    }
  });
  for (; k < N; k++) { // not on the chart: stays adrift above it
    const i = byTurn[k];
    a2.set([(r() - 0.5) * 9, 1.2 + r() * 2.2, (r() - 0.5) * 4 - 1, 0.5 + r() * 0.5], i * 4);
    face(n2, i, 0, 1, 0);
    c.copy(violet); paint(c2, i, 0.35);
    column[i] = r();
  }

  /* 3. globe of customers. Evenly picked dots leave (more orders than customers) or join the ring. */
  const kind = new Int8Array(N);
  const spare = N - PEOPLE;
  for (let i = 0; i < N; i++) if (Math.floor(((i + 1) * spare) / N) > Math.floor((i * spare) / N)) kind[i] = -1;
  const people = all.filter((i) => kind[i] === 0);
  people.forEach((i, j) => { if (Math.floor(((j + 1) * BACK) / PEOPLE) > Math.floor((j * BACK) / PEOPLE)) kind[i] = 1; });
  const slots = Uint32Array.from({ length: PEOPLE }, (_, i) => i);
  const lat = (j) => 1 - (2 * (j + 0.5)) / PEOPLE;
  const lon = (j) => (j * 0.61803398875) % 1;
  const byLon = order(slots, (j) => (Math.floor(lon(j) * 20) + (lat(j) + 1) * 0.499) / 20);
  const byColumn = order(people, (i) => column[i]);
  const height = new Float32Array(N), rough = random(3);
  byColumn.forEach((i, n) => {
    const j = byLon[n];
    const y = lat(j), a = lon(j) * 6.2832, q = Math.sqrt(1 - y * y), x = q * Math.cos(a), z = q * Math.sin(a);
    const band = Math.sin(y * 9 + Math.sin(a * 2 + y * 4) * 1.1 + Math.sin(a * 3 - y * 6) * 0.6);
    const R = 2.3 + (rough() - 0.5) * 0.03; // a hair of depth, so neighbours overlap at random and no seams show
    a3.set([x * R, y * R, z * R, column[i] * 0.78 + (y * 0.5 + 0.5) * 0.2 + r() * 0.02], i * 4);
    face(n3, i, x, y, z, kind[i]);
    c.copy(indigo).lerp(violet, smooth(seg(band, -0.9, 0.35))).lerp(cyan, smooth(seg(band, 0.3, 1)) * 0.8);
    if (kind[i] === 1) c.copy(amber).lerp(paper, r() * 0.45);
    paint(c3, i, kind[i] === 1 ? 1 : 0.34 + r() ** 1.6 * 0.66);
    height[i] = y * 0.5 + 0.5;
  });
  for (let i = 0; i < N; i++) if (kind[i] < 0) {
    a3.set([a2[i * 4] * 1.3, a2[i * 4 + 1] + 2.2 + r() * 2, a2[i * 4 + 2] * 1.3 + 1, r() * 0.5], i * 4);
    a4.set(a3.subarray(i * 4, i * 4 + 4), i * 4);
    face(n3, i, 0, 1, 0, -1); face(n4, i, 0, 1, 0);
    c.copy(violet); paint(c3, i); paint(c4, i);
  }

  /* 4. segment columns: the globe peels from the top, each band winding up into a column */
  const byHeight = order(people, (i) => 1 - height[i]);
  k = 0;
  SEGMENTS.forEach((s, g) => {
    const h = Math.max(s.count * RISE, 0.03), cap = RAD / (2 * h + RAD);
    d.set(s.color);
    s.h = h;
    for (let j = 0; j < s.count; j++, k++) {
      const i = byHeight[k];
      const up = j / s.count, top = up > 1 - cap;
      const a = ((j * 0.61803398875 + r() * 0.012) % 1) * 6.2832;
      const q = top ? Math.sqrt((up - 1 + cap) / cap) * RAD : RAD;
      const v = top ? 1 : (j * 0.7548777 + r() * 0.012) % 1;
      const x = Math.cos(a), z = Math.sin(a);
      a4.set([s.x + x * q, FLOOR + 0.03 + v * h, s.z + z * q, (g / 9) * 0.3 + v * (h / 4.2) * 0.55 + r() * 0.03], i * 4);
      face(n4, i, top ? 0 : x, top ? 1 : 0, top ? 0 : z);
      c.copy(d);
      if (top) c.lerp(paper, q > RAD * 0.93 ? 0.8 : 0.25);
      paint(c4, i, top ? 1 : lerp(0.42, 0.95, v ** 0.8) * (0.86 + r() * 0.14));
    }
  });
  return { a1, a2, a3, a4, c1, c2, c3, c4, n2, n3, n4, seed };
}

const VERT = `
attribute vec4 a2,a3,a4,c1,c2,c3,c4,n2,n3,n4; attribute vec3 seed;
uniform float t,m1,m2,m3,ring,spin1,spin3,spin4,px,bead,hero,mirror,floorY,globeY,flicker,wide,tall; uniform vec3 heroAt;
varying vec3 vC; varying float vPx;
vec3 turnY(vec3 p,float a){ float c=cos(a),s=sin(a); return vec3(c*p.x+s*p.z,p.y,c*p.z-s*p.x); }
// Beltrami flow: a field that is its own curl, so dots swirl without ever bunching up. Cheap enough for 96k.
vec3 curl(vec3 p){ return vec3(sin(p.z)+.8*cos(p.y), .9*sin(p.x)+cos(p.z), .8*sin(p.y)+.9*cos(p.x)); }
float go(float m,float wait,float spread){ return clamp(m*(1.+spread)-wait*spread,0.,1.); }
vec3 fly(vec3 a,vec3 b,float e,float amp,float lift,float twist,out float w){
  float k=e*e*e*(e*(e*6.-15.)+10.); // eases in and out with no jolt
  w=sin(3.14159*e); w*=w;
  vec3 q=mix(a,b,k);
  float s=4.*k*(1.-k);
  q.y+=lift*s*(.94+.12*seed.x);
  float stray=pow(seed.y,9.); q=turnY(q,twist*s*(1.+.5*stray));
  vec3 f=curl(q*.85+vec3(0.,t*.22,1.7)); q+=f*amp*w;
  q+=curl(q*2.05+f*.6+vec3(t*.3,0.,4.))*amp*.42*w;
  q+=(seed-.5)*(.1+1.1*stray)*amp*w;
  return q; }
void main(){
  bool isHero=gl_VertexID==0;
  float w1=0.,w2=0.,w3=0.;
  vec3 P1=isHero?position:turnY(position,spin1/(.55+.16*length(position.xz)));
  // The cloud is deep while the camera is inside it, and settles into a disc as it pulls back.
  if(!isHero){ P1.y+=hero*(P1.y*1.2+(seed.x+seed.z-1.)*2.1*smoothstep(.3,1.6,length(P1.xz))); vec3 h=P1-heroAt; P1+=normalize(h+1e-4)*.5*exp(-dot(h,h)*4.5)*hero; }
  vec3 nor=normalize(vec3((seed.x-.5)*1.4,.9,(seed.y-.5)*1.4));
  vec3 col=c1.rgb*c1.rgb; float lit=.62; vec3 pos=P1; float big=1.+pow(seed.z,14.)*1.6;
  float show=1.;
  if(m1>0.){ float e=go(m1,a2.w,1.35); pos=fly(P1,a2.xyz,e,.62,1.7,1.15,w1);
    float k=smoothstep(.55,1.,e); nor=normalize(mix(nor,n2.xyz,k)+1e-4); lit=mix(lit,1.,k); col=mix(col,c2.rgb*c2.rgb,smoothstep(.3,.95,e)); big=mix(big,1.,k); }
  if(m2>0.){ float e=go(m2,a3.w,1.1);
    vec3 g=turnY(a3.xyz,spin3); vec3 gn=turnY(n3.xyz,spin3); float kind=n3.w;
    float out3=kind>.5?smoothstep(0.,1.,go(ring,seed.x,.9)):0.;
    if(out3>0.){ float a=seed.x*6.28318+spin3*1.7+2.6*(1.-out3); float r=mix(2.35,2.95+seed.y*.62+step(.45,seed.z)*.3,out3);
      vec3 o=vec3(cos(a)*r,(seed.z-.5)*.09,sin(a)*r); float cb=.94,sb=.34; o=vec3(o.x,o.y*cb-o.z*sb,o.y*sb+o.z*cb); float ca=.945,sa=.327; o=vec3(o.x*ca-o.y*sa,o.x*sa+o.y*ca,o.z);
      g=mix(g,o,smoothstep(0.,.55,out3)); g+=normalize(g)*sin(out3*3.14159)*.5; gn=normalize(mix(gn,vec3(-.3,.9,.3),out3)); }
    g.y+=globeY;
    pos=fly(pos,kind<-.5?a3.xyz:g,e,.58,.7,-2.4,w2);
    float k=smoothstep(.5,1.,e); nor=normalize(mix(nor,gn,k)+1e-4);
    vec3 c=c3.rgb*c3.rgb; if(kind>.5) c=mix(vec3(.23,.17,.75),c*(.62+.5*seed.z),smoothstep(0.,.35,out3)); col=mix(col,c,smoothstep(.25,.9,e));
    if(kind<-.5) show*=1.-smoothstep(.35,.95,e);
    big=mix(big,.92+.3*seed.y+out3*.55,k); lit=mix(lit,mix(1.,.15,out3),k); }
  if(m3>0.){ float e=go(m3,a4.w,1.25); pos=fly(pos,turnY(a4.xyz,spin4),e,.7,1.5,1.9,w3);
    float k=smoothstep(.55,1.,e); nor=normalize(mix(nor,turnY(n4.xyz,spin4),k)+1e-4); col=mix(col,c4.rgb*c4.rgb,smoothstep(.3,.95,e)); big=mix(big,1.,k); lit=mix(lit,1.,k); }
  float air=max(w1,max(w2,w3));
  // In flight the flock is lit by its own folds: the flow direction stands in for a surface.
  if(air>0.) nor=normalize(mix(nor,normalize(curl(pos*.85+vec3(0.,t*.22,1.7))),air*.85)+1e-4);
  vec4 mv=modelViewMatrix*vec4(pos,1.);
  if(mirror>.5){ mv=modelViewMatrix*vec4(pos.x,2.*floorY-pos.y,pos.z,1.); }
  vec3 view=normalize(cameraPosition-(modelMatrix*vec4(pos,1.)).xyz);
  float key=max(dot(nor,normalize(vec3(-.55,.62,.62))),0.);
  float rim=pow(1.-abs(dot(nor,view)),3.)*smoothstep(-.1,.7,dot(nor,vec3(.6,.35,-.3)));
  vec3 shade=col*(.2+1.35*key)+vec3(.16,.62,.8)*rim*.55;
  vC=mix(col*1.05,shade,max(lit,air*.8));
  vC=mix(vC,col*(.1+1.75*key*key)+vec3(.12,.5,.75)*rim*.5,air*.85);
  vC*=1.+flicker*.35*pow(.5+.5*sin(t*1.4+seed.x*60.),8.);
  float dist=-mv.z;
  vC*=mix(1.,.45,smoothstep(17.,30.,dist));
  float size=bead*big*show*mix(1.,.8,air);
  if(!isHero&&hero>0.){ // keep a clear view of the labelled dot
    vec3 hv=(modelViewMatrix*vec4(heroAt,1.)).xyz; float off=length(mv.xy/dist+hv.xy/hv.z)*-hv.z;
    size*=mix(1.,smoothstep(.13,.24,off),hero*step(dist,-hv.z)); }
  if(isHero){ float h=max(hero,.0); size=mix(bead*2.6,.17,h); vC=mix(vec3(1.25,.72,.22),vec3(1.05,.58,.16),h); }
  if(mirror>.5){ float below=pos.y-floorY; vC*=.34*exp(-max(below,0.)*.62); size*=1.5; if(below<0.) size=0.; }
  vPx=size*px*projectionMatrix[1][1]/max(dist,.05);
  if(!isHero) vPx*=smoothstep(.22,.6,dist);
  gl_Position=projectionMatrix*mv;
  // While the camera is inside the cloud, dots behind the page text go dim.
  vC*=mix(1.,smoothstep(-.42,.12,gl_Position.x/max(gl_Position.w,.01))*.93+.07,wide);
  vC*=mix(1.,smoothstep(-.12,.22,gl_Position.y/max(gl_Position.w,.01))*.9+.1,tall);
  gl_PointSize=clamp(vPx,1.15,isHero?260.:54.);
  if(vPx<.2) gl_Position=vec4(2.,2.,2.,1.);
}`;
const FRAG = `
varying vec3 vC; varying float vPx;
void main(){
  // A clean cut: the picture is built from shifted frames, so this edge comes out round and smooth by itself.
  vec2 q=(gl_PointCoord-.5)*2.; float d=dot(q,q); if(d>1.) discard;
  // Every dot is a lit bead. Tiny ones get a broad, gentle highlight, close ones a tight one and a coloured edge.
  float near=smoothstep(5.,14.,vPx), round_=smoothstep(2.,4.5,vPx);
  vec3 n=vec3(q.x,-q.y,sqrt(1.-d));
  float k=max(dot(n,vec3(-.4915,.6390,.5898)),0.);
  float s=max(dot(n,vec3(-.3480,.4971,.7954)),0.); s*=s; s*=s; float wide=s*s; s=wide*wide; s*=s; s*=mix(1.,s*s,near); // to the 32nd, or the 96th up close
  float edge=1.-n.z; edge*=edge;
  vec3 bead=vC*(.16+mix(1.32,1.05,smoothstep(3.,8.,vPx))*k+.1*wide)+vec3(.95,.97,1.)*s*mix(.16,.72,near)
    +(vec3(.2,.7,.9)*max(n.x*.75-n.y*.35,0.)+vec3(.42,.32,1.)*max(-n.x*.6-n.y*.7,0.))*edge*.45*smoothstep(12.,30.,vPx);
  gl_FragColor=vec4(mix(vC,bead,round_),1.);
}`;

/** Words on a dark pill, so they stay readable in front of thousands of dots. */
function tag(text, { h = 0.5, color = '#eceefa', back = 0.74, dot } = {}) {
  const px = 150, size = h * px * 0.56;
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = `650 ${size}px ${FONT}`;
  const lead = dot ? size * 0.95 : 0;
  const w = (probe.measureText(text).width + size * 1.5 + lead) / px;
  const m = panel(w, h, (c, W, H) => {
    c.fillStyle = `rgba(9,11,28,${back})`;
    c.beginPath(); c.roundRect(2, 2, W - 4, H - 4, H / 2 - 2); c.fill();
    c.strokeStyle = 'rgba(169,177,214,.34)'; c.lineWidth = 2; c.stroke();
    if (dot) { c.fillStyle = dot; c.beginPath(); c.arc(size * 0.95, H / 2, size * 0.27, 0, 7); c.fill(); }
    c.font = `650 ${size}px ${FONT}`;
    c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, W / 2 + lead / 2, H * 0.53);
  }, { px });
  m.material.depthTest = false;
  m.renderOrder = 20;
  m.userData.width = w;
  return m;
}

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
// p, camera, look, fov. Eased between neighbours.
const SHOTS = [
  [0, v3(1.75, 0.3, 3.7), v3(0.96, 0.2, 2.5), 42],
  [0.05, v3(1.6, 0.42, 4.1), v3(0.96, 0.21, 2.45), 42],
  [0.16, v3(-1.6, 7.0, 13.9), v3(0, 0, 0), 34],
  [0.25, v3(1.4, 6.2, 14.3), v3(0, 0, 0), 34],
  [0.4, v3(-7.2, 4.0, 12.8), v3(0, -0.35, 0), 33],
  [0.5, v3(-4.6, 3.1, 14.2), v3(0, -0.35, 0), 33],
  [0.6, v3(0.4, 1.5, 13.4), v3(0, 0.3, 0), 33],
  [0.67, v3(1.2, 2.9, 14.4), v3(0, 0.3, 0), 33],
  [0.75, v3(2.4, 3.1, 14.6), v3(0, 0.3, 0), 33],
  [0.9, v3(4.4, 4.0, 14.2), v3(0, -0.45, 0), 33],
  [1, v3(-0.6, 3.6, 14.4), v3(0, -0.45, 0), 33],
];

export default {
  id: 'orders',
  side: 'right',
  mood: { bg: 0x070918, key: 0xe2e4ff, keyPower: 2.2, keyAt: [-6, 9, 8], rim: P.cyan, rimPower: 2, rimAt: [7, 4, -8], fill: 0.4, fogNear: 18, fogFar: 44, bloom: 0.42, exposure: 1.1 },

  create({ renderer, calm }) {
    const group = new THREE.Group();
    const L = layouts();
    const geo = new THREE.BufferGeometry(), low = new THREE.BufferGeometry();
    const put = (name, array, size, normalized = false) => {
      const a = new THREE.BufferAttribute(array, size, normalized);
      geo.setAttribute(name, a);
      low.setAttribute(name, a);
    };
    put('position', L.a1, 3);
    put('seed', L.seed, 3);
    for (const k of ['a2', 'a3', 'a4']) put(k, L[k], 4);
    for (const k of ['c1', 'c2', 'c3', 'c4', 'n2', 'n3', 'n4']) put(k, L[k], 4, true);

    const U = Object.fromEntries(['t', 'm1', 'm2', 'm3', 'ring', 'spin1', 'spin3', 'spin4', 'px', 'bead', 'hero', 'flicker', 'wide', 'tall'].map((k) => [k, { value: 0 }]));
    U.floorY = { value: FLOOR };
    U.globeY = { value: GLOBE_Y };
    U.heroAt = { value: HERO };
    const skin = (mirror) => new THREE.ShaderMaterial({ uniforms: { ...U, mirror: { value: mirror } }, vertexShader: VERT, fragmentShader: FRAG });
    const cloud = new THREE.Points(geo, skin(0));
    const echo = new THREE.Points(low, skin(1)); // the same dots seen in the polished floor
    cloud.frustumCulled = echo.frustumCulled = false;
    const floor = stage(17, 0x0c0f26, { y: FLOOR });
    floor.material.opacity = 0.62;
    const motes = dust(110, [18, 9, 14]);
    motes.position.y = FLOOR;
    group.add(cloud, echo, floor, motes);

    /* a soft haze behind, so silhouettes separate from the night */
    const haze = panel(17, 12, (c, W, H) => {
      const g = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, H / 2);
      g.addColorStop(0, 'rgba(92,80,255,.34)'); g.addColorStop(0.45, 'rgba(50,70,190,.14)'); g.addColorStop(1, 'rgba(20,30,90,0)');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    }, { px: 30 });
    haze.renderOrder = -1;
    group.add(haze);

    const tags = {
      one: tag('One dot is one order', { dot: '#ffc061', back: 0.88 }),
      all: tag('96,478 delivered orders'),
      each: tag('Orders each month'),
      first: tag('Jan 2017', { h: 0.42 }),
      last: tag('Aug 2018', { h: 0.42 }),
      people: tag('93,358 customers'),
      back: tag('2,801 came back', { color: '#ffd795' }),
      risk: tag('At risk: 21,823'),
      loyal: tag('Loyal: about 18,900'),
    };
    Object.values(tags).forEach((m) => group.add(m));

    /* invisible shapes for hover */
    const ghost = new THREE.MeshBasicMaterial();
    const hits = [];
    const target = (g, at, stageId, say) => {
      const m = new THREE.Mesh(g, ghost);
      m.position.set(...at);
      m.visible = false;
      m.userData = { stageId, say, y: at[1] };
      group.add(m);
      hits.push(m);
      return m;
    };
    MONTHS.forEach((n, i) => target(new THREE.BoxGeometry(PITCH, n * TALL, PITCH), [barX(i), FLOOR + (n * TALL) / 2, barZ(i)], 2, `${monthName(i)}: about ${n.toLocaleString('en')} orders`));
    target(new THREE.SphereGeometry(2.3, 20, 14), [0, GLOBE_Y, 0], 3, '2,801 of 93,358 customers ordered more than once');
    const posts = SEGMENTS.map((s) => target(new THREE.CylinderGeometry(RAD, RAD, s.h, 14), [s.x, FLOOR + s.h / 2, s.z], 4,
      s.n ? `${s.name}: ${s.n.toLocaleString('en')} customers` : `${s.name}: about ${s.pct < 1 ? s.pct.toFixed(2) : Math.round(s.pct)}% of customers`));

    const buffer = new THREE.Vector2();
    const eye = new THREE.Vector3(), toward = new THREE.Vector3();
    let where = 1, narrow = false;
    const facing = new THREE.Quaternion(), turnTo = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
    const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
    /** Sets camPos and camLook for p, returns the lens. Labels need it before the engine asks for the camera. */
    const aim = (p) => {
      let i = 0;
      while (i < SHOTS.length - 2 && p > SHOTS[i + 1][0]) i++;
      const a = SHOTS[i], b = SHOTS[i + 1], u = seg(p, a[0], b[0]), e = i === 1 ? inOut(u) : smooth(u);
      camPos.lerpVectors(a[1], b[1], e);
      camLook.lerpVectors(a[2], b[2], e);
      return lerp(a[3], b[3], e);
    };
    const show = (m, on, x, y, z, s = 1) => {
      m.visible = on > 0.01;
      if (!m.visible) return;
      m.material.opacity = on;
      m.position.set(x, y + (1 - on) * -0.22 * s, z);
      m.scale.setScalar(s * lerp(0.86, 1, on));
      m.quaternion.copy(facing);
    };
    const swing = (x, z, a) => [Math.cos(a) * x + Math.sin(a) * z, Math.cos(a) * z - Math.sin(a) * x];

    return {
      group,
      hits,
      describe(hit) {
        const u = hit.object.userData;
        return u.stageId === where ? u.say : null;
      },
      update({ p, t }) {
        const T = calm ? 0 : t;
        aim(p);
        const half = innerWidth < 760;
        narrow = half;
        geo.setDrawRange(0, half ? N / 2 : N);
        low.setDrawRange(0, half ? 14000 : 34000);
        renderer.getDrawingBufferSize(buffer);
        U.px.value = VIEW.h.value / 2;
        const aside = 1 - smooth(seg(p, 0.1, 0.17));
        U.wide.value = buffer.x >= buffer.y ? aside : 0;
        U.tall.value = aside - U.wide.value;
        U.t.value = T;
        U.m1.value = seg(p, 0.245, 0.41);
        U.m2.value = seg(p, 0.495, 0.615);
        U.ring.value = seg(p, 0.605, 0.685);
        U.m3.value = seg(p, 0.745, 0.91);
        U.hero.value = 1 - smooth(seg(p, 0.05, 0.15));
        U.spin1.value = T * 0.085 + p * 2.4;
        U.spin3.value = T * 0.11 + p * 5;
        const sway = Math.sin(T * 0.21) * 0.13;
        U.spin4.value = sway;
        U.bead.value = (half ? 1.35 : 1) * (lerp(0.03, 0.037, smooth(seg(p, 0.25, 0.4))) + 0.006 * smooth(seg(p, 0.8, 0.92)));
        U.flicker.value = calm ? 0 : 1;
        motes.tick(T);

        where = p < 0.25 ? 1 : p < 0.5 ? 2 : p < 0.75 ? 3 : 4;
        for (const h of hits) h.position.y = h.userData.stageId === where ? h.userData.y : 1e4;
        SEGMENTS.forEach((s, i) => { const [x, z] = swing(s.x, s.z, sway); posts[i].position.x = x; posts[i].position.z = z; });

        eye.copy(camPos);
        facing.setFromRotationMatrix(turnTo.lookAt(camPos, camLook, UP));
        toward.copy(camLook).sub(camPos).normalize();
        haze.position.copy(camLook).addScaledVector(toward, 6);
        haze.lookAt(eye);
        haze.material.opacity = smooth(seg(p, 0.05, 0.16));

        const k = narrow ? 1.25 : 1;
        const one = 1 - smooth(seg(p, 0.06, 0.09));
        show(tags.one, one, HERO.x, HERO.y + 0.21, HERO.z, 0.2);
        show(tags.all, pulse(p, 0.12, 0.155, 0.245, 0.265), 0, 2.55, 0, 1.15 * k);
        const m = (a, b) => pulse(p, a, b, 0.495, 0.515);
        show(tags.each, m(0.365, 0.395), -2.3, 1.25, 0.2, 1.1 * k);
        show(tags.first, m(0.3, 0.34), barX(0) + 0.1, FLOOR - 0.15, barZ(0) + 0.8, k);
        show(tags.last, m(0.36, 0.4), barX(19) - 0.2, FLOOR - 0.2, barZ(19) + 0.9, 1.25 * k);
        show(tags.people, pulse(p, 0.575, 0.61, 0.74, 0.76), 0, 3.2, 0, 1.15 * k);
        show(tags.back, pulse(p, 0.645, 0.68, 0.74, 0.76), 1.6, -1.95, 2.6, 1.1 * k);
        const [ax, az] = swing(SEGMENTS[0].x, SEGMENTS[0].z, sway), [bx, bz] = swing(SEGMENTS[1].x, SEGMENTS[1].z, sway);
        show(tags.risk, smooth(seg(p, 0.86, 0.895)), ax, FLOOR + SEGMENTS[0].h + 0.5, az, k);
        show(tags.loyal, smooth(seg(p, 0.875, 0.91)), bx + 0.3, FLOOR + SEGMENTS[1].h + 0.5, bz, k);
      },
      camera(p, out, portrait) {
        const e = aim(p);
        out.pos.copy(camPos);
        out.look.copy(camLook);
        out.fov = e;
        if (portrait) out.pos.sub(out.look).multiplyScalar(lerp(1, 1.13, smooth(seg(p, 0.08, 0.16)))).add(out.look);
      },
    };
  },
};
