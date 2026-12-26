/** Loaded into the running tour page by overlay.mjs: true-scale views of the real model. */
import * as THREE from 'three';
import type { Tour } from '../../src/tour3d/viewer';

/** `box` is feet: x0, v0, x1, v1, where v is y for a floor and z for the front. */
export function ortho(tour: Tour, what: string, box: [number, number, number, number], ppf: number): string {
  const [x0, v0, x1, v1] = box, w = Math.round((x1 - x0) * ppf), h = Math.round((v1 - v0) * ppf);
  const cam = new THREE.OrthographicCamera((x0 - x1) / 2, (x1 - x0) / 2, (v1 - v0) / 2, (v0 - v1) / 2, 0.1, 400);
  const cx = (x0 + x1) / 2, cv = (v0 + v1) / 2, floor = tour.built.levels.find((l) => l.id === what);
  const old = { bg: tour.scene.background, fog: tour.scene.fog };
  const swaps: [THREE.Mesh, THREE.Material | THREE.Material[], boolean][] = [];
  const paint = (m: THREE.Mesh, mat: THREE.Material | null) => { swaps.push([m, m.material, m.visible]); if (mat) m.material = mat; else m.visible = false; };
  const flat = (color: number) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
  tour.show(floor ? what : 'outside', true);
  if (floor) {
    cam.position.set(cx, 200, -cv); cam.up.set(0, 0, -1); cam.lookAt(cx, 0, -cv);
    // Wall footprints in red; the underside of every opening's head in blue.
    const red = flat(0xe0262c), blue = flat(0x1b62d8);
    blue.depthTest = false;
    blue.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n if (abs(normal.y) < 0.9) transformed = vec3(1e9);'); };
    tour.scene.traverse((o) => { if (!(o instanceof THREE.Mesh)) return; const own = o.parent === floor.group; paint(o, own && o.name.includes(':cap') ? red : own && o.name.includes(':trim') ? blue : null); if (o.name.includes(':trim')) o.renderOrder = 5; });
  } else {
    cam.position.set(cx, cv, 150); cam.lookAt(cx, cv, 0);
    tour.built.site.visible = false;
  }
  tour.scene.background = new THREE.Color(0xffffff); tour.scene.fog = null;
  const r = tour.renderer, size = r.getSize(new THREE.Vector2()), pr = r.getPixelRatio(), tone = r.toneMapping;
  r.setPixelRatio(1); r.setSize(w, h, false); if (floor) r.toneMapping = THREE.NoToneMapping; r.shadowMap.needsUpdate = true;
  r.render(tour.scene, cam);
  const url = r.domElement.toDataURL('image/png');
  r.toneMapping = tone; r.setPixelRatio(pr); r.setSize(size.x, size.y, false);
  for (const [m, mat, vis] of swaps) { m.material = mat; m.visible = vis; }
  tour.built.site.visible = true; tour.scene.background = old.bg; tour.scene.fog = old.fog;
  tour.show('outside', true);
  return url;
}
