import * as THREE from 'three';
import type { Mats } from './materials.ts';

type V = [number, number, number];

/** Collects faces in plan coordinates (x right, y back, z up) and merges them to one mesh per finish. */
export class Bag {
  private parts = new Map<string, { p: number[]; n: number[]; t: number[] }>();
  private suffix: string;
  constructor(suffix = '') { this.suffix = suffix; }

  private part(mat: string) {
    const k = mat + this.suffix;
    let b = this.parts.get(k);
    if (!b) this.parts.set(k, (b = { p: [], n: [], t: [] }));
    return b;
  }

  /** A flat polygon given as triangles of plan points, with UVs in feet. */
  tri(mat: string, a: V, b: V, c: V, uv: [number, number][]) {
    const g = this.part(mat);
    const [ax, ay, az] = [a[0], a[2], -a[1]], [bx, by, bz] = [b[0], b[2], -b[1]], [cx, cy, cz] = [c[0], c[2], -c[1]];
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    nx /= l; ny /= l; nz /= l;
    g.p.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    for (let i = 0; i < 3; i++) { g.n.push(nx, ny, nz); g.t.push(uv[i][0], uv[i][1]); }
  }

  quad(mat: string, a: V, b: V, c: V, d: V, uv?: [number, number][]) {
    const w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    const t = uv ?? [[0, 0], [w, 0], [w, h], [0, h]];
    this.tri(mat, a, b, c, [t[0], t[1], t[2]]);
    this.tri(mat, a, c, d, [t[0], t[2], t[3]]);
  }

  box(mat: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
    this.prism(mat, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z0, z1);
  }

  /** Vertical-sided solid over a convex counter-clockwise outline. */
  prism(mat: string, o: [number, number][], z0: number, z1: number) {
    const top = o.map(([x, y]) => [x, y, z1] as V), bot = o.map(([x, y]) => [x, y, z0] as V);
    for (let i = 0; i < o.length; i++) {
      const j = (i + 1) % o.length;
      this.quad(mat, bot[i], bot[j], top[j], top[i]);
    }
    for (let i = 1; i < o.length - 1; i++) {
      this.tri(mat, top[0], top[i], top[i + 1], [o[0], o[i], o[i + 1]]);
      this.tri(mat, bot[0], bot[i + 1], bot[i], [o[0], o[i + 1], o[i]]);
    }
  }

  /**
   * Any three.js geometry, already in local world axes. Texture coordinates are laid on in feet from the
   * side each face looks at, running along the longer side so wood grain follows the piece.
   */
  geo(mat: string, geometry: THREE.BufferGeometry, m: THREE.Matrix4, keepUv = false) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry, out = this.part(mat);
    g.computeBoundingBox();
    const size = g.boundingBox!.getSize(new THREE.Vector3()).toArray(), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i);
      if (keepUv) out.t.push(U.getX(i), U.getY(i));
      else {
        const f = i - (i % 3), sum = [0, 1, 2].map((k) => Math.abs(N.getComponent(f, k) + N.getComponent(f + 1, k) + N.getComponent(f + 2, k)));
        const away = sum.indexOf(Math.max(...sum))
        // Wood grain follows the piece; tile, brick and the rest keep their courses level.
        const [a, b] = /grain|wood|oak|lumber/.test(mat) ? [0, 1, 2].filter((k) => k !== away).sort((p, q) => size[q] - size[p]) : away === 0 ? [2, 1] : away === 1 ? [0, 2] : [0, 1];
        out.t.push(v.getComponent(a), v.getComponent(b));
      }
      v.applyMatrix4(m); n.applyMatrix3(nm).normalize();
      out.p.push(v.x, v.y, v.z); out.n.push(n.x, n.y, n.z);
    }
    geometry.dispose();
  }

  meshes(mats: Mats, name = ''): THREE.Mesh[] {
    return [...this.parts].map(([k, g]) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.t, 2));
      const m = new THREE.Mesh(geo, mats(k));
      const see = /^(glass|frosted|screen|edge|blob|glow)/.test(k);
      m.castShadow = !see; m.receiveShadow = !see;
      if (/^(edge|blob)/.test(k)) m.renderOrder = 1; else if (see) m.renderOrder = 2;
      m.name = `${name}:${k}`;
      return m;
    });
  }
}
