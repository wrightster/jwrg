import { blockers, distToSeg, groundAt, roomAt, stairFrame } from './geometry.ts';
import type { House, XY } from './types.ts';

const RADIUS = 0.7;
export const EYE = 5.3;

/** A person on foot: slides along walls, climbs stairs, steps down to the garage and the yard. */
export class Walker {
  x = 0; y = 0; z = 0; level = 0;
  private h: House;
  private segs: ReturnType<typeof blockers>[];
  private stairs;
  constructor(h: House) {
    this.h = h;
    this.segs = h.levels.map(blockers);
    this.stairs = h.stairs.map((s) => ({ f: stairFrame(h, s), from: h.levels.findIndex((l) => l.id === s.from), to: h.levels.findIndex((l) => l.id === s.to) }));
  }

  place(level: number, [x, y]: XY) { this.level = level; this.x = x; this.y = y; this.z = this.floor(true); }

  get room() { return this.roomAt([this.x, this.y]); }
  roomAt(p: XY) { return roomAt(this.h.levels[this.level], p); }

  move(dx: number, dy: number): boolean {
    const x0 = this.x, y0 = this.y, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.2));
    for (let i = 0; i < n; i++) {
      this.x += dx / n; this.y += dy / n;
      for (let pass = 0; pass < 3; pass++) for (const s of this.segs[this.level]) {
        const { d, q } = distToSeg([this.x, this.y], s.a, s.b), need = s.r + RADIUS;
        if (d < need && d > 1e-6) { this.x = q[0] + ((this.x - q[0]) * need) / d; this.y = q[1] + ((this.y - q[1]) * need) / d; }
      }
      // Never step into a chase or off an edge upstairs.
      const r = this.room;
      if (r?.solid || (!r && this.level > 0)) { this.x = x0; this.y = y0; return false; }
      this.z = this.floor();
    }
    return Math.hypot(this.x - x0, this.y - y0) > Math.hypot(dx, dy) * 0.15;
  }

  /** The staircase between floors that passes through a point, with a spot just off its foot and its head. Without a point: the one that leads down from here. */
  flight(p?: XY, z = 0): { foot: XY; head: XY; from: number } | undefined {
    for (const s of this.stairs) {
      if (s.from === s.to) continue;
      const t = p ? s.f.heightAt(p) : null;
      if (p ? t === null || Math.abs(t - z) > 1 : s.to !== this.level) continue;
      const { a, b } = s.f, d: XY = [(b[0] - a[0]) / s.f.len, (b[1] - a[1]) / s.f.len];
      return { foot: [a[0] - d[0] * 1.2, a[1] - d[1] * 1.2], head: [b[0] + d[0] * 1.2, b[1] + d[1] * 1.2], from: s.from };
    }
  }

  /** Floor height if someone could stand at `p`, coming from height `z` on this level; null inside a wall or a chase. */
  stands(p: XY, z: number, indoors = false): number | null {
    for (const s of this.segs[this.level]) {
      const e = s.r + RADIUS - 0.12;
      // Most walls are nowhere near: rule them out cheaply first.
      if (p[0] < Math.min(s.a[0], s.b[0]) - e || p[0] > Math.max(s.a[0], s.b[0]) + e || p[1] < Math.min(s.a[1], s.b[1]) - e || p[1] > Math.max(s.a[1], s.b[1]) + e) continue;
      if (distToSeg(p, s.a, s.b).d < e) return null;
    }
    for (const s of this.stairs) {
      if (s.from !== this.level && s.to !== this.level) continue;
      const t = s.f.heightAt(p);
      if (t !== null && Math.abs(t - z) <= 1.6) return t;
      // Under the steps, with no headroom.
      if (t !== null && t > z && t - z < 6.5) return null;
    }
    const lv = this.h.levels[this.level], r = roomAt(lv, p);
    if (r?.solid || (!r && (indoors || this.level > 0))) return null;
    return r ? lv.z + (r.z ?? 0) : groundAt(this.h, p);
  }

  private floor(jump = false): number {
    for (const s of this.stairs) {
      if (s.from !== this.level && s.to !== this.level) continue;
      const z = s.f.heightAt([this.x, this.y]);
      if (z === null || (!jump && Math.abs(z - this.z) > 1.6)) continue;
      if (jump && s.from !== s.to) continue;
      if (s.from !== s.to) this.level = z > (s.f.z0 + s.f.z1) / 2 ? s.to : s.from;
      return z;
    }
    const lv = this.h.levels[this.level], r = this.room;
    return r ? lv.z + (r.z ?? 0) : groundAt(this.h, [this.x, this.y]);
  }
}
