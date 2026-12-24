// The page: turns scrolling into camera moves, lights the right line of text, and keeps everything usable without 3D.
const root = document.documentElement;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const still = matchMedia('(prefers-reduced-motion: reduce)');
const fine = matchMedia('(hover: hover) and (pointer: fine)');

const canvas = $('#world');
const acts = $$('.act').map((el) => ({
  el, pin: $('.pin', el), panel: $('.panel, .intro', el), scene: el.dataset.scene, beats: $$('.beats li', el), kit: $$('.kit div', el), words: [], top: 0, height: 1,
}));

/* Headlines: each word rises out of its own line and settles from narrow to wide. */
const heads = $$('.act h2, .more h2').map((h) => {
  const text = h.textContent;
  h.setAttribute('aria-label', text);
  h.innerHTML = '';
  const words = text.split(' ').flatMap((w, i) => {
    const o = document.createElement('span');
    o.className = 'w';
    o.setAttribute('aria-hidden', 'true');
    const s = document.createElement('span');
    s.textContent = w;
    o.append(s);
    h.append(...(i ? [' ', o] : [o]));
    return [s];
  });
  return { h, words, shown: -1, act: h.closest('.act') };
});
function setHead(head, k) {
  if (Math.abs(head.shown - k) < 0.002) return;
  head.shown = k;
  head.words.forEach((s, i) => {
    const t = clamp(k * (1 + head.words.length * 0.16) - i * 0.16);
    const e = 1 - (1 - t) ** 4;
    s.style.setProperty('--y', `${(1 - e) * 112}%`);
    s.style.setProperty('--r', `${(1 - e) * 7}deg`);
    s.style.setProperty('--s', `${76 + e * 28}%`);
    s.style.setProperty('--g', `${Math.round(420 + e * 380)}`);
  });
}

let engine = null;
let vh = innerHeight;
function measure() {
  vh = innerHeight;
  // Words taller than the window (a zoomed-in browser, a very low window) scroll through first and are pinned by their end.
  for (const a of acts) a.pin.style.top = `${Math.min(0, vh - a.pin.offsetHeight)}px`;
  for (const a of acts) { a.top = a.el.offsetTop; a.height = a.el.offsetHeight; }
  if (engine) acts.forEach((a, i) => { engine.scenes[i].words = a.panel.getBoundingClientRect().top - a.pin.getBoundingClientRect().top; });
}

const bar = $('.bar i');
const caption = $('.caption');
const intro = $('.intro');
const links = $$('.top nav a[href^="#"]');
const more = $('.more');
let current = '';

/** Where are we? Local progress while the words are pinned, flight while the next section slides in. */
function locate(y) {
  let i = 0;
  for (let k = 0; k < acts.length; k++) if (y >= acts[k].top - 1) i = k;
  const a = acts[i];
  const pinned = Math.max(1, a.height - vh);
  const next = acts[i + 1];
  const leave = a.top + pinned;
  const arrive = next ? next.top : Infinity;
  return { i, p: clamp((y - a.top) / pinned), fly: next ? clamp((y - leave) / (arrive - leave)) : 0 };
}

function words(at, y) {
  bar.style.transform = `scaleX(${clamp(y / Math.max(1, root.scrollHeight - vh))})`;
  const a = acts[at.i];
  const n = a.beats.length;
  a.beats.forEach((li, k) => {
    li.classList.toggle('on', k === Math.min(n - 1, Math.floor(at.p * n)));
    li.style.setProperty('--fill', clamp(at.p * n - k));
  });
  a.kit.forEach((d) => d.classList.toggle('on', at.p * 4 >= +d.dataset.beat));
  if (at.i === 0 && caption) {
    const k = clamp((at.p - 0.12) / 0.2);
    intro.style.opacity = 1 - k;
    intro.style.transform = `translateY(${-k * 40}px)`;
    intro.style.visibility = k === 1 ? 'hidden' : '';
    caption.style.opacity = clamp((at.p - 0.5) / 0.2);
  }
  for (const head of heads) {
    const r = head.h.getBoundingClientRect();
    if (r.top > vh * 1.1 || r.bottom < -80) { if (r.top > vh) setHead(head, 0); continue; }
    // Words low on a tall screen never climb far: they are done by the time their section fills the window.
    const pinned = head.act ? 1 - head.act.getBoundingClientRect().top / (vh * 0.5) : 0;
    setHead(head, clamp(Math.max((vh * 0.96 - r.top) / (vh * 0.34), pinned)));
  }
  // Plain text scrolls under the menu only in the solid section, so the menu gets a solid back there.
  const m = more.getBoundingClientRect();
  const covered = m.top < 80 && m.bottom > 80;
  root.classList.toggle('solid', covered || a.pin.style.top.startsWith('-'));
  const id = covered ? 'support' : at.fly > 0.6 && acts[at.i + 1] ? acts[at.i + 1].el.id : a.el.id;
  if (id !== current) {
    current = id;
    const group = ['support', 'teacher', 'research', 'dineflow', 'orders'].includes(id) ? '#support' : `#${id}`;
    links.forEach((l) => (l.getAttribute('href') === group ? l.setAttribute('aria-current', 'true') : l.removeAttribute('aria-current')));
  }
}

let lost = false;
/** The page without 3D: every word in plain sight. Also where we land if the graphics chip gives up halfway. */
const flat = () => {
  const here = engine && acts[engine.state.i];
  lost = true;
  root.classList.add('flat');
  root.classList.remove('gl', 'solid');
  root.style.cursor = '';
  tip.classList.remove('on');
  [intro, caption].forEach((e) => e.removeAttribute('style'));
  links.forEach((l) => l.removeAttribute('aria-current'));
  heads.forEach((h) => setHead(h, 1));
  measure();
  if (here && here !== acts[0]) here.el.scrollIntoView({ behavior: 'instant' });
};

function webgl() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

const tip = $('#tip');

async function start() {
  measure();
  const [{ createEngine }] = await Promise.all([
    import('./engine.js'),
    document.fonts.load('700 40px "Mona Sans"').catch(() => 0),
  ]);
  // The opening loads first; the rest arrive while the visitor reads it.
  const calm = still.matches;
  const load = (name) => import(`./scenes/${name}.js`).then((m) => m.default);
  const names = acts.map((a) => a.scene);
  const defs = await Promise.all(names.map(load));
  engine = await createEngine(canvas, defs, { calm });
  await engine.warm(() => lost); // everything is ready before anything moves
  if (lost) return;
  window.engine = engine;
  root.classList.add('gl'); // the plain name stays until the 3D one is ready to take over
  measure();

  let last = performance.now(), lastY = scrollY, touched = last;
  let hover = null;
  let settled = 0, rest = 0;
  let looked = 0;
  let seat = null, wide = innerWidth;
  /* The label beside the pointer. */
  function say(text, s) {
    if (text === hover) return;
    hover = text;
    tip.classList.toggle('on', !!text);
    root.style.cursor = text && s?.press ? 'pointer' : '';
    if (text) tip.textContent = text;
  }
  function feel(at) {
    const q = engine.pointer, b = acts[at.i].panel.getBoundingClientRect();
    const x = ((q.ndc.x + 1) / 2) * innerWidth, y = ((1 - q.ndc.y) / 2) * vh;
    const onWords = x < b.right && x > b.left - 40 && y > b.top - 10 && y < b.bottom + 10;
    const s = engine.scenes[at.i];
    const hit = at.fly < 0.05 && !q.over && !onWords && Math.abs(q.ndc.x) <= 1 ? engine.pick() : null;
    say((hit && s.describe?.(hit)) || null, s);
  }
  function tick(now) {
    if (lost) return;
    requestAnimationFrame(tick);
    if (document.hidden) { last = now; return; }
    const y = scrollY;
    if (y !== lastY) { lastY = y; touched = now; }
    // Nobody looking closely: another window in front, or nothing touched for a while. Half the pictures are plenty then,
    // and the laptop stays cool.
    const easy = !document.hasFocus() || now - touched > 20000;
    if (easy && now - last < 30) return;
    const gap = now - last;
    last = now;
    const at = seat = locate(y);
    words(at, y);
    // Nothing to draw while the solid "more" section covers the whole window.
    const r = more.getBoundingClientRect();
    if (r.top <= 0 && r.bottom >= vh) return say(null);
    if (fine.matches && looked++ % 4 === 0) feel(at);
    if (calm) {
      // Draw only when something changed.
      const key = `${at.i}|${at.p.toFixed(3)}|${at.fly.toFixed(3)}|${innerWidth}`;
      if (key !== settled) { settled = key; rest = 0; }
      // Keep drawing for a moment after a change: the picture sharpens over a few dozen frames.
      if (++rest > 40) return;
    }
    engine.go(at.i, at.p, at.fly);
    engine.frame(Math.min(0.1, gap / 1000)); // on a busy machine things skip rather than crawl
    if (gap < 200 && !easy) engine.pipe.pace(gap);
  }
  requestAnimationFrame(tick);

  addEventListener('resize', () => {
    if (lost) return measure();
    measure();
    engine.resize();
    settled = 0;
    // Turning a phone changes every height: go back to the moment the visitor was looking at.
    if (seat && innerWidth !== wide) {
      const a = acts[seat.i], pinned = Math.max(1, a.height - vh), next = acts[seat.i + 1];
      const leave = a.top + pinned;
      scrollTo({ top: seat.fly > 0 && next ? leave + seat.fly * (next.top - leave) : a.top + seat.p * pinned, behavior: 'instant' });
    }
    wide = innerWidth;
  });
  ['pointerdown', 'keydown', 'focus'].forEach((n) => addEventListener(n, () => { touched = performance.now(); }, { passive: true }));
  addEventListener('pointermove', (e) => {
    touched = performance.now();
    const q = engine.pointer;
    q.tx = (e.clientX / innerWidth) * 2 - 1;
    q.ty = (e.clientY / innerHeight) * 2 - 1;
    q.ndc.set(q.tx, -q.ty);
    q.over = !!e.target.closest?.('a,button,.more');
    const w = innerWidth - e.clientX < 320, low = innerHeight - e.clientY < 110;
    tip.style.transform = `translate(${e.clientX + (w ? -16 : 18)}px, ${e.clientY + (low ? -14 : 18)}px) translate(${w ? '-100%' : 0}, ${low ? '-100%' : 0})`;
  }, { passive: true });
  root.addEventListener('pointerleave', () => { engine.pointer.ndc.set(9, 9); say(null); });
  addEventListener('click', (e) => {
    if (lost || e.target.closest('a,button')) return;
    engine.pointer.ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    const s = engine.scenes[engine.state.i];
    const hit = s.press && engine.pick();
    if (!hit || s.press(hit) === 'stay') return;
    // Pressing Approve early plays the payout by scrolling to it.
    const a = acts[engine.state.i];
    const to = a.top + (a.height - vh) * 0.985;
    if (scrollY < to - 40) scrollTo({ top: to, behavior: engine.calm ? 'auto' : 'smooth' });
  });
  canvas.addEventListener('webglcontextlost', flat);
  // When the graphics chip comes back, start afresh, but only once, in case it keeps failing.
  canvas.addEventListener('webglcontextrestored', () => {
    try { if (sessionStorage.getItem('again')) return; sessionStorage.setItem('again', '1'); } catch { return; }
    location.reload();
  });
  still.addEventListener('change', () => location.reload());
}

/* Screenshot that follows the pointer over the project list. */
const shot = $('.shot');
const img = $('img', shot);
if (fine.matches) {
  let sx = 0, sy = 0;
  const beside = (e) => {
    const h = shot.offsetHeight;
    const x = Math.min(e.clientX + 30, innerWidth - shot.offsetWidth - 20);
    shot.style.transform = `translate(${x}px, ${clamp(e.clientY - h - 24, 74, innerHeight - h - 10)}px)`;
  };
  $$('.rows a').forEach((a) => {
    a.addEventListener('pointerenter', (e) => {
      if (!a.dataset.shot) return;
      img.src = a.dataset.shot;
      beside(e);
      shot.classList.add('on');
    });
    a.addEventListener('pointerleave', () => shot.classList.remove('on'));
    a.addEventListener('pointermove', (e) => {
      beside(e);
      img.style.setProperty('--ry', `${clamp((e.clientX - sx) * 0.8, -16, 16)}deg`);
      img.style.setProperty('--rx', `${clamp((sy - e.clientY) * 0.8, -12, 12)}deg`);
      sx = e.clientX; sy = e.clientY;
    });
  });
  /* Buttons lean toward the pointer. */
  if (!still.matches) $$('.btn').forEach((b) => {
    b.addEventListener('pointermove', (e) => {
      const r = b.getBoundingClientRect();
      b.style.setProperty('--x', `${(e.clientX - r.left - r.width / 2) * 0.16}px`);
      b.style.setProperty('--yy', `${(e.clientY - r.top - r.height / 2) * 0.28}px`);
    });
    b.addEventListener('pointerleave', () => { b.style.setProperty('--x', '0px'); b.style.setProperty('--yy', '0px'); });
  });
}

if (webgl()) start().catch((e) => { console.error(e); flat(); });
else flat();
