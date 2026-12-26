import * as THREE from 'three';
import { shadeTexture, texture } from './textures.ts';

/**
 * Finish name -> "pattern:#colour[:roughness[:metalness]]". A house file can override any of these in
 * `finishes`, and may use such a spec directly wherever a finish name is expected.
 */
export const FINISHES: Record<string, string> = {
  paint: 'flat:#dcd2c5', trim: 'flat:#f7f5f1:.55', ceiling: 'flat:#fbfaf7', cap: 'flat:#4a4541', sheath: 'flat:#cfc8bc', panel: 'flat:#f4f2ed:.6',
  siding: 'lap:#67676a', 'siding-trim': 'flat:#5c5c60', brick: 'brick:#f1eee7', batten: 'batten:#f3f0e9', 'brick-red': 'redbrick:#8f6656',
  white: 'brick:#ebe8e0', shingle: 'shingle:#565a64', metal: 'seam:#34373d:.45:.5', fascia: 'flat:#303238', oak: 'planks:#b98d62:.5', 'oak-solid': 'grain:#8a5f3a:.55',
  carpet: 'carpet:#cfc8bf:1', concrete: 'concrete:#d8d6d1', slab: 'concrete:#b4b2ad:.7', subfloor: 'osb:#d8b27f', framing: 'studs:#d29a5c', deck: 'decking:#7f6650',
  'wood-dark': 'grain:#5b4130:.55', 'wood-ceiling': 'ceilboards:#543624:.4', lumber: 'grain:#a58a66', 'door-white': 'flat:#f6f4f0:.5', 'door-wood': 'grain:#4c3526:.5', 'garage-door': 'flat:#3c3f45:.6',
  black: 'flat:#1b1b1d:.5', asphalt: 'asphalt:#a7a19c', grass: 'grass:#7fa63f', mulch: 'mulch:#6a3f2b', straw: 'mulch:#a9714a', stone: 'mulch:#c9c5bd',
  'brick-tile': 'paver:#c3b7a9:.7', 'marble-tile': 'marbletile:#f3f1ee:.3', herringbone: 'herringbone:#eee8df:.45', hex: 'hex:#f8f7f4:.4',
  quartz: 'marble:#fbfaf8:.22', cabinet: 'flat:#efede8:.5', 'cabinet-dark': 'grain:#453b36:.5', brass: 'flat:#b08a4a:.3:.8', steel: 'flat:#c3c5c8:.28:.85', nickel: 'flat:#a9a8a5:.3:.8',
  porcelain: 'flat:#fcfcfb:.15', mirror: 'flat:#dfe6ea:.03:1', glow: 'glow:#fff1d6', dark: 'flat:#0e0f11:.25', leaf: 'flat:#41683a', pot: 'flat:#efece6:.8',
};

/**
 * Where two finishes lie in exactly the same plane the graphics chip can't pick one, and the surface flashes.
 * So each finish gets its own small push towards the viewer: walls least, then joinery, tile, stone, floors and rugs.
 */
const WALLS = /^(paint|ceiling|cap|sheath|panel|siding|brick|batten|white)$/, FLOORS = /^(planks|carpet|concrete|osb|decking|hex|herringbone)$/, TILES = /^(subway|stack|stackwhite|marbletile|paver|backsplash|redbrick)$/;
const rank = (base: string, kind: string, wallFinish: boolean) =>
  /trim|fascia/.test(base) ? 3 : WALLS.test(base) || wallFinish ? 0 : base === JOINT ? 1 : kind === 'rug' ? 7 : FLOORS.test(kind) ? 6 : kind === 'marble' ? 5 : TILES.test(kind) ? 4 : 2;
/** The dark line round doors and drawers. */
export const JOINT = 'flat:#7d766d';

export type Mats = (name: string) => THREE.Material;

export function materials(clip: THREE.Plane[], overrides: Record<string, string> = {}): Mats {
  const made = new Map<string, THREE.Material>(), turn = new Map<number, number>(), S = THREE.DoubleSide;
  return (name) => {
    // A trailing ~ is the same finish a little darker: recessed panels, so white joinery still reads.
    const [full, clipped] = name.split('|'), shaded = full.endsWith('~'), base = shaded ? full.slice(0, -1) : full;
    let m = made.get(name);
    if (m) return m;
    if (base === 'glass') m = new THREE.MeshStandardMaterial({ color: 0xa8c0ce, transparent: true, opacity: 0.2, roughness: 0.04, metalness: 0.2, depthWrite: false, side: S, envMapIntensity: 0.35 });
    else if (base === 'frosted') m = new THREE.MeshStandardMaterial({ color: 0xdfe9ea, emissive: 0x9fb4a8, emissiveIntensity: 0.25, transparent: true, opacity: 0.88, roughness: 0.9, side: S });
    else if (base === 'screen') m = new THREE.MeshBasicMaterial({ color: 0x15161a, transparent: true, opacity: 0.32, depthWrite: false, side: S });
    else if (base === 'edge' || base === 'blob') m = new THREE.MeshBasicMaterial({ color: 0x1a1512, map: shadeTexture(base), transparent: true, opacity: base === 'edge' ? 0.3 : 0.42, depthWrite: false, side: S, polygonOffset: true, polygonOffsetUnits: -70 });
    else {
      const spec = overrides[base] ?? FINISHES[base] ?? (base.includes(':#') ? base : 'flat:#ff00ff');
      const [kind, hexColor, rough = '.88', metal = '0'] = spec.split(':'), color = new THREE.Color(hexColor);
      if (shaded) color.multiplyScalar(0.9);
      m = kind === 'glow' ? new THREE.MeshBasicMaterial({ color, side: S, toneMapped: false })
        : new THREE.MeshStandardMaterial({ color, map: texture(kind), roughness: +rough, metalness: +metal, side: S });
      const r = rank(base, kind, base in overrides && kind === 'flat'), n = turn.get(r) ?? 0, push = r * 4 + (n % 4);
      turn.set(r, n + 1);
      m.polygonOffset = true; m.polygonOffsetUnits = -push * 2; // No slope factor: it drags surfaces seen edge-on through the wall in front.
    }
    if (clipped) m.clippingPlanes = clip;
    m.name = base;
    made.set(name, m);
    return m;
  };
}
