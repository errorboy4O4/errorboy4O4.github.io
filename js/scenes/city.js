// The opening: my name standing in front of my real GitHub year. One bar per day, height = contributions that day.
import { THREE, P, clamp, lerp, seg, smooth, inOut, outBack, outExpo, damp, gloss, clay, many, roundedBox, label, stage, dust, random } from '../kit.js';

const load = (f) => fetch(new URL(`../../assets/${f}`, import.meta.url)).then((r) => r.json());
const [glyphs, year] = await Promise.all([load('glyphs.json'), load('year.json')]);

const GAP = 0.36;
const WEEKS = Math.ceil(year.days.length / 7);
const HIGH = Math.max(...year.days);
const dayAt = (i) => new Date(Date.parse(year.from) + i * 864e5);

function letter(ch) {
  const path = new THREE.ShapePath();
  for (const [op, ...v] of glyphs[ch].d) {
    if (op === 'M') path.moveTo(...v);
    else if (op === 'L') path.lineTo(...v);
    else if (op === 'Q') path.quadraticCurveTo(...v);
    else if (op === 'C') path.bezierCurveTo(...v);
    else path.currentPath?.closePath();
  }
  const g = new THREE.ExtrudeGeometry(path.toShapes(), { depth: 0.2, curveSegments: 7, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.014, bevelSegments: 3 });
  g.translate(-glyphs[ch].w / 2, 0, -0.1);
  return g;
}

export default {
  id: 'city',
  side: 'center',
  mood: { bg: 0x080a1a, key: 0xdfe3ff, keyPower: 2.6, keyAt: [-5, 9, 9], rim: P.cyan, rimPower: 3, rimAt: [8, 5, -9], fill: 0.35, fogNear: 17, fogFar: 44, bloom: 0.5 },

  create({ calm }) {
    const group = new THREE.Group();
    group.add(stage(26, 0x0d1024, { grid: GAP * 7 }));
    const motes = dust(200, [26, 9, 18]);
    group.add(motes);

    /* the year */
    const days = year.days.map((n, i) => ({
      n, i, x: (Math.floor(i / 7) - (WEEKS - 1) / 2) * GAP, z: ((i % 7) - 3) * GAP, lift: 0,
      h: n ? 0.16 + (n / HIGH) * 3.6 : 0.05,
      wait: 0.1 + (i / year.days.length) * 1.5,
    }));
    const tiles = many(roundedBox(0.29, 1, 0.29, 0.04, 2), new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.3 }), days.length, { colors: true });
    const caps = many(roundedBox(0.29, 0.05, 0.29, 0.02, 2), new THREE.MeshBasicMaterial(), days.length, { shadow: false, colors: true });
    const lo = new THREE.Color(P.indigo), hi = new THREE.Color(P.cyan), c = new THREE.Color();
    days.forEach((d) => {
      c.copy(lo).lerp(hi, Math.sqrt(d.n / HIGH));
      tiles.setColorAt(d.i, d.n ? c.clone().multiplyScalar(0.62) : new THREE.Color(0x1b1f3d));
      caps.setColorAt(d.i, d.n ? c.multiplyScalar(1.15 + (d.n / HIGH) * 0.7) : new THREE.Color(0x232849));
    });
    group.add(tiles, caps);

    /* month names on the floor, for the view from above */
    const months = new THREE.Group();
    let last = -1;
    days.forEach((d) => {
      const m = dayAt(d.i).getUTCMonth();
      if (d.i % 7 === 0 && m !== last) {
        if (last !== -1 || dayAt(d.i).getUTCDate() < 15) {
          const t = label(dayAt(d.i).toLocaleString('en', { month: 'short', timeZone: 'UTC' }), { h: 0.42, color: '#a9b1d6' });
          t.rotation.x = -Math.PI / 2;
          t.position.set(d.x + 0.3, 0.03, 4.1 * GAP + 0.1);
          months.add(t);
        }
        last = m;
      }
    });
    group.add(months);

    /* the name */
    const skin = gloss(0xf2f3ff, 0.18).clone();
    skin.envMapIntensity = 1.5;
    const words = ['Kaushik', 'Gaur'].map((word) => [...word]);
    const letters = [];
    words.forEach((chars, w) => {
      const total = chars.reduce((s, ch) => s + glyphs[ch].w, 0);
      let x = -total / 2;
      chars.forEach((ch) => {
        const m = new THREE.Mesh(letter(ch), skin);
        m.castShadow = m.receiveShadow = true;
        group.add(m);
        letters.push({ m, word: w, at: x + glyphs[ch].w / 2, total, tilt: 0, spin: 0, k: letters.length });
        x += glyphs[ch].w;
      });
    });

    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const spot = new THREE.Vector3(99, 0, 99);
    let stacked = false;

    return {
      group,
      hits: [tiles],
      /** What to say about the bar under the pointer. */
      describe(hit) {
        const d = days[hit.instanceId];
        if (!d) return null;
        return `${dayAt(d.i).toLocaleString('en', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}: ${d.n || 'no'} contribution${d.n === 1 ? '' : 's'}`;
      },
      update({ p, t, dt, seen, pointer }) {
        motes.tick(t);
        const age = calm ? 99 : seen;
        const top = smooth(seg(p, 0.15, 0.75));
        // Where the pointer touches the floor, bars swell and letters lean away.
        if (!calm) {
          const q = pointer.ray.ray.intersectPlane(ground.clone().translate(group.position), TMP);
          if (q && Math.abs(pointer.ndc.x) <= 1) { q.sub(group.position); spot.lerp(q, 1 - Math.exp(-8 * dt)); }
        }
        for (const d of days) {
          const grow = outExpo(clamp((age - d.wait) / 1.1));
          const near = pointer.ndc.x > 1 ? 0 : Math.exp(-((d.x - spot.x) ** 2 + (d.z - spot.z) ** 2) * 1.1);
          d.lift = damp(d.lift, near, 9, dt);
          const breathe = calm || !d.n ? 0 : Math.sin(t * 1.3 + d.x * 0.9 + d.z) * 0.035;
          const h = Math.max(0.02, d.h * grow * (1 + breathe) + d.lift * 0.32);
          tiles.put(d.i, { x: d.x, y: h / 2, z: d.z, sx: 1, sy: h, sz: 1 });
          caps.put(d.i, { x: d.x, y: h + 0.01, z: d.z });
        }
        tiles.done();
        caps.done();

        const size = stacked ? 1.3 : 2;
        for (const l of letters) {
          const land = clamp((age - 0.35 - l.k * 0.07) / 0.9);
          const down = outBack(land, 1.1);
          const wide = stacked ? 0 : (l.word ? 1 : -1) * ((l.word ? letters[0].total : letters[7].total) / 2 + 0.14);
          const x = (l.at + wide) * size;
          const away = Math.exp(-((x - spot.x) ** 2) * 0.35 - (spot.z - 1.5) ** 2 * 0.05) * (1 - top);
          l.tilt = damp(l.tilt, away * -0.34, 6, dt);
          // On scroll the letters let go one by one and sail up past the camera.
          const go = seg(p, 0.05 + l.k * 0.022, 0.34 + l.k * 0.022);
          const g = go * go;
          l.m.position.set(x * (1 + g * 0.9), lerp(9 + l.k * 0.4, stacked && !l.word ? size * 0.92 : 0.06, down) + g * 11, 1.5 + (stacked && l.word ? 0.5 : 0) + g * 9); // in front of the year, so no bar hides a letter
          l.m.rotation.set(l.tilt - g * 1.5, (1 - outExpo(land)) * 1.6 + g * (l.k % 2 ? 1.4 : -1.4) + (calm ? 0 : Math.sin(t * 0.5 + l.k * 0.5) * 0.035), g * (l.k - 5) * 0.12);
          l.m.scale.setScalar(size);
          l.m.visible = go < 1;
        }
        months.children.forEach((m) => { m.material.opacity = smooth(seg(p, 0.45, 0.8)); });
      },
      camera(p, out, portrait) {
        stacked = portrait;
        const e = inOut(seg(p, 0.12, 0.92));
        if (portrait) {
          // A phone is too narrow for the whole year side on, so look down its length instead.
          out.pos.set(lerp(-0.6, 12, e), lerp(2.2, 7.5, e), lerp(14, 4.6, e));
          out.look.set(lerp(0, 4.6, e), lerp(1.2, 0.2, e), 0);
          out.fov = lerp(32, 40, e);
          return;
        }
        // Street level, then up until the city reads as the contribution graph it is.
        out.pos.set(lerp(-2.4, 0, e), lerp(1.9, 13.5, e), lerp(15.2, 10.5, e));
        out.look.set(0, lerp(0.35, 0, e), lerp(0, 1.2, e));
        out.fov = lerp(38, 42, e);
      },
    };
  },
};
const TMP = new THREE.Vector3();
