import { frame, holes, roomRect, roomSize } from './geometry.ts';
import type { House, Level, XY } from './types.ts';

const n = (v: number) => String(Math.round(v * 100) / 100);
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** A flat floor plan drawn from the house file, for browsers without 3D and for anyone who prefers one. */
export function planSvg(h: House, lv: Level): string {
  const pts = lv.rooms.flatMap((r) => r.poly), X = pts.map((p) => p[0]), Y = pts.map((p) => p[1]);
  const x0 = Math.min(...X) - 1, x1 = Math.max(...X) + 1, y0 = Math.min(...Y) - 1, y1 = Math.max(...Y) + 1;
  // Street at the bottom, as on the builder's sheets.
  const P = ([x, y]: XY) => `${n(x)},${n(y1 + y0 - y)}`, line = (a: XY, b: XY, w: number, c: string) => `<path d="M${P(a)}L${P(b)}" stroke="${c}" stroke-width="${n(w)}"/>`;
  const fill = (r: Level['rooms'][number]) => (r.solid || r.void ? '#d9d3ca' : r.outdoor ? '#f0e6d2' : r.heated === false ? '#ece9e4' : '#fff');
  const rooms = lv.rooms.map((r) => `<polygon points="${r.poly.map(P).join(' ')}" fill="${fill(r)}"/>`).join('');
  const walls = lv.walls.map((w) => {
    const f = frame(w);
    if (w.kind === 'rail' || w.kind === 'screen') return line(w.a, w.b, 0.12, '#7b6f63');
    let u = 0, out = '';
    for (const o of holes(w)) {
      if (o.u0 > u) out += line(f.at(u), f.at(o.u0), f.t, '#3a3023');
      if (o.type === 'window' || o.type === 'garage' || o.type === 'niche') out += line(f.at(o.u0), f.at(o.u1), 0.14, '#7b6f63');
      u = Math.max(u, o.u1);
    }
    return out + (u < f.len ? line(f.at(u), f.at(f.len), f.t, '#3a3023') : '');
  }).join('');
  const names = lv.rooms.filter((r) => !r.minor && !r.solid && !r.void).map((r) => {
    const [a, b, c, d] = roomRect(r), w = c - a, words = r.name.split(' '), size = Math.min(1.25, Math.max(0.62, (w * 0.92) / (Math.max(...words.map((x) => x.length), 7) * 0.56)));
    const rows: string[] = [];
    for (const word of words) { const last = rows[rows.length - 1]; if (last && (last.length + word.length + 1) * size * 0.56 < w * 0.94) rows[rows.length - 1] = `${last} ${word}`; else rows.push(word); }
    const cx = n((a + c) / 2), top = y1 + y0 - (b + d) / 2 - ((rows.length - 1) * size * 1.1) / 2;
    return rows.map((t, i) => `<text x="${cx}" y="${n(top + i * size * 1.1)}" font-size="${n(size)}" font-weight="600">${esc(t)}</text>`).join('') + `<text x="${cx}" y="${n(top + rows.length * size * 1.1)}" font-size="${n(size * 0.8)}">${esc(roomSize(r))}</text>`;
  }).join('');
  return `<svg viewBox="${n(x0)} ${n(y0)} ${n(x1 - x0)} ${n(y1 - y0)}" role="img" aria-label="${esc(`${lv.name} plan of ${h.name}`)}" xmlns="http://www.w3.org/2000/svg"><g>${rooms}</g><g fill="none">${walls}</g><g fill="#3a3023" text-anchor="middle">${names}</g></svg>`;
}
