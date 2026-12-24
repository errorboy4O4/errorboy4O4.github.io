import { Robot } from './robot.js';
import { setUpDemos, visitor } from './demos.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 940px)');

const remember = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* Private mode: the choice just isn't kept. */
    }
  },
};

const guide = $('.guide');
const bot = $('.bot');
const bubble = $('.bubble');
const progress = $('.track i');
const header = $('.top');
const rooms = $$('[data-room]');
const robot = new Robot($('.bot svg'), { still: calm.matches });

const state = {
  room: null,
  paused: remember.get('pakka') === 'paused',
  hidden: remember.get('pakka') === 'hidden',
  x: 0,
  v: 0,
  target: 0,
  scale: 1,
  arriving: null,
  units: 1,
};

// ---------- Speech

let bubbleTimer;
function say(text, { quiet = false } = {}) {
  clearTimeout(bubbleTimer);
  if (bubble.textContent === text) {
    bubble.classList.remove('off');
    return;
  }
  bubble.classList.add('off');
  bubbleTimer = setTimeout(
    () => {
      bubble.textContent = text;
      bubble.classList.remove('off');
      if (!quiet) robot.talk(Math.min(3200, text.length * 34));
    },
    calm.matches ? 0 : 170,
  );
}

// Demos call this to make Pakka react while the visitor uses them.
function react(pose, text, lamp = '') {
  if (pose) robot.pose(pose);
  robot.lamp(lamp);
  if (pose === 'cheer' || pose === 'stamp') robot.hop(170);
  if (text) say(text);
}

// ---------- Layout

function measure() {
  if (narrow.matches) {
    robot.svg.setAttribute('viewBox', '-104 -322 208 254');
    bot.style.transform = '';
    return;
  }
  robot.svg.setAttribute('viewBox', '-175 -325 350 335');
  const lane = guide.clientWidth;
  const width = Math.min(lane * 0.92, innerHeight * 0.44);
  guide.style.setProperty('--bot-w', `${width}px`);
  state.width = width;
  state.units = 350 / width;
  size();
}

function size() {
  const big = state.room?.dataset.big ? 1.2 : 1;
  state.scale = Math.min(big, (guide.clientWidth * 1.12) / state.width);
  guide.style.setProperty('--bot-h', `${state.width * (335 / 350) * state.scale}px`);
}

function place() {
  if (!narrow.matches) {
    bot.style.transform = `translate3d(${state.x.toFixed(1)}px,0,0) scale(${state.scale})`;
  }
}

// ---------- Moving between rooms

function settleIn(room) {
  robot.pose(room.dataset.pose);
  robot.lamp('');
  size();
  say(room.dataset.line);
}

// Pakka rolls out and comes back holding whatever the next room needs. The room is
// read again on arrival, so a fast scroll never plays a queue of old rooms.
function enter(room) {
  if (room === state.room) return;
  const first = state.room === null;
  state.room = room;
  if (calm.matches || state.paused || narrow.matches) {
    state.x = state.target = state.v = 0;
    settleIn(room);
    place();
    if (state.paused) robot.settle();
    return;
  }
  bubble.classList.add('off');
  const out = guide.clientWidth * 1.25;
  if (first) {
    state.x = out;
    settleIn(room);
    bubble.classList.add('off');
    state.target = 0;
    return;
  }
  state.target = out;
  state.arriving = true;
}

function currentRoom() {
  const line = innerHeight * 0.55;
  let found = rooms[0];
  for (const room of rooms) if (room.getBoundingClientRect().top <= line) found = room;
  return found;
}

let scrollQueued = false;
function onScroll() {
  if (scrollQueued) return;
  scrollQueued = true;
  requestAnimationFrame(() => {
    scrollQueued = false;
    const max = document.documentElement.scrollHeight - innerHeight;
    progress.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
    let under = rooms[0];
    for (const room of rooms) if (room.getBoundingClientRect().top <= header.offsetHeight + 1) under = room;
    document.documentElement.style.setProperty('--room', `var(--${under.dataset.room})`);
    enter(currentRoom());
  });
}

// ---------- Animation loop

const pointer = { x: 0, y: 0, at: -1e9 };
let active = performance.now();
let dozing = false;

// Left alone for a while, Pakka nods off. Any input wakes it.
function wake() {
  active = performance.now();
  if (!dozing) return;
  dozing = false;
  robot.pose(state.room.dataset.pose);
  robot.hop(140);
  say('I wasn’t asleep.');
}
['pointermove', 'pointerdown', 'keydown', 'scroll'].forEach((type) => addEventListener(type, wake, { passive: true }));
addEventListener(
  'pointermove',
  (event) => {
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.at = performance.now();
  },
  { passive: true },
);

let last = 0;
let frame = 0;
let eyes = { x: 0, y: 0, next: 0 };

function gaze(now) {
  if (now > eyes.next) {
    const box = bot.getBoundingClientRect();
    eyes = { x: box.left + box.width / 2, y: box.top + box.height * 0.25, next: now + 250 };
  }
  if (now - pointer.at < 2600) {
    robot.look((pointer.x - eyes.x) / 420, (pointer.y - eyes.y) / 300);
  } else {
    robot.look(narrow.matches ? 0 : -0.35 + Math.sin(now / 1900) * 0.3, 0.1);
  }
}

function tick(now) {
  frame = requestAnimationFrame(tick);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (dt <= 0 || !state.room) return;

  if (!narrow.matches) {
    const before = state.x;
    const leaving = state.arriving;
    const k = leaving ? 90 : 62;
    const c = leaving ? 13 : 14.5;
    for (let i = 0; i < 4; i += 1) {
      state.v += (-k * (state.x - state.target) - c * state.v) * (dt / 4);
      state.x += state.v * (dt / 4);
    }
    robot.roll((state.x - before) * state.units, dt);
    if (leaving && state.x > state.target * 0.86) {
      state.arriving = null;
      state.target = 0;
      state.v = 0;
      settleIn(state.room);
      bubble.classList.add('off');
      clearTimeout(bubbleTimer);
    }
    if (!state.arriving && state.target === 0 && Math.abs(state.x) < 40 && bubble.dataset.for !== state.room.id) {
      bubble.dataset.for = state.room.id;
      say(state.room.dataset.line);
    }
    place();
  }
  if (!dozing && !state.arriving && now - active > 45000) {
    dozing = true;
    robot.pose('doze');
    say('Zzz…', { quiet: true });
  }
  if (dozing) robot.look(0, 0.6);
  else gaze(now);
  robot.tick(dt);
}

function run() {
  cancelAnimationFrame(frame);
  if (state.paused || state.hidden || calm.matches || document.hidden) return;
  last = performance.now();
  frame = requestAnimationFrame(tick);
}

// ---------- Controls

const pauseButton = $('[data-act="pause"]');

function applyControls() {
  document.documentElement.classList.toggle('no-guide', state.hidden);
  pauseButton.textContent = state.paused ? 'Play' : 'Pause';
  pauseButton.setAttribute('aria-label', state.paused ? 'Play Pakka’s animation' : 'Pause Pakka’s animation');
  if (state.paused) {
    if (state.arriving) {
      state.arriving = null;
      settleIn(state.room);
    }
    state.x = state.target = state.v = 0;
    place();
    robot.settle();
    if (state.room) say(state.room.dataset.line, { quiet: true });
  }
  run();
}

pauseButton.addEventListener('click', () => {
  state.paused = !state.paused;
  remember.set('pakka', state.paused ? 'paused' : 'on');
  applyControls();
});

$('[data-act="hide"]').addEventListener('click', () => {
  state.hidden = true;
  remember.set('pakka', 'hidden');
  applyControls();
  $('.recall').focus();
});

$('.recall').addEventListener('click', () => {
  state.hidden = false;
  remember.set('pakka', state.paused ? 'paused' : 'on');
  applyControls();
  measure();
  $('[data-act="hide"]').focus();
});

// ---------- Contact: nothing opens until the visitor approves

const draft = $('#draft');
const mailStatus = $('#mail-status');
let edited = false;

function writeDraft() {
  if (edited) return;
  const seen = ['I had a look round your portfolio.'];
  if (visitor.refused > 0) {
    seen.push(`Pakka turned down ${visitor.refused === 1 ? 'my refund' : `${visitor.refused} of my refund requests`}.`);
  }
  if (visitor.foundLie) seen.push('I also found a false sentence your grounding check lets through.');
  draft.value = `Hi Kaushik,\n\n${seen.join(' ')}\n\nI’d like to talk about a role on my team.\n\nThanks,\n`;
}

draft.addEventListener('input', () => {
  edited = true;
});

$('#approve-mail').addEventListener('click', () => {
  react('mail', 'Approved. It’s open in your mail app, and you press send.', 'yes');
  mailStatus.textContent = 'Approved. Your mail app should open with this draft.';
  const subject = encodeURIComponent('Your portfolio');
  location.href = `mailto:kaushikgaur404@gmail.com?subject=${subject}&body=${encodeURIComponent(draft.value)}`;
});

$('#reject-mail').addEventListener('click', () => {
  react('rest', 'Fair enough. Nothing was opened or sent.', 'no');
  mailStatus.textContent = 'Rejected. Nothing was opened or sent.';
});

// ---------- Start

if (remember.get('met')) {
  rooms[0].dataset.line = 'You came back! Still sure? Scroll, and I’ll show you round again.';
}
remember.set('met', '1');

setUpDemos({ react, calm, onChange: writeDraft });
writeDraft();

addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', () => {
  measure();
  onScroll();
});
narrow.addEventListener('change', () => {
  state.x = state.target = state.v = 0;
  state.arriving = null;
  measure();
  place();
  if (state.room) settleIn(state.room);
});
calm.addEventListener('change', () => {
  robot.still = calm.matches;
  if (calm.matches) {
    state.arriving = null;
    state.x = state.target = state.v = 0;
    place();
    if (state.room) settleIn(state.room);
    robot.settle();
  }
  run();
});
document.addEventListener('visibilitychange', run);

guide.classList.add('on');
measure();
applyControls();
onScroll();
