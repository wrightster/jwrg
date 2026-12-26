import * as THREE from 'three';
import { Bag } from './bag.ts';
import { ceilingAt, clip, frame, holes, roomAt, stairFrame, type Hole } from './geometry.ts';
import { Kit } from './kit.ts';
import { buildLand } from './land.ts';
import type { Mats } from './materials.ts';
import { leaf, place } from './props.ts';
import type { House, Level, Panel, Room, Wall, XY } from './types.ts';

type V = [number, number, number];

export interface Built {
  root: THREE.Group;
  /** Roofs, gables and everything above the top floor's walls. */
  roof: THREE.Group;
  site: THREE.Group;
  trees: THREE.Group;
  clearing: (from?: XY, to?: XY) => void;
  levels: { id: string; group: THREE.Group; ceilings: THREE.Group; virtual: THREE.Group[] }[];
  doors: Door[];
}
/** A door that opens when someone comes near: turn `pivot` by `turn` radians times how far open it is. */
export interface Door { pivot: THREE.Group; level: number; at: XY; turn: number; open: number; /** Stands open and stays so. */ fixed: boolean; /** The wall it hangs in, and the way that wall faces. */ wall: string; n: XY; /** The leaf seen from above when fully open: hinge and tip. */ leaf: [XY, XY] }

export function buildHouse(h: House, mats: Mats): Built {
  const root = new THREE.Group(), roof = new THREE.Group(), doors: Door[] = [];
  root.add(roof);

  const levels = h.levels.map((lv, i) => {
    const group = new THREE.Group(), ceilings = new THREE.Group(), bag = new Bag('|c'), ceil = new Bag();
    const low = i === 0 ? h.grade - 2.2 : -1.05;
    for (const w of lv.walls) {
      if (w.kind === 'rail') rail(bag, w, roomAt(lv, frame(w).at(frame(w).len / 2))?.z ?? 0);
      else if (w.kind === 'screen') screen(bag, w);
      else { wall(bag, ceil, lv, w, low); doorways(mats, group, doors, lv, i, w); }
    }
    for (const r of lv.rooms) {
      if (r.solid) continue;
      if (r.void) { r.poly.forEach((p, k) => { const q = r.poly[(k + 1) % r.poly.length]; bag.quad('trim', [...p, -1.05], [...q, -1.05], [...q, 0], [...p, 0]); }); }
      else if (r.floor) flat(bag, r.floor, r.poly, () => r.z ?? 0);
      if (r.ceiling === null || r.open) continue;
      for (const piece of split(r.poly, lv)) {
        const c: XY = [piece.reduce((s, p) => s + p[0], 0) / piece.length, piece.reduce((s, p) => s + p[1], 0) / piece.length];
        // Sample just inside each corner so a corner on a slope's edge takes this piece's side.
        flat(ceil, r.ceilingMat ?? (r.outdoor ? 'wood-ceiling' : 'ceiling'), piece, ([x, y]) => ceilingAt(lv, [x + (c[0] - x) * 1e-3, y + (c[1] - y) * 1e-3], r));
      }
    }
    cheeks(ceil, lv);
    for (const s of h.stairs) if (s.from === lv.id) stair(bag, h, s, lv);
    for (const s of h.solids) if (s.level === lv.id || (!s.level && i === 0)) (s.ceiling ? ceil : bag).box(s.mat, ...s.box);
    group.position.y = ceilings.position.y = lv.z;
    // Fixtures join the house; furniture stays apart so it can be switched off.
    const soft = new Bag('|c'), hung = new Bag(), virtual = [new THREE.Group(), new THREE.Group()];
    for (const it of h.items) if ((it.level ?? h.levels[0].id) === lv.id) place(it.virtual ? (it.ceiling ? hung : soft) : it.ceiling ? ceil : bag, it);
    for (const [g, b] of [[virtual[0], soft], [virtual[1], hung]] as const) for (const m of b.meshes(mats, `furniture ${lv.id}`)) g.add(m);
    group.add(...bag.meshes(mats, `level ${lv.id}`), virtual[0]);
    ceilings.add(...ceil.meshes(mats, `ceiling ${lv.id}`), virtual[1]);
    root.add(group, ceilings);
    return { id: lv.id, group, ceilings, virtual };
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
  for (const c of h.cutouts ?? []) {
    const [y0, y1] = c.y;
    for (const t of THREE.ShapeUtils.triangulateShape(c.profile.map(([x, z]) => new THREE.Vector2(x, z)), [])) for (const y of c.y) { const v = t.map((k) => c.profile[k]); top.tri(c.mat, [v[0][0], y, v[0][1]], [v[1][0], y, v[1][1]], [v[2][0], y, v[2][1]], [v[0], v[1], v[2]]); }
    c.profile.forEach(([x, z], k) => { const [q, r] = c.profile[(k + 1) % c.profile.length]; top.quad(c.mat, [x, y0, z], [x, y1, z], [q, y1, r], [q, y0, r]); });
  }
  const fixed = new THREE.Group(); fixed.add(...top.meshes(mats, 'roof')); roof.add(fixed);

  const { group: site, trees, clearing } = buildLand(h, mats);
  root.add(site);
  return { root, roof, site, trees, clearing, levels, doors };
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


function wall(bag: Bag, ceil: Bag, lv: Level, w: Wall, low: number) {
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
      if (r && !r.outdoor) finish(bag, ceil, lv, f, s, r, ua, ub, ha, hb, bot, gap, (u) => roomAt(lv, f.at(u, s * (half + 0.12)))?.id);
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
    const mid = (o.u0 + o.u1) / 2, [p, q] = [side(mid, 1), side(mid, -1)];
    fill(bag, w, o, !p.inside || p.r?.outdoor ? 1 : !q.inside || q.r?.outdoor ? -1 : 0);
    for (const [s, e] of [[1, p], [-1, q]] as const) casing(bag, f, s, o, e.r, !e.inside || !!e.r?.outdoor, !!w.out);
  }
  if (w.freeEnd) { const u = w.freeEnd === 'a' ? 0 : f.len, a = f.at(u, half), b = f.at(u, -half); bag.quad(w.out ?? 'trim', [...a, w.out ? low : 0], [...b, w.out ? low : 0], [...b, lv.height], [...a, lv.height]); }
}

/** Baseboard, panelling, crown and the soft darkness where surfaces meet, on one face of a wall piece. */
function finish(bag: Bag, ceil: Bag, lv: Level, f: ReturnType<typeof frame>, s: number, r: Room, ua: number, ub: number, ha: number, hb: number, bot: number, gap: Hole | undefined, idAt: (u: number) => string | undefined) {
  const h2 = f.t / 2, P = (u: number, o: number, z: number): V => [...f.at(u, s * (h2 + o)), z], trim = r.trimMat ?? 'trim', plain = r.trim === false || r.void;
  const strip = (m: string, o: number, z0: number, z1: number) => { bag.quad(m, P(ua, o, z0), P(ub, o, z0), P(ub, o, z1), P(ua, o, z1)); bag.quad(m, P(ua, 0, z1), P(ub, 0, z1), P(ub, o, z1), P(ua, o, z1)); };
  const open = gap && gap.v0 <= bot + 0.05, flatTop = Math.abs(ha - hb) < 0.02 && Math.abs(ha - (r.ceiling ?? lv.height)) < 0.02;
  if (!plain && !open) {
    const cap = Math.min(r.wainscot ?? 0, gap ? gap.v0 : 99);
    if (cap > 1) {
      strip(trim + '~', 0.03, bot, cap);
      strip(trim, 0.08, bot, bot + 0.55);
      const rail = (z0: number, z1: number) => { bag.quad(trim, P(ua, 0.08, z0), P(ub, 0.08, z0), P(ub, 0.08, z1), P(ua, 0.08, z1)); for (const z of [z0, z1]) bag.quad(trim, P(ua, 0.03, z), P(ub, 0.03, z), P(ub, 0.08, z), P(ua, 0.08, z)); };
      if (cap === r.wainscot) { rail(cap - 0.4, cap); strip(trim, 0.16, cap, cap + 0.09); bag.quad(trim, P(ua, 0, cap), P(ub, 0, cap), P(ub, 0.16, cap), P(ua, 0.16, cap)); }
      for (let u = Math.ceil(ua / 1.9) * 1.9; u < ub - 0.3; u += 1.9) if (u > ua + 0.05) { for (const [p, q, o0, o1] of [[u, u + 0.32, 0.08, 0.08], [u, u, 0.03, 0.08], [u + 0.32, u + 0.32, 0.03, 0.08]]) bag.quad(trim, P(p, o0, bot + 0.55), P(q, o1, bot + 0.55), P(q, o1, cap - 0.4), P(p, o0, cap - 0.4)); }
    } else strip(trim, 0.06, bot, bot + 0.5);
  }
  if (r.crown && flatTop) ceil.quad(trim, P(ua, 0.02, ha - 0.42), P(ub, 0.02, hb - 0.42), P(ub, 0.36, hb - 0.01), P(ua, 0.36, ha - 0.01));
  if (r.void) return;
  // Contact shading. v runs away from the corner.
  const uv: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]], off = plain ? 0.012 : 0.07;
  // Two walls in one line overlap a little; the shading must not, or it doubles up into a stripe.
  ua = Math.max(0, ua); ub = Math.min(f.len, ub);
  if (!open) {
    bag.quad('edge', P(ua, off, bot + 0.025), P(ub, off, bot + 0.025), P(ub, 1.1, bot + 0.025), P(ua, 1.1, bot + 0.025), uv);
    if (!gap || gap.v0 > bot + 1) bag.quad('edge', P(ua, off + 0.01, bot), P(ub, off + 0.01, bot), P(ub, off + 0.01, bot + 0.9), P(ua, off + 0.01, bot + 0.9), uv);
  }
  if (ha - bot > 3) ceil.quad('edge', P(ua, 0.012, ha), P(ub, 0.012, hb), P(ub, 0.012, hb - 1.3), P(ua, 0.012, ha - 1.3), uv);
  if (flatTop && !r.open) ceil.quad('edge', P(ua, 0, ha - 0.015), P(ub, 0, hb - 0.015), P(ub, 1.5, hb - 0.015), P(ua, 1.5, ha - 0.015), uv);
  for (const [u, dir] of [[ua, 1], [ub, -1]]) {
    if (u > 0.3 && u < f.len - 0.3) continue;
    // Only an inside corner gathers shade: on an outside one the room carries on past the end of the wall.
    if (gap || idAt(u - dir * 0.3) === r.id) continue;
    const near = Math.max(0, Math.min(f.len, u)) + dir * 0.17, far = near + dir * Math.min(1.1, ub - ua);
    const top = Math.min(ha, hb);
    bag.quad('edge', P(near, 0.014, bot), P(near, 0.014, top), P(far, 0.014, top), P(far, 0.014, bot), uv);
  }
}

/** Boards round an opening on one face of the wall. */
function casing(bag: Bag, f: ReturnType<typeof frame>, s: number, o: Hole, r: Room | undefined, outside: boolean, out: boolean) {
  if (o.type === 'garage' || o.type === 'niche' || (outside && !out) || (!outside && (!r || r.trim === false || r.void))) return;
  const h2 = f.t / 2, W = 0.34, m = outside ? 'siding-trim' : r!.trimMat ?? 'trim', t = outside ? 0.1 : 0.075, lo = Math.max(0, o.u0 - W), hi = Math.min(f.len, o.u1 + W);
  const board = (u0: number, u1: number, z0: number, z1: number, th = t) => bag.prism(m, s > 0 ? [f.at(u0, h2), f.at(u1, h2), f.at(u1, h2 + th), f.at(u0, h2 + th)] : [f.at(u0, -h2 - th), f.at(u1, -h2 - th), f.at(u1, -h2), f.at(u0, -h2)], z0, z1);
  const win = o.v0 > 0.4 && o.type === 'window', z0 = win ? o.v0 : outside ? o.v0 : Math.max(0, o.v0);
  board(lo, o.u0, z0, o.v1); board(o.u1, hi, z0, o.v1);
  board(lo, hi, o.v1, o.v1 + (outside ? 0.34 : 0.46)); if (!outside) board(Math.max(0, lo - 0.08), Math.min(f.len, hi + 0.08), o.v1 + 0.46, o.v1 + 0.56, 0.15);
  if (win) { board(Math.max(0, lo - (outside ? 0 : 0.08)), Math.min(f.len, hi + (outside ? 0 : 0.08)), o.v0 - (outside ? 0.3 : 0.1), o.v0, outside ? t : 0.2); if (!outside) board(lo, hi, o.v0 - 0.42, o.v0 - 0.1); }
}

/** What fills an opening. `street` says which face looks outdoors: 1, -1 or neither. */
function fill(bag: Bag, w: { a: XY; b: XY; t?: number }, o: Hole, street = 0) {
  const f = frame(w);
  const slab = (mat: string, u0: number, u1: number, z0: number, z1: number, t = 0.12, off = 0) =>
    bag.prism(mat, [f.at(u0, off - t / 2), f.at(u1, off - t / 2), f.at(u1, off + t / 2), f.at(u0, off + t / 2)], z0, z1);
  if (o.type === 'window' || o.type === 'slider') {
    const n = o.units ?? 1, W = (o.u1 - o.u0) / n, s = 0.13, skins: [string, number][] = o.type === 'slider' || !street ? [['trim', 0]] : [[o.frame ?? 'trim', street * 0.045], ['trim', -street * 0.045]];
    for (let i = 0; i < n; i++) {
      // On a four-panel slider the middle pair stands open, slid behind its neighbours.
      const slid = o.type === 'slider' && n === 4 && (i === 1 || i === 2), a = o.u0 + W * (slid ? (i === 1 ? 0.12 : 2.88) : i), b = a + W, off = slid ? 0.13 : 0;
      for (const [m, y] of skins) {
        const T = skins.length > 1 ? 0.09 : 0.12, bar = (u0: number, u1: number, z0: number, z1: number) => slab(m, u0, u1, z0, z1, T, y + off);
        bar(a, a + s, o.v0, o.v1); bar(b - s, b, o.v0, o.v1); bar(a + s, b - s, o.v0, o.v0 + s); bar(a + s, b - s, o.v1 - s, o.v1);
        if (o.type === 'slider' || o.frosted || o.v1 - o.v0 < 3) continue;
        const mid = o.grid ? o.v0 + (o.v1 - o.v0) * 0.68 : (o.v0 + o.v1) / 2, th = o.grid ? 0.03 : 0.06;
        bar(a + s, b - s, mid - th, mid + th); if (o.grid) bar((a + b) / 2 - 0.03, (a + b) / 2 + 0.03, mid, o.v1 - s);
      }
      bag.quad(o.frosted ? 'frosted' : 'glass', [...f.at(a, off), o.v0], [...f.at(b, off), o.v0], [...f.at(b, off), o.v1], [...f.at(a, off), o.v1]);
    }
  } else if (o.type === 'garage') {
    slab('garage-door', o.u0, o.u1, o.v0, o.v1, 0.12, street * 0.06); slab('trim', o.u0, o.u1, o.v0, o.v1, 0.05, -street * 0.05);
    for (let k = 1; k < 4; k++) { const z = o.v0 + ((o.v1 - o.v0) * k) / 4; slab('black', o.u0, o.u1, z - 0.02, z + 0.02, 0.02, street * 0.125); slab('flat:#b9b7b2', o.u0, o.u1, z - 0.03, z + 0.03, 0.02, -street * 0.08); }
    for (let u = o.u0 + 1.9; u < o.u1 - 1; u += 2.2) slab('flat:#b9b7b2', u, u + 0.12, o.v0, o.v1, 0.04, -street * 0.08);
  }
}

/** Door leaves, each on its own pivot: most stand open the way the plan draws them, a `shut` one opens for visitors. */
function doorways(mats: Mats, group: THREE.Group, doors: Door[], lv: Level, level: number, w: Wall) {
  const f = frame(w), axis = Math.abs(f.d[0]) > Math.abs(f.d[1]) ? 0 : 1, straight = Math.abs(f.d[0]) < 1e-6 || Math.abs(f.d[1]) < 1e-6;
  for (const o of holes(w)) {
    if (o.type !== 'door' || !o.swing) continue;
    const leaves = o.leaves ?? 1, wide = (o.u1 - o.u0) / leaves - 0.05, z = Math.max(o.v0, -9) + 0.04, tall = o.v1 - o.v0 - 0.08;
    const lowFirst = straight ? f.d[axis] > 0 : true, nPlus = straight ? f.n[1 - axis] > 0 : true, into = (o.swing[1] === '+') === nPlus ? 1 : -1;
    for (let k = 0; k < leaves; k++) {
      const atLow = leaves === 2 ? k === 0 : o.swing[0] === 'lo', first = atLow === lowFirst, hinge = f.at(first ? o.u0 + 0.03 : o.u1 - 0.03, into * (f.t / 2 - 0.02));
      // Shut, the leaf runs from the hinge towards the other jamb; opening turns it into the room.
      const dir: XY = first ? f.d : [-f.d[0], -f.d[1]], shut = Math.atan2(dir[1], dir[0]), way = Math.sign(dir[0] * f.n[1] * into - dir[1] * f.n[0] * into), turn = way * 1.5;
      const draw = (b: Bag, at: V, ang: number) => {
        const kit = new Kit(b, at, (ang * 180) / Math.PI), y = way > 0 ? -0.13 : 0, m = o.mat ?? 'door-white';
        leaf(kit, m, wide / 2, y, z, wide, tall, !!o.glass, o.glass && !!o.mat);
        for (const side of [-0.06, 0.19]) { kit.bar('black', 0.03, [wide - 0.25, y + side + (side > 0 ? 0 : 0), z + 3], [wide - 0.6, y + side, z + 3]); kit.bar('black', 0.03, [wide - 0.25, y + 0.065, z + 3], [wide - 0.25, y + side, z + 3]); }
      };
      const b = new Bag('|c'), pivot = new THREE.Group(); draw(b, [0, 0, 0], 0);
      pivot.add(...b.meshes(mats, `level ${lv.id} door`)); pivot.position.set(hinge[0], 0, -hinge[1]); pivot.rotation.y = shut + (o.shut ? 0 : turn); pivot.userData.shut = shut;
      group.add(pivot); doors.push({ pivot, level, at: f.at((o.u0 + o.u1) / 2), turn, open: o.shut ? 0 : 1, fixed: !o.shut, wall: w.id, n: f.n, leaf: [hinge, [hinge[0] + Math.cos(shut + turn) * wide, hinge[1] + Math.sin(shut + turn) * wide]] });
    }
  }
}

function rail(bag: Bag, w: Wall, z: number) {
  const f = frame(w), H = 3, style = w.style ?? 'bars', [s0, s1] = w.slope ?? [0, 0], lift = (u: number) => z + s0 + ((s1 - s0) * u) / f.len;
  const bar = (m: string, u0: number, u1: number, h0: number, h1: number, t: number) => {
    const A = (u: number, o: number, h: number): V => [...f.at(u, o), lift(u) + h];
    for (const [p, q, r, s] of [[A(u0, t, h0), A(u1, t, h0), A(u1, t, h1), A(u0, t, h1)], [A(u0, -t, h0), A(u1, -t, h0), A(u1, -t, h1), A(u0, -t, h1)], [A(u0, -t, h1), A(u1, -t, h1), A(u1, t, h1), A(u0, t, h1)], [A(u0, -t, h0), A(u0, t, h0), A(u0, t, h1), A(u0, -t, h1)], [A(u1, -t, h0), A(u1, t, h0), A(u1, t, h1), A(u1, -t, h1)]]) bag.quad(m, p, q, r, s);
  };
  const post = (m: string, u: number, half: number, h: number, cap = 0) => { const p = f.at(u), q = lift(u); bag.box(m, p[0] - half, p[1] - half, q - (w.slope ? 0.9 : 0), p[0] + half, p[1] + half, q + h); if (cap) bag.box(m, p[0] - half - cap, p[1] - half - cap, q + h, p[0] + half + cap, p[1] + half + cap, q + h + 0.12); };
  if (style === 'bars') {
    bar('black', 0, f.len, H - 0.1, H, 0.09); for (let k = 1; k <= 7; k++) bar('black', 0, f.len, k * 0.36, k * 0.36 + 0.05, 0.03);
    const n = Math.max(1, Math.round(f.len / 5)); for (let i = 0; i <= n; i++) post('black', (f.len * i) / n, 0.07, H);
    return;
  }
  const wood = style === 'stair', m = wood ? 'oak-solid' : 'siding-trim';
  bar(m, 0, f.len, H - 0.18, H, wood ? 0.1 : 0.2); bar(m, 0, f.len, wood ? 0 : 0.25, wood ? 0.1 : 0.45, wood ? 0.12 : 0.08);
  for (let u = 0.3; u < f.len - 0.1; u += 0.38) bar('black', u, u + 0.06, 0.1, H - 0.15, 0.03);
  if (wood) post(m, f.len, 0.24, H + 0.35, 0.07); if (wood && !w.slope) post(m, 0, 0.24, H + 0.35, 0.07);
  if (!wood) { const n = Math.max(1, Math.round(f.len / 5)); for (let i = 0; i <= n; i++) post(m, (f.len * i) / n, 0.15, H + 0.06); }
}

function screen(bag: Bag, w: Wall) {
  const f = frame(w), H = w.height ?? 9.5, z = -0.15;
  const slab = (u0: number, u1: number, z0: number, z1: number, t = 0.3) => bag.prism('siding-trim', [f.at(u0, -t / 2), f.at(u1, -t / 2), f.at(u1, t / 2), f.at(u0, t / 2)], z0, z1);
  const axis = Math.abs(f.d[0]) > 0.5 ? 0 : 1, at = (p: number) => (p - w.a[axis]) * f.d[axis];
  slab(0, f.len, H - 0.6, H); slab(0, f.len, z, z + 0.3);
  for (const u of [0.2, f.len - 0.2, ...(w.posts ?? []).map(at)]) slab(u - 0.25, u + 0.25, z, H, 0.5);
  let u = 0;
  const run = (a: number, b: number) => { if (b - a < 0.1) return; slab(a, b, 2.85, 3.1, 0.2); for (let p = a + 0.35; p < b - 0.1; p += 0.38) { const [x, y] = f.at(p); bag.box('black', x - 0.03, y - 0.03, z + 0.3, x + 0.03, y + 0.03, 2.86); } };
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
    block(s.mat ?? 'trim', i * g.tread, (i + 1) * g.tread, s.from === s.to ? g.z0 : under, top - 0.1);
    block(s.mat ?? 'oak-solid', i * g.tread - 0.09, (i + 1) * g.tread, top - 0.1, top);
  }
  if (s.landing) bag.box(s.mat ?? 'oak', s.landing[0], s.landing[1], g.z0 - lv.z, s.landing[2], s.landing[3], g.z1 - lv.z - 0.02);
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
  for (const o of own) fill(bag, p, o, -1);
}

export type { Room };
