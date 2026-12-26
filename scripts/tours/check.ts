/**
 * npm run tour:check [slug]   Prove a house file against its plan.
 *
 * Areas use the plan's own rule: framing to framing, so interior walls, closets, chases and the stair
 * count, and unheated rooms don't. The stair counts once per floor it passes through.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { blockers, distToSeg, frame, holes, inPoly, polyArea, roomAt, stairFrame } from '../../src/tour3d/geometry.ts';
import type { House, Level, XY } from '../../src/tour3d/types.ts';

const dir = new URL('../../src/data/tours/', import.meta.url);
const want = process.argv[2];
const files = readdirSync(dir).filter((f) => f.endsWith('.json') && (!want || f === `${want}.json`));
let failed = 0;
const say = (ok: boolean, what: string) => { if (!ok) failed++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); };

for (const file of files) {
  const h: House = JSON.parse(readFileSync(new URL(file, dir), 'utf8'));
  console.log(`\n${h.name} (${file})`);

  // Areas, on a 0.1 ft grid.
  for (const lv of h.levels) {
    const S = 0.1, walls = lv.walls.filter((w) => !w.kind || w.kind === 'wall').map((w) => ({ w, f: frame(w) }));
    const heated = (p: XY) => { const r = roomAt(lv, p); return r ? r.heated !== false : undefined; };
    let n = 0;
    for (let x = -3; x < 70; x += S) for (let y = -4; y < 80; y += S) {
      const p: XY = [x + S / 2, y + S / 2];
      const here = heated(p);
      if (here === true) { n++; continue; }
      // In the outer half of an outside wall: heated if the room behind it is.
      const near = walls.find(({ w, f }) => distToSeg(p, w.a, w.b).d <= f.t / 2 + 1e-6);
      if (near && [-1, 1].some((s) => { const q = distToSeg(p, near.w.a, near.w.b).q; return heated([q[0] + near.f.n[0] * s * 0.3, q[1] + near.f.n[1] * s * 0.3]) === true; })) n++;
    }
    const area = n * S * S, off = (area / lv.area - 1) * 100;
    say(Math.abs(off) <= 2, `${lv.name}: heated area ${area.toFixed(0)} sq ft, plan says ${lv.area} (${off >= 0 ? '+' : ''}${off.toFixed(1)}%, limit 2%)`);
  }

  // Printed dimensions.
  const inches = (s: string) => { const m = s.match(/(\d+)'-(\d+)"/)!; return +m[1] * 12 + +m[2]; };
  let worst = 0; const bad: string[] = [];
  for (const [id, text, axis, from, to] of h.dims) {
    const lv = h.levels.find((l) => l.id === id)!, k = axis === 'x' ? 0 : 1;
    const at = (ref: string) => {
      if (ref.includes(':')) return +ref.split(':')[1];
      const w = lv.walls.find((q) => q.id === ref.slice(0, -1));
      if (!w) throw new Error(`dims: no wall "${ref}"`);
      if (Math.abs(w.a[k] - w.b[k]) > 0.01) throw new Error(`dims: ${ref} doesn't run across ${axis}`);
      return w.a[k] + (ref.endsWith('+') ? 1 : -1) * frame(w).t / 2;
    };
    const off = Math.abs(Math.abs(at(to) - at(from)) * 12 - inches(text));
    worst = Math.max(worst, off);
    if (off > 2) bad.push(`level ${id} ${text} ${from}→${to} off by ${off.toFixed(1)}"`);
  }
  say(!bad.length, `${h.dims.length} printed dimensions within 2" (worst ${worst.toFixed(1)}")${bad.map((b) => `\n         ${b}`).join('')}`);

  for (const lv of h.levels) {
    // Closed loops: each wall end lands on another wall.
    const real = lv.walls.filter((w) => !w.kind || w.kind === 'wall');
    const loose = real.flatMap((w) => [w.a, w.b].filter((_, i) => w.freeEnd !== (i ? 'b' : 'a')).filter((p) => !real.some((o) => o !== w && distToSeg(p, o.a, o.b).d < 0.26)).map((p) => `${w.id} at ${p}`));
    say(!loose.length, `${lv.name}: ${real.length} walls, every end meets another wall ${loose.join('; ')}`);

    const wide = lv.walls.flatMap((w) => { const L = frame(w).len; const hs = holes(w); return hs.filter((o, i) => o.u0 < -0.01 || o.u1 > L + 0.01 || o.v1 <= o.v0 || (i > 0 && o.u0 < hs[i - 1].u1 - 0.01)).map((o) => `${w.id}/${o.type}`); });
    say(!wide.length, `${lv.name}: ${lv.walls.reduce((s, w) => s + (w.openings?.length ?? 0), 0)} openings fit their walls ${wide.join('; ')}`);

    // Every room edge lies along a wall, except where rooms are open to each other.
    const cw = lv.rooms.filter((r) => polyArea(r.poly) <= 0).map((r) => r.id);
    say(!cw.length, `${lv.name}: room outlines run counter-clockwise ${cw.join(', ')}`);
    const lap = lv.rooms.flatMap((r, i) => lv.rooms.slice(i + 1).filter((o) => overlap(r.poly, o.poly) > 0.6).map((o) => `${r.id}/${o.id}`));
    say(!lap.length, `${lv.name}: rooms don't overlap ${lap.join(', ')}`);
  }

  // On foot: flood out from the first floor's largest room, across stairs.
  const G = 0.25, R = 0.6;
  const key = (l: number, i: number, j: number) => `${l}|${i}|${j}`;
  const segs = h.levels.map(blockers);
  const free = (lv: Level, l: number, p: XY) => { const r = roomAt(lv, p); return !!r && !r.solid && !segs[l].some((s) => distToSeg(p, s.a, s.b).d < s.r + R); };
  const start = h.levels[0].rooms.filter((r) => r.heated !== false).sort((p, q) => polyArea(q.poly) - polyArea(p.poly))[0];
  const c = start.poly.reduce<XY>((s, p) => [s[0] + p[0] / start.poly.length, s[1] + p[1] / start.poly.length], [0, 0]);
  const queue: [number, number, number][] = [[0, Math.round(c[0] / G), Math.round(c[1] / G)]];
  const seen = new Set(queue.map((q) => key(...q))), reached = new Set<string>();
  const link = h.stairs.filter((s) => s.from !== s.to).map((s) => ({ s, f: stairFrame(h, s), l0: h.levels.findIndex((l) => l.id === s.from), l1: h.levels.findIndex((l) => l.id === s.to) }));
  while (queue.length) {
    const [l, i, j] = queue.pop()!, lv = h.levels[l], p: XY = [i * G, j * G];
    const r = roomAt(lv, p); if (r) reached.add(`${lv.id}/${r.id}`);
    const next: [number, number, number][] = [[l, i + 1, j], [l, i - 1, j], [l, i, j + 1], [l, i, j - 1]];
    for (const k of link) {
      const { u, v } = k.f.local(p);
      if (Math.abs(v) < k.s.width / 2 && u > 0 && u < k.f.len) next.push([l === k.l0 ? k.l1 : k.l0, i, j]);
    }
    for (const q of next) { const id = key(...q); if (!seen.has(id) && free(h.levels[q[0]], q[0], [q[1] * G, q[2] * G])) { seen.add(id); queue.push(q); } }
  }
  const walkable = h.levels.flatMap((lv) => lv.rooms.filter((r) => !r.solid && !r.void).map((r) => `${lv.id}/${r.id}`));
  const cut = walkable.filter((r) => !reached.has(r));
  say(!cut.length, `${walkable.length - cut.length} of ${walkable.length} rooms reachable on foot from the ${start.name.toLowerCase()} ${cut.join(', ')}`);

  // Photo spots.
  const stuck = h.spots.filter((s) => { const l = h.levels.findIndex((x) => x.id === s.level); return l < 0 || segs[l].some((w) => distToSeg(s.at, w.a, w.b).d < w.r - 0.05); });
  say(!stuck.length, `${h.spots.length} photo spots, none inside a wall ${stuck.map((s) => s.title).join(', ')}`);
  const same = h.spots.filter((s, i) => h.spots.findIndex((o) => o.photo.slice(-8) === s.photo.slice(-8)) !== i);
  say(!same.length, `photo spots each have their own photo ${same.map((s) => s.title).join(', ')}`);

  // Roof edges that should meet do.
  const z = (r: House['roofs'][number], [x, y]: XY) => r.plane.at[2] + r.plane.dx * (x - r.plane.at[0]) + r.plane.dy * (y - r.plane.at[1]);
  const gaps = h.roofs.flatMap((r) => r.poly.flatMap((p) => h.roofs.filter((o) => o !== r && o.poly.some((q) => q[0] === p[0] && q[1] === p[1]) && Math.abs(z(o, p) - z(r, p)) > 0.25).map((o) => `${r.id}/${o.id} at ${p}: ${(z(r, p) - z(o, p)).toFixed(2)} ft`)));
  say(!gaps.length, `${h.roofs.length} roof planes, shared corners meet within 3" ${gaps.join('; ')}`);
}
console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);

/** Overlap of two polygons in square feet, on a coarse grid. */
function overlap(p: XY[], q: XY[]): number {
  const b = (k: 0 | 1, f: typeof Math.min) => f(...p.map((v) => v[k]));
  let n = 0;
  for (let x = b(0, Math.min) + 0.1; x < b(0, Math.max); x += 0.2) for (let y = b(1, Math.min) + 0.1; y < b(1, Math.max); y += 0.2) if (inPoly([x, y], p) && inPoly([x, y], q)) n++;
  return n * 0.04;
}
