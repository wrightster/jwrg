import type { Walker } from './walk.ts';
import type { XY } from './types.ts';

const CELL = 0.35, LIMIT = 25000, STEP = 1.1;

/**
 * A way on foot from where the walker stands to `to`, round walls and through doorways, as corner points.
 * When `to` can't be reached, the way to the nearest place that can. Empty if that's no better than staying.
 */
export function route(w: Walker, to: XY): XY[] {
  // From room to room, stay indoors if that works: the yard is wide and slow to search.
  if (w.roomAt([w.x, w.y]) && w.roomAt(to)) { const r = search(w, to, true), end = r[r.length - 1]; if (end && Math.hypot(end[0] - to[0], end[1] - to[1]) < 1) return r; }
  return search(w, to, false);
}

function search(w: Walker, to: XY, indoors: boolean): XY[] {
  const x0 = w.x, y0 = w.y, at = (i: number, j: number): XY => [x0 + i * CELL, y0 + j * CELL], key = (i: number, j: number) => (i + 2048) * 4096 + j + 2048;
  type Node = { i: number; j: number; z: number; g: number; f: number; up?: Node; done?: boolean };
  const far = (p: XY) => Math.hypot(p[0] - to[0], p[1] - to[1]), seen = new Map<number, Node>(), heap: Node[] = [];
  const shut = new Set<number>();
  const push = (n: Node) => { let k = heap.push(n) - 1; while (k) { const u = (k - 1) >> 1; if (heap[u].f <= n.f) break; heap[k] = heap[u]; k = u; } heap[k] = n; };
  const pop = () => {
    const top = heap[0], n = heap.pop()!;
    if (heap.length) { let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (heap[c + 1]?.f < heap[c].f) c++; if (heap[c].f >= n.f) break; heap[k] = heap[c]; k = c; } heap[k] = n; }
    return top;
  };
  const start: Node = { i: 0, j: 0, z: w.z, g: 0, f: far([x0, y0]) };
  seen.set(key(0, 0), start); push(start);
  let best = start, near = far([x0, y0]);
  for (let count = 0; heap.length && count < LIMIT; count++) {
    const n = pop();
    if (n.done) continue;
    n.done = true;
    const d = far(at(n.i, n.j));
    if (d < near) { near = d; best = n; }
    if (d < CELL * 0.75) break;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if (!di && !dj) continue;
      const i = n.i + di, j = n.j + dj, k = key(i, j), p = at(i, j), old = seen.get(k), g = n.g + Math.hypot(di, dj) * CELL;
      if (Math.abs(i) > 2000 || Math.abs(j) > 2000 || old?.done || (old && old.g <= g) || shut.has(k)) continue;
      const z = w.stands(p, n.z, indoors);
      if (z === null) { shut.add(k); continue; }
      if (Math.abs(z - n.z) > STEP) continue;
      const m: Node = { i, j, z, g, f: g + far(p), up: n };
      seen.set(k, m); push(m);
    }
  }
  if (best === start) return [];
  const pts: XY[] = []; for (let n: Node | undefined = best; n; n = n.up) pts.unshift(at(n.i, n.j));
  // Pull the string tight: skip every corner that can be walked past in a straight line.
  const straight = (a: XY, b: XY, z: number): number | null => {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.25);
    for (let k = 1; k <= n; k++) { const q = w.stands([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], z, indoors); if (q === null || Math.abs(q - z) > STEP) return null; z = q; }
    return z;
  };
  if (near < CELL && straight(pts[pts.length - 1], to, best.z) !== null) pts.push(to);
  const out: XY[] = []; let a = 0, z = w.z;
  while (a < pts.length - 1) {
    let b = a + 1, zb = straight(pts[a], pts[b], z) ?? z;
    for (let k = Math.min(pts.length - 1, a + 160); k > a + 1; k = k - a > 24 ? k - 8 : k - 1) { const q = straight(pts[a], pts[k], z); if (q !== null) { b = k; zb = q; break; } }
    out.push(pts[b]); a = b; z = zb;
  }
  return out;
}
