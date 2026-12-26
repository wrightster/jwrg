/** Surface patterns drawn in code: no image files, nothing to license, nothing to download. */
import * as THREE from 'three';

type Draw = (c: CanvasRenderingContext2D, n: number, rnd: () => number) => void;
const grey = (v: number, a = 1) => { const g = Math.round(255 * Math.max(0, Math.min(1, v))); return `rgba(${g},${g},${g},${a})`; };
const wash: (v: number) => Draw = (v) => (c, n) => { c.fillStyle = grey(v); c.fillRect(0, 0, n, n); };
const specks = (c: CanvasRenderingContext2D, n: number, rnd: () => number, count: number, size: number, lo: number, hi: number, a: number) => {
  for (let i = 0; i < count; i++) { c.fillStyle = grey(lo + (hi - lo) * rnd(), a); c.fillRect(rnd() * n, rnd() * n, size * (0.5 + rnd()), size * (0.5 + rnd())); }
};
const grain = (c: CanvasRenderingContext2D, rnd: () => number, x: number, y: number, w: number, h: number, count: number, along: 'x' | 'y') => {
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  for (let i = 0; i < count; i++) {
    c.strokeStyle = grey(rnd() < 0.7 ? 0.45 : 1, 0.05 + rnd() * 0.13); c.lineWidth = 0.6 + rnd() * 1.8;
    const s = rnd(), wob = (rnd() - 0.5) * 9; c.beginPath();
    if (along === 'y') { c.moveTo(x + s * w, y); c.bezierCurveTo(x + s * w + wob, y + h * 0.3, x + s * w - wob, y + h * 0.7, x + s * w, y + h); }
    else { c.moveTo(x, y + s * h); c.bezierCurveTo(x + w * 0.3, y + s * h + wob, x + w * 0.7, y + s * h - wob, x + w, y + s * h); }
    c.stroke();
  }
  c.restore();
};
/** Running-bond tiles: cols x rows in the square, each row shifted by half when `bond`. */
const tiles = (cols: number, rows: number, gap: number, grout: number, lo: number, hi: number, bond = true): Draw => (c, n, rnd) => {
  c.fillStyle = grey(grout); c.fillRect(0, 0, n, n);
  const w = n / cols, h = n / rows;
  for (let r = 0; r < rows; r++) for (let k = -1; k <= cols; k++) {
    const v = lo + (hi - lo) * (((k + cols) % cols) * 7 + r * 13) % 11 / 11, x = (k + (bond && r % 2 ? 0.5 : 0)) * w;
    c.fillStyle = grey(v); c.fillRect(x + gap / 2, r * h + gap / 2, w - gap, h - gap);
  }
  specks(c, n, rnd, 1500, 2, 0.6, 1, 0.06);
};
const boards = (count: number, joint: number): Draw => (c, n, rnd) => {
  const w = n / count;
  for (let i = 0; i < count; i++) {
    const cut = rnd() * n;
    for (const [y, h] of [[0, cut], [cut, n - cut]]) {
      c.fillStyle = grey(0.8 + rnd() * 0.2); c.fillRect(i * w, y, w, h); grain(c, rnd, i * w, y, w, h, 26, 'y');
      c.fillStyle = grey(0.25, 0.6); c.fillRect(i * w, y, w, joint);
    }
    c.fillStyle = grey(0.2, 0.6); c.fillRect(i * w, 0, joint, n);
  }
};
const marble: Draw = (c, n, rnd) => {
  wash(0.99)(c, n, rnd);
  for (let i = 0; i < 11; i++) {
    let x = rnd() * n, y = rnd() * n; const a = 0.6 + rnd() * 0.5;
    for (let k = 0; k < 24; k++) {
      const nx = x + Math.cos(a) * 30 + (rnd() - 0.5) * 34, ny = y + Math.sin(a) * 30 + (rnd() - 0.5) * 34;
      c.strokeStyle = grey(0.42, 0.06 + rnd() * 0.3); c.lineWidth = 0.6 + rnd() * rnd() * 7;
      for (const [ox, oy] of [[0, 0], [-n, 0], [0, -n], [-n, -n]]) { c.beginPath(); c.moveTo(x + ox, y + oy); c.lineTo(nx + ox, ny + oy); c.stroke(); }
      x = nx; y = ny;
    }
  }
};

/** kind: [feet covered by one repeat, draw] */
const KINDS: Record<string, [number, Draw]> = {
  planks: [7.5, boards(12, 1.6)],
  decking: [5.5, boards(12, 5)],
  ceilboards: [4, boards(12, 3)],
  grain: [3, (c, n, rnd) => { wash(0.93)(c, n, rnd); grain(c, rnd, 0, 0, n, n, 150, 'x'); }],
  carpet: [2.5, (c, n, rnd) => { wash(0.9)(c, n, rnd); specks(c, n, rnd, 26000, 3.2, 0.55, 1, 0.34); }],
  fabric: [1, (c, n, rnd) => { wash(0.95)(c, n, rnd); for (let i = 0; i < n; i += 4) { c.fillStyle = grey(0.5, 0.05 + rnd() * 0.1); c.fillRect(i, 0, 2, n); c.fillStyle = grey(0.5, 0.05 + rnd() * 0.1); c.fillRect(0, i, n, 2); } }],
  lap: [2.34, (c, n) => { const h = n / 4; for (let i = 0; i < 4; i++) { const g = c.createLinearGradient(0, i * h, 0, (i + 1) * h); g.addColorStop(0, grey(1)); g.addColorStop(0.86, grey(0.9)); g.addColorStop(0.93, grey(0.55)); g.addColorStop(1, grey(0.7)); c.fillStyle = g; c.fillRect(0, i * h, n, h); } }],
  batten: [4, (c, n) => { c.fillStyle = grey(0.95); c.fillRect(0, 0, n, n); for (let i = 0; i < 3; i++) { const x = (i * n) / 3; c.fillStyle = grey(0.62); c.fillRect(x, 0, 24, n); c.fillStyle = grey(1); c.fillRect(x + 3, 0, 17, n); } }],
  brick: [2.67, tiles(4, 12, 5, 0.62, 0.9, 1)],
  redbrick: [2.67, (c, n, rnd) => { tiles(4, 12, 5, 1, 0.45, 0.72)(c, n, rnd); }],
  shingle: [4, (c, n, rnd) => { const h = n / 9; for (let r = 0; r < 9; r++) { let x = 0; while (x < n) { const w = n / 12 + rnd() * n / 9; c.fillStyle = grey(0.62 + rnd() * 0.38); c.fillRect(x, r * h, w, h); x += w; } c.fillStyle = grey(0.1, 0.55); c.fillRect(0, r * h, n, 4); } specks(c, n, rnd, 14000, 2, 0.3, 1, 0.2); }],
  seam: [4, (c, n) => { c.fillStyle = grey(0.86); c.fillRect(0, 0, n, n); for (let i = 0; i < 3; i++) { c.fillStyle = grey(0.35); c.fillRect((i * n) / 3, 0, 9, n); c.fillStyle = grey(1); c.fillRect((i * n) / 3 + 9, 0, 6, n); } }],
  marble: [4, marble],
  marbletile: [4, (c, n, rnd) => { marble(c, n, rnd); c.fillStyle = grey(0.6, 0.8); for (let i = 0; i < 2; i++) { c.fillRect((i * n) / 2, 0, 3, n); c.fillRect(0, (i * n) / 2, n, 3); } }],
  herringbone: [2, (c, n, rnd) => {
    wash(0.74)(c, n, rnd); const s = n / 8;
    // Bricks 1 x 4 cells, laid in the classic L step and wrapped at the edges.
    for (let y = -8; y < 16; y++) for (let x = -8; x < 16; x += 8) {
      const v = () => grey(0.93 + rnd() * 0.07);
      c.fillStyle = v(); c.fillRect((x + y) * s + 2, y * s + 2, 4 * s - 4, s - 4);
      c.fillStyle = v(); c.fillRect((x + y + 4) * s + 2, (y - 3) * s + 2, s - 4, 4 * s - 4);
    }
  }],
  hex: [0.75, (c, n, rnd) => {
    wash(0.72)(c, n, rnd); const r = n / 12, w = r * Math.sqrt(3), rows = 8, cols = 8;
    for (let j = -1; j <= rows; j++) for (let i = -1; i <= cols; i++) {
      const X = (i + (j % 2 ? 0.5 : 0)) * (n / cols), Y = j * (n / rows);
      c.fillStyle = (i + 8) % 4 === ((j + 8) % 8 ? 2 : 0) && (j + 8) % 4 === 0 ? grey(0.4) : grey(0.98);
      c.beginPath(); for (let k = 0; k < 6; k++) c.lineTo(X + Math.sin((k * Math.PI) / 3) * w * 0.52, Y + Math.cos((k * Math.PI) / 3) * r * 0.9); c.fill();
    }
  }],
  paver: [2.67, tiles(4, 12, 5, 0.55, 0.62, 1)],
  subway: [2, tiles(3, 8, 3, 0.8, 0.97, 1)],
  backsplash: [2, tiles(3, 8, 6, 1, 0.66, 0.82)],
  stack: [2, tiles(8, 3, 4, 1, 0.68, 0.8, false)],
  stackwhite: [2.5, tiles(6, 3, 3, 0.8, 0.97, 1, false)],
  flute: [1, (c, n) => { for (let i = 0; i < 8; i++) { const g = c.createLinearGradient((i * n) / 8, 0, ((i + 1) * n) / 8, 0); g.addColorStop(0, grey(0.6)); g.addColorStop(0.35, grey(1)); g.addColorStop(0.75, grey(0.95)); g.addColorStop(1, grey(0.6)); c.fillStyle = g; c.fillRect((i * n) / 8, 0, n / 8 + 1, n); } }],
  concrete: [12, (c, n, rnd) => { wash(0.95)(c, n, rnd); specks(c, n, rnd, 5000, 9, 0.6, 1, 0.07); c.fillStyle = grey(0.5, 0.5); c.fillRect(0, 0, n, 2); c.fillRect(0, 0, 2, n); }],
  grass: [9, (c, n, rnd) => { wash(0.85)(c, n, rnd); specks(c, n, rnd, 30000, 4, 0.4, 1, 0.3); }],
  mulch: [5, (c, n, rnd) => { wash(0.7)(c, n, rnd); specks(c, n, rnd, 16000, 9, 0.25, 1, 0.45); }],
  asphalt: [6, (c, n, rnd) => { wash(0.9)(c, n, rnd); specks(c, n, rnd, 16000, 3, 0.5, 1, 0.35); }],
  osb: [4, (c, n, rnd) => { wash(0.85)(c, n, rnd); for (let i = 0; i < 2600; i++) { c.save(); c.translate(rnd() * n, rnd() * n); c.rotate(rnd() * 3); c.fillStyle = grey(0.5 + rnd() * 0.5, 0.4); c.fillRect(0, 0, 10 + rnd() * 34, 5 + rnd() * 9); c.restore(); } }],
  studs: [4, (c, n, rnd) => { KINDS.osb[1](c, n, rnd); for (let i = 0; i < 3; i++) { c.fillStyle = grey(1); c.fillRect((i * n) / 3, 0, 26, n); c.fillStyle = grey(0.2, 0.5); c.fillRect((i * n) / 3 + 26, 0, 16, n); } }],
  rug: [9, (c, n, rnd) => {
    wash(0.9)(c, n, rnd);
    for (let k = 0; k < 1500; k++) { const x = rnd() * n, y = rnd() * n; c.fillStyle = grey(rnd() < 0.6 ? 0.45 : 1, 0.12 + 0.2 * rnd()); c.fillRect(x, y, 5 + rnd() * 26, 3 + rnd() * 8); }
    c.strokeStyle = grey(0.35, 0.35); c.lineWidth = 3;
    for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { const X = (i + 0.5) * n / 9, Y = (j + 0.5) * n / 9, r = n / 26; c.beginPath(); c.moveTo(X, Y - r); c.lineTo(X + r, Y); c.lineTo(X, Y + r); c.lineTo(X - r, Y); c.closePath(); c.stroke(); }
  }],
};
export const FLIPPED = new Set(['lap', 'shingle']);

const made = new Map<string, THREE.Texture>();
const seeded = (s: number) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const canvas = (n: number) => { const el = document.createElement('canvas'); el.width = el.height = n; return el; };

export function texture(kind: string): THREE.Texture | null {
  const def = KINDS[kind];
  if (!def) return null;
  let t = made.get(kind);
  if (!t) {
    const el = canvas(512), c = el.getContext('2d')!;
    def[1](c, 512, seeded(kind.length * 977 + kind.charCodeAt(0)));
    t = new THREE.CanvasTexture(el);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / def[0], 1 / def[0]);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    made.set(kind, t);
  }
  return t;
}

/** Soft darkness for corners ('edge': dark at v = 0) and under furniture ('blob'). */
export function shadeTexture(kind: 'edge' | 'blob'): THREE.Texture {
  let t = made.get('~' + kind);
  if (t) return t;
  const n = 64, el = canvas(n), c = el.getContext('2d')!, img = c.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / (n - 1), v = 1 - y / (n - 1);
    let a = (1 - v) ** 2.2;
    if (kind === 'blob') { const f = (q: number) => { const k = Math.min(1, Math.min(q, 1 - q) / 0.26); return k * k * (3 - 2 * k); }; a = f(u) * f(v); }
    img.data[(y * n + x) * 4 + 3] = Math.round(255 * a);
  }
  c.putImageData(img, 0, 0);
  t = new THREE.CanvasTexture(el); made.set('~' + kind, t);
  return t;
}

/** One clump of leaves, for the trees and shrubs. */
export function leafTexture(needle: boolean): THREE.Texture {
  const key = '~leaf' + needle; let t = made.get(key);
  if (t) return t;
  const n = 512, el = canvas(n), c = el.getContext('2d')!, rnd = seeded(needle ? 71 : 19);
  // Twigs first, then thousands of small leaves gathered in clumps so sky shows between them.
  for (let q = 0; q < 30; q++) {
    const a = rnd() * 6.283, d = Math.sqrt(rnd()) * n * 0.36, X = n / 2 + Math.cos(a) * d, Y = n / 2 + Math.sin(a) * d, R = 14 + rnd() * 34, tone = 0.55 + rnd() * 0.45;
    for (let i = 0; i < 120; i++) {
      const b = rnd() * 6.283, e = Math.sqrt(rnd()) * R, l = tone * (0.7 + 0.3 * rnd()) * (1.08 - (0.3 * (Math.sin(b) * e + R)) / (2 * R));
      c.fillStyle = `rgb(${Math.round(172 * l)},${Math.round(196 * l)},${Math.round(130 * l)})`;
      c.save(); c.translate(X + Math.cos(b) * e, Y + Math.sin(b) * e * 0.75); c.rotate(rnd() * 6.283); c.beginPath(); c.ellipse(0, 0, needle ? 11 : 6, needle ? 1.3 : 3.1, 0, 0, 6.3); c.fill(); c.restore();
    }
  }
  t = new THREE.CanvasTexture(el); t.colorSpace = THREE.SRGBColorSpace; made.set(key, t);
  return t;
}
