import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildHouse, type Built } from './build.ts';
import { roomRect } from './geometry.ts';
import { materials } from './materials.ts';
import type { House, Room, XY, XYZ } from './types.ts';
import { EYE, Walker } from './walk.ts';

export type View = 'outside' | 'walk' | (string & {});

const toWorld = ([x, y, z]: XYZ) => new THREE.Vector3(x, z, -y);
const LOW = 3.5;

export class Tour {
  readonly house: House;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 1, 0.15, 900);
  readonly built: Built;
  readonly walker: Walker;
  view: View = 'outside';
  onchange?: (view: View, room?: Room) => void;

  private orbit: OrbitControls;
  private cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e4);
  private low = false;
  private lift = 0; private liftTo = 0;
  private fly?: { p0: THREE.Vector3; t0: THREE.Vector3; p1: THREE.Vector3; t1: THREE.Vector3; k: number };
  private yaw = 0; private pitch = 0;
  private keys = new Set<string>();
  private goal?: XY;
  private calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private last = 0; private dirty = true; private lastRoom?: string;
  private el: HTMLElement;

  constructor(el: HTMLElement, house: House) {
    this.el = el; this.house = house;
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.localClippingEnabled = true;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    el.append(r.domElement);
    r.domElement.tabIndex = 0;
    r.domElement.setAttribute('aria-label', `3D model of ${house.name}`);

    this.built = buildHouse(house, materials([this.cut]));
    this.scene.add(this.built.root);
    this.scene.background = new THREE.Color(0xcfe0ec);
    this.scene.fog = new THREE.Fog(0xcfe0ec, 150, 420);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb7aa98, 2.1));
    const sun = new THREE.DirectionalLight(0xfff3df, 2.4);
    sun.position.set(-50, 85, 70); sun.target.position.set(30, 0, -35);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.12;
    Object.assign(sun.shadow.camera, { left: -65, right: 65, top: 65, bottom: -65, near: 10, far: 260 });
    // A weak fill from the other side so two walls of one colour still read as a corner indoors.
    const fill = new THREE.DirectionalLight(0xdfe8f5, 0.55); fill.position.set(70, 25, -30);
    const fill2 = new THREE.DirectionalLight(0xfff1e0, 0.35); fill2.position.set(-20, 15, -80);
    this.scene.add(sun, sun.target, fill, fill2);

    this.orbit = new OrbitControls(this.camera, r.domElement);
    Object.assign(this.orbit, { enableDamping: !this.calm, dampingFactor: 0.08, minDistance: 12, maxDistance: 170, maxPolarAngle: 1.52 });
    this.orbit.addEventListener('change', () => (this.dirty = true));
    this.walker = new Walker(house);
    this.pointer(); this.keyboard();
    new ResizeObserver(() => this.resize()).observe(el);
    this.resize();
    this.show('outside', true);
    r.setAnimationLoop((t) => this.tick(t));
  }

  /** The whole house, one floor by level id, or on foot. */
  show(view: View, now = false) {
    const was = this.view;
    this.view = view;
    const walking = view === 'walk';
    this.orbit.enabled = !walking;
    this.camera.fov = walking ? 68 : 45; this.camera.updateProjectionMatrix();
    const i = this.house.levels.findIndex((l) => l.id === view);
    this.liftTo = i >= 0 ? 1 : 0;
    if (walking || now) this.lift = this.liftTo;
    this.built.levels.forEach((l, k) => { l.group.visible = i < 0 || k <= i; l.ceilings.visible = i < 0;
      // The dark cut line along wall tops belongs to the floor views only.
      l.group.children.forEach((m) => { if (m.name.includes(':cap')) m.visible = i >= 0; }); });
    this.setLow(this.low);
    if (walking) { this.fly = undefined; this.look(); }
    else {
      const [eye, at] = i < 0 ? [toWorld(this.house.views.street.eye), toWorld(this.house.views.street.look)] : this.above(i);
      // The saved view is framed for a wide screen; step back until a narrow one holds the whole house.
      if (i < 0) eye.sub(at).multiplyScalar(Math.min(2.2, Math.max(1, 1.45 / this.camera.aspect))).add(at);
      if (was === 'walk' || now || this.calm) { this.camera.position.copy(eye); this.orbit.target.copy(at); this.fly = undefined; }
      else this.fly = { p0: this.camera.position.clone(), t0: this.orbit.target.clone(), p1: eye, t1: at, k: 0 };
    }
    this.applyLift(); this.dirty = true;
    this.onchange?.(view, walking ? this.walker.room : undefined);
  }

  /** Step inside a room, facing its longer way. */
  enter(level: string, id: string) {
    const li = this.house.levels.findIndex((l) => l.id === level), r = this.house.levels[li].rooms.find((q) => q.id === id)!;
    const [x0, y0, x1, y1] = roomRect(r), wide = x1 - x0 > y1 - y0;
    this.stand(li, wide ? [x0 + (x1 - x0) * 0.2, (y0 + y1) / 2] : [(x0 + x1) / 2, y0 + (y1 - y0) * 0.2], [(x0 + x1) / 2, (y0 + y1) / 2]);
  }

  stand(level: number, at: XY, look: XY, pitch = -0.05) {
    this.walker.place(level, at);
    this.yaw = Math.atan2(look[0] - at[0], look[1] - at[1]); this.pitch = pitch; this.goal = undefined;
    this.show('walk');
  }

  setLow(low: boolean) {
    this.low = low;
    const lv = this.house.levels.find((l) => l.id === this.view);
    this.cut.constant = low && lv ? lv.z + LOW : 1e4;
    this.dirty = true;
  }

  private above(i: number): [THREE.Vector3, THREE.Vector3] {
    const lv = this.house.levels[i], pts = lv.rooms.flatMap((r) => r.poly), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const span = Math.max(Math.max(...ys) - Math.min(...ys), (Math.max(...xs) - Math.min(...xs)) / Math.min(1.4, this.camera.aspect));
    const d = span * 1.25;
    return [toWorld([cx, cy - d * 0.5, lv.z + d]), toWorld([cx, cy, lv.z])];
  }

  private applyLift() {
    const e = this.lift * this.lift * (3 - 2 * this.lift);
    this.built.roof.position.y = e * 45;
    this.built.roof.visible = e < 0.98;
  }

  private look() {
    const c = Math.cos(this.pitch);
    this.camera.position.set(this.walker.x, this.camY, -this.walker.y);
    this.camera.lookAt(this.walker.x + Math.sin(this.yaw) * c, this.camY + Math.sin(this.pitch), -(this.walker.y + Math.cos(this.yaw) * c));
    this.dirty = true;
  }
  private eyeZ?: number;
  private get camY() { return this.eyeZ ?? this.walker.z + EYE; }

  private step(dt: number) {
    const k = this.keys, fast = k.has('shift') ? 2 : 1;
    let f = +(k.has('w') || k.has('arrowup')) - +(k.has('s') || k.has('arrowdown')), s = +k.has('d') - +k.has('a');
    const turn = +(k.has('arrowright') || k.has('e')) - +(k.has('arrowleft') || k.has('q'));
    this.yaw += turn * dt * 1.8;
    let dx = 0, dy = 0;
    if (f || s) {
      this.goal = undefined;
      const l = Math.hypot(f, s), v = (6.5 * fast * dt) / l;
      dx = (Math.sin(this.yaw) * f + Math.cos(this.yaw) * s) * v; dy = (Math.cos(this.yaw) * f - Math.sin(this.yaw) * s) * v;
    } else if (this.goal) {
      const gx = this.goal[0] - this.walker.x, gy = this.goal[1] - this.walker.y, d = Math.hypot(gx, gy), v = Math.min(d, 9 * dt);
      if (d < 0.25) this.goal = undefined; else { dx = (gx / d) * v; dy = (gy / d) * v; }
    }
    if ((dx || dy) && !this.walker.move(dx, dy)) this.goal = undefined;
    const want = this.walker.z + EYE, from = this.eyeZ ?? want;
    this.eyeZ = Math.abs(want - from) > 6 ? want : from + (want - from) * Math.min(1, dt * 9);
    if (dx || dy || turn || Math.abs(want - this.eyeZ) > 0.002) this.look();
    const id = this.walker.room?.id;
    if (id !== this.lastRoom) { this.lastRoom = id; this.onchange?.('walk', this.walker.room); }
  }

  private tick(t: number) {
    const dt = Math.min(0.1, (t - this.last) / 1000); this.last = t;
    if (this.lift !== this.liftTo) {
      this.lift = this.calm ? this.liftTo : THREE.MathUtils.clamp(this.lift + Math.sign(this.liftTo - this.lift) * dt * 1.1, 0, 1);
      this.applyLift(); this.dirty = true; this.renderer.shadowMap.needsUpdate = true;
    }
    if (this.fly) {
      const f = this.fly; f.k = Math.min(1, f.k + dt / 1.1);
      const e = f.k * f.k * (3 - 2 * f.k);
      this.camera.position.lerpVectors(f.p0, f.p1, e); this.orbit.target.lerpVectors(f.t0, f.t1, e);
      if (f.k === 1) this.fly = undefined;
      this.dirty = true;
    }
    if (this.view === 'walk') this.step(dt); else this.orbit.update();
    if (this.dirty) { this.dirty = false; this.renderer.render(this.scene, this.camera); }
  }

  /** Draw now, for scripts and screenshots. */
  draw() { this.renderer.shadowMap.needsUpdate = true; this.renderer.render(this.scene, this.camera); }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.el;
    if (!w || !h) return;
    this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.renderer.shadowMap.needsUpdate = true; this.dirty = true;
  }

  private pointer() {
    const c = this.renderer.domElement; let from: [number, number] | null = null, moved = 0;
    c.style.touchAction = 'none';
    c.addEventListener('pointerdown', (e) => { this.fly = undefined; if (this.view !== 'walk') return; from = [e.clientX, e.clientY]; moved = 0; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', (e) => {
      if (this.view !== 'walk' || !from) return;
      const dx = e.clientX - from[0], dy = e.clientY - from[1]; from = [e.clientX, e.clientY]; moved += Math.abs(dx) + Math.abs(dy);
      this.yaw -= dx * 0.0045; this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.0045, -1.3, 1.3); this.look();
    });
    c.addEventListener('pointerup', (e) => { if (this.view === 'walk' && from && moved < 8) this.goal = this.floorAt(e.clientX, e.clientY); from = null; });
    c.addEventListener('pointercancel', () => (from = null));
  }

  /** The point on the ground under the pointer, if a floor is what was tapped. */
  private floorAt(px: number, py: number): XY | undefined {
    const b = this.renderer.domElement.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((px - b.left) / b.width) * 2 - 1, 1 - ((py - b.top) / b.height) * 2), this.camera);
    const hit = ray.intersectObject(this.built.root, true).find((i) => !/glass|screen/.test(i.object.name));
    return hit?.face && Math.abs(hit.face.normal.y) > 0.7 && hit.point.y < this.camera.position.y ? [hit.point.x, -hit.point.z] : undefined;
  }

  private keyboard() {
    const c = this.renderer.domElement, used = /^(w|a|s|d|q|e|shift|arrow(up|down|left|right))$/;
    c.addEventListener('keydown', (e) => { const k = e.key.toLowerCase(); if (this.view !== 'walk' || !used.test(k) || e.metaKey || e.ctrlKey) return; e.preventDefault(); this.keys.add(k); });
    c.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    c.addEventListener('blur', () => this.keys.clear());
  }
}
