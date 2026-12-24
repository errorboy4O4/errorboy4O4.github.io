// The ending: the same year of bars, then the empty days after today.
import { THREE, P, clamp, lerp, seg, smooth, inOut, outExpo, many, roundedBox, label, stage, dust } from '../kit.js';

const year = await fetch(new URL('../../assets/year.json', import.meta.url)).then((r) => r.json());
const GAP = 0.46, PAST = 14, AHEAD = 22;
const HIGH = Math.max(...year.days);

export default {
  id: 'next',
  side: 'right',
  mood: { bg: 0x0b0c22, key: 0xffd9c4, keyPower: 2.2, keyAt: [9, 6, -7], rim: P.violet, rimPower: 2.4, rimAt: [-8, 6, 5], fill: 0.45, fogNear: 13, fogFar: 40, bloom: 0.5 },
  create({ calm }) {
    const group = new THREE.Group();
    group.add(stage(24, 0x0e1128));
    const motes = dust(140, [22, 8, 16]);
    group.add(motes);
    const past = year.days.slice(-PAST * 7 + (7 - (year.days.length % 7 || 7)));
    const n = (PAST + AHEAD) * 7;
    const bars = many(roundedBox(0.37, 1, 0.37, 0.05, 2), new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.3 }), n, { colors: true });
    const caps = many(roundedBox(0.37, 0.05, 0.37, 0.02, 2), new THREE.MeshBasicMaterial(), n, { shadow: false, colors: true });
    const lo = new THREE.Color(P.indigo), hi = new THREE.Color(P.cyan), c = new THREE.Color();
    const cells = Array.from({ length: n }, (_, i) => {
      const v = past[i] ?? -1;
      const today = i === past.length;
      const k = Math.sqrt(Math.max(v, 0) / HIGH);
      bars.setColorAt(i, v > 0 ? c.copy(lo).lerp(hi, k).multiplyScalar(0.62) : c.set(today ? P.coral : v < 0 ? 0x171a35 : 0x1b1f3d));
      caps.setColorAt(i, v > 0 ? c.copy(lo).lerp(hi, k).multiplyScalar(1.2 + k * 0.5) : c.set(today ? P.coral : v < 0 ? 0x4a54a8 : 0x232849).multiplyScalar(today ? 1.7 : 1));
      return { i, v, today, x: (Math.floor(i / 7) - PAST - 3) * GAP, z: ((i % 7) - 3) * GAP, h: v > 0 ? 0.16 + (v / HIGH) * 3.6 : 0.06 };
    });
    group.add(bars, caps);
    const now = cells[past.length];
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(P.coral).multiplyScalar(1.8), transparent: true }));
    const tag = label('Next', { h: 0.95, color: '#ffb49c', weight: 760 });
    group.add(beam, tag);

    return {
      group,
      update({ p, t, seen }) {
        motes.tick(t);
        const age = calm ? 99 : seen;
        for (const d of cells) {
          const grow = outExpo(clamp((age - 0.05 * (d.x + 8) * 0.8) / 1));
          let h = d.h * (d.v > 0 ? grow : 1);
          // Days not lived yet: a slow swell passes through, as if trying them on for size.
          if (d.v < 0 && !d.today) h += (calm ? 0.5 : Math.max(0, Math.sin(d.x * 0.75 - t * 0.9 + d.z * 0.35))) ** 3 * (0.35 + Math.max(0, d.x) * 0.16) * smooth(seg(p, 0, 0.5));
          if (d.today) h = 0.16 + smooth(seg(p, 0.05, 0.5)) * 2.5;
          bars.put(d.i, { x: d.x, y: h / 2, z: d.z, sx: 1, sy: Math.max(h, 0.02), sz: 1 });
          caps.put(d.i, { x: d.x, y: h + 0.01, z: d.z });
        }
        bars.done();
        caps.done();
        const top = 0.16 + smooth(seg(p, 0.05, 0.5)) * 2.5;
        beam.scale.y = 1.1;
        beam.position.set(now.x, top + 0.6, now.z);
        tag.position.set(now.x, top + 1.6 + (calm ? 0 : Math.sin(t * 1.1) * 0.06), now.z);
        beam.material.opacity = tag.material.opacity = smooth(seg(p, 0.2, 0.5));
        tag.rotation.y = 0.35;
      },
      camera(p, out) {
        const e = inOut(p);
        out.pos.set(lerp(-7.5, 5.5, e), lerp(2.6, 4.4, e), lerp(9.5, 11, e));
        out.look.set(lerp(-3.2, 0.4, e), lerp(1.5, 1.2, e), 0);
        out.fov = 36;
      },
    };
  },
};
