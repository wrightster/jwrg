import * as THREE from 'three';
import { Bag } from './bag.ts';
import { ceilingAt, frame, holes, roomAt, stairFrame, type Hole } from './geometry.ts';
import type { Mats } from './materials.ts';
import type { House, Level, Panel, Room, Wall, XY } from './types.ts';

type V = [number, number, number];

export interface Built {
  root: THREE.Group;
  /** Roofs, gables and everything above the top floor's walls. */
  roof: THREE.Group;
  site: THREE.Group;
  levels: { id: string; group: THREE.Group; ceilings: THREE.Group }[];
}

export function buildHouse(h: House, mats: Mats): Built {
  const root = new THREE.Group(), roof = new THREE.Group(), site = new THREE.Group();
  root.add(roof, site);

  const levels = h.levels.map((lv, i) => {
    const group = new THREE.Group(), ceilings = new THREE.Group(), bag = new Bag('|c'), ceil = new Bag();
    const low = i === 0 ? h.grade : -1.05;
    for (const w of lv.walls) {
      if (w.kind === 'rail') rail(bag, w, roomAt(lv, frame(w).at(frame(w).len / 2))?.z ?? 0);
      else if (w.kind === 'screen') screen(bag, w);
      else wall(bag, lv, w, low);
    }
    for (const r of lv.rooms) {
      if (r.solid) continue;
      if (r.void) { r.poly.forEach((p, k) => { const q = r.poly[(k + 1) % r.poly.length]; bag.quad('trim', [...p, -1.05], [...q, -1.05], [...q, 0], [...p, 0]); }); }
      else if (r.floor) flat(bag, r.floor, r.poly, () => r.z ?? 0);
      if (r.ceiling === null || r.open) continue;
      for (const piece of split(r.poly, lv)) {
        const c: XY = [piece.reduce((s, p) => s + p[0], 0) / piece.length, piece.reduce((s, p) => s + p[1], 0) / piece.length];
        // Sample just inside each corner so a corner on a slope's edge takes this piece's side.
        flat(ceil, r.outdoor ? 'wood-dark' : 'trim', piece, ([x, y]) => ceilingAt(lv, [x + (c[0] - x) * 1e-3, y + (c[1] - y) * 1e-3], r));
      }
    }
    cheeks(ceil, lv);
    for (const s of h.stairs) if (s.from === lv.id) stair(bag, h, s, lv);
    for (const s of h.solids) if (s.level === lv.id || (!s.level && i === 0)) (s.ceiling ? ceil : bag).box(s.mat, ...s.box);
    group.add(...bag.meshes(mats, `level ${lv.id}`));
    ceilings.add(...ceil.meshes(mats, `ceiling ${lv.id}`));
    group.position.y = ceilings.position.y = lv.z;
    root.add(group, ceilings);
    return { id: lv.id, group, ceilings };
  });

  const top = new Bag();
  for (const r of h.roofs) {
    const z = ([x, y]: XY) => r.plane.at[2] + r.plane.dx * (x - r.plane.at[0]) + r.plane.dy * (y - r.plane.at[1]);
    // UVs run along the eave and up the slope.
    const steep = Math.hypot(1, r.plane.dx, r.plane.dy), T = r.t ?? 0.55;
    flat(top, r.mat, r.poly, z, ([x, y]) => (Math.abs(r.plane.dx) > Math.abs(r.plane.dy) ? [y, x * steep] : [x, y * steep]));
    flat(top, 'fascia', r.poly, (p) => z(p) - T);
    r.poly.forEach((p, k) => { const q = r.poly[(k + 1) % r.poly.length]; top.quad('fascia', [...p, z(p) - T], [...q, z(q) - T], [...q, z(q)], [...p, z(p)]); });
  }
  for (const p of h.panels) panel(top, h, p);
  roof.add(...top.meshes(mats, 'roof'));

  const land = new Bag(), L = h.site.lawn, g = h.grade;
  const lawn = new THREE.Mesh(new THREE.CircleGeometry(L, 64), mats('grass'));
  lawn.rotation.x = -Math.PI / 2; lawn.position.set(30, g - 0.06, -10); lawn.receiveShadow = true;
  h.site.paths.forEach((p, i) => flat(land, p.mat, p.poly, () => g + 0.02 * (i + 1)));
  site.add(lawn, ...land.meshes(mats, 'site'));
  return { root, roof, site, levels };
}

function flat(bag: Bag, mat: string, poly: XY[], z: (p: XY) => number, uv: (p: XY) => XY = (p) => p) {
  const pts = poly.map(([x, y]) => new THREE.Vector2(x, y));
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(pts, [])) {
    const v = [a, b, c].map((i) => [...poly[i], z(poly[i])] as V);
    bag.tri(mat, v[0], v[1], v[2], [uv(poly[a]), uv(poly[b]), uv(poly[c])]);
  }
}

/** Cut a room outline along every ceiling break that crosses it. */
function split(poly: XY[], lv: Level): XY[][] {
  let out = [poly];
  const cut = (axis: 0 | 1, at: number) => {
    out = out.flatMap((p) => [clip(p, axis, at, 1), clip(p, axis, at, -1)]).filter((p) => p.length > 2);
  };
  for (const s of lv.slopes ?? []) {
    const [x0, y0, x1, y1] = s.region, k = s.axis === 'x' ? 0 : 1;
    if (!poly.some((p) => p[0] > x0 && p[1] > y0) || !poly.some((p) => p[0] < x1 && p[1] < y1)) continue;
    cut(k, s.at);
    if (k === 0) { cut(1, y0); cut(1, y1); } else { cut(0, x0); cut(0, x1); }
  }
  return out;
}

/** The upright triangle where a sloped ceiling stops and the full-height ceiling carries on beside it. */
function cheeks(bag: Bag, lv: Level) {
  const STEP = 0.1, IN = 0.01;
  for (const s of lv.slopes ?? []) {
    const k = s.axis === 'x' ? 0 : 1, [x0, y0, x1, y1] = s.region, far = s.dir > 0 ? [x1, y1][k] : [x0, y0][k];
    const pt = (along: number, across: number): XY => (k === 0 ? [along, across] : [across, along]);
    for (const [edge, away] of k === 0 ? [[y0, -1], [y1, 1]] : [[x0, -1], [x1, 1]]) {
      for (let a = s.at; (far - a) * s.dir > 1e-6; a += STEP * s.dir) {
        const b = s.dir > 0 ? Math.min(far, a + STEP) : Math.max(far, a - STEP), m = (a + b) / 2;
        const r = roomAt(lv, pt(m, edge - away * IN));
        if (!r || r.solid || r !== roomAt(lv, pt(m, edge + away * IN))) continue;
        const under = (v: number) => ceilingAt(lv, pt(v, edge - away * IN), r), over = (v: number) => ceilingAt(lv, pt(v, edge + away * IN), r);
        if (over(m) - under(m) > 0.03) bag.quad(r.wall ?? 'paint', [...pt(a, edge), under(a)], [...pt(b, edge), under(b)], [...pt(b, edge), over(b)], [...pt(a, edge), over(a)]);
      }
    }
  }
}

function clip(poly: XY[], axis: 0 | 1, at: number, side: 1 | -1): XY[] {
  const out: XY[] = [], d = (p: XY) => (p[axis] - at) * side;
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length], a = d(p), b = d(q);
    if (a >= 0) out.push(p);
    if (a * b < 0) { const k = a / (a - b); out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); }
  });
  return out.some((p) => d(p) > 1e-4) ? out : [];
}

function wall(bag: Bag, lv: Level, w: Wall, low: number) {
  const f = frame(w), hs = holes(w), half = f.t / 2, R = (v: number) => Math.round(v * 1e4) / 1e4;
  // Run each end to the far side of the wall it meets, a hair short of the surface.
  const REACH = 0.161, u0 = w.freeEnd === 'a' ? 0 : -REACH, u1 = w.freeEnd === 'b' ? f.len : f.len + REACH;
  const side = (u: number, s: number) => {
    const p = f.at(Math.max(0.02, Math.min(f.len - 0.02, u)), s * (half + 0.12)), r = roomAt(lv, p);
    return { id: r?.id, r: r?.solid ? undefined : r, inside: !!r };
  };
  // Break the wall wherever an opening, a room or a ceiling slope starts or stops.
  const cuts = new Set([u0, u1, ...hs.flatMap((o) => [o.u0, o.u1])]);
  for (const s of [1, -1]) {
    let last = side(u0, s).id;
    for (let u = u0; u <= u1; u += 0.05) { const { id } = side(u, s); if (id !== last) { cuts.add(u - 0.025); last = id; } }
  }
  for (const s of lv.slopes ?? []) {
    const [x0, y0, x1, y1] = s.region;
    for (const [k, at] of [[s.axis === 'x' ? 0 : 1, s.at], [0, x0], [0, x1], [1, y0], [1, y1]] as [0 | 1, number][])
      if (Math.abs(f.d[k]) > 1e-6) { const u = (at - w.a[k]) / f.d[k]; if (u > u0 && u < u1) cuts.add(u); }
  }
  const us = [...cuts].sort((a, b) => a - b).filter((u, i, a) => !i || u - a[i - 1] > 1e-3);

  for (let i = 0; i < us.length - 1; i++) {
    const [ua, ub] = [us[i], us[i + 1]], um = (ua + ub) / 2, e = (ub - ua) * 0.02;
    const gap = hs.find((o) => um > o.u0 && um < o.u1);
    const tops: number[][] = [];
    for (const s of [1, -1]) {
      const { r, inside } = side(um, s);
      const mat = r ? r.wall ?? 'paint' : inside ? 'paint' : w.out ?? 'sheath';
      const bot = r ? r.z ?? 0 : inside ? 0 : low;
      const h = (u: number) => R(Math.min(lv.height, ceilingAt(lv, f.at(Math.max(0, Math.min(f.len, u)), s * (half + 0.01)), r?.outdoor ? undefined : r)));
      const [ha, hb] = [h(ua + e), h(ub - e)];
      tops.push([ha, hb]);
      const face = (m: string, z0: number, za: number, zb: number) => {
        if (za <= z0 && zb <= z0) return;
        const [a, b] = [f.at(ua, s * half), f.at(ub, s * half)];
        bag.quad(m, [...a, z0], [...b, z0], [...b, Math.max(z0, zb)], [...a, Math.max(z0, za)], [[ua, z0], [ub, z0], [ub, zb], [ua, za]]);
      };
      const span = (z0: number, za: number, zb: number) => {
        // Outside walls stand on the foundation: painted brick up to just below the floor.
        if (!r && !inside && low < -2 && z0 < -0.3 && w.out) { face('brick', z0, Math.min(za, -0.3), Math.min(zb, -0.3)); if (za > -0.3) face(mat, -0.3, za, zb); }
        else face(mat, z0, za, zb);
      };
      if (gap) { if (gap.v0 > bot) span(bot, gap.v0, gap.v0); span(gap.v1, ha, hb); }
      else span(bot, ha, hb);
    }
    const [a, b, c, d] = [f.at(ua, half), f.at(ub, half), f.at(ub, -half), f.at(ua, -half)];
    bag.quad('cap', [...a, tops[0][0]], [...b, tops[0][1]], [...c, tops[1][1]], [...d, tops[1][0]]);
    if (gap) {
      bag.quad('trim', [...a, gap.v1], [...b, gap.v1], [...c, gap.v1], [...d, gap.v1]);
      if (gap.v0 > low) bag.quad('trim', [...a, gap.v0], [...b, gap.v0], [...c, gap.v0], [...d, gap.v0]);
    }
  }
  for (const o of hs) {
    for (const u of [o.u0, o.u1]) { const a = f.at(u, half), b = f.at(u, -half); bag.quad('trim', [...a, o.v0], [...b, o.v0], [...b, o.v1], [...a, o.v1]); }
    fill(bag, w, o);
  }
  if (w.freeEnd) { const u = w.freeEnd === 'a' ? 0 : f.len, a = f.at(u, half), b = f.at(u, -half); bag.quad(w.out ?? 'trim', [...a, w.out ? low : 0], [...b, w.out ? low : 0], [...b, lv.height], [...a, lv.height]); }
}

/** What sits in an opening: sash and glass, or a door that has to look shut. */
function fill(bag: Bag, w: { a: XY; b: XY; t?: number }, o: Hole, dark = 'black') {
  const f = frame(w);
  const slab = (mat: string, u0: number, u1: number, z0: number, z1: number, t = 0.12) =>
    bag.prism(mat, [f.at(u0, -t / 2), f.at(u1, -t / 2), f.at(u1, t / 2), f.at(u0, t / 2)], z0, z1);
  if (o.type === 'window' || o.type === 'slider' || (o.type === 'door' && o.name === 'front')) {
    const n = o.units ?? 1, W = (o.u1 - o.u0) / n, m = o.type === 'window' ? dark : 'trim', s = 0.14;
    for (let i = 0; i < n; i++) {
      if (o.type === 'slider' && (i === 1 || i === 2)) continue; // the middle pair stands open
      if (o.type === 'door') continue;
      const a = o.u0 + W * i, b = a + W;
      slab(m, a, a + s, o.v0, o.v1); slab(m, b - s, b, o.v0, o.v1); slab(m, a, b, o.v0, o.v0 + s); slab(m, a, b, o.v1 - s, o.v1);
      if (o.type === 'window' && !o.frosted && o.v1 - o.v0 > 3) slab(m, a, b, (o.v0 + o.v1) / 2 - 0.06, (o.v0 + o.v1) / 2 + 0.06, 0.1);
      bag.quad(o.frosted ? 'frosted' : 'glass', [...f.at(a), o.v0], [...f.at(b), o.v0], [...f.at(b), o.v1], [...f.at(a), o.v1]);
    }
  } else if (o.type === 'garage') slab('garage-door', o.u0, o.u1, o.v0, o.v1, 0.15);
}

function rail(bag: Bag, w: Wall, z: number) {
  const f = frame(w), H = 3, [s0, s1] = w.slope ?? [0, 0], lift = (u: number) => z + s0 + ((s1 - s0) * u) / f.len;
  const bar = (u0: number, u1: number, h0: number, h1: number, t: number, m: string) => {
    const A = (u: number, o: number, h: number): V => [...f.at(u, o), lift(u) + h];
    bag.quad(m, A(u0, t, h0), A(u1, t, h0), A(u1, t, h1), A(u0, t, h1));
    bag.quad(m, A(u0, -t, h0), A(u1, -t, h0), A(u1, -t, h1), A(u0, -t, h1));
    bag.quad(m, A(u0, -t, h1), A(u1, -t, h1), A(u1, t, h1), A(u0, t, h1));
    bag.quad(m, A(u0, -t, h0), A(u0, t, h0), A(u0, t, h1), A(u0, -t, h1));
    bag.quad(m, A(u1, -t, h0), A(u1, t, h0), A(u1, t, h1), A(u1, -t, h1));
  };
  bar(0, f.len, H - 0.12, H, 0.1, 'black'); bar(0, f.len, 0.25, 0.35, 0.06, 'black');
  const n = Math.max(1, Math.round(f.len / 5));
  for (let i = 0; i <= n; i++) { const u = (f.len * i) / n; bar(Math.max(0, u - 0.1), Math.min(f.len, u + 0.1), 0, H + 0.1, 0.1, 'black'); }
  for (let u = 0.35; u < f.len; u += 0.38) bar(u, u + 0.05, 0.3, H - 0.1, 0.025, 'black');
}

function screen(bag: Bag, w: Wall) {
  const f = frame(w), H = w.height ?? 9.5, z = -0.15;
  const slab = (u0: number, u1: number, z0: number, z1: number, t = 0.3) => bag.prism('siding', [f.at(u0, -t / 2), f.at(u1, -t / 2), f.at(u1, t / 2), f.at(u0, t / 2)], z0, z1);
  const axis = Math.abs(f.d[0]) > 0.5 ? 0 : 1, at = (p: number) => (p - w.a[axis]) * f.d[axis];
  slab(0, f.len, H - 0.6, H); slab(0, f.len, z, z + 0.3);
  for (const u of [0.2, f.len - 0.2, ...(w.posts ?? []).map(at)]) slab(u - 0.25, u + 0.25, z, H, 0.5);
  let u = 0;
  const run = (a: number, b: number) => { if (b - a > 0.1) { slab(a, b, 2.85, 3.1, 0.2); } };
  for (const o of holes(w)) { run(u, o.u0); slab(o.u0 - 0.15, o.u0, z, o.v1); slab(o.u1, o.u1 + 0.15, z, o.v1); slab(o.u0, o.u1, o.v1, o.v1 + 0.2); u = o.u1; }
  run(u, f.len);
  bag.quad('screen', [...f.at(0), z], [...f.at(f.len), z], [...f.at(f.len), H], [...f.at(0), H]);
}

function stair(bag: Bag, h: House, s: House['stairs'][number], lv: Level) {
  const f = frame(s), g = stairFrame(h, s), W = s.width / 2;
  const block = (m: string, u0: number, u1: number, z0: number, z1: number, w = W) =>
    bag.prism(m, [f.at(u0, -w), f.at(u1, -w), f.at(u1, w), f.at(u0, w)], z0 - lv.z, z1 - lv.z);
  for (let i = 0; i < s.risers - 1; i++) {
    const top = g.z0 + g.riser * (i + 1), under = Math.max(g.z0, top - g.riser * 2.2);
    block('trim', i * g.tread, (i + 1) * g.tread, under, top - 0.1);
    block(s.from === s.to ? 'subfloor' : 'oak', i * g.tread - 0.09, (i + 1) * g.tread, top - 0.1, top);
  }
  if (s.landing) bag.box('subfloor', s.landing[0], s.landing[1], g.z0 - lv.z, s.landing[2], s.landing[3], g.z1 - lv.z - 0.02);
}

/** Outside wall above the first floor. Windows in the walls behind it show through. */
function panel(bag: Bag, h: House, p: Panel) {
  const f = frame(p), own = holes(p), cut: Hole[] = [...own];
  for (const lv of h.levels) for (const w of lv.walls) {
    const g = frame(w);
    if (w.kind && w.kind !== 'wall') continue;
    if (Math.abs(g.d[0] * f.n[0] + g.d[1] * f.n[1]) > 0.01) continue;
    if (Math.abs((w.a[0] - p.a[0]) * f.n[0] + (w.a[1] - p.a[1]) * f.n[1]) > 0.45) continue;
    for (const o of holes(w)) {
      if (o.type !== 'window') continue;
      const us = [o.u0, o.u1].map((u) => { const q = g.at(u); return (q[0] - p.a[0]) * f.d[0] + (q[1] - p.a[1]) * f.d[1]; });
      cut.push({ ...o, u0: Math.min(...us), u1: Math.max(...us), v0: o.v0 + lv.z, v1: o.v1 + lv.z });
    }
  }
  const line = (pts: XY[], u: number) => {
    for (let i = 0; i < pts.length - 1; i++) if (u <= pts[i + 1][0] + 1e-6) { const [a, b] = [pts[i], pts[i + 1]]; return a[1] + ((b[1] - a[1]) * (u - a[0])) / (b[0] - a[0] || 1); }
    return pts[pts.length - 1][1];
  };
  const base: XY[] = p.bottomProfile ?? [[0, p.bottom], [f.len, p.bottom]];
  const us = [...new Set([0, f.len, ...p.top.map((q) => q[0]), ...base.map((q) => q[0]), ...cut.flatMap((o) => [o.u0, o.u1])])].filter((u) => u >= 0 && u <= f.len + 1e-6).sort((a, b) => a - b);
  for (let i = 0; i < us.length - 1; i++) {
    const [ua, ub] = [us[i], us[i + 1]], um = (ua + ub) / 2, e = (ub - ua) * 1e-3;
    if (ub - ua < 1e-3) continue;
    let bands: { a0: number; b0: number; a1: number; b1: number }[] = [{ a0: line(base, ua + e), b0: line(base, ub - e), a1: line(p.top, ua + e), b1: line(p.top, ub - e) }];
    for (const o of cut) if (um > o.u0 && um < o.u1)
      bands = bands.flatMap((b) => [{ ...b, a1: Math.min(b.a1, o.v0), b1: Math.min(b.b1, o.v0) }, { ...b, a0: Math.max(b.a0, o.v1), b0: Math.max(b.b0, o.v1) }]);
    for (const b of bands) if (b.a1 > b.a0 || b.b1 > b.b0)
      bag.quad(p.mat, [...f.at(ua), b.a0], [...f.at(ub), b.b0], [...f.at(ub), Math.max(b.b0, b.b1)], [...f.at(ua), Math.max(b.a0, b.a1)], [[ua, b.a0], [ub, b.b0], [ub, b.b1], [ua, b.a1]]);
  }
  for (const o of own) fill(bag, p, o);
}

export type { Room };
