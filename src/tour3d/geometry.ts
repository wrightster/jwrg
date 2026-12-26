/** Plan geometry with no rendering in it, shared by the viewer and by `npm run tour:check`. */
import type { House, Level, Opening, Room, Stair, Wall, XY } from './types.ts';

export const WALL_T = 0.33;

export interface WallFrame {
  len: number;
  /** Unit vector from a to b, and the normal to its left. */
  d: XY;
  n: XY;
  t: number;
  at(u: number, off?: number): XY;
}

export function frame(w: { a: XY; b: XY; t?: number }): WallFrame {
  const dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1];
  const len = Math.hypot(dx, dy);
  const d: XY = [dx / len, dy / len], n: XY = [-d[1], d[0]];
  return { len, d, n, t: w.t ?? WALL_T, at: (u, off = 0) => [w.a[0] + d[0] * u + n[0] * off, w.a[1] + d[1] * u + n[1] * off] };
}

export interface Hole extends Opening { u0: number; u1: number; v0: number; v1: number }

/** Openings as distances along the wall from `a`, sorted. */
export function holes(w: { a: XY; b: XY; openings?: Opening[] }): Hole[] {
  const f = frame(w);
  const toU = Math.abs(f.d[1]) < 1e-6 ? (s: number) => (s - w.a[0]) * f.d[0]
    : Math.abs(f.d[0]) < 1e-6 ? (s: number) => (s - w.a[1]) * f.d[1]
    : (s: number) => s;
  return (w.openings ?? []).map((o) => {
    const p = toU(o.span[0]), q = toU(o.span[1]);
    return { ...o, u0: Math.min(p, q), u1: Math.max(p, q), v0: o.sill ?? 0, v1: o.head };
  }).sort((p, q) => p.u0 - q.u0);
}

export function inPoly([x, y]: XY, poly: XY[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

export function polyArea(poly: XY[]): number {
  let s = 0;
  poly.forEach(([x, y], i) => { const [p, q] = poly[(i + 1) % poly.length]; s += x * q - p * y; });
  return s / 2;
}

export const roomAt = (lv: Level, p: XY): Room | undefined => lv.rooms.find((r) => inPoly(p, r.poly));

/** Ceiling height above the level's floor. */
export function ceilingAt(lv: Level, p: XY, room?: Room): number {
  let h = room?.ceiling ?? lv.height;
  for (const s of lv.slopes ?? []) {
    const [x0, y0, x1, y1] = s.region;
    if (p[0] < x0 || p[0] > x1 || p[1] < y0 || p[1] > y1) continue;
    const past = (p[s.axis === 'x' ? 0 : 1] - s.at) * s.dir;
    h = Math.min(h, s.from - s.pitch * Math.max(0, past));
  }
  return h;
}

/** Finished size of a room, face to face. */
export function roomRect(r: Room): [number, number, number, number] {
  if (r.rect) return r.rect;
  const xs = r.poly.map((p) => p[0]), ys = r.poly.map((p) => p[1]), h = WALL_T / 2;
  return [Math.min(...xs) + h, Math.min(...ys) + h, Math.max(...xs) - h, Math.max(...ys) - h];
}

export function feet(v: number): string {
  const inches = Math.round(v * 12);
  return `${Math.floor(inches / 12)}′ ${inches % 12}″`;
}

export const roomSize = (r: Room): string => {
  const [x0, y0, x1, y1] = roomRect(r);
  return `${feet(x1 - x0)} × ${feet(y1 - y0)}`;
};

/** Things you can walk through. Screens and rails count as walls. */
export const PASSABLE = new Set(['door', 'cased', 'slider', 'pocket', 'barn', 'screendoor']);

/** Wall runs that block a walker, as segments with a half thickness. */
export function blockers(lv: Level): { a: XY; b: XY; r: number }[] {
  const out: { a: XY; b: XY; r: number }[] = [];
  for (const w of lv.walls) {
    const f = frame(w), r = (w.kind === 'rail' ? 0.15 : f.t) / 2;
    let u = 0;
    for (const h of holes(w)) {
      if (!PASSABLE.has(h.type) || h.v0 > 0.5) continue;
      if (h.u0 > u) out.push({ a: f.at(u), b: f.at(h.u0), r });
      u = h.u1;
    }
    if (f.len > u) out.push({ a: f.at(u), b: f.at(f.len), r });
  }
  return out;
}

export function distToSeg(p: XY, a: XY, b: XY): { d: number; q: XY } {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const k = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  const q: XY = [a[0] + dx * k, a[1] + dy * k];
  return { d: Math.hypot(p[0] - q[0], p[1] - q[1]), q };
}

export interface StairFrame { a: XY; b: XY; len: number; z0: number; z1: number; tread: number; riser: number; local(p: XY): { u: number; v: number }; heightAt(p: XY): number | null }

export function stairFrame(h: House, s: Stair): StairFrame {
  const f = frame(s);
  const z0 = s.z0 ?? h.levels.find((l) => l.id === s.from)!.z, z1 = s.z1 ?? h.levels.find((l) => l.id === s.to)!.z;
  const local = (p: XY) => {
    const x = p[0] - s.a[0], y = p[1] - s.a[1];
    return { u: x * f.d[0] + y * f.d[1], v: x * f.n[0] + y * f.n[1] };
  };
  return {
    a: s.a, b: s.b, len: f.len, z0, z1, tread: f.len / (s.risers - 1), riser: (z1 - z0) / s.risers, local,
    heightAt(p) {
      // A little over the edge, so there's no crack between the landing and the doorway it serves.
      const e = 0.2, l = s.landing;
      if (l && p[0] >= l[0] - e && p[0] <= l[2] + e && p[1] >= l[1] - e && p[1] <= l[3] + e) return z1;
      const { u, v } = local(p);
      if (u < -0.6 || u > f.len + 0.05 || Math.abs(v) > s.width / 2 + 0.2) return null;
      return z0 + (z1 - z0) * Math.max(0, Math.min(1, u / f.len));
    },
  };
}

/** Height of the ground outside. */
export function groundAt(h: House, [x, y]: XY): number {
  let z = h.grade;
  for (const b of h.site.bumps ?? []) { const d = Math.hypot((x - b.at[0]) / b.r[0], (y - b.at[1]) / b.r[1]); if (d < 1) { const k = 1 - d * d; z += b.dz * k * k * (3 - 2 * k); } }
  return z;
}

/** The part of a polygon on one side of the line where coordinate `axis` equals `at`. */
export function clip(poly: XY[], axis: 0 | 1, at: number, side: 1 | -1): XY[] {
  const out: XY[] = [], d = (p: XY) => (p[axis] - at) * side;
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length], a = d(p), b = d(q);
    if (a >= 0) out.push(p);
    if (a * b < 0) { const k = a / (a - b); out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); }
  });
  return out.some((p) => d(p) > 1e-4) ? out : [];
}
