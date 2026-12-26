import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildHouse, type Built } from './build.ts';
import { distToSeg, feet, polyArea, roomAt, roomRect, roomSize } from './geometry.ts';
import { sky } from './land.ts';
import { materials } from './materials.ts';
import type { House, Room, Spot, XY, XYZ } from './types.ts';
import { route } from './route.ts';
import { EYE, Walker } from './walk.ts';

/** The whole house, a floor by its level id, on foot, or standing where a photo was taken. */
export type View = 'outside' | 'walk' | 'photo' | (string & {});

const toWorld = ([x, y, z]: XYZ) => new THREE.Vector3(x, z, -y);
const rad = THREE.MathUtils.degToRad, clamp = THREE.MathUtils.clamp;
const LOW = 3.5;
/** Listing photos are 3:2. */
export const PHOTO = 1.5;

export class Tour {
  readonly house: House;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 1, 0.15, 900);
  readonly built: Built;
  readonly walker: Walker;
  view: View = 'outside';
  spot = -1;
  furniture = true;
  measuring = false;
  onchange?: () => void;
  /** Something worth keeping in the address bar moved. */
  onmove?: () => void;
  onmeasure?: (text: string, points: number) => void;

  private orbit: OrbitControls;
  private cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e4);
  low = false;
  private lift = 0; private liftTo = 0;
  private fly?: { p0: THREE.Vector3; t0: THREE.Vector3; p1: THREE.Vector3; t1: THREE.Vector3; k: number };
  private yaw = 0; private pitch = 0;
  private keys = new Set<string>();
  private path: XY[] = [];
  private calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private last = 0; private dirty = true; private lastRoom?: string;
  private el: HTMLElement;
  private glass: THREE.MeshStandardMaterial;
  private pins: THREE.Sprite[] = [];
  private sign?: THREE.Sprite; private signAt: THREE.Vector3[] = []; private entry?: Built['doors'][number];
  private tags: { el: HTMLElement; level: string; at: THREE.Vector3; size: number }[] = [];
  private tagHost = document.createElement('div');
  private ruler = new THREE.Group(); private rulerTag = document.createElement('output');
  private marks: { p: THREE.Vector3; n: THREE.Vector3 }[] = [];
  private slow = 0; private frames = 0; private ratio: number;

  constructor(el: HTMLElement, house: House) {
    this.el = el; this.house = house;
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }));
    this.ratio = Math.min(devicePixelRatio, 2);
    r.setPixelRatio(this.ratio);
    r.localClippingEnabled = true;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false;
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 0.84;
    el.append(r.domElement);
    r.domElement.tabIndex = 0;
    r.domElement.setAttribute('role', 'application');
    r.domElement.setAttribute('aria-label', `3D model of ${house.name}. Arrow keys turn or walk, plus and minus zoom.`);

    const mats = materials([this.cut], house.finishes);
    this.built = buildHouse(house, mats);
    this.glass = mats('glass|c') as THREE.MeshStandardMaterial;
    this.scene.add(this.built.root, sky(), this.ruler);
    this.scene.fog = new THREE.Fog(0xd3e0e6, 170, 620);
    const pm = new THREE.PMREMGenerator(r); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = 0.35; pm.dispose();
    // Light bounced up off the floors keeps ceilings white.
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xfbf5ec, 2.05));
    const sun = new THREE.DirectionalLight(0xfff3df, 2.3);
    sun.position.set(-50, 85, 70); sun.target.position.set(30, 0, -35);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.12;
    Object.assign(sun.shadow.camera, { left: -65, right: 65, top: 65, bottom: -65, near: 10, far: 260 });
    // A weak fill from the other side so two walls of one colour still read as a corner indoors.
    const fill = new THREE.DirectionalLight(0xdfe8f5, 0.6); fill.position.set(70, 25, -30);
    const fill2 = new THREE.DirectionalLight(0xfff1e0, 0.45); fill2.position.set(-20, 15, -80);
    this.scene.add(sun, sun.target, fill, fill2);

    this.orbit = new OrbitControls(this.camera, r.domElement);
    Object.assign(this.orbit, { enableDamping: !this.calm, dampingFactor: 0.08, minDistance: 12, maxDistance: 170, maxPolarAngle: 1.5 });
    this.orbit.addEventListener('change', () => { this.dirty = true; this.stepAside(); this.onmove?.(); });
    this.walker = new Walker(house);
    this.makePins(); this.makeSign(); this.makeTags(); this.pointer(); this.keyboard();
    new ResizeObserver(() => this.resize()).observe(el);
    this.resize();
    this.show('outside', true);
    r.setAnimationLoop((t) => this.tick(t));
  }

  get room(): Room | undefined { return this.view === 'walk' ? this.walker.room : undefined; }
  private get onFoot() { return this.view === 'walk' || this.view === 'photo'; }

  show(view: View, now = false) {
    const was = this.view, foot = view === 'walk' || view === 'photo';
    this.view = view;
    if (view !== 'photo') { this.spot = -1; for (const d of this.built.doors) d.pivot.visible = true; }
    this.orbit.enabled = !foot;
    this.camera.fov = view === 'walk' ? this.walkFov : 45;
    this.camera.near = view === 'walk' ? 0.3 : view === 'photo' ? 2 : 1;
    this.camera.updateProjectionMatrix();
    const i = this.house.levels.findIndex((l) => l.id === view);
    this.liftTo = i >= 0 ? 1 : 0;
    if (foot || now) this.lift = this.liftTo;
    this.built.levels.forEach((l, k) => {
      l.group.visible = i < 0 || k <= i; l.ceilings.visible = i < 0;
      // The dark cut line along wall tops belongs to the floor views only.
      l.group.children.forEach((m) => { if (m.name.includes(':cap')) m.visible = i >= 0; });
    });
    this.setLow(this.low);
    if (view === 'walk') { this.fly = undefined; this.look(); }
    else if (view !== 'photo') {
      const [eye, at] = i < 0 ? [toWorld(this.house.views.street.eye), toWorld(this.house.views.street.look)] : this.above(i);
      // The saved view is framed for a wide screen; step back until a narrow one holds the whole house.
      if (i < 0) eye.sub(at).multiplyScalar(clamp(1.45 / this.camera.aspect, 1, 2.2)).add(at);
      if (was === 'walk' || was === 'photo' || now || this.calm) { this.camera.position.copy(eye); this.orbit.target.copy(at); this.fly = undefined; }
      else this.fly = { p0: this.camera.position.clone(), t0: this.orbit.target.clone(), p1: eye, t1: at, k: 0 };
    }
    this.applyLift(); this.refresh(); this.stepAside(); this.dirty = true;
    this.onchange?.(); this.onmove?.();
  }

  /** Step inside a room, facing its longer way. */
  enter(level: string, id: string) {
    const li = this.house.levels.findIndex((l) => l.id === level), r = this.house.levels[li]?.rooms.find((q) => q.id === id);
    if (!r) return;
    const [x0, y0, x1, y1] = roomRect(r), wide = x1 - x0 > y1 - y0;
    this.stand(li, wide ? [x0 + (x1 - x0) * 0.2, (y0 + y1) / 2] : [(x0 + x1) / 2, y0 + (y1 - y0) * 0.2], [(x0 + x1) / 2, (y0 + y1) / 2]);
  }

  stand(level: number, at: XY, look: XY, pitch = -0.05) {
    this.walker.place(level, at); this.eyeZ = undefined;
    this.yaw = Math.atan2(look[0] - at[0], look[1] - at[1]); this.pitch = pitch; this.path = [];
    this.show('walk');
  }

  /** Stand where listing photo `i` was taken, looking the same way through the same lens. */
  photo(i: number) {
    const s = this.house.spots[i];
    if (!s) return;
    this.spot = i;
    const level = this.house.levels.findIndex((l) => l.id === s.level);
    this.walker.place(level, s.at); this.path = [];
    this.yaw = rad(s.yaw); this.pitch = rad(s.pitch); this.eyeZ = this.house.levels[level].z + s.eye;
    this.show('photo');
    this.fit(s); this.look();
    // A photographer in a doorway has the door behind them; in the model the leaf would fill the picture.
    for (const d of this.built.doors) { if (!d.fixed) this.setDoor(d, 0); d.pivot.visible = d.level !== level || (d.fixed ? distToSeg(s.at, ...d.leaf).d : Math.hypot(d.at[0] - s.at[0], d.at[1] - s.at[1]) - 1) > (d.fixed ? 4.2 : 4); }
  }

  /** Widen the lens so the photo's frame fits inside a screen of any shape. */
  private fit(s: Spot) { this.camera.fov = clamp((Math.atan(Math.tan(rad(s.fov) / 2) * Math.max(1, PHOTO / this.camera.aspect)) * 360) / Math.PI, 20, 130); this.camera.updateProjectionMatrix(); }

  setLow(low: boolean) {
    this.low = low;
    const lv = this.house.levels.find((l) => l.id === this.view);
    this.cut.constant = low && lv ? lv.z + LOW : 1e4;
    this.dirty = true;
  }

  setFurniture(on: boolean) { this.furniture = on; for (const l of this.built.levels) for (const g of l.virtual) g.visible = on; this.renderer.shadowMap.needsUpdate = true; this.dirty = true; this.onchange?.(); this.onmove?.(); }

  setMeasuring(on: boolean) { this.measuring = on; this.clearRuler(); this.refresh(); this.renderer.domElement.style.cursor = on ? 'crosshair' : ''; this.onchange?.(); }

  // ---- shareable state -------------------------------------------------------------------------

  get state(): string {
    const n = (v: number) => String(Math.round(v * 10) / 10), q = new URLSearchParams();
    if (this.view === 'photo') q.set('photo', this.house.spots[this.spot].photo.slice(-8));
    else if (this.view === 'walk') q.set('walk', [this.house.levels[this.walker.level].id, n(this.walker.x), n(this.walker.y), n((this.yaw * 180) / Math.PI), n((this.pitch * 180) / Math.PI)].join(','));
    else { const p = this.camera.position, t = this.orbit.target; q.set(this.view === 'outside' ? 'outside' : 'floor', [...(this.view === 'outside' ? [] : [this.view]), ...[p.x, -p.z, p.y, t.x, -t.z, t.y].map(n)].join(',')); }
    if (!this.furniture) q.set('furniture', 'off');
    if (this.low) q.set('walls', 'low');
    return q.toString().replace(/%2C/g, ',');
  }

  /** Put the visitor where a shared link points. Anything malformed is ignored. */
  restore(text: string): boolean {
    const q = new URLSearchParams(text), list = (k: string) => (q.get(k) ?? '').split(','), ok = (v: number[], c: number) => v.length === c && v.every((x) => Number.isFinite(x) && Math.abs(x) < 400);
    if (q.get('walls') === 'low') this.setLow(true);
    if (q.get('furniture') === 'off') this.setFurniture(false);
    if (q.has('photo')) { const id = q.get('photo')!, i = id.length >= 8 ? this.house.spots.findIndex((s) => s.photo.endsWith(id)) : -1; if (i >= 0) { this.photo(i); return true; } }
    if (q.has('walk')) {
      const [id, ...rest] = list('walk'), v = rest.map(Number), l = this.house.levels.findIndex((x) => x.id === id);
      if (l >= 0 && ok(v, 4)) { const a = rad(v[2]); this.stand(l, [v[0], v[1]], [v[0] + Math.sin(a), v[1] + Math.cos(a)], clamp(rad(v[3]), -1.3, 1.3)); return true; }
    }
    for (const k of ['outside', 'floor']) if (q.has(k)) {
      const a = list(k), view = k === 'floor' ? a.shift()! : 'outside', v = a.map(Number);
      if (view !== 'outside' && !this.house.levels.some((l) => l.id === view)) continue;
      this.show(view, true);
      if (ok(v, 6)) { this.camera.position.set(v[0], v[2], -v[1]); this.orbit.target.set(v[3], v[5], -v[4]); this.orbit.update(); }
      return true;
    }
    return false;
  }

  // ---- views -----------------------------------------------------------------------------------

  private above(i: number): [THREE.Vector3, THREE.Vector3] {
    const lv = this.house.levels[i], pts = lv.rooms.flatMap((r) => r.poly), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const span = Math.max(Math.max(...ys) - Math.min(...ys), (Math.max(...xs) - Math.min(...xs)) / Math.min(1.4, this.camera.aspect));
    const d = span * 1.27;
    return [toWorld([cx, cy - d * 0.42, lv.z + d]), toWorld([cx, cy - 1, lv.z])];
  }

  private applyLift() {
    const e = this.lift * this.lift * (3 - 2 * this.lift);
    this.built.roof.position.y = e * 45;
    this.built.roof.visible = e < 0.98;
  }

  private walkFov = 70;
  private look() {
    const c = Math.cos(this.pitch);
    this.camera.position.set(this.walker.x, this.camY, -this.walker.y);
    this.camera.lookAt(this.walker.x + Math.sin(this.yaw) * c, this.camY + Math.sin(this.pitch), -(this.walker.y + Math.cos(this.yaw) * c));
    // By day a window is a dark mirror from the yard and nearly nothing from indoors.
    this.tint(this.out);
    this.dirty = true; this.onmove?.();
  }
  private get out() { const r = this.walker.room; return !this.onFoot || !r; }
  private tint(out: boolean) { const g = this.glass; if (g.userData.out === out) return; g.userData.out = out; g.color.set(out ? 0x2a3640 : 0xb9ccd6); g.opacity = out ? 0.62 : 0.1; g.metalness = out ? 0.5 : 0.1; }
  private eyeZ?: number;
  private get camY() { return this.eyeZ ?? this.walker.z + EYE; }

  private stepAside() { const p = this.camera.position, t = this.orbit.target; if (this.onFoot) this.built.clearing(); else this.built.clearing([p.x, -p.z], [t.x, -t.z]); }

  /** What belongs on screen in this view: pins, room names, ruler, window tint. */
  private refresh() {
    const lv = this.house.levels.findIndex((l) => l.id === this.view);
    this.pins.forEach((p) => {
      const { level, outside } = p.userData;
      p.scale.setScalar(this.view === 'walk' ? 0.9 : 2.4);
      p.visible = !this.measuring && this.view !== 'photo' && (this.view === 'outside' ? outside : this.view === 'walk' ? true : level === lv);
    });
    const r = this.walker.room;
    if (this.sign) { this.sign.visible = !this.measuring && (this.view === 'outside' || (this.view === 'walk' && (!r || !!r.outdoor))); const k = this.view === 'outside' ? 7 : 2.6; this.sign.scale.set(k, k / 4, 1); this.sign.position.copy(this.signAt[this.view === 'outside' ? 1 : 0]); }
    this.tagHost.hidden = lv < 0; this.tags.forEach((t) => (t.el.hidden = t.level !== this.view));
    if (!this.onFoot) this.tint(lv < 0);
    this.dirty = true;
  }

  // ---- doors, feet, frames ---------------------------------------------------------------------

  private nearDoor(d: Built['doors'][number]) { return d.level === this.walker.level && Math.hypot(d.at[0] - this.walker.x, d.at[1] - this.walker.y) < 3.6; }
  private setDoor(d: Built['doors'][number], open: number) { d.open = open; d.pivot.rotation.y = d.pivot.userData.shut + d.turn * open; this.dirty = true; }
  /** Closed doors swing out of the way as someone walks up. */
  private swingDoors(dt: number) {
    for (const d of this.built.doors) {
      if (d.fixed) continue;
      const near = this.nearDoor(d) ? 1 : 0;
      if (d.open !== near) this.setDoor(d, this.calm ? near : clamp(d.open + Math.sign(near - d.open) * dt * 2.2, 0, 1));
    }
  }

  private step(dt: number) {
    this.swingDoors(dt);
    const k = this.keys, fast = k.has('shift') ? 2 : 1;
    let f = +(k.has('w') || k.has('arrowup')) - +(k.has('s') || k.has('arrowdown')), s = +k.has('d') - +k.has('a');
    const turn = +(k.has('arrowright') || k.has('e')) - +(k.has('arrowleft') || k.has('q'));
    this.yaw += turn * dt * 1.8;
    let dx = 0, dy = 0;
    if (f || s) {
      this.path = [];
      const l = Math.hypot(f, s), v = (6.5 * fast * dt) / l;
      dx = (Math.sin(this.yaw) * f + Math.cos(this.yaw) * s) * v; dy = (Math.cos(this.yaw) * f - Math.sin(this.yaw) * s) * v;
    } else if (this.path.length) {
      const gx = this.path[0][0] - this.walker.x, gy = this.path[0][1] - this.walker.y, d = Math.hypot(gx, gy), v = Math.min(d, 9 * dt);
      if (d < 0.25) this.path.shift(); else { dx = (gx / d) * v; dy = (gy / d) * v; }
    }
    if ((dx || dy) && !this.walker.move(dx, dy)) this.path = [];
    const want = this.walker.z + EYE, from = this.eyeZ ?? want;
    this.eyeZ = Math.abs(want - from) > 6 ? want : from + (want - from) * Math.min(1, dt * 9);
    if (dx || dy || turn || Math.abs(want - this.eyeZ) > 0.002) this.look();
    const id = this.walker.room?.id;
    if (id !== this.lastRoom) { this.lastRoom = id; this.refresh(); this.onchange?.(); }
  }

  private spin(dt: number) {
    const k = this.keys, h = +k.has('arrowright') - +k.has('arrowleft'), v = +k.has('arrowup') - +k.has('arrowdown'), z = +(k.has('-') || k.has('_')) - +(k.has('=') || k.has('+'));
    if (!h && !v && !z) return;
    this.fly = undefined;
    const s = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.orbit.target));
    s.theta += h * dt * 1.2; s.phi = clamp(s.phi - v * dt * 0.8, 0.05, 1.5); s.radius = clamp(s.radius * (1 + z * dt * 1.2), 12, 170);
    this.camera.position.setFromSpherical(s).add(this.orbit.target); this.dirty = true;
  }

  private tick(t: number) {
    const gap = t - this.last, dt = Math.min(0.1, gap / 1000); this.last = t;
    if (this.lift !== this.liftTo) {
      this.lift = this.calm ? this.liftTo : clamp(this.lift + Math.sign(this.liftTo - this.lift) * dt * 1.1, 0, 1);
      this.applyLift(); this.dirty = true; if (this.lift === this.liftTo) this.renderer.shadowMap.needsUpdate = true;
    }
    if (this.fly) {
      const f = this.fly; f.k = Math.min(1, f.k + dt / 1.1);
      const e = f.k * f.k * (3 - 2 * f.k);
      this.camera.position.lerpVectors(f.p0, f.p1, e); this.orbit.target.lerpVectors(f.t0, f.t1, e);
      if (f.k === 1) this.fly = undefined;
      this.dirty = true;
    }
    if (this.view === 'walk') this.step(dt); else if (this.view !== 'photo') { this.spin(dt); this.orbit.update(); }
    if (!this.dirty) { this.frames = 0; this.slow = 0; return; }
    this.dirty = false;
    this.paint(); this.pace(gap);
  }

  /** Trade sharpness for speed on a slow device: after a run of late frames, draw fewer pixels. */
  private pace(gap: number) {
    if (++this.frames < 4 || gap > 400) return;
    this.slow = this.slow * 0.9 + gap * 0.1;
    if (this.frames < 24 || this.slow < 30 || this.ratio <= 0.6) return;
    this.ratio = Math.max(0.6, this.ratio * 0.75); this.frames = 0; this.slow = 0;
    this.renderer.setPixelRatio(this.ratio); this.dirty = true;
  }

  private paint() {
    this.renderer.render(this.scene, this.camera);
    if (!this.tagHost.hidden) this.placeTags();
    if (this.marks.length) this.placeRuler();
  }

  /** Draw now, for scripts and screenshots. */
  draw() { this.renderer.shadowMap.needsUpdate = true; this.paint(); }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.el;
    if (!w || !h) return;
    this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (this.view === 'photo') this.fit(this.house.spots[this.spot]);
    this.renderer.shadowMap.needsUpdate = true; this.dirty = true;
  }

  // ---- hands -----------------------------------------------------------------------------------

  private pointer() {
    const c = this.renderer.domElement; let from: [number, number] | null = null, moved = 0; const down = new Set<number>();
    c.style.touchAction = 'none';
    c.addEventListener('pointerdown', (e) => { this.fly = undefined; down.add(e.pointerId); from = [e.clientX, e.clientY]; moved = down.size > 1 ? 99 : 0; if (this.onFoot) c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', (e) => {
      if (!from) return;
      const dx = e.clientX - from[0], dy = e.clientY - from[1]; from = [e.clientX, e.clientY]; moved += Math.abs(dx) + Math.abs(dy);
      if (!this.onFoot || down.size > 1) return;
      // Dragging away from a photo carries on from there on foot.
      if (this.view === 'photo') { if (moved < 12) return; this.show('walk'); }
      this.yaw -= dx * 0.0045; this.pitch = clamp(this.pitch + dy * 0.0045, -1.3, 1.3); this.look();
    });
    const up = (e: PointerEvent) => { if (e.type === 'pointerup' && from && moved < 8 && down.size === 1) this.tap(e.clientX, e.clientY); down.delete(e.pointerId); if (!down.size) from = null; };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => { if (this.view !== 'walk') return; e.preventDefault(); this.walkFov = clamp(this.walkFov + e.deltaY * 0.03, 35, 85); this.camera.fov = this.walkFov; this.camera.updateProjectionMatrix(); this.dirty = true; }, { passive: false });
  }

  private tap(px: number, py: number) {
    const b = this.renderer.domElement.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((px - b.left) / b.width) * 2 - 1, 1 - ((py - b.top) / b.height) * 2), this.camera);
    // Three.js still tests hidden things, and things sliced off by "Low walls".
    const seen = (o: THREE.Object3D | null): boolean => !o || (o.visible && seen(o.parent));
    const hits = ray.intersectObjects([this.built.root, ...this.pins, ...(this.sign ? [this.sign] : [])], true).filter((h) => seen(h.object) && !(h.object.name.endsWith('|c') && this.cut.distanceToPoint(h.point) < 0));
    const solid = hits.find((h) => !/:(glass|screen|edge|blob|cap)|site:tree/.test(h.object.name));
    if (this.measuring) { if (solid?.face) this.mark(solid.point, solid.face.normal.clone().transformDirection(solid.object.matrixWorld)); return; }
    if (solid?.object === this.sign && this.entry) { this.through(this.entry); return; }
    if (solid?.object instanceof THREE.Sprite) { this.photo(solid.object.userData.i); return; }
    // The first thing hit is a door, glass and all: walk through it. From outside, that means going in.
    const door = hits.length ? this.built.doors.find((d) => d.pivot === hits.find((h) => !/:(edge|blob|cap)|site:tree/.test(h.object.name))?.object.parent) : undefined;
    if (door && (this.view === 'walk' || (this.view === 'outside' && door.level === 0))) { this.through(door); return; }
    if (this.view !== 'walk' || !solid?.face) return;
    const p = solid.point, n = solid.face.normal.clone().transformDirection(solid.object.matrixWorld);
    if (n.dot(ray.ray.direction) > 0) n.negate();
    if (n.y < -0.5 || p.y > this.walker.z + 9) return;
    // Stairs are climbed, or come down, in one go. Already on them: whichever way the tap points.
    const w = this.walker, on = w.flight([w.x, w.y], w.z), fl = on ?? w.flight([p.x, -p.z], p.y) ?? (w.level > 0 && p.y < w.z - 1.5 ? w.flight() : undefined);
    if (fl) {
      const dir = ray.ray.direction, up = on ? dir.x * (fl.head[0] - fl.foot[0]) - dir.z * (fl.head[1] - fl.foot[1]) > 0 : w.level === fl.from;
      this.path = [...(on ? [] : route(w, up ? fl.foot : fl.head)), up ? fl.head : fl.foot];
      return;
    }
    // On the floor, go there. At furniture or a wall, walk up to it and stop short.
    const dx = p.x - this.walker.x, dy = -p.z - this.walker.y, d = Math.hypot(dx, dy) || 1, short = solid.object.name.startsWith('furniture') ? Math.max(0, d - 2.5) / d : 1, off = n.y > 0.7 ? 0 : 1.4;
    this.path = route(this.walker, [this.walker.x + dx * short + n.x * off, this.walker.y + dy * short - n.z * off]);
  }

  /** Walk through a door to the other side of it. */
  private through(d: Built['doors'][number]) {
    if (this.view === 'outside') {
      const c = this.camera.position, side = Math.sign((c.x - d.at[0]) * d.n[0] + (-c.z - d.at[1]) * d.n[1]) || 1;
      this.stand(d.level, [d.at[0] + d.n[0] * side * 6, d.at[1] + d.n[1] * side * 6], d.at);
    }
    const w = this.walker, side = Math.sign((w.x - d.at[0]) * d.n[0] + (w.y - d.at[1]) * d.n[1]) || 1;
    this.path = route(w, [d.at[0] - d.n[0] * side * 4.5, d.at[1] - d.n[1] * side * 4.5]);
  }


  private keyboard() {
    const c = this.renderer.domElement, used = /^(w|a|s|d|q|e|shift|[-_=+]|arrow(up|down|left|right))$/;
    c.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase(); if (!used.test(k) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (this.view === 'photo') { if (!k.startsWith('arrow')) return; this.show('walk'); }
      e.preventDefault(); this.keys.add(k);
    });
    c.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    c.addEventListener('blur', () => this.keys.clear());
  }

  // ---- ruler -----------------------------------------------------------------------------------

  private mark(p: THREE.Vector3, n: THREE.Vector3) {
    if (this.marks.length === 2) this.clearRuler();
    this.marks.push({ p: p.clone(), n });
    const dot = (at: THREE.Vector3) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: 0xb52126, depthTest: false })); m.position.copy(at); m.renderOrder = 9; m.userData.dot = true; this.ruler.add(m); };
    if (this.marks.length === 1) { dot(p); this.onmeasure?.('', 1); this.dirty = true; return; }
    const [a, b] = this.marks, span = b.p.clone().sub(a.p), facing = Math.abs(a.n.dot(b.n)) > 0.98 && Math.abs(span.dot(a.n)) > 0.1;
    // Two parallel surfaces: the square distance between them, whatever two points were tapped.
    const end = facing ? a.p.clone().addScaledVector(a.n, span.dot(a.n)) : b.p.clone(); b.p.copy(end);
    dot(end);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a.p, end]), new THREE.LineBasicMaterial({ color: 0xb52126, depthTest: false })); line.renderOrder = 9; this.ruler.add(line);
    const text = feet(a.p.distanceTo(end));
    this.rulerTag.textContent = text; this.rulerTag.hidden = false; this.dirty = true;
    this.onmeasure?.(text, 2);
  }
  private placeRuler() {
    const size = (p: THREE.Vector3) => this.camera.position.distanceTo(p) * Math.tan(rad(this.camera.fov) / 2) * 0.012;
    let grew = false;
    for (const m of this.ruler.children) if (m.userData.dot) { const s = size(m.position); if (Math.abs(m.scale.x - s) > s * 0.02) { m.scale.setScalar(s); grew = true; } }
    if (grew) this.renderer.render(this.scene, this.camera);
    if (this.marks.length === 2) this.pinTo(this.rulerTag, this.marks[0].p.clone().add(this.marks[1].p).multiplyScalar(0.5));
  }
  clearRuler() { this.marks = []; this.ruler.clear(); this.rulerTag.hidden = true; this.dirty = true; this.onmeasure?.('', 0); }

  private pinTo(el: HTMLElement, p: THREE.Vector3): [number, number] | null {
    const v = p.project(this.camera), on = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05;
    el.style.visibility = on ? '' : 'hidden';
    if (!on) return null;
    const x = ((v.x + 1) / 2) * this.el.clientWidth, y = ((1 - v.y) / 2) * this.el.clientHeight;
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    return [x, y];
  }

  // ---- pins and names --------------------------------------------------------------------------

  private makePins() {
    const el = document.createElement('canvas'); el.width = el.height = 96; const c = el.getContext('2d')!;
    c.fillStyle = '#fff'; c.beginPath(); c.arc(48, 48, 46, 0, 7); c.fill(); c.fillStyle = '#b52126'; c.beginPath(); c.arc(48, 48, 41, 0, 7); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.roundRect(22, 34, 52, 34, 6); c.roundRect(37, 27, 22, 12, 4); c.fill(); c.fillStyle = '#b52126'; c.beginPath(); c.arc(48, 51, 11, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(48, 51, 6, 0, 7); c.fill();
    const map = new THREE.CanvasTexture(el); map.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map, toneMapped: false });
    this.house.spots.forEach((s, i) => {
      const level = this.house.levels.findIndex((l) => l.id === s.level), p = new THREE.Sprite(mat), lv = this.house.levels[level];
      const probe = new Walker(this.house); probe.place(level, s.at);
      p.position.copy(toWorld([...s.at, probe.z + 1.6])); p.scale.setScalar(1.15); p.name = 'pin';
      p.userData = { i, level, outside: !probe.room }; if (!lv) return;
      this.pins.push(p); this.scene.add(p);
    });
  }

  /** "Step inside", over the front door, for anyone looking at the house from outdoors. */
  private makeSign() {
    this.entry = this.built.doors.find((d) => d.wall === this.house.entry);
    if (!this.entry) return;
    const el = document.createElement('canvas'); el.width = 512; el.height = 128; const c = el.getContext('2d')!, map = new THREE.CanvasTexture(el); map.colorSpace = THREE.SRGBColorSpace;
    const draw = () => { c.clearRect(0, 0, 512, 128); c.fillStyle = '#fff'; c.beginPath(); c.roundRect(2, 2, 508, 124, 62); c.fill(); c.fillStyle = '#b52126'; c.beginPath(); c.roundRect(10, 10, 492, 108, 54); c.fill(); c.fillStyle = '#fff'; c.font = '700 62px Gabarito, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Step inside', 256, 68); map.needsUpdate = true; this.dirty = true; };
    draw(); document.fonts?.ready.then(draw);
    const { at, n, level } = this.entry, lv = this.house.levels[level], out = [1, -1].find((s) => { const r = roomAt(lv, [at[0] + n[0] * s * 1.5, at[1] + n[1] * s * 1.5]); return !r || r.outdoor; }) ?? 1;
    this.sign = new THREE.Sprite(new THREE.SpriteMaterial({ map, toneMapped: false })); this.sign.name = 'pin';
    // On foot it hangs on the door; from the street it stands clear of the porch posts.
    this.signAt = [0.8, 9].map((d) => toWorld([at[0] + n[0] * out * d, at[1] + n[1] * out * d, lv.z + 5.2])); this.scene.add(this.sign);
  }

  /** Room names over the floor views. The page's room list is the version for keyboards and screen readers. */
  private makeTags() {
    this.tagHost.className = 'tour-tags'; this.tagHost.setAttribute('aria-hidden', 'true'); this.rulerTag.className = 'tour-ruler'; this.rulerTag.hidden = true;
    for (const l of this.house.levels) for (const r of l.rooms) {
      if (r.minor || r.solid || r.void) continue;
      const b = document.createElement('button'), [x0, y0, x1, y1] = roomRect(r); b.type = 'button'; b.tabIndex = -1;
      const n = document.createElement('b'), s = document.createElement('span'); n.textContent = r.name; s.textContent = roomSize(r); b.append(n, s);
      b.onclick = () => this.enter(l.id, r.id);
      this.tagHost.append(b); this.tags.push({ el: b, level: l.id, at: toWorld([(x0 + x1) / 2, (y0 + y1) / 2, l.z + (r.z ?? 0)]), size: polyArea(r.poly) });
    }
    this.tags.sort((a, b) => b.size - a.size);
    this.el.append(this.tagHost, this.rulerTag);
  }
  private placeTags() {
    const kept: [number, number, number, number][] = [];
    for (const t of this.tags) {
      if (t.level !== this.view) continue;
      const q = this.pinTo(t.el, t.at.clone()); if (!q) continue;
      const w = t.el.offsetWidth / 2 + 2, h = t.el.offsetHeight / 2 + 1, b: [number, number, number, number] = [q[0] - w, q[1] - h, q[0] + w, q[1] + h];
      // Bigger rooms keep their names when two would collide.
      if (kept.some((k) => b[0] < k[2] && b[2] > k[0] && b[1] < k[3] && b[3] > k[1])) t.el.style.visibility = 'hidden'; else kept.push(b);
    }
  }
}
