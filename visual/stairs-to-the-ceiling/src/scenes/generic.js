// Fallback for songs whose scene module isn't written yet: a ring of primitives that pulses on kicks.
import * as THREE from 'three';
import { geo } from '../kit.js';
import { easeOut, easeIn } from '../util.js';

const SHAPES = [() => geo.ico(0.5, 0), () => geo.torus(0.45, 0.16), () => geo.rbox(0.8, 0.8, 0.8, 0.12), () => geo.knot(0.4, 0.12), () => geo.cone(0.45, 0.9), () => geo.sphere(0.5)];

function orbit(ctx, span) {
  const g = new THREE.Group(), items = [];
  const n = 18;
  for (let i = 0; i < n; i++) {
    const m = ctx.looks.mesh(SHAPES[i % SHAPES.length](), ctx.looks.at(i));
    g.add(m); items.push(m);
  }
  return {
    group: g,
    update(t, info) {
      const b = ctx.beat, kick = b.env('kick', t, 0.18), bar = Math.floor(b.bar(t));
      const grow = easeOut(info.in) * (1 - easeIn(info.out));
      items.forEach((m, i) => {
        const a = i / n * Math.PI * 2 + t * 0.25;
        const r = 5 + Math.sin(i * 1.7 + t) * 0.6 + kick * 0.8;
        m.position.set(Math.cos(a) * r, Math.sin(a * 2 + t * 0.5) * 1.2, Math.sin(a) * r);
        m.rotation.set(t * 0.7 + i, t * 0.5 + i * 0.3, 0);
        m.scale.setScalar(Math.max(0.001, grow * (0.8 + 0.35 * kick)));
        ctx.looks.setShader(m, ctx.looks.forBar(bar, i));
      });
      ctx.cam.want(new THREE.Vector3(Math.sin(t * 0.1) * 10, 4, Math.cos(t * 0.1) * 10), new THREE.Vector3(0, 0, 0), 50);
    },
  };
}

export default { fallback: 'orbit', scenes: { orbit } };
