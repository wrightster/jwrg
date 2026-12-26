/** Shapes for fixtures and furniture. Local axes in feet: x across, y from the back towards the front, z up. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Bag } from './bag.ts';
import type { XYZ } from './types.ts';

const W = (x: number, y: number, z: number) => new THREE.Vector3(x, z, -y);

export class Kit {
  private bag: Bag;
  private m: THREE.Matrix4;
  /** `deg` turns the front: 0 faces the rear of the lot, 90 the left, 180 the street, -90 the right. */
  constructor(bag: Bag, [x, y, z]: XYZ, deg = 0) {
    this.bag = bag;
    this.m = new THREE.Matrix4().makeRotationY(THREE.MathUtils.degToRad(deg)).setPosition(W(x, y, z));
  }
  private put(mat: string, g: THREE.BufferGeometry, local?: THREE.Matrix4) { if (local) g.applyMatrix4(local); this.bag.geo(mat, g, this.m); }

  /** Box centred on x, y and standing on z. `r` rounds the edges; `rx` leans it back, `rz` spins it (degrees). */
  box(mat: string, x: number, y: number, z: number, w: number, d: number, h: number, r = 0, rx = 0, rz = 0) {
    const g = r ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, d / 2.01, h / 2.01)) : new THREE.BoxGeometry(w, h, d);
    const e = new THREE.Euler(THREE.MathUtils.degToRad(rx), THREE.MathUtils.degToRad(rz), 0);
    this.put(mat, g, new THREE.Matrix4().makeRotationFromEuler(e).setPosition(W(x, y, z + h / 2)));
  }
  cyl(mat: string, x: number, y: number, z: number, r: number, h: number, top = r, seg = 18) {
    this.put(mat, new THREE.CylinderGeometry(top, r, h, seg), new THREE.Matrix4().makeTranslation(W(x, y, z + h / 2)));
  }
  ball(mat: string, x: number, y: number, z: number, r: number, sz = 1, sy = 1) {
    this.put(mat, new THREE.SphereGeometry(r, 14, 10), new THREE.Matrix4().makeScale(1, sz, sy).setPosition(W(x, y, z)));
  }
  /** Turned shape: profile of [radius, height]; `sx`, `sy` stretch it into an oval. */
  lathe(mat: string, x: number, y: number, z: number, profile: [number, number][], sx = 1, sy = 1, seg = 24) {
    this.put(mat, new THREE.LatheGeometry(profile.map(([a, b]) => new THREE.Vector2(a, b)), seg), new THREE.Matrix4().makeScale(sx, 1, sy).setPosition(W(x, y, z)));
  }
  /** Round bar through the given points. */
  bar(mat: string, r: number, ...pts: XYZ[]) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = W(...pts[i]), b = W(...pts[i + 1]), d = b.clone().sub(a);
      this.put(mat, new THREE.CylinderGeometry(r, r, d.length(), r > 0.08 ? 12 : 7), new THREE.Matrix4().compose(a.add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)));
    }
  }
  ring(mat: string, x: number, y: number, z: number, r: number, t: number) { this.put(mat, new THREE.TorusGeometry(r, t, 8, 36), new THREE.Matrix4().makeTranslation(W(x, y, z))); }
  /** Upright disc facing the front. */
  disc(mat: string, x: number, y: number, z: number, r: number, t = 0.04) { this.put(mat, new THREE.CylinderGeometry(r, r, t, 40), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(W(x, y, z))); }
  /** Soft shadow on the floor under something this size. */
  blob(x: number, y: number, w: number, d: number, z = 0.02) {
    const g = new THREE.PlaneGeometry(w + 0.9, d + 0.9); g.rotateX(-Math.PI / 2);
    this.bag.geo('blob', g, new THREE.Matrix4().multiplyMatrices(this.m, new THREE.Matrix4().makeTranslation(W(x, y, z))), true);
  }
}
