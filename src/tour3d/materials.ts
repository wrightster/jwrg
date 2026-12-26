import * as THREE from 'three';

/** Finish name -> colour. Phase A is flat colour only; textures arrive with the finishes. */
const FLAT: Record<string, number> = {
  paint: 0xe4ddd3, trim: 0xf6f4ef, sheath: 0xcfc8bc, cap: 0x4a4541, siding: 0x55575d, brick: 0xf1eee7, batten: 0xf4f2ec,
  white: 0xefece5, shingle: 0x3c3e44, metal: 0x26282c, fascia: 0x2b2d31, oak: 0xb98d5f, carpet: 0xcac4bb, 'brick-tile': 0xb9aea2,
  'marble-tile': 0xe9e8e6, herringbone: 0xe2ddd4, hex: 0xeeeeec, concrete: 0xc9c7c2, subfloor: 0xc79f6b, deck: 0x7b5638,
  'wood-dark': 0x4d3222, door: 0x5a3a26, 'door-white': 0xf4f2ee, 'garage-door': 0x44464b, black: 0x1b1b1d, asphalt: 0x8b8783, grass: 0x6c9a45,
};

export type Mats = (name: string) => THREE.Material;

export function materials(clip: THREE.Plane[]): Mats {
  const made = new Map<string, THREE.Material>();
  return (name) => {
    const [base, clipped] = name.split('|');
    let m = made.get(name);
    if (m) return m;
    if (base === 'glass') m = new THREE.MeshStandardMaterial({ color: 0x9fb9c9, transparent: true, opacity: 0.28, roughness: 0.08, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide });
    else if (base === 'frosted') m = new THREE.MeshStandardMaterial({ color: 0xdfe9ea, transparent: true, opacity: 0.8, roughness: 0.9, side: THREE.DoubleSide });
    else if (base === 'screen') m = new THREE.MeshBasicMaterial({ color: 0x15161a, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide });
    else m = new THREE.MeshStandardMaterial({ color: FLAT[base] ?? 0xff00ff, roughness: 0.88, side: THREE.DoubleSide });
    if (clipped) m.clippingPlanes = clip;
    m.name = base;
    made.set(name, m);
    return m;
  };
}
