/** The lot: ground that rises and falls, driveway and beds draped over it, trees and sky. */
import * as THREE from 'three';
import { Bag } from './bag.ts';
import { clip, distToSeg, groundAt, inPoly } from './geometry.ts';
import type { Mats } from './materials.ts';
import { leafTexture } from './textures.ts';
import type { House, XY } from './types.ts';

const rng = (s: number) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

export function buildLand(h: House, mats: Mats): { group: THREE.Group; trees: THREE.Group; clearing: (from?: XY, to?: XY) => void } {
  const group = new THREE.Group(), trees = new THREE.Group(), bag = new Bag(), L = h.site.lawn, C: XY = [30, 20];
  const z = (p: XY, up: number) => groundAt(h, p) + up;

  // Lawn: fine squares by the house, coarse ones away from it.
  const line = (c: number) => { const v = [c]; for (let s = 3, d = 0; d < L; ) { d += s; if (d > 75) s *= 1.35; v.push(c + Math.min(d, L)); v.unshift(c - Math.min(d, L)); } return v; };
  const xs = line(C[0]), ys = line(C[1]);
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
    const q: XY[] = [[xs[i], ys[j]], [xs[i + 1], ys[j]], [xs[i + 1], ys[j + 1]], [xs[i], ys[j + 1]]];
    if (Math.hypot(xs[i] - C[0], ys[j] - C[1]) > L * 1.05) continue;
    const v = q.map((p) => [...p, z(p, -0.06)] as [number, number, number]);
    bag.quad('grass', v[0], v[1], v[2], v[3], q);
  }
  const drape = (mat: string, poly: XY[], up: number) => {
    const X = poly.map((p) => p[0]), Y = poly.map((p) => p[1]), S = 3;
    for (const t of THREE.ShapeUtils.triangulateShape(poly.map(([x, y]) => new THREE.Vector2(x, y)), [])) {
      const tri = t.map((k) => poly[k]);
      for (let x = Math.floor(Math.min(...X) / S) * S; x < Math.max(...X); x += S) {
        const strip = clip(clip(tri, 0, x, 1), 0, x + S, -1); if (strip.length < 3) continue;
        for (let y = Math.floor(Math.min(...Y) / S) * S; y < Math.max(...Y); y += S) {
          const c = clip(clip(strip, 1, y, 1), 1, y + S, -1);
          for (let k = 1; k < c.length - 1; k++) bag.tri(mat, [...c[0], z(c[0], up)], [...c[k], z(c[k], up)], [...c[k + 1], z(c[k + 1], up)], [c[0], c[k], c[k + 1]]);
        }
      }
    }
  };
  (h.site.beds ?? []).forEach((p, i) => drape(p.mat, p.poly, 0.03 + i * 0.004));
  h.site.paths.forEach((p, i) => drape(p.mat, p.poly, 0.08 + i * 0.01));
  group.add(...bag.meshes(mats, 'site'));
  group.traverse((o) => { o.castShadow = false; });

  // Trees: one trunk and one bundle of leaf cards per kind, drawn many times.
  type T = { p: XY; h: number; pine: boolean };
  const list: T[] = (h.site.trees ?? []).map((t) => ({ p: t.at, h: t.h, pine: !!t.pine })), rnd = rng(11);
  for (const w of h.site.woods ?? []) {
    const X = w.poly.map((p) => p[0]), Y = w.poly.map((p) => p[1]);
    for (let n = 0, tries = 0; n < w.count && tries < w.count * 20; tries++) {
      const p: XY = [Math.min(...X) + rnd() * (Math.max(...X) - Math.min(...X)), Math.min(...Y) + rnd() * (Math.max(...Y) - Math.min(...Y))];
      if (!inPoly(p, w.poly)) continue;
      list.push({ p, h: w.h[0] + rnd() * (w.h[1] - w.h[0]), pine: rnd() < w.pine }); n++;
    }
  }
  const trunk = new THREE.CylinderGeometry(0.008, 0.017, 1, 6); trunk.translate(0, 0.5, 0);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const trunks = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: 0x5f5147, roughness: 1 }), Math.max(1, list.length));
  list.forEach((t, i) => { m.compose(new THREE.Vector3(t.p[0], z(t.p, -0.3), -t.p[1]), q.setFromAxisAngle(up, i), new THREE.Vector3(t.h * (t.pine ? 0.55 : 0.9), t.h * 0.93, t.h * (t.pine ? 0.55 : 0.9))); trunks.setMatrixAt(i, m); });
  trunks.count = list.length; trees.add(trunks);
  const crown = (pine: boolean, set: { p: XY; h: number; at?: number }[], shrub = false) => {
    const pos: number[] = [], uv: number[] = [], nor: number[] = [], r = rng(pine ? 5 : 3), cards = shrub ? 14 : pine ? 46 : 84;
    for (let k = 0; k < cards; k++) {
      // Leaf cards scattered through the crown, each turned its own way but lit as if part of a ball.
      const a = r() * 6.283, y = r(), wide = shrub ? 0.3 : pine ? 0.02 + 0.1 * (1 - y) ** 0.7 : 0.24 * Math.sin(Math.PI * (0.18 + y * 0.72)), d = Math.sqrt(r()) * wide;
      const c = new THREE.Vector3(Math.cos(a) * d, shrub ? 0.15 + y * 0.6 : pine ? 0.45 + y * 0.52 : 0.2 + y * 0.76, Math.sin(a) * d), s = shrub ? 0.36 : pine ? 0.05 + 0.055 * (1 - y) : 0.085 + r() * 0.06;
      const R = new THREE.Euler((r() - 0.5) * 1.1, r() * 6.283, (r() - 0.5) * 0.7), e = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, yy]) => new THREE.Vector3(x * s, yy * s, 0).applyEuler(R).add(c));
      const n = c.clone().sub(new THREE.Vector3(0, shrub ? 0.3 : 0.55, 0)).normalize().lerp(up, 0.45).normalize();
      for (const j of [0, 1, 2, 0, 2, 3]) { pos.push(...e[j].toArray()); nor.push(...n.toArray()); uv.push(j === 1 || j === 2 ? 1 : 0, j > 1 ? 1 : 0); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const im = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ map: leafTexture(pine), alphaTest: 0.4, side: THREE.DoubleSide }), Math.max(1, set.length));
    set.forEach((t, i) => {
      const f = 0.85 + ((i * 37) % 30) / 100;
      m.compose(new THREE.Vector3(t.p[0], z(t.p, 0), -t.p[1]), q.setFromAxisAngle(up, i * 1.7), new THREE.Vector3((t.at ?? t.h) * f, t.h, (t.at ?? t.h) * f)); im.setMatrixAt(i, m);
      im.setColorAt(i, col.setHSL(pine ? 0.27 + ((i * 13) % 10) / 200 : 0.24 + ((i * 7) % 10) / 160, shrub ? 0.3 : 0.2 + ((i * 3) % 10) / 90, (pine ? 0.5 : 0.58) + ((i * 11) % 10) / 70));
    });
    im.count = set.length; im.castShadow = shrub; im.userData.shrub = shrub; return im;
  };
  trees.add(crown(true, list.filter((t) => t.pine)), crown(false, list.filter((t) => !t.pine)));
  if (h.site.shrubs?.length) trees.add(crown(false, h.site.shrubs.map((s) => ({ p: s.at, h: s.h, at: s.r * 2 })), true));
  trees.traverse((o) => { o.name = 'site:tree'; o.receiveShadow = false; if (o instanceof THREE.InstancedMesh) o.computeBoundingSphere(); });
  group.add(trees);
  // Seen from outside, trees that stand between the visitor and the house step aside.
  const kept = trees.children.filter((o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh && !o.userData.shrub).map((mesh) => {
    const all = mesh.instanceMatrix.array.slice(), at: XY[] = [], reach: number[] = [];
    for (let i = 0; i < mesh.count; i++) { at.push([all[i * 16 + 12], -all[i * 16 + 14]]); reach.push(all[i * 16 + 5] * 0.24); }
    return { mesh, all, at, reach, was: '' };
  });
  const clearing = (from?: XY, to?: XY) => {
    for (const k of kept) {
      const show = k.at.map((_, i) => i).filter((i) => !from || !to || distToSeg(k.at[i], from, to).d > k.reach[i] + 9), id = show.join();
      if (id === k.was) continue;
      k.was = id; show.forEach((i, j) => k.mesh.instanceMatrix.array.set(k.all.subarray(i * 16, i * 16 + 16), j * 16));
      k.mesh.count = show.length; k.mesh.instanceMatrix.needsUpdate = true;
    }
  };
  return { group, trees, clearing };
}

/** Blue sky with a few thin clouds, painted on the inside of a ball. */
export function sky(): THREE.Mesh {
  const el = document.createElement('canvas'); el.width = 1024; el.height = 512; const c = el.getContext('2d')!, r = rng(23);
  const g = c.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#3f7fcb'); g.addColorStop(0.3, '#74aae0'); g.addColorStop(0.48, '#cfe3f3'); g.addColorStop(0.52, '#dbe6e4'); g.addColorStop(1, '#a9b79a'); c.fillStyle = g; c.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 22; i++) { const x = r() * 1024, y = 70 + r() * 140, w = 60 + r() * 150; for (let k = 0; k < 26; k++) { const X = x + (r() - 0.5) * w * 2, Y = y + (r() - 0.5) * 16, R = 8 + r() * 26; for (const o of [-1024, 0, 1024]) { const f = c.createRadialGradient(X + o, Y, 0, X + o, Y, R); f.addColorStop(0, 'rgba(255,255,255,.16)'); f.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = f; c.fillRect(X + o - R, Y - R, 2 * R, 2 * R); } } }
  const t = new THREE.CanvasTexture(el); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 20), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false }));
  m.name = 'sky'; m.renderOrder = -1; return m;
}
