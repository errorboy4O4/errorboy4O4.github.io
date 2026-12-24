// The guide: a one-wheeled SVG robot. Every moving part is a spring, and the arms are
// two-bone IK, so any pose can interrupt any other without a jump.
// Ground is y = 0; up is negative.

const WHEEL_R = 27;
const UPPER = 44;
const FORE = 44;
const SHOULDER = { x: 57, y: -142 };

class Spring {
  constructor(value, stiffness = 170, damping = 20) {
    this.v = value;
    this.t = value;
    this.d = 0;
    this.k = stiffness;
    this.c = damping;
  }
  step(dt) {
    this.d += (-this.k * (this.v - this.t) - this.c * this.d) * dt;
    this.v += this.d * dt;
  }
  snap() {
    this.v = this.t;
    this.d = 0;
  }
}

// Hand targets are relative to the torso. `prop` is what the right hand holds.
export const POSES = {
  rest: { l: [-84, -76], r: [84, -76], mood: 'open' },
  wave: { l: [-84, -76], r: [108, -214], mood: 'happy', wave: true },
  point: { l: [-84, -76], r: [138, -150], mood: 'open' },
  pointLeft: { l: [-138, -150], r: [84, -76], mood: 'open' },
  present: { l: [-122, -112], r: [122, -112], mood: 'happy' },
  think: { l: [-60, -96], r: [40, -172], mood: 'squint', tilt: -7 },
  stop: { l: [-84, -76], r: [116, -186], mood: 'stern', tilt: 3 },
  ask: { l: [-92, -128], r: [92, -128], mood: 'wide', tilt: 5 },
  read: { l: [-34, -106], r: [40, -106], mood: 'down', prop: 'page' },
  inspect: { l: [-84, -76], r: [92, -178], mood: 'squint', prop: 'lens', tilt: 5 },
  stamp: { l: [-84, -76], r: [96, -112], mood: 'happy', prop: 'stamp' },
  oops: { l: [-66, -196], r: [66, -196], mood: 'worried', tilt: -4 },
  cheer: { l: [-104, -218], r: [104, -218], mood: 'happy' },
  doze: { l: [-70, -70], r: [70, -70], mood: 'asleep', tilt: 12 },
  mail: { l: [-84, -76], r: [100, -128], mood: 'happy', prop: 'mail' },
};

// Eye width, eye height, mouth curve (1 smile, -1 frown), brow angle, vertical gaze bias.
const MOODS = {
  open: { w: 17, h: 25, m: 0.55, brow: 0, gy: 0 },
  happy: { w: 17, h: 25, m: 1, brow: 0, gy: 0, arc: true },
  wide: { w: 21, h: 30, m: 0.25, brow: -6, gy: 0 },
  squint: { w: 21, h: 13, m: 0.1, brow: 7, gy: 0 },
  stern: { w: 20, h: 15, m: -0.35, brow: 13, gy: 0 },
  worried: { w: 18, h: 27, m: -0.7, brow: -14, gy: 0 },
  asleep: { w: 22, h: 4, m: 0.1, brow: 0, gy: 5 },
  down: { w: 18, h: 15, m: 0.4, brow: 0, gy: 6 },
};

const MARKUP = `
<ellipse class="r-shadow" data-p="shadow" cx="0" cy="1" rx="46" ry="6"/>
<g data-p="wheel" transform="translate(0 ${-WHEEL_R})">
  <circle class="r-tyre" r="${WHEEL_R}"/>
  <g data-p="spokes">
    <circle class="r-hub" r="15"/>
    <path class="r-line" d="M0-15V15M-13-7.5 13 7.5M-13 7.5 13-7.5"/>
    <circle class="r-dot" r="4"/>
  </g>
</g>
<g data-p="body">
  <path class="r-steel" d="M-13-56h26l5-26h-36z"/>
  <path class="r-arm-o" data-p="armLo"/><path class="r-arm" data-p="armL"/>
  <rect class="r-shell" x="-58" y="-164" width="116" height="90" rx="22"/>
  <path class="r-shade" d="M-58-100v4a22 22 0 0 0 22 22h72a22 22 0 0 0 22-22v-4a22 22 0 0 1-22 22h-72a22 22 0 0 1-22-22z"/>
  <rect class="r-panel" x="-36" y="-146" width="72" height="44" rx="8"/>
  <g data-p="meter"><rect class="r-bar" x="-27" y="-136" width="10" height="24" rx="3"/><rect class="r-bar" x="-11" y="-136" width="10" height="24" rx="3"/><rect class="r-bar" x="5" y="-136" width="10" height="24" rx="3"/></g>
  <circle class="r-lamp" data-p="lamp" cx="26" cy="-124" r="5"/>
  <g data-p="head">
    <path class="r-steel" d="M-12-182h24v22h-24z"/>
    <g data-p="antenna">
      <path class="r-line" d="M0-270V-300"/>
      <circle class="r-bulb" data-p="bulb" cx="0" cy="-306" r="9"/>
    </g>
    <rect class="r-ear" x="-85" y="-240" width="16" height="36" rx="7"/>
    <rect class="r-ear" x="69" y="-240" width="16" height="36" rx="7"/>
    <rect class="r-shell" x="-74" y="-272" width="148" height="96" rx="30"/>
    <rect class="r-face" x="-59" y="-258" width="118" height="68" rx="20"/>
    <g data-p="gaze">
      <rect class="r-eye" data-p="eyeL"/><rect class="r-eye" data-p="eyeR"/>
      <path class="r-arc" data-p="arcL"/><path class="r-arc" data-p="arcR"/>
      <path class="r-brow" data-p="browL"/><path class="r-brow" data-p="browR"/>
      <path class="r-mouth" data-p="mouth"/>
    </g>
  </g>
  <path class="r-arm-o" data-p="armRo"/><path class="r-arm" data-p="armR"/>
  <g data-p="handR">
    <g data-prop="lens"><path class="r-grip" d="M4-6 18-26"/><circle class="r-glass" cx="31" cy="-44" r="21"/></g>
    <g data-prop="stamp"><path class="r-grip" d="M0-16V12"/><circle class="r-knob" cy="-20" r="9"/><rect class="r-knob" x="-18" y="12" width="36" height="13" rx="3"/></g>
    <g data-prop="page"><path class="r-paper" d="M-72-34h66v66h-66z"/><path class="r-line-thin" d="M-62-20h46M-62-8h46M-62 4h32"/></g>
    <g data-prop="mail"><rect class="r-paper" x="-28" y="-46" width="60" height="40" rx="4"/><path class="r-line-thin" d="M-26-43 2-22 30-43"/></g>
    <circle class="r-hand" r="12"/>
  </g>
  <circle class="r-hand" data-p="handL" r="12"/>
</g>`;

function solveArm(sx, sy, tx, ty, bend) {
  let dx = tx - sx;
  let dy = ty - sy;
  let dist = Math.hypot(dx, dy) || 0.001;
  const reach = UPPER + FORE - 0.5;
  if (dist > reach) {
    dx *= reach / dist;
    dy *= reach / dist;
    dist = reach;
  }
  const along = (UPPER * UPPER - FORE * FORE + dist * dist) / (2 * dist);
  const off = Math.sqrt(Math.max(0, UPPER * UPPER - along * along)) * bend;
  const ex = sx + (dx * along - dy * off) / dist;
  const ey = sy + (dy * along + dx * off) / dist;
  return { ex, ey, hx: sx + dx, hy: sy + dy };
}

export class Robot {
  constructor(svg, { still = false } = {}) {
    this.svg = svg;
    this.still = still;
    svg.setAttribute('viewBox', '-175 -325 350 335');
    svg.innerHTML = MARKUP;
    this.p = {};
    svg.querySelectorAll('[data-p]').forEach((n) => (this.p[n.dataset.p] = n));
    this.props = [...svg.querySelectorAll('[data-prop]')];
    this.bars = [...this.p.meter.children];

    this.s = {
      lx: new Spring(-84, 150, 17), ly: new Spring(-76, 150, 17),
      rx: new Spring(84, 150, 17), ry: new Spring(-76, 150, 17),
      tilt: new Spring(0, 120, 13), lean: new Spring(0, 90, 11),
      bob: new Spring(0, 260, 16), ant: new Spring(0, 130, 6),
      gx: new Spring(0, 190, 24), gy: new Spring(0, 190, 24),
      ew: new Spring(17, 300, 26), eh: new Spring(25, 300, 26),
      m: new Spring(0.55, 200, 22), brow: new Spring(0, 220, 22),
      open: new Spring(0, 420, 30),
    };
    this.time = 0;
    this.angle = 0;
    this.nextBlink = 1.6;
    this.blinkUntil = 0;
    this.talkUntil = 0;
    this.pose('rest');
    this.settle();
  }

  pose(name) {
    const p = POSES[name] || POSES.rest;
    this.name = name;
    this.current = p;
    const { s } = this;
    [s.lx.t, s.ly.t] = p.l;
    [s.rx.t, s.ry.t] = p.r;
    s.tilt.t = p.tilt || 0;
    this.mood(p.mood);
    this.props.forEach((n) => (n.style.display = n.dataset.prop === p.prop ? '' : 'none'));
    if (this.still) this.settle();
    return this;
  }

  mood(name) {
    const m = MOODS[name] || MOODS.open;
    this.face = m;
    const { s } = this;
    s.ew.t = m.w;
    s.eh.t = m.h;
    s.m.t = m.m;
    s.brow.t = m.brow;
    if (this.still) this.settle();
    return this;
  }

  // Direction to look in, each axis from -1 to 1.
  look(x, y) {
    this.s.gx.t = Math.max(-1, Math.min(1, x)) * 11;
    this.s.gy.t = Math.max(-1, Math.min(1, y)) * 7;
  }

  // Pixels travelled along the page, converted by the caller to SVG units.
  roll(units, dt) {
    this.angle += (units / WHEEL_R) * (180 / Math.PI);
    const speed = dt > 0 ? units / dt : 0;
    this.s.lean.t = Math.max(-13, Math.min(13, speed * 0.011));
  }

  talk(ms) {
    this.talkUntil = this.time + ms / 1000;
  }

  hush() {
    this.talkUntil = 0;
  }

  hop(power = 150) {
    if (!this.still) this.s.bob.d -= power;
  }

  lamp(state) {
    this.p.lamp.dataset.state = state;
    this.p.bulb.dataset.state = state;
  }

  settle() {
    Object.values(this.s).forEach((x) => x.snap());
    this.draw();
  }

  tick(dt) {
    if (this.still) return;
    dt = Math.min(dt, 0.05);
    this.time += dt;
    const { s, time } = this;

    if (time > this.nextBlink) {
      this.blinkUntil = time + 0.11;
      this.nextBlink = time + 2.2 + Math.random() * 3.4;
    }
    s.eh.t = time < this.blinkUntil ? 2 : this.face.h;

    const talking = time < this.talkUntil;
    s.open.t = talking ? 0.35 + 0.65 * Math.abs(Math.sin(time * 13) * Math.sin(time * 5.3)) : 0;

    if (this.current.wave) s.rx.t = this.current.r[0] + Math.sin(time * 9) * 17;
    s.ant.t = -s.lean.v * 1.5 - s.tilt.v * 0.8;

    const steps = Math.ceil(dt / 0.008);
    for (let i = 0; i < steps; i++) for (const k in s) s[k].step(dt / steps);
    this.draw();
  }

  draw() {
    const { s, p, time } = this;
    const breathe = this.still ? 0 : Math.sin(time * 2.1) * 1.4;
    const f = (n) => n.toFixed(2);

    p.spokes.setAttribute('transform', `rotate(${f(this.angle)})`);
    p.shadow.setAttribute('rx', f(46 + Math.min(0, s.bob.v) * 0.5));
    p.wheel.setAttribute('transform', `translate(0 ${f(-WHEEL_R + Math.min(0, s.bob.v))})`);
    p.body.setAttribute('transform', `translate(0 ${f(s.bob.v)}) rotate(${f(s.lean.v)} 0 ${-WHEEL_R})`);
    p.head.setAttribute('transform', `translate(0 ${f(breathe)}) rotate(${f(s.tilt.v - s.lean.v * 0.5)} 0 -172)`);
    p.antenna.setAttribute('transform', `rotate(${f(s.ant.v)} 0 -270)`);

    const L = solveArm(-SHOULDER.x, SHOULDER.y, s.lx.v, s.ly.v, 1);
    const R = solveArm(SHOULDER.x, SHOULDER.y, s.rx.v, s.ry.v, -1);
    const dL = `M${-SHOULDER.x} ${SHOULDER.y}L${f(L.ex)} ${f(L.ey)}L${f(L.hx)} ${f(L.hy)}`;
    const dR = `M${SHOULDER.x} ${SHOULDER.y}L${f(R.ex)} ${f(R.ey)}L${f(R.hx)} ${f(R.hy)}`;
    p.armLo.setAttribute('d', dL);
    p.armL.setAttribute('d', dL);
    p.armRo.setAttribute('d', dR);
    p.armR.setAttribute('d', dR);
    p.handL.setAttribute('cx', f(L.hx));
    p.handL.setAttribute('cy', f(L.hy));
    p.handR.setAttribute('transform', `translate(${f(R.hx)} ${f(R.hy)})`);

    p.gaze.setAttribute('transform', `translate(${f(s.gx.v)} ${f(s.gy.v + this.face.gy)})`);
    const arc = Boolean(this.face.arc);
    [['L', -26], ['R', 26]].forEach(([side, cx]) => {
      const w = Math.max(2, s.ew.v);
      const h = Math.max(2, s.eh.v);
      const eye = p[`eye${side}`];
      eye.style.display = arc ? 'none' : '';
      eye.setAttribute('x', f(cx - w / 2));
      eye.setAttribute('y', f(-229 - h / 2));
      eye.setAttribute('width', f(w));
      eye.setAttribute('height', f(h));
      eye.setAttribute('rx', f(Math.min(w, h) / 2));
      const smile = p[`arc${side}`];
      smile.style.display = arc ? '' : 'none';
      smile.setAttribute('d', `M${cx - 11}-224Q${cx} ${f(-224 - Math.min(19, h * 0.76))} ${cx + 11}-224`);
      const brow = p[`brow${side}`];
      brow.style.opacity = Math.min(1, Math.abs(s.brow.v) / 5).toFixed(2);
      const inner = side === 'L' ? 1 : -1;
      const slope = s.brow.v * 0.35 * inner;
      brow.setAttribute('d', `M${cx - 11} ${f(-247 - slope)}L${cx + 11} ${f(-247 + slope)}`);
    });

    const curve = s.m.v * 8;
    const open = Math.max(0, s.open.v) * 9;
    p.mouth.setAttribute(
      'd',
      `M-10-203Q0 ${f(-203 + curve)} 10-203Q0 ${f(-203 + curve + open)} -10-203z`,
    );

    if (!this.still) {
      this.bars.forEach((bar, i) => {
        const h = 9 + 13 * Math.abs(Math.sin(time * (1.3 + i * 0.45) + i * 1.9));
        bar.setAttribute('height', f(h));
        bar.setAttribute('y', f(-112 - h));
      });
    }
  }
}
