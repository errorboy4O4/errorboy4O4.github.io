// The cat watches the pointer, the scenes play their four steps, and the year becomes a city.
// Without this file the page still shows every word and every scene's last step.
const root = document.documentElement;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)');
const dark = matchMedia('(prefers-color-scheme: dark)');
const hover = matchMedia('(hover: hover)');

/* The eyes follow the pointer, and go back to the work when it rests. */
const watchers = () => $$('svg').filter((s) => $('.look', s));
let resting;
function watch(e) {
  for (const svg of watchers()) {
    const face = $('.face', svg).getBoundingClientRect();
    if (face.bottom < 0 || face.top > innerHeight) continue;
    const dx = e.clientX - (face.left + face.width / 2), dy = e.clientY - (face.top + face.height / 2);
    const far = Math.hypot(dx, dy) || 1, k = Math.min(1, far / 120);
    svg.style.setProperty('--lx', `${((dx / far) * 8 * k).toFixed(1)}px`);
    svg.style.setProperty('--ly', `${((dy / far) * (dy > 0 ? 7 : 4) * k).toFixed(1)}px`);
    svg.style.setProperty('--turn', `${((dx / far) * 4 * k).toFixed(1)}deg`);
  }
  clearTimeout(resting);
  resting = setTimeout(() => watchers().forEach((svg) => ['--lx', '--ly', '--turn'].forEach((p) => svg.style.removeProperty(p))), 2500);
}
let queued;
const look = (e) => { if (!queued) requestAnimationFrame(() => { queued = 0; watch(queuedEvent); }); queued = 1; queuedEvent = e; };
let queuedEvent;
addEventListener('pointermove', look, { passive: true });
addEventListener('pointerdown', look, { passive: true });

/* The opening: push a letter yourself, or have the cat do it. */
const name = $('.name'), onCat = $('.on-cat'), onSun = $('.on-sun');
function push(wait) {
  if (still.matches) return;
  name.classList.remove('push');
  name.getBoundingClientRect();
  name.style.setProperty('--wait', wait);
  name.classList.add('push');
}
name.addEventListener('animationend', (e) => {
  if (e.animationName === 'poke') e.target.classList.remove('poke');
  if (e.animationName === 'arm') name.classList.remove('push');
});
$$('.letter').forEach((l) => {
  const poke = (e) => { l.style.setProperty('--way', e.movementX < 0 ? '-7deg' : '7deg'); l.classList.add('poke'); };
  l.addEventListener('pointerenter', poke);
  l.addEventListener('pointerdown', poke);
});
onCat.hidden = false;
onCat.addEventListener('click', () => push('-1.3s'));
push('0s');

/* The dot of the i is the sun or the moon. Clicking it switches, and it is remembered only while it differs from the system. */
const isNight = () => (root.dataset.theme ? root.dataset.theme === 'night' : dark.matches);
function sayTheme() {
  onSun.textContent = isNight() ? 'Switch to day' : 'Switch to night';
  const picked = root.dataset.theme;
  $$('meta[name=theme-color]').forEach((m, i) => { m.content = (picked ? picked === 'night' : i === 1) ? '#143A2E' : '#FFB9CB'; });
}
onSun.hidden = false;
onSun.addEventListener('click', () => {
  const next = isNight() ? 'day' : 'night';
  if ((next === 'night') === dark.matches) delete root.dataset.theme; else root.dataset.theme = next;
  try { root.dataset.theme ? localStorage.setItem('theme', next) : localStorage.removeItem('theme'); } catch {}
  sayTheme();
});
dark.addEventListener('change', sayTheme);
sayTheme();

/* The scenes. Each plays once when it comes into view; any step can be picked, which stops the playing. */
const STAGES = $$('.stages b').map((b) => b.textContent);
const approve = $('.approve');
const projects = $$('.project').map((el) => {
  const p = { el, timers: [], buttons: [] };
  const stop = () => { p.timers.forEach(clearTimeout); p.timers = []; };
  const later = (f, ms) => p.timers.push(setTimeout(f, ms));
  p.show = (n) => {
    el.dataset.step = n;
    p.buttons.forEach((b, i) => (i + 1 === n ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
    if (el.id === 'support') approve.textContent = n === 4 ? 'Start again' : 'Approve the refund', approve.hidden = n < 3;
    if (el.id === 'teacher' && n === 2) {
      const say = (i) => {
        $('#stage').textContent = `Stage ${i + 1} of 10`;
        const [a, ...b] = STAGES[i].split(' ');
        const [one, two] = $$('#stage-name tspan');
        one.textContent = a; two.textContent = b.join(' ');
        if (i < 9 && !still.matches) later(() => say(i + 1), 480);
      };
      say(still.matches ? 9 : 0);
    }
  };
  p.pick = (n) => { stop(); p.show(n); };
  p.play = () => {
    stop();
    p.show(1);
    // The refund waits at step 3, because only a person can approve it.
    const at = { support: [1500, 3000], teacher: [2600, 7800, 10400], research: [2200, 4400, 7400] }[el.id] ?? [2400, 5000, 7800];
    at.forEach((ms, i) => later(() => p.show(i + 2), ms));
  };
  p.buttons = $$('.beats li', el).map((li, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    const line = document.createElement('span');
    line.append(...li.childNodes);
    b.append(line);
    li.append(b);
    b.addEventListener('click', () => p.pick(i + 1));
    return b;
  });
  p.show(still.matches ? 4 : 1);
  return p;
});
approve.addEventListener('click', () => {
  const p = projects[0];
  p.el.dataset.step === '4' ? p.play() : p.pick(4);
});
if (!still.matches) {
  const seen = new IntersectionObserver((list) => list.forEach((e) => {
    if (!e.isIntersecting) return;
    seen.unobserve(e.target);
    const p = projects.find((q) => $('.room', q.el) === e.target);
    if (p.el.dataset.step === '1') p.play();
  }), { threshold: 0.55 });
  projects.forEach((p) => seen.observe($('.room', p.el)));
}

/* BharatCommerce: point at a month. */
const month = $('#month'), months = $$('.month');
months.forEach((m) => {
  const on = () => { months.forEach((o) => o.classList.toggle('on', o === m)); month.textContent = m.dataset.say; };
  m.addEventListener('pointerenter', on);
  m.addEventListener('pointerdown', on);
});
months[10].classList.add('on');

/* A look at the smaller projects that have a screenshot. */
if (hover.matches) $$('.rows a[data-shot]').forEach((a) => {
  const img = new Image();
  img.className = 'shot'; img.alt = ''; img.loading = 'lazy'; img.src = a.dataset.shot;
  a.after(img);
});

/* Where are we? */
const links = $$('.top nav a[href^="#"]');
const place = new IntersectionObserver((list) => list.forEach((e) => {
  if (!e.isIntersecting) return;
  const id = e.target.id;
  const group = e.target.matches('.project, .more') ? '#support' : `#${id}`;
  links.forEach((l) => (l.hash === group ? l.setAttribute('aria-current', 'true') : l.removeAttribute('aria-current')));
}), { rootMargin: '-45% 0px -54% 0px' });
$$('main > section').forEach((s) => place.observe(s));

/* The year as a city, one tower for every day with work in it. Same geometry as city() on the profile. */
const day = (from, i) => new Date(Date.parse(from) + i * 864e5);
const spell = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
function city({ from, days }, narrow) {
  const [W, H, wx, wy, dx, dy, ox, oy, k] = narrow ? [390, 440, 4.55, 4.9, -10, 5.2, 112, 128, 11.5] : [846, 420, 12.6, 3.7, -11.5, 7.2, 100, 118, 17];
  const P = (w, d) => [ox + w * wx + d * dx, oy + w * wy + d * dy];
  const poly = (pts, c) => `<path d="M${pts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L')}Z" fill="${c}"/>`;
  const best = Math.max(...days), top = days.lastIndexOf(best), n = Math.ceil(days.length / 7);
  const corners = [P(-0.8, -0.6), P(n + 0.6, -0.6), P(n + 0.6, 7.6), P(-0.8, 7.6)];
  const low = ([x, y]) => [x, y + 12];
  const [, b, c, d] = corners;
  let out = poly(corners, 'var(--plate)') + poly([d, c, low(c), low(d)], 'var(--plate2)') + poly([b, c, low(c), low(b)], 'var(--plate2)');
  const order = days.map((v, i) => ({ v, i, w: Math.floor(i / 7), r: i % 7 })).filter((t) => t.v).sort((s, t) => s.w * wy + s.r * dy - t.w * wy - t.r * dy);
  for (const { v, i, w, r } of order) {
    const h = Math.sqrt(v) * k;
    const q = [P(w + 0.08, r + 0.08), P(w + 0.92, r + 0.08), P(w + 0.92, r + 0.92), P(w + 0.08, r + 0.92)];
    const up = q.map(([x, y]) => [x, y - h]);
    const [t, l, s] = i === top ? ['#FFB56B', '#F28C38', '#C9601A'] : ['var(--top)', 'var(--left)', 'var(--right)'];
    out += `<g class="tower-day" data-i="${i}">${poly([q[3], q[2], up[2], up[3]], l)}${poly([q[1], q[2], up[2], up[1]], s)}${poly(up, t)}</g>`;
    if (i === top) {
      const z = narrow ? 0.36 : 0.44, x = up.reduce((a, p) => a + p[0], 0) / 4, y = up.reduce((a, p) => a + p[1], 0) / 4;
      out += `<g transform="translate(${(x - 126 * z).toFixed(1)} ${(y - 297 * z).toFixed(1)}) scale(${z})">${$('.sitter .cat').outerHTML}</g>`;
    }
  }
  let seen = -9;
  days.forEach((_, i) => {
    const w = Math.floor(i / 7), date = day(from, i);
    if (date.getUTCDate() !== 1 || w - seen < (narrow ? 8 : 4) || w >= n - 1) return;
    const [x, y] = P(w, 7.6);
    out += `<text x="${(x - (narrow ? 6 : 4)).toFixed(1)}" y="${(y + (narrow ? 34 : 36)).toFixed(1)}" font-size="${narrow ? 19 : 18}" fill="var(--name)"${narrow ? ' text-anchor="end"' : ''}>${date.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })}</text>`;
    seen = w;
  });
  return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${out}</svg>`;
}
const year = await fetch('assets/year.json').then((r) => r.json()).catch(() => null);
if (year) {
  const best = Math.max(...year.days), sums = {};
  year.days.forEach((v, i) => { const m = day(year.from, i).toISOString().slice(0, 7); sums[m] = (sums[m] ?? 0) + v; });
  const busy = Object.keys(sums).reduce((a, b) => (sums[b] > sums[a] ? b : a));
  const rest = `Best day ${spell(day(year.from, year.days.lastIndexOf(best)))}, with ${best}. Busiest month ${new Date(`${busy}-01`).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' })}, with ${sums[busy]}.`;
  const say = $('#say'), box = $('#city'), small = matchMedia('(max-width: 600px)');
  const draw = () => { box.innerHTML = city(year, small.matches); say.textContent = rest; };
  const point = (e) => {
    const t = e.target.closest('.tower-day');
    $('.lit', box)?.classList.remove('lit');
    if (!t) { say.textContent = rest; return; }
    t.classList.add('lit');
    const v = year.days[t.dataset.i];
    say.textContent = `${spell(day(year.from, +t.dataset.i))}: ${v} contribution${v === 1 ? '' : 's'}.`;
  };
  box.addEventListener('pointerover', point);
  box.addEventListener('pointerdown', point);
  box.addEventListener('pointerleave', point);
  small.addEventListener('change', draw);
  draw();
}
