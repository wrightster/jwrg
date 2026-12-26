/** Fixtures and furniture by kind. Every piece is sized by its footprint, so none of it belongs to one house. */
import type { Bag } from './bag.ts';
import { JOINT } from './materials.ts';
import { Kit } from './kit.ts';
import type { Item, XYZ } from './types.ts';

const FACE: Record<string, number> = { N: 0, W: 90, S: 180, E: -90 };

export interface Placed { w: number; d: number; at: XYZ; deg: number }

/** Where a piece stands: the middle of its back edge, turned to face `face`. */
export function placed(i: Item): Placed {
  const deg = typeof i.face === 'number' ? i.face : FACE[i.face ?? 'S'], z = i.z ?? 0;
  if (i.box) {
    const [x0, y0, x1, y1] = i.box, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, side = deg === 90 || deg === -90;
    const [w, d] = side ? [y1 - y0, x1 - x0] : [x1 - x0, y1 - y0], a = (deg * Math.PI) / 180;
    return { w, d, deg, at: [cx + (Math.sin(a) * d) / 2, cy - (Math.cos(a) * d) / 2, z] };
  }
  const [w, d] = i.size ?? [1, 1], a = (deg * Math.PI) / 180, [x, y] = i.at!;
  return { w, d, deg, at: [x + (Math.sin(a) * d) / 2, y - (Math.cos(a) * d) / 2, z] };
}

type Make = (k: Kit, w: number, d: number, i: Item) => void;

/** A shaker door or drawer front whose lower left corner is x, z, on the plane y. */
function front(k: Kit, mat: string, x: number, y: number, z: number, w: number, h: number, pull?: { mat: string; side: -1 | 0 | 1 }, glass = false) {
  const s = Math.min(0.2, h * 0.28, w * 0.25), g = 0.015, X = x + w / 2;
  if (glass) { k.box('dark', X, y - 0.03, z + s, w - 2 * s, 0.02, h - 2 * s); k.box('glow:#cfc6b6', X, y - 0.02, z + s, w - 2 * s, 0.01, 0.05); }
  else k.box(h > 0.62 ? mat + '~' : mat, X, y + 0.015, z + g, w - 2 * g, h > 0.62 ? 0.03 : 0.05, h - 2 * g);
  k.box(JOINT, X, y + 0.003, z, w, 0.006, h);
  if (h > 0.62) for (const [bx, bz, bw, bh] of [[X, z + g, w - 2 * g, s], [X, z + h - s - g, w - 2 * g, s], [x + s / 2 + g, z + g, s, h - 2 * g], [x + w - s / 2 - g, z + g, s, h - 2 * g]]) k.box(mat, bx, y + 0.035, bz, bw, 0.05, bh);
  if (!pull) return;
  if (pull.side === 0) { const l = Math.min(0.55, w * 0.5), zz = h > 0.62 ? z + h - s / 2 : z + h / 2; k.bar(pull.mat, 0.022, [X - l / 2, y + 0.14, zz], [X + l / 2, y + 0.14, zz]); for (const e of [-1, 1]) k.bar(pull.mat, 0.016, [X + (e * l) / 2.3, y, zz], [X + (e * l) / 2.3, y + 0.14, zz]); }
  else { const px = pull.side < 0 ? x + s / 2 : x + w - s / 2, pz = z + (z > 3.5 ? 0.35 : h - 0.95); k.bar(pull.mat, 0.022, [px, y + 0.14, pz], [px, y + 0.14, pz + 0.55]); }
}
/** Pairs of doors, each between 1 and 1.7 ft wide. */
function doors(k: Kit, mat: string, w: number, y: number, z: number, h: number, pull?: string, glass = false) {
  const n = Math.max(1, Math.round(w / 1.45)), one = w / n;
  for (let j = 0; j < n; j++) front(k, mat, -w / 2 + j * one, y, z, one, h, pull ? { mat: pull, side: n === 1 ? 1 : j % 2 ? -1 : 1 } : undefined, glass);
}
function faucet(k: Kit, mat: string, x: number, y: number, z: number, tall = 0.55) {
  k.bar(mat, 0.035, [x, y, z], [x, y, z + tall], [x, y + 0.12, z + tall + 0.12], [x, y + 0.42, z + tall + 0.08], [x, y + 0.48, z + tall - 0.12]);
  for (const s of tall < 0.8 ? [-0.35, 0.35] : [0.18]) k.bar(mat, 0.028, [x + s, y, z], [x + s, y, z + 0.16], [x + s * 1.35, y + 0.05, z + 0.19]);
}
const basin = (k: Kit, x: number, y: number, z: number, w: number, d: number, mat = 'porcelain') => { k.box('flat:#8f8c88', x, y, z, w, d, 0.012, 0); k.box(mat, x, y, z + 0.002, w - 0.06, d - 0.06, 0.014, 0); k.cyl('nickel', x, y, z + 0.01, 0.06, 0.012); };
const legs = (k: Kit, mat: string, w: number, d: number, h: number, t = 0.13, y0 = 0, inset = 0.12) => { for (const x of [-1, 1]) for (const y of [inset, d - inset]) k.box(mat, x * (w / 2 - inset), y0 + y, 0, t, t, h); };
function cushionSeat(k: Kit, w: number, d: number, mat: string, n: number, seat = 1.45, back = 2.75, arm = 0.55) {
  k.blob(0, d / 2, w, d);
  k.box(mat, 0, d / 2, 0.22, w, d, seat - 0.65, 0.12);
  k.box(mat, 0, 0.4, 0.3, w, 0.8, back - 0.45, 0.2);
  for (const s of [-1, 1]) if (arm) k.box(mat, s * (w / 2 - arm / 2), d / 2, 0.22, arm, d, 1.85, 0.16);
  const run = w - 2 * arm, one = run / n;
  for (let j = 0; j < n; j++) { const x = -run / 2 + one * (j + 0.5); k.box(mat, x, d / 2 + 0.36, seat - 0.45, one - 0.03, d - 0.82, 0.55, 0.15); k.box(mat, x, 0.98, seat + 0.02, one - 0.06, 0.55, 1.35, 0.2, -10); }
}
const pillow = (k: Kit, x: number, y: number, z: number, mat: string, s = 1.5, spin = 0) => k.box(mat, x, y, z, s, 0.5, s, 0.22, -20, spin);
function plantOn(k: Kit, x: number, y: number, z: number, r: number, h: number) {
  for (let j = 0; j < 26; j++) { const a = j * 2.4, q = r * (0.35 + 0.65 * ((j * 7) % 10) / 10), t = h * (0.35 + 0.65 * ((j * 3) % 11) / 11), X = x + Math.cos(a) * q, Y = y + Math.sin(a) * q; k.bar('flat:#5d5038', 0.014, [x, y, z], [X, Y, z + t]); k.ball(j % 3 ? 'leaf' : 'flat:#557f46', X, Y, z + t, r * 0.2, 0.35, 0.8); }
}
function lampOn(k: Kit, x: number, y: number, z: number, base = 'pot', s = 1) {
  k.lathe(base, x, y, z, [[0, 0], [0.26 * s, 0], [0.36 * s, 0.35 * s], [0.2 * s, 0.75 * s], [0.24 * s, 0.95 * s], [0.06 * s, 1.15 * s], [0.03, 1.4 * s]]);
  k.lathe('glow:#fbe9cb', x, y, z + 1.3 * s, [[0.5 * s, 0], [0.44 * s, 0.75 * s]]);
}

export const PROPS: Record<string, Make> = {
  // ---- built in -------------------------------------------------------------------------------------------
  /** Base, wall or tall cabinets. `h` tall from `z`; `top` adds a counter; `drawers` puts a drawer row on top. */
  cabinet(k, w, d, i) {
    const h = i.h ?? 2.9, m = i.mat ?? 'cabinet', wall = (i.z ?? 0) > 1, toe = wall ? 0 : 0.3, D = d - 0.06, pull = i.pull ?? 'brass';
    k.box(m, 0, D / 2, toe, w, D, h - toe);
    if (toe) { k.box('flat:#2a2725', 0, (D - 0.25) / 2, 0, w - 0.05, D - 0.25, toe); k.blob(0, D / 2, w, D); }
    if (i.glassTop) { const g = 1.2; doors(k, m, w, D, h - g, g, undefined, true); doors(k, m, w, D, toe, h - g - toe, pull); }
    else if (i.drawers) { const dh = 0.6, n = Math.max(1, Math.round(w / 2.4)); for (let j = 0; j < n; j++) front(k, m, -w / 2 + (j * w) / n, D, h - dh, w / n, dh, { mat: pull, side: 0 }); doors(k, m, w, D, toe, h - dh - toe, pull); }
    else doors(k, m, w, D, toe, h - toe, pull);
    if (i.back) doors(k, m, w, 0.0, toe, h - toe, undefined);
    if (i.top) { const o = i.over ?? 0; k.box(i.top, 0, d / 2 - o / 2, h, w + 0.12 + (i.lap ?? 0), d + 0.1 + o, 0.12, 0.02); }
    if (i.crown) { k.box(m, 0, D / 2 + 0.04, h, w + 0.1, D + 0.12, i.crown); }
  },
  island(k, w, d, i) {
    const h = 2.9, m = i.mat ?? 'cabinet-dark', o = i.over ?? 1;
    k.blob(0, d / 2, w, d); k.box(m, 0, (d + o) / 2, 0.3, w, d - o, h - 0.3); k.box('flat:#2a2725', 0, (d + o) / 2, 0, w - 0.3, d - o - 0.3, 0.3);
    // The working side has drawers over doors; the seating side is panelled.
    const n = 4; for (let j = 0; j < n; j++) { const x = -w / 2 + (j * w) / n; if (j === 0 && i.dishwasher) { k.box('steel', x + w / n / 2, d + 0.03, 0.35, w / n - 0.04, 0.08, 2.5); k.bar('steel', 0.03, [x + 0.25, d + 0.2, 2.55], [x + w / n - 0.25, d + 0.2, 2.55]); } else { front(k, m, x, d, h - 0.6, w / n, 0.6, { mat: 'brass', side: 0 }); front(k, m, x, d, 0.3, w / n / 2, 2, { mat: 'brass', side: 1 }); front(k, m, x + w / n / 2, d, 0.3, w / n / 2, 2, { mat: 'brass', side: -1 }); } }
    for (let j = 0; j < 3; j++) { const pw = w / 3; k.box(m, -w / 2 + pw * (j + 0.5), o - 0.02, 0.45, pw - 0.45, 0.02, 2.2); for (const e of [-1, 1]) k.box(m, -w / 2 + pw * (j + 0.5) + e * (pw / 2 - 0.12), o - 0.04, 0.3, 0.24, 0.08, 2.6); }
    k.box(i.top ?? 'quartz', 0, d / 2, h, w + 0.2, d + 0.15, 0.13, 0.03);
    if (i.sink) { basin(k, 0, d - 0.95, h + 0.13, 2.3, 1.35, 'steel'); faucet(k, 'brass', 0, d - 1.8, h + 0.13, 1.05); }
  },
  range(k, w, d) { k.box('steel', 0, d / 2, 3.02, w, d - 0.35, 0.05, 0.01); for (const x of [-0.32, 0, 0.32]) for (const y of [0.32, 0.68]) { if (x === 0 && y > 0.5) continue; k.cyl('black', x * w, y * d, 3.07, 0.24, 0.05); for (const e of [-1, 1]) { k.box('black', x * w, y * d + e * 0.16, 3.1, 0.85, 0.04, 0.05); k.box('black', x * w + e * 0.2, y * d, 3.1, 0.04, 0.7, 0.05); } } for (let j = 0; j < 5; j++) k.cyl('steel', (j - 2) * 0.24, d - 0.28, 3.06, 0.06, 0.08); },
  hood(k, w, d, i) {
    const h = i.h ?? 4; k.box('wood-dark', 0, d / 2, 0, w, d, 0.75, 0.02); k.box('steel', 0, d / 2, -0.03, w - 0.3, d - 0.3, 0.05);
    const n = 9; for (let j = 0; j < n; j++) { const t = j / n, e = (1 - t) ** 2.2, W = w * (0.6 + 0.36 * e), D = d * (0.62 + 0.34 * e); k.box(i.mat ?? 'cabinet', 0, D / 2, 0.75 + (h - 0.75) * t, W, D, (h - 0.75) / n + 0.01); }
    k.box(i.mat ?? 'cabinet', 0, d * 0.35, h - 0.2, w * 0.72, d * 0.74, 0.2);
  },
  /** Oven under a microwave, in a tall cabinet. */
  ovens(k, w, d, i) {
    const m = i.mat ?? 'cabinet', h = i.h ?? 9; k.blob(0, d / 2, w, d); k.box(m, 0, d / 2, 0, w, d, h);
    front(k, m, -w / 2, d, 0.3, w, 0.9, { mat: 'brass', side: 0 }); doors(k, m, w, d, 5.4, h - 5.4, 'brass');
    const o = w - 0.35; k.box('steel', 0, d + 0.03, 1.3, o, 0.1, 4); k.box('dark', 0, d + 0.09, 1.6, o - 0.4, 0.02, 1.35); k.box('dark', 0, d + 0.09, 3.7, o - 0.4, 0.02, 0.75); k.box('dark', 0, d + 0.09, 4.85, o - 0.3, 0.02, 0.3);
    for (const z of [3.2, 4.65]) k.bar('steel', 0.04, [-o / 2 + 0.2, d + 0.24, z], [o / 2 - 0.2, d + 0.24, z]);
  },
  slab(k, w, d, i) { k.box(i.mat ?? 'quartz', 0, d / 2, 0, w, d, i.h ?? 0.12, i.r ?? 0); },
  sink(k, w, d, i) { basin(k, 0, d * 0.5, 0.002, w, d * 0.72, i.mat ?? 'porcelain'); faucet(k, i.pull ?? 'brass', 0, 0.12, 0, i.h ?? 0.4); },
  shelves(k, w, d, i) { for (const z of i.at3 ?? [0]) k.box(i.mat ?? 'wood-dark', 0, d / 2, z, w, d, 0.16); },
  /** Open shelving with uprights. `n` bays. */
  cubbies(k, w, d, i) {
    const h = i.h ?? 7, n = i.n ?? 1, m = i.mat ?? 'trim', rows = i.rows ?? 5;
    k.box(m, 0, 0.03, 0, w, 0.06, h); for (let j = 0; j <= n; j++) k.box(m, -w / 2 + 0.04 + ((w - 0.08) * j) / n, d / 2, 0, 0.08, d, h);
    for (let r = 0; r <= rows; r++) k.box(m, 0, d / 2, r === 0 ? 0.25 : (h * r) / rows - 0.08, w, d, 0.08);
  },
  /** Bench, hooks and cubbies. */
  locker(k, w, d) {
    k.blob(0, d / 2, w, d); k.box('panel', 0, 0.03, 0, w, 0.06, 8.2); for (const s of [-1, 1]) k.box('panel', s * (w / 2 - 0.05), d / 2, 0, 0.1, d, 8.2);
    k.box('panel', 0, d / 2, 1.5, w, d, 0.14); for (const s of [-0.18, 0.18]) k.box('panel', s * w, d / 2, 0, 0.1, d - 0.1, 1.5); k.box('panel', 0, d / 2, 0, w, d, 0.2);
    for (const s of [-0.25, 0.25]) k.box('panel', s * w, 0.08, 1.64, 0.18, 0.05, 4); k.box('panel', 0, 0.09, 5.2, w, 0.06, 0.45);
    for (const s of [-0.38, -0.13, 0.13, 0.38]) k.bar('black', 0.025, [s * w, 0.1, 5.4], [s * w, 0.36, 5.35], [s * w, 0.42, 5.5]);
    for (const z of [6.1, 7.2, 8.1]) k.box('panel', 0, d / 2, z, w, d, 0.1); for (const s of [-1 / 6, 1 / 6]) k.box('panel', s * w, d / 2, 6.1, 0.08, d, 2);
  },
  /** Closet: shelf over a rod, twice when `n` is 2. */
  rods(k, w, d, i) { for (const z of i.n === 2 ? [3.4, 6.8] : [5.8]) { k.box('trim', 0, d / 2, z, w, d, 0.07); k.bar('wood-dark', 0.055, [-w / 2, d * 0.72, z - 0.22], [w / 2, d * 0.72, z - 0.22]); for (const s of w > 5 ? [0] : []) k.bar('trim', 0.04, [s, 0, z - 0.7], [s, d * 0.8, z]); } },
  fireplace(k, w, d, i) {
    const h = i.h ?? 4.9; k.box(i.mat ?? 'flute:#f3f0ea', 0, d / 2, 0, w, d, h); k.box('wood-dark', 0, d / 2 + 0.22, h, w + 0.35, d + 0.45, 0.45, 0.02);
    const [fw, fh, fz] = i.fire ?? [3, 2.35, 0.95]; k.box('black', 0, d + 0.02, fz, fw, 0.08, fh); k.box('dark', 0, d + 0.065, fz + 0.25, fw - 0.4, 0.02, fh - 0.45);
    for (const [x, r] of [[-0.35, 8], [0.25, -14], [0, 3]]) k.box('flat:#4b3a30', x, d + 0.085, fz + 0.32 + Math.abs(r) * 0.012, 1.1, 0.02, 0.2, 0, 0, 0);
  },
  toilet(k, w, d) {
    k.blob(0, d / 2, w, d); k.box('porcelain', 0, 0.36, 1.25, 1.35, 0.62, 1.15, 0.08); k.box('porcelain', 0, 0.36, 2.38, 1.45, 0.7, 0.1, 0.04); k.cyl('nickel', -0.45, 0.7, 2.1, 0.05, 0.05);
    k.lathe('porcelain', 0, d * 0.56, 0, [[0, 0], [0.42, 0], [0.38, 0.5], [0.5, 1], [0.62, 1.3], [0.62, 1.36], [0, 1.36]], 1, 1.32); k.lathe('trim', 0, d * 0.56, 1.36, [[0, 0], [0.64, 0], [0.64, 0.08], [0, 0.11]], 1, 1.32);
  },
  /** Freestanding tub. */
  tub(k, w, d) {
    k.blob(0, d / 2, w, d); k.lathe('porcelain', 0, d / 2, 0, [[0, 0.02], [0.82, 0.02], [0.9, 0.3], [0.97, 1.3], [1, 1.95], [0.96, 2], [0.9, 1.92], [0.84, 1.1], [0.72, 0.45], [0, 0.42]], w / 2, d / 2, 40);
    k.bar('brass', 0.045, [0.3, -0.12, 0], [0.3, -0.12, 2.5], [0.3, 0.1, 2.68], [0.3, 0.5, 2.55]);
  },
  alcoveTub(k, w, d) { k.box('porcelain', 0, d - 0.12, 0, w, 0.24, 1.6, 0.05); k.box('porcelain', 0, 0.1, 1.4, w, 0.2, 0.2); for (const s of [-1, 1]) k.box('porcelain', s * (w / 2 - 0.15), d / 2, 0, 0.3, d, 1.6, 0.05); k.box('porcelain', 0, d / 2, 0, w, d, 0.4); k.bar('nickel', 0.035, [-w / 2, d - 0.1, 6.5], [w / 2, d - 0.1, 6.5]); k.bar('nickel', 0.05, [w / 2 - 0.02, d / 2, 2.2], [w / 2 - 0.5, d / 2, 2.15]); k.bar('nickel', 0.03, [w / 2 - 0.02, d / 2, 6.6], [w / 2 - 0.45, d / 2, 6.45]); k.disc('nickel', w / 2 - 0.6, d / 2, 6.35, 0.18); },
  tile(k, w, d, i) { k.box(i.mat ?? 'subway:#f9f9f7:.2', 0, d / 2, 0, w, d, i.h ?? 7.5); },
  /** Glass front with a curb; `n` panels. */
  glassFront(k, w, d, i) {
    const h = i.h ?? 6.6, n = i.n ?? 2, m = i.pull ?? 'nickel'; if (!i.bare) k.box(i.mat ?? 'marble-tile', 0, d / 2, 0, w, d, 0.4);
    const z = i.bare ? 0 : 0.4; k.box('glass', 0, d / 2, z, w, 0.03, h - z); for (let j = 1; j < n; j++) k.box(m, -w / 2 + (w * j) / n, d / 2, z, 0.03, 0.04, h - z);
    k.box(m, 0, d / 2, h, w, 0.08, 0.1); if (i.slide) k.bar(m, 0.035, [-w / 2 + 0.2, d + 0.14, 3.5], [w / 2 - 0.2, d + 0.14, 3.5]); else k.bar(m, 0.03, [-w / 2 + w / n - 0.2, d / 2 + 0.14, 3], [-w / 2 + w / n - 0.2, d / 2 + 0.14, 3.8]);
  },
  showerhead(k, w, d, i) { const m = i.pull ?? 'nickel'; k.bar(m, 0.035, [0, 0, 6.7], [0, 0.5, 6.6], [0, 0.6, 6.45]); k.cyl(m, 0, 0.62, 6.3, 0.24, 0.12, 0.08); k.disc(m, 0, 0.03, 3.9, 0.2, 0.06); k.bar(m, 0.03, [0, 0.1, 3.9], [0, 0.25, 3.7]); },
  mirror(k, w, d, i) {
    const h = i.h ?? 3.2, m = i.mat ?? 'brass';
    if (i.round) { k.disc(m, 0, 0.05, 0, w / 2 + 0.12, 0.08); k.disc('mirror', 0, 0.1, 0, w / 2, 0.03); k.ring(m, 0, 0.1, 0, w / 2 + 0.05, 0.09); return; }
    k.box(m, 0, 0.04, 0, w, 0.07, h, 0.02); k.box('mirror', 0, 0.09, 0.05, w - 0.1, 0.02, h - 0.1);
  },
  vanityLight(k, w, d, i) { const m = i.pull ?? 'brass', n = i.n ?? 3; k.box(m, 0, 0.06, 0.35, 0.5, 0.1, 0.28); k.bar(m, 0.03, [-w / 2, 0.3, 0.5], [w / 2, 0.3, 0.5]); for (let j = 0; j < n; j++) k.cyl('glow', -w / 2 + (w * (j + 0.5)) / n, 0.3, 0, 0.13, 0.45, 0.15); },
  towel(k, w) { k.bar('brass', 0.03, [-w / 2, 0.02, 0], [-w / 2, 0.25, 0], [w / 2, 0.25, 0], [w / 2, 0.02, 0]); k.box('fabric:#f5f3ef', 0, 0.27, -1.4, w * 0.6, 0.16, 1.45, 0.06); },
  barnDoor(k, w, d, i) { const h = i.h ?? 8.1; k.box('black', (i.track ?? 0) / 2, 0.12, h + 0.25, w + (i.track ?? 0), 0.05, 0.16); leaf(k, 'door-white', 0, 0.16, 0.05, w, h, false); for (const s of [-0.3, 0.3]) { k.box('black', s * w, 0.28, h - 0.7, 0.13, 0.05, 1.1); k.disc('black', s * w, 0.28, h + 0.42, 0.18, 0.06); } k.bar('black', 0.04, [w / 2 - 0.25, 0.4, 3], [w / 2 - 0.25, 0.4, 4.2]); },
  vent(k, w, d, i) { const h = i.h ?? 2; k.box('trim', 0, 0.02, 0, w, 0.05, h); for (let z = 0.12; z < h - 0.1; z += 0.12) k.box('flat:#b9b4ac', 0, 0.05, z, w - 0.2, 0.02, 0.05); },
  water(k, w, d) { k.cyl('trim', 0, d / 2, 0, w / 2, 5); },
  overheadTrack(k, w, d, i) { const h = i.h ?? 8.3; for (const s of [-1, 1]) k.bar('steel', 0.05, [s * w / 2, 0.15, 0], [s * w / 2, 0.2, h - 1], [s * w / 2, 1, h], [s * w / 2, d, h]); k.bar('black', 0.05, [0, 0.1, h + 0.5], [0, d, h + 0.5]); k.box('black', 0, d, h + 0.2, 0.9, 1.3, 0.55, 0.08); for (const s of [-1, 1]) k.bar('steel', 0.03, [s * w / 2, d - 0.5, h], [s * w / 2, d - 0.5, h + 3]); },
  /** Lantern on a wall, or hanging when `hang` is set. */
  lantern(k, w, d, i) { const y = i.hang ? 0 : 0.45; if (i.hang) k.bar('black', 0.02, [0, 0, 1.2], [0, 0, 1.2 + i.hang]); else { k.box('black', 0, 0.04, 0.3, 0.35, 0.08, 0.9); k.bar('black', 0.03, [0, 0, 1.3], [0, y, 1.35]); } k.box('black', 0, y, 0, 0.5, 0.5, 0.06); k.box('black', 0, y, 1.1, 0.55, 0.55, 0.12); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box('black', a * 0.22, y + b * 0.22, 0, 0.04, 0.04, 1.1); k.cyl('glow', 0, y, 0.25, 0.07, 0.5); },
  // ---- ceiling --------------------------------------------------------------------------------------------
  downlight(k) { k.cyl('trim', 0, 0, -0.02, 0.26, 0.02); k.cyl('glow', 0, 0, -0.035, 0.19, 0.02); },
  tubeLight(k, w) { k.box('glow', 0, 0, -0.18, w, 0.2, 0.12); k.box('trim', 0, 0, -0.06, w, 0.4, 0.06); },
  fan(k, w, d, i) { const m = i.mat ?? 'trim', hub = i.pull ?? 'brass', n = i.n ?? 3, D = i.drop ?? 1; k.cyl(hub, 0, 0, -0.12, 0.25, 0.12); k.bar(hub, 0.04, [0, 0, 0], [0, 0, -D]); k.cyl(hub, 0, 0, -D - 0.35, 0.28, 0.4, 0.34); k.cyl('glow', 0, 0, -D - 0.45, 0.24, 0.1); for (let j = 0; j < n; j++) { const a = (j * 360) / n + 20, r = (a * Math.PI) / 180, c = 0.35 + w / 4; k.box(m, Math.cos(r) * c, Math.sin(r) * c, -D - 0.12, w / 2, 0.5, 0.05, 0.02, 0, a); } },
  drum(k, w, d, i) { const D = i.drop ?? 0, m = i.mat ?? 'brass'; if (D) for (const a of [0, 2.09, 4.19]) k.bar(m, 0.015, [Math.cos(a) * w * 0.42, Math.sin(a) * w * 0.42, -D], [0, 0, -0.05]); k.cyl(m, 0, 0, -0.08, 0.3, 0.08); k.lathe(m, 0, 0, -D - 0.65, [[w / 2, 0], [w / 2, 0.6]], 1, 1, 32); k.cyl('glow', 0, 0, -D - 0.6, w / 2 - 0.05, 0.03, w / 2 - 0.05, 32); },
  dome(k, w, d, i) { const D = i.drop ?? 3; k.cyl('brass', 0, 0, -0.08, 0.22, 0.08); k.bar('brass', 0.025, [0, 0, 0], [0, 0, -D + 0.3]); k.lathe('flat:#e9e6df:.4', 0, 0, -D, [[w / 2, 0], [w / 2 - 0.25, 0.12], [0.35, 0.3], [0.1, 0.4]], 1, 1, 32); k.lathe('flat:#d2a24c:.35:.6', 0, 0, -D - 0.01, [[w / 2 - 0.02, 0], [w / 2 - 0.3, 0.1], [0, 0.26]], 1, 1, 32); k.ball('glow', 0, 0, -D + 0.05, 0.16); },
  linear(k, w, d, i) { const D = i.drop ?? 3.4, n = i.n ?? 4; k.box('brass', 0, 0, -0.08, 1.4, 0.3, 0.08); for (const s of [-0.22, 0.22]) k.bar('brass', 0.025, [s * w, 0, 0], [s * w, 0, -D]); k.bar('brass', 0.035, [-w / 2, 0, -D], [w / 2, 0, -D]); for (let j = 0; j < n; j++) k.ball('glow', -w / 2 + (w * j) / (n - 1), 0, -D - 0.22, 0.22); },
  beam(k, w, d, i) { k.box(i.mat ?? 'wood-dark', 0, d / 2, 0, w, d, i.h ?? 0.8); },
  /** Coffered tray: a frame of beams with mitred corners. */
  coffer(k, w, d, i) { const m = i.mat ?? 'trim', t = 0.6, h = 0.55, a = w * 0.26, b = d * 0.26, bar = (x: number, y: number, bw: number, bd: number) => k.box(m, x, y, -h, bw, bd, h); bar(0, b, w - 2 * a, t); bar(0, d - b, w - 2 * a, t); bar(-w / 2 + a, d / 2, t, d - 2 * b + t); bar(w / 2 - a, d / 2, t, d - 2 * b + t); for (const sx of [-1, 1]) for (const [y0, y1] of [[0, b], [d, d - b]]) { const x0 = sx * w / 2, x1 = sx * (w / 2 - a), l = Math.hypot(x1 - x0, y1 - y0); k.box(m, (x0 + x1) / 2, (y0 + y1) / 2, -h + 0.01, l, t, h, 0, 0, (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI); } },
  // ---- furniture ------------------------------------------------------------------------------------------
  sofa(k, w, d, i) { const m = i.mat ?? 'fabric:#e3ddd3'; cushionSeat(k, w, d, m, i.n ?? 3); (i.pillows ?? []).forEach((p, j, a) => pillow(k, (a.length === 1 ? 0 : (j / (a.length - 1) - 0.5)) * (w - 2.3), 1.35, 1.5, p, 1.45, (j % 2 ? 8 : -8))); },
  armchair(k, w, d, i) { const m = i.mat ?? 'fabric:#e6e1d8'; k.blob(0, d / 2, w, d); k.box(m, 0, d / 2, 0.3, w, d, 1.05, 0.2); k.box(m, 0, d / 2 + 0.25, 1.1, w - 0.8, d - 0.8, 0.5, 0.18); k.box(m, 0, 0.35, 0.6, w, 0.65, 2.1, 0.28, -7); for (const s of [-1, 1]) k.box(m, s * (w / 2 - 0.25), d / 2, 0.5, 0.48, d - 0.15, 1.6, 0.2); k.cyl('black', 0, d / 2, 0, w * 0.34, 0.3); },
  sling(k, w, d) { const o = 'grain:#6e4a30:.5', l = 'flat:#96633c:.5'; k.blob(0, d / 2, w, d); for (const s of [-1, 1]) { const x = s * (w / 2 - 0.07); k.box(o, x, 0.18, 0, 0.12, 0.13, 2.7, 0, -8); k.box(o, x, d - 0.2, 0, 0.12, 0.13, 1.9); k.box(o, x, d / 2, 1.85, 0.2, d, 0.09, 0.03); k.box(o, x, d / 2, 0.75, 0.1, d - 0.3, 0.12); } k.box(l, 0, d * 0.56, 1.05, w - 0.25, d * 0.72, 0.09, 0.03, -7); k.box(l, 0, 0.32, 1.25, w - 0.25, 0.09, 1.5, 0.03, -14); k.box('fabric:#d3a463', 0, 0.75, 1.2, 1.3, 0.35, 0.8, 0.14, -20); },
  coffee(k, w, d, i) { k.blob(0, d / 2, w, d); k.box(i.mat ?? 'grain:#6f4b33:.5', 0, d / 2, 1.3, w, d, 0.14, 0.03); for (const s of [-1, 1]) { const x = s * (w / 2 - 0.12); k.bar('black', 0.035, [x, 0.12, 1.3], [x, 0.12, 0.03], [x, d - 0.12, 0.03], [x, d - 0.12, 1.3]); } },
  stump(k, w, d) { k.blob(0, d / 2, w, d); k.lathe('grain:#7d5f49:.8', 0, d / 2, 0, [[0, 0], [w * 0.42, 0], [w * 0.5, 0.75], [w * 0.42, 1.5], [0, 1.5]], 1, 1, 12); },
  rug(k, w, d, i) { k.box(i.mat ?? 'rug:#a9a09a', 0, d / 2, 0.012, w, d, 0.035); if (i.border) for (const [x, y, a, b] of [[0, 0.2, w, 0.4], [0, d - 0.2, w, 0.4], [-w / 2 + 0.2, d / 2, 0.4, d], [w / 2 - 0.2, d / 2, 0.4, d]]) k.box(i.border, x, y, 0.014, a, b, 0.038); },
  console(k, w, d, i) { const m = i.mat ?? 'grain:#4c3324:.6', h = i.h ?? 2.5; k.blob(0, d / 2, w, d); k.box(m, 0, d / 2, h - 0.15, w, d, 0.15, 0.02); if (i.metal) { for (const s of [-1, 1]) k.bar('black', 0.04, [s * (w / 2 - 0.1), 0.1, h - 0.1], [s * (w / 2 - 0.1), 0.1, 0], [s * (w / 2 - 0.1), d - 0.1, 0], [s * (w / 2 - 0.1), d - 0.1, h - 0.1]); k.bar('black', 0.03, [-w / 2 + 0.1, 0.1, 0.5], [w / 2 - 0.1, 0.1, 0.5]); } else { for (const s of [-1, 1]) k.box(m, s * (w / 2 - 0.35), d / 2, 0, 0.25, d - 0.15, h - 0.15); k.box(m, 0, d / 2, 0.35, w - 0.7, 0.2, 0.18); } },
  table(k, w, d, i) { const m = i.mat ?? 'grain:#8f6a48:.5', h = 2.5; k.blob(0, d / 2, w, d); k.box(m, 0, d / 2, h - 0.17, w, d, 0.17, 0.03); if (i.pedestal) { for (const s of [-1, 1]) { k.box(m, s * w * 0.27, d / 2, 0, 0.45, d * 0.62, 0.2); k.box(m, s * w * 0.27, d / 2, 0.15, 0.32, d * 0.36, h - 0.3, 0, 0); } } else { legs(k, m, w, d, h - 0.17, 0.24); k.box(m, 0, d / 2, h - 0.45, w - 0.3, d - 0.3, 0.28); } },
  chair(k, w, d, i) { const f = i.legs ?? 'grain:#2c211b', m = i.mat ?? 'grain:#7d5b40'; k.blob(0, d / 2, w, d); legs(k, f, w, d, 1.4, 0.11); k.box(i.seat ?? m, 0, d / 2, 1.35, w, d, 0.24, 0.08); k.box(m, 0, 0.1, 1.55, w, 0.12, 1.45, 0.05, -8); if (i.arms) for (const s of [-1, 1]) k.bar(f, 0.05, [s * (w / 2), 0.1, 2.2], [s * (w / 2), d - 0.3, 2.15], [s * (w / 2 - 0.05), d - 0.2, 1.45]); },
  slipper(k, w, d, i) { const m = i.mat ?? 'fabric:#ece8e0'; k.blob(0, d / 2, w, d); k.box(m, 0, d / 2, 0.08, w, d, 1.5, 0.1); k.box(m, 0, 0.25, 1.3, w, 0.45, 1.7, 0.18, -5); },
  stool(k, w, d, i) { const m = 'grain:#735338'; k.blob(0, d / 2, w, d); legs(k, m, w, d, 1.95, 0.13); for (const y of [0.12, d - 0.12]) k.box(m, 0, y, 0.65, w - 0.2, 0.08, 0.09); for (const s of [-1, 1]) k.box(m, s * (w / 2 - 0.12), d / 2, 0.95, 0.08, d - 0.2, 0.09); k.box(i.mat ?? 'fabric:#b8a897', 0, d / 2, 1.95, w + 0.1, d + 0.1, 0.28, 0.12); },
  bed(k, w, d, i) {
    const m = i.mat ?? 'fabric:#26282e', c = i.cover ?? 'fabric:#ece9e4', b = i.accent ?? 'fabric:#a7aab1', D = d - 0.35, hb = i.h ?? 4.3;
    k.blob(0, d / 2, w, d); k.box(m, 0, 0.17, 0, w + 0.25, 0.33, hb - 0.35, 0.1); k.box(m, 0, 0.17, hb - 0.8, w - 0.9, 0.33, 0.8, 0.14);
    k.box(b, 0, 0.35 + D / 2, 0.12, w - 0.08, D - 0.08, 0.95); k.box('fabric:#f4f2ee', 0, 0.35 + D / 2, 1, w, D, 0.85, 0.22); k.box(c, 0, 0.35 + D * 0.62, 1.05, w + 0.14, D * 0.78, 0.92, 0.24); k.box(b, 0, 0.35 + D * 0.88, 1.12, w + 0.2, D * 0.2, 0.88, 0.2);
    for (const s of w > 4 ? [-1, 1] : [0]) { k.box('fabric:#fbfaf7', s * w * 0.24, 1.05, 1.75, Math.min(w * 0.44, 2.4), 0.5, 1.3, 0.22, -32); k.box(b, s * w * 0.22, 1.5, 1.8, Math.min(w * 0.36, 2), 0.42, 1.05, 0.2, -34); }
  },
  dresser(k, w, d, i) { const m = i.mat ?? 'grain:#241f20:.5', h = i.h ?? 2.7, l = 0.55, n = i.n ?? 3; k.blob(0, d / 2, w, d); k.box(m, 0, d / 2, l, w, d - 0.05, h - l, 0.02); legs(k, i.pull ?? 'nickel', w, d, l, 0.08); const cols = w > 4 ? 2 : 1; for (let c = 0; c < cols; c++) for (let j = 0; j < n; j++) front(k, m, -w / 2 + (c * w) / cols + 0.04, d - 0.05, l + 0.05 + (j * (h - l - 0.08)) / n, w / cols - 0.08, (h - l - 0.08) / n - 0.04, { mat: i.pull ?? 'nickel', side: 0 }); },
  tv(k, w, d, i) { k.box('dark', 0, 0.08, 0, w, 0.12, w * 0.56, 0.02); },
  art(k, w, d, i) { const h = i.h ?? 2.5, [a, b, c] = i.colors ?? ['#b9a37f', '#6f7d86', '#d8c9b1']; k.box(i.mat ?? 'black', 0, 0.04, 0, w, 0.08, h); k.box('flat:#f2eee6', 0, 0.09, 0.07, w - 0.14, 0.02, h - 0.14); const W = w * 0.62, H = h * 0.62; k.box(`flat:${c}`, 0, 0.1, h * 0.19, W, 0.02, H); for (const [x, z, ww, hh, q] of [[-0.12, 0.3, 0.5, 0.3, a], [0.14, 0.44, 0.38, 0.32, b], [-0.05, 0.62, 0.3, 0.16, a], [0.2, 0.24, 0.2, 0.2, b]] as [number, number, number, number, string][]) k.box(`flat:${q}`, x * W, 0.105, z * h, ww * W, 0.02, hh * H); },
  lamp(k, w, d, i) { lampOn(k, 0, 0, 0, i.mat ?? 'pot', i.s ?? 1); },
  plant(k, w, d, i) { const s = i.s ?? 1; k.lathe('pot', 0, 0, 0, [[0, 0], [0.28 * s, 0], [0.42 * s, 0.4 * s], [0.38 * s, 0.75 * s], [0.25 * s, 0.85 * s]]); plantOn(k, 0, 0, 0.75 * s, 0.8 * s, 1.4 * s); },
  vase(k, w, d, i) { const s = i.s ?? 1; k.lathe(i.mat ?? 'pot', 0, 0, 0, [[0, 0], [0.16 * s, 0], [0.28 * s, 0.35 * s], [0.12 * s, 0.75 * s], [0.15 * s, 0.85 * s]]); },
  books(k, w, d, i) { ['#e9e4da', '#39424b', '#b88b5a', '#d8d2c6', '#6d7a70'].slice(0, i.n ?? 4).forEach((c, j) => k.box(`flat:${c}`, 0, 0, j * 0.1, 0.85 - j * 0.05, 0.6, 0.1, 0, 0, j * 7)); },
  bowl(k, w, d, i) { k.lathe(i.mat ?? 'grain:#9b6f43', 0, 0, 0, [[0, 0.03], [w * 0.28, 0.03], [w * 0.5, 0.28], [w * 0.47, 0.28], [w * 0.25, 0.08], [0, 0.07]]); },
  basket(k, w, _d, i) { const h = i.h ?? 1.1; k.lathe('grain:#967347:.9', 0, 0, 0, [[0, 0], [w * 0.42, 0], [w * 0.5, h * 0.55], [w * 0.46, h]]); },
  bench(k, w, d, i) { const m = i.mat ?? 'fabric:#d6d1c8'; k.blob(0, d / 2, w, d); k.box(m, 0, d / 2, 0.95, w, d, 0.55, 0.22); for (const s of [-1, 1]) k.box(m, s * (w / 2 - 0.5), d / 2, 0, 0.8, d - 0.2, 1.1, 0.25); (i.pillows ?? []).forEach((p, j) => pillow(k, -w * 0.22 + j * 1.2, 0.5, 1.4, p, 1.3, j * 9)); },
  washer(k, w, d) { k.blob(0, d / 2, w, d); k.box('trim', 0, d / 2, 0, w, d, 3.2, 0.06); k.disc('nickel', 0, d + 0.02, 1.55, 0.78, 0.08); k.disc('dark', 0, d + 0.06, 1.55, 0.62, 0.05); k.box('flat:#d9d9d7', 0, d + 0.02, 2.75, w - 0.2, 0.03, 0.32); },
  fridge(k, w, d) { k.blob(0, d / 2, w, d); k.box('steel', 0, d / 2, 0.05, w, d - 0.1, 5.8, 0.03); k.box('dark', 0, d - 0.04, 2.1, 0.03, 0.02, 3.7); k.box('dark', 0, d - 0.04, 2.05, w, 0.02, 0.03); for (const s of [-0.14, 0.14]) k.bar('steel', 0.035, [s, d + 0.1, 2.6], [s, d + 0.1, 4.6]); k.bar('steel', 0.035, [-w * 0.35, d + 0.1, 1.8], [w * 0.35, d + 0.1, 1.8]); },
  rocker(k, w, d) { const m = 'flat:#22242a:.6'; k.blob(0, d / 2, w, d); legs(k, m, w, d, 1.3, 0.12, 0, 0.15); for (const s of [-1, 1]) { k.box(m, s * (w / 2 - 0.15), d / 2, 0, 0.1, d + 0.5, 0.12, 0.04); k.box(m, s * (w / 2 - 0.05), d / 2, 2.05, 0.25, d, 0.08); k.box(m, s * (w / 2 - 0.15), d - 0.15, 1.3, 0.1, 0.1, 0.8); } k.box(m, 0, d / 2, 1.25, w - 0.1, d - 0.1, 0.1); for (let j = -2; j <= 2; j++) k.box(m, j * 0.33, 0.05, 1.3, 0.2, 0.06, 2.3, 0, -10); },
  treadmill(k, w, d) { k.blob(0, d / 2, w, d); k.box('black', 0, d / 2, 0.15, w, d, 0.35, 0.08); k.box('flat:#3a3b3e:.9', 0, d / 2 + 0.2, 0.5, w - 0.7, d - 1, 0.02); for (const s of [-1, 1]) { k.bar('nickel', 0.07, [s * (w / 2 - 0.12), 0.9, 0.4], [s * (w / 2 - 0.12), 0.5, 3.9]); k.bar('black', 0.06, [s * (w / 2 - 0.12), 0.5, 3.4], [s * (w / 2 - 0.12), 2, 3.2]); } k.box('black', 0, 0.45, 3.7, w - 0.1, 0.25, 0.9, 0.06, -20); },
  weightBench(k, w, d) { k.blob(0, d / 2, w, d); k.box('black', 0, d / 2, 1.3, 0.95, d - 0.3, 0.25, 0.08); for (const y of [0.4, d - 0.4]) { k.box('nickel', 0, y, 0, 1.6, 0.15, 0.12); k.box('nickel', 0, y, 0, 0.16, 0.16, 1.3); } },
  dumbbells(k, w, d) { k.blob(0, d / 2, w, d); for (const z of [0.6, 1.6]) { k.box('black', 0, d / 2, z, w, d, 0.1, 0, 0); for (let j = 0; j < 5; j++) for (const s of [0.25, 0.75]) k.ball('black', -w / 2 + (w * (j + 0.5)) / 5, d * s, z + 0.3, 0.2); } for (const s of [-1, 1]) k.box('nickel', s * (w / 2 - 0.05), d / 2, 0, 0.1, d - 0.2, 1.7); },
  gameTable(k, w, d) { k.blob(0, d / 2, w, d); const m = 'grain:#5c4030:.5'; legs(k, m, w, d, 2.1, 0.4, 0, 0.35); k.box(m, 0, d / 2, 2, w, d, 0.75, 0.06); k.box('fabric:#3f6a5c', 0, d / 2, 2.72, w - 0.8, d - 0.8, 0.04); },
};

/** A two-panel door leaf standing at x (its middle), its back on y. */
export function leaf(k: Kit, mat: string, x: number, y: number, z: number, w: number, h: number, glass: boolean, grid = false) {
  const t = 0.13, s = Math.min(0.38, w * 0.2), box = (cx: number, z0: number, bw: number, bh: number, th = t, m = mat) => k.box(m, x + cx, y + t / 2, z + z0, bw, th, bh);
  box(-w / 2 + s / 2, 0, s, h); box(w / 2 - s / 2, 0, s, h); box(0, 0, w - 2 * s, 0.7); box(0, h - s, w - 2 * s, s);
  if (glass) {
    const lo = grid ? h * 0.3 : 0.7; box(0, lo, w - 2 * s, h - s - lo, 0.02, 'glass');
    if (grid) { box(0, 0.7, w - 2 * s, lo - 0.7 - 0.3, t * 0.5, mat + '~'); box(0, lo - 0.35, w - 2 * s, 0.35); box(0, lo, 0.07, h - s - lo); for (const f of [1 / 3, 2 / 3]) box(0, lo + (h - s - lo) * f, w - 2 * s, 0.07); }
  } else { const mid = h * 0.36; box(0, 0.7, w - 2 * s, mid - 0.7, t * 0.45, mat + '~'); box(0, mid, w - 2 * s, s); box(0, mid + s, w - 2 * s, h - mid - 2 * s, t * 0.45, mat + '~'); }
}

export function place(bag: Bag, i: Item, make: Make = PROPS[i.kind]) {
  if (!make) throw new Error(`Unknown item kind "${i.kind}"`);
  const p = placed(i);
  make(new Kit(bag, p.at, p.deg), p.w, p.d, i);
}
