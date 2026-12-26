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

  get room() { return roomAt(this.h.levels[this.level], [this.x, this.y]); }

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
