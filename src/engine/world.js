import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { N8AOPass } from 'n8ao';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { BY_ID, buildItem, windowGlass } from '../data/catalog.js';
import { floorMaps, wallMaps, skyTexture } from './textures.js';

const HI_DPR = () => Math.min(devicePixelRatio || 1, 1.5);

const SNAP = 0.05;
const snap = (v) => Math.round(v / SNAP) * SNAP;
const WALL_ROT = { back: 0, front: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 };

export class World {
  constructor(container) {
    this.container = container;
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(HI_DPR());
    r.shadowMap.enabled = true;
    // shadows only change when the scene does, not when the camera moves
    r.shadowMap.autoUpdate = false;
    r.shadowMap.needsUpdate = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 0.95;
    container.appendChild(r.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
    this.camera.position.set(7.5, 6.8, 8.5);

    const c = (this.controls = new OrbitControls(this.camera, r.domElement));
    c.enableDamping = true;
    c.dampingFactor = 0.08;
    c.maxPolarAngle = Math.PI * 0.46;
    c.minDistance = 2.5;
    c.maxDistance = 24;
    c.target.set(0, 0.7, 0);
    c.autoRotateSpeed = 0.8;

    const pmrem = new THREE.PMREMGenerator(r);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    this.hemi = new THREE.HemisphereLight(0xfff6ec, 0x8a7f99, 1.0);
    this.scene.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight(0xfff1dc, 2.2));
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.015;
    sun.shadow.radius = 6;
    sun.shadow.blurSamples = 16;
    this.scene.add(sun, sun.target);

    this.pool = [];
    for (let i = 0; i < 8; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 5, 2);
      this.pool.push(l);
      this.scene.add(l);
    }

    this.roomGroup = new THREE.Group();
    this.itemGroup = new THREE.Group();
    this.scene.add(this.roomGroup, this.itemGroup);
    this.grid = new THREE.GridHelper(80, 80, 0xb4b6ba, 0xc4c6ca);
    this.grid.position.y = -0.451;
    this.grid.material.transparent = true;
    this.grid.material.opacity = 0.5;
    // soft shadow of the model on the backdrop
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.16 }));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.y = -0.452;
    this.ground.receiveShadow = true;
    this.scene.add(this.grid, this.ground);

    this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
    // ambient occlusion: soft contact shadows in corners, under and between objects
    this.ao = new N8AOPass(this.scene, this.camera, 1, 1);
    // half-resolution AO with depth-aware upscaling: nearly the same look at a quarter of the cost
    this.ao.setQualityMode?.('Medium');
    Object.assign(this.ao.configuration, { aoRadius: 0.6, distanceFalloff: 0.6, intensity: 2.6, denoiseRadius: 10, gammaCorrection: false, halfRes: true });
    this.composer.addPass(this.ao);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.45, 1.35);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.items = new Map(); // uid -> { rec, def, obj, box }
    this.walls = [];
    this.ctx = {};
    this.night = false;
    this.quality = 'high';
    this.room = { w: 4, d: 4, h: 2.8 };
    this.raycaster = new THREE.Raycaster();
    this.time = 0;
    this.cursors = new Map();
    this.clock = new THREE.Clock();
    this.selHelper = new THREE.Box3Helper(new THREE.Box3(), 0x4c8dff);
    this.selHelper.visible = false;
    this.scene.add(this.selHelper);

    this.resize();
    new ResizeObserver(() => this.resize()).observe(container);
    this.setNight(false);
    // render on demand: only when the camera, the scene or an animation changed
    this._dirty = true;
    this._dprScale = 1;
    this._frameTimes = [];
    this.controls.addEventListener('start', () => (this._orbiting = true));
    this.controls.addEventListener('end', () => (this._orbiting = false));
    for (const ev of ['pointerdown', 'pointerup', 'keyup']) addEventListener(ev, () => this.invalidate(), true);
    this.renderer.setAnimationLoop(() => this.frame());
  }

  /** Asks for a new frame; shadows are redrawn too unless only the view changed. */
  invalidate(shadows = true) {
    this._dirty = true;
    if (shadows) this.renderer.shadowMap.needsUpdate = true;
  }

  resize() {
    this.invalidate(false);
    const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setQuality(q) {
    this.quality = q;
    this.renderer.shadowMap.enabled = q !== 'low';
    this._dprScale = 1;
    this.renderer.setPixelRatio(q === 'low' ? 1 : HI_DPR());
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.resize();
    this.scene.traverse((o) => o.material && (o.material.needsUpdate = true));
  }

  // ---------- Room ----------
  setRoom(room) {
    this.invalidate();
    this.room = { ...room };
    const g = this.roomGroup;
    g.children.forEach((m) => m.geometry?.dispose());
    g.clear();
    const { w, d, h } = room;

    const fm = floorMaps(room.floor || 'oak');
    const rep = (t, x, y) => { const c = t.clone(); c.repeat.set(x, y); c.needsUpdate = true; return c; };
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), new THREE.MeshStandardMaterial({ map: rep(fm.map, w / 2, d / 2), normalMap: rep(fm.normalMap, w / 2, d / 2), roughnessMap: rep(fm.roughnessMap, w / 2, d / 2), roughness: 1, normalScale: new THREE.Vector2(0.8, 0.8) }));
    floor.position.y = -0.05;
    floor.receiveShadow = true;
    floor.userData.floor = true;
    g.add(floor);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.45, d + 0.24), new THREE.MeshStandardMaterial({ color: 0xe6e4e0, roughness: 0.9 }));
    slab.position.y = -0.226;
    slab.receiveShadow = true;
    this.slab = slab;
    g.add(slab);

    this.walls = [];
    const defs = [
      { key: 'back', size: [w + 0.24, h, 0.12], pos: [0, h / 2, -d / 2 - 0.06], n: [0, 0, 1], p: [0, 0, -d / 2], len: w + 0.24 },
      { key: 'front', size: [w + 0.24, h, 0.12], pos: [0, h / 2, d / 2 + 0.06], n: [0, 0, -1], p: [0, 0, d / 2], len: w + 0.24 },
      { key: 'left', size: [0.12, h, d], pos: [-w / 2 - 0.06, h / 2, 0], n: [1, 0, 0], p: [-w / 2, 0, 0], len: d },
      { key: 'right', size: [0.12, h, d], pos: [w / 2 + 0.06, h / 2, 0], n: [-1, 0, 0], p: [w / 2, 0, 0], len: d },
    ];
    const wm = wallMaps(room.wallStyle || 'paint');
    for (const wd of defs) {
      const rx = wd.len / 2.2, ry = h / 2.2;
      const m = new THREE.MeshStandardMaterial({ color: room.wall || '#f3efe7', map: rep(wm.map, rx, ry), normalMap: rep(wm.normalMap, rx, ry), roughnessMap: rep(wm.roughnessMap, rx, ry), roughness: 1, normalScale: new THREE.Vector2(0.5, 0.5) });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...wd.size), m);
      mesh.position.set(...wd.pos);
      mesh.receiveShadow = true;
      mesh.userData.wall = wd.key;
      const stub = new THREE.Mesh(new THREE.BoxGeometry(wd.size[0], 0.16, wd.size[2]), m);
      stub.position.set(wd.pos[0], 0.08, wd.pos[2]);
      stub.visible = false;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(wd.size[0] === 0.12 ? 0.02 : wd.size[0] - 0.24, 0.08, wd.size[0] === 0.12 ? wd.size[2] : 0.02), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }));
      trim.position.set(wd.p[0] + wd.n[0] * 0.01, 0.04, wd.p[2] + wd.n[2] * 0.01);
      g.add(mesh, stub, trim);
      this.walls.push({ ...wd, mesh, stub, trim, normal: new THREE.Vector3(...wd.n), point: new THREE.Vector3(...wd.p), hidden: false });
    }

    const s = Math.max(w, d) / 2 + 1.5;
    Object.assign(this.sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 0.5, far: 40 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.position.set(-w * 0.4 - 2, h + 7, d * 0.5 + 4);
    this.sun.target.position.set(0, 0, 0);

    const fit = Math.max(w, d);
    this.controls.maxDistance = fit * 3 + 6;
    // keep items inside new bounds
    for (const e of this.items.values()) this.clampEntry(e);
  }

  frameRoom(instant = false) {
    const fit = Math.max(this.room.w, this.room.d);
    const dist = fit * 1.55 + 3.2;
    const to = new THREE.Vector3(dist * 0.62, dist * 0.62, dist * 0.72);
    this.animateCamera(to, new THREE.Vector3(0, 0.6, 0), instant);
  }

  topView() {
    const fit = Math.max(this.room.w, this.room.d);
    this.animateCamera(new THREE.Vector3(0.01, fit * 2.1 + 3, fit * 0.55), new THREE.Vector3(0, 0, 0));
  }

  /** Straight-on views: 'front' looks at the back wall, 'side' at the left wall. */
  axisView(which) {
    const fit = Math.max(this.room.w, this.room.d);
    const dist = fit * 1.5 + 3;
    const pos = which === 'side' ? new THREE.Vector3(dist, this.room.h * 0.6, 0.01) : new THREE.Vector3(0.01, this.room.h * 0.6, dist);
    this.animateCamera(pos, new THREE.Vector3(0, this.room.h * 0.4, 0));
  }

  animateCamera(pos, target, instant = false) {
    if (instant) {
      this.camera.position.copy(pos);
      this.controls.target.copy(target);
      this.camAnim = null;
      this.invalidate(false);
      return;
    }
    this.invalidate(false);
    this.camAnim = { p0: this.camera.position.clone(), t0: this.controls.target.clone(), p1: pos, t1: target, k: 0 };
  }

  updateWalls() {
    const cam = this.camera.position;
    let changed = false;
    for (const wl of this.walls) {
      const out = cam.clone().sub(wl.point).dot(wl.normal) < 0.2;
      if (out !== wl.hidden) {
        changed = true;
        wl.hidden = out;
        wl.mesh.visible = !out;
        wl.stub.visible = out;
        wl.trim.visible = !out;
        for (const e of this.items.values()) if (e.rec.wall === wl.key) e.obj.visible = !out;
      }
    }
    if (changed) this.invalidate();
    return changed;
  }

  wallHidden(key) {
    return this.walls.find((w) => w.key === key)?.hidden;
  }

  setNight(night) {
    this.invalidate();
    this.night = night;
    this.scene.background = new THREE.Color(night ? 0x16181c : 0xd4d5d8);
    this.grid.material.opacity = night ? 0.12 : 0.5;
    this.ground.material.opacity = night ? 0.3 : 0.16;
    windowGlass.map = skyTexture(night);
    windowGlass.needsUpdate = true;
    this.hemi.intensity = night ? 0.12 : 0.25;
    this.hemi.color.set(night ? 0x8090ff : 0xfff6ec);
    this.sun.intensity = night ? 0.25 : 2.1;
    this.sun.color.set(night ? 0x8899ff : 0xfff1dc);
    this.scene.environmentIntensity = night ? 0.06 : 0.55;
    if (this.slab) this.slab.material.color.set(night ? 0x55575c : 0xe6e4e0);
    this.bloom.strength = 0.55;
    this.bloom.enabled = night;
    this.refreshLights();
  }

  // ---------- Items ----------
  setContext(ctx) {
    const changed = JSON.stringify(ctx) !== JSON.stringify(this.ctx);
    this.ctx = ctx;
    if (changed) for (const e of [...this.items.values()]) this.rebuild(e);
  }

  createObject(rec) {
    const def = BY_ID[rec.id];
    const obj = buildItem(def, rec.c ?? def.col, this.ctx);
    obj.userData.uid = rec.uid;
    obj.position.set(rec.x, rec.y, rec.z);
    obj.rotation.y = rec.rot || 0;
    return obj;
  }

  addItem(rec) {
    const def = BY_ID[rec.id];
    if (!def) return null;
    const obj = this.createObject(rec);
    this.itemGroup.add(obj);
    const e = { rec, def, obj, box: new THREE.Box3() };
    this.items.set(rec.uid, e);
    this._countAnimated();
    if (rec.wall && this.wallHidden(rec.wall)) obj.visible = false;
    this.updateBox(e);
    this.refreshLights();
    return e;
  }

  rebuild(e) {
    this.itemGroup.remove(e.obj);
    e.obj = this.createObject(e.rec);
    this.itemGroup.add(e.obj);
    if (e.rec.wall && this.wallHidden(e.rec.wall)) e.obj.visible = false;
    this.updateBox(e);
    this.refreshLights();
  }

  removeItem(uid) {
    const e = this.items.get(uid);
    if (!e) return;
    this.itemGroup.remove(e.obj);
    this.items.delete(uid);
    this._countAnimated();
    this.invalidate();
    this.refreshLights();
  }

  clearItems() {
    for (const uid of [...this.items.keys()]) this.removeItem(uid);
  }

  // Make the world match a list of item records (used for load, undo, live sync)
  syncItems(recs) {
    const keep = new Set(recs.map((r) => r.uid));
    for (const uid of [...this.items.keys()]) if (!keep.has(uid)) this.removeItem(uid);
    for (const rec of recs) {
      const e = this.items.get(rec.uid);
      if (!e) { this.addItem(rec); continue; }
      const looksChanged = e.rec.id !== rec.id || (e.rec.c ?? null) !== (rec.c ?? null);
      e.rec = rec;
      if (looksChanged) { this.rebuild(e); continue; }
      e.obj.position.set(rec.x, rec.y, rec.z);
      e.obj.rotation.y = rec.rot || 0;
      e.obj.visible = !(rec.wall && this.wallHidden(rec.wall));
      this.updateBox(e);
    }
    this.refreshLights();
  }

  _countAnimated() {
    this._animated = [...this.items.values()].some((e) => e.def.tick);
  }

  updateBox(e) {
    this.invalidate();
    e.obj.updateMatrixWorld(true);
    e.box.setFromObject(e.obj);
  }

  clampEntry(e) {
    const { w, d, h } = this.room;
    if (e.def.mount === 'wall') {
      const r = e.rec;
      if (r.wall === 'back') { r.z = -d / 2; r.x = Math.max(-w / 2 + 0.3, Math.min(w / 2 - 0.3, r.x)); }
      if (r.wall === 'front') { r.z = d / 2; r.x = Math.max(-w / 2 + 0.3, Math.min(w / 2 - 0.3, r.x)); }
      if (r.wall === 'left') { r.x = -w / 2; r.z = Math.max(-d / 2 + 0.3, Math.min(d / 2 - 0.3, r.z)); }
      if (r.wall === 'right') { r.x = w / 2; r.z = Math.max(-d / 2 + 0.3, Math.min(d / 2 - 0.3, r.z)); }
      r.y = Math.min(r.y, h - 0.4);
      e.obj.position.set(r.x, r.y, r.z);
      this.updateBox(e);
      return;
    }
    this.updateBox(e);
    const shift = this.fitShift(e.box, w, d);
    e.rec.x += shift.x; e.rec.z += shift.z;
    e.obj.position.set(e.rec.x, e.rec.y, e.rec.z);
    this.updateBox(e);
  }

  fitShift(box, w, d) {
    const s = { x: 0, z: 0 };
    if (box.max.x - box.min.x >= w) s.x = -(box.min.x + box.max.x) / 2;
    else if (box.min.x < -w / 2) s.x = -w / 2 - box.min.x;
    else if (box.max.x > w / 2) s.x = w / 2 - box.max.x;
    if (box.max.z - box.min.z >= d) s.z = -(box.min.z + box.max.z) / 2;
    else if (box.min.z < -d / 2) s.z = -d / 2 - box.min.z;
    else if (box.max.z > d / 2) s.z = d / 2 - box.max.z;
    return s;
  }

  refreshLights() {
    const lit = [...this.items.values()].filter((e) => e.def.light && e.obj.parent);
    this.pool.forEach((l, i) => {
      const e = lit[i];
      if (!e) { l.intensity = 0; return; }
      const L = e.def.light;
      e.obj.updateMatrixWorld(true);
      l.position.copy(e.obj.localToWorld(new THREE.Vector3(0, L.y, L.z || 0)));
      l.color.set(L.tint ? (e.rec.c ?? e.def.col) : L.color);
      l.intensity = L.power * (this.night ? 1.6 : 0.4);
    });
  }

  // ---------- Picking & placement ----------
  ndc(clientX, clientY) {
    const r = this.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  }

  pick(ndc) {
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.itemGroup.children, true);
    for (const h of hits) {
      let o = h.object, visible = true;
      while (o && o.userData.uid == null) { if (!o.visible) visible = false; o = o.parent; }
      if (o && o.visible && visible) return o.userData.uid;
    }
    return null;
  }

  floorPoint(ndc) {
    this.raycaster.setFromCamera(ndc, this.camera);
    const p = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p) ? p : null;
  }

  surfaceTop(x, z, exclude) {
    const targets = [];
    for (const e of this.items.values()) if (e.def.surface && !exclude.has(e.rec.uid)) targets.push(e.obj);
    if (!targets.length) return 0;
    this.raycaster.set(new THREE.Vector3(x, 10, z), new THREE.Vector3(0, -1, 0));
    const hit = this.raycaster.intersectObjects(targets, true).find((h) => h.face && h.face.normal.y > 0.5);
    return hit ? hit.point.y : 0;
  }

  // Position `obj` for item `def` under the pointer. Returns placement or null.
  placeAt(obj, def, ndc, rot, exclude = new Set()) {
    this.invalidate();
    const { w, d, h } = this.room;
    if (def.mount === 'wall') {
      this.raycaster.setFromCamera(ndc, this.camera);
      const meshes = this.walls.filter((wl) => !wl.hidden).map((wl) => wl.mesh);
      const hit = this.raycaster.intersectObjects(meshes, false)[0];
      if (!hit) return null;
      const key = hit.object.userData.wall;
      const y = snap(hit.point.y);
      let x = 0, z = 0;
      if (key === 'back' || key === 'front') { x = snap(hit.point.x); z = key === 'back' ? -d / 2 : d / 2; }
      else { z = snap(hit.point.z); x = key === 'left' ? -w / 2 : w / 2; }
      obj.position.set(x, y, z);
      obj.rotation.y = WALL_ROT[key];
      obj.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(obj);
      // keep it on the wall
      if (key === 'back' || key === 'front') {
        if (box.min.x < -w / 2) x += -w / 2 - box.min.x;
        if (box.max.x > w / 2) x -= box.max.x - w / 2;
      } else {
        if (box.min.z < -d / 2) z += -d / 2 - box.min.z;
        if (box.max.z > d / 2) z -= box.max.z - d / 2;
      }
      let yy = y;
      if (box.min.y < 0.1) yy += 0.1 - box.min.y;
      if (box.max.y > h - 0.02) yy -= box.max.y - (h - 0.02);
      obj.position.set(x, yy, z);
      obj.updateMatrixWorld(true);
      return { x, y: yy, z, rot: WALL_ROT[key], wall: key, valid: true };
    }

    const p = this.floorPoint(ndc);
    if (!p) return null;
    let x = snap(p.x), z = snap(p.z);
    obj.rotation.y = rot;
    obj.position.set(x, 0, z);
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    const s = this.fitShift(box, w, d);
    x += s.x; z += s.z;
    let y = 0;
    if (def.mount === 'surface') y = this.surfaceTop(x, z, exclude);
    obj.position.set(x, y, z);
    obj.updateMatrixWorld(true);
    box.setFromObject(obj);
    return { x, y, z, rot, wall: null, valid: !this.collides(box, def, exclude) };
  }

  collides(box, def, exclude) {
    if (def.flat || def.noCollide) return false;
    const b = box.clone().expandByScalar(-0.02);
    for (const e of this.items.values()) {
      if (exclude.has(e.rec.uid)) continue;
      const o = e.def;
      if (o.flat || o.noCollide || o.mount === 'wall') continue;
      if ((def.seat || def.mount === 'surface') && o.surface) continue;
      if ((o.seat || o.mount === 'surface') && def.surface && e.rec.y > 0.01) continue;
      if (o.seat && def.surface) continue;
      if (b.intersectsBox(e.box)) return true;
    }
    return false;
  }

  // items resting on top of a surface item (they travel with it)
  itemsOn(uid) {
    const base = this.items.get(uid);
    if (!base || !base.def.surface) return [];
    const out = [];
    for (const e of this.items.values()) {
      if (e === base || e.def.mount !== 'surface' || e.rec.y < 0.05) continue;
      const p = e.obj.position;
      if (p.x > base.box.min.x && p.x < base.box.max.x && p.z > base.box.min.z && p.z < base.box.max.z && Math.abs(e.rec.y - base.box.max.y) < 0.9) out.push(e);
    }
    return out;
  }

  showSelection(box, ok = true) {
    const h = this.selHelper;
    if (!box) { if (h.visible) { h.visible = false; this.invalidate(false); } return; }
    const col = ok ? 0x4c8dff : 0xf85149;
    const nb = box.clone().expandByScalar(0.03);
    if (h.visible && h.box.equals(nb) && h.material.color.getHex() === col) return;
    h.box.copy(nb);
    h.material.color.set(col);
    h.visible = true;
    this.invalidate(false);
  }

  project(v) {
    const p = v.clone().project(this.camera);
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height, behind: p.z > 1 };
  }

  // ---------- Friends' cursors (live co-build) ----------
  setCursor(id, name, color, pos) {
    let c = this.cursors.get(id);
    if (!c) {
      const g = new THREE.Group();
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.25, 16), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6 }));
      cone.rotation.x = Math.PI;
      cone.position.y = 0.3;
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.19, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.02;
      const cv = document.createElement('canvas');
      cv.width = 256; cv.height = 64;
      const x = cv.getContext('2d');
      x.fillStyle = color; x.beginPath(); x.roundRect(0, 8, 256, 48, 24); x.fill();
      x.fillStyle = '#fff'; x.font = 'bold 30px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name.slice(0, 14), 128, 33);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false }));
      sp.scale.set(0.8, 0.2, 1);
      sp.position.y = 0.6;
      g.add(cone, ring, sp);
      this.scene.add(g);
      c = { g, cone };
      this.cursors.set(id, c);
    }
    c.target = new THREE.Vector3(pos.x, pos.y || 0, pos.z);
    this.invalidate(false);
  }

  removeCursor(id) {
    const c = this.cursors.get(id);
    if (c) { this.scene.remove(c.g); this.cursors.delete(id); this.invalidate(false); }
  }

  // ---------- Loop ----------
  // ---------- Photoreal render (progressive path tracing) ----------
  async startRender(onProgress) {
    const { WebGLPathTracer, GradientEquirectTexture } = await import('three-gpu-pathtracer');
    if (!this.pt) {
      const pt = (this.pt = new WebGLPathTracer(this.renderer));
      pt.tiles.set(2, 2);
      pt.bounces = 5;
      pt.filterGlossyFactor = 0.5;
      pt.textureSize.set(512, 512); // the detailed models bring ~50 textures; half size keeps warm-up quick
      pt.minSamples = 2;
      pt.renderDelay = 0;
      pt.fadeDuration = 300;
      pt.dynamicLowRes = true;
      pt.rasterizeSceneCallback = () => this.composer.render();
      this.ptEnv = new GradientEquirectTexture(256);
      this.ptGround = new THREE.MeshStandardMaterial({ roughness: 1 });
    }
    const env = this.ptEnv;
    env.topColor.set(this.night ? 0x1a1f2e : 0xffffff);
    env.bottomColor.set(this.night ? 0x0c0d10 : 0x8f8c86);
    env.update();
    this._envBackup = this.scene.environment;
    this._groundBackup = this.ground.material;
    this.ptGround.color.copy(this.scene.background);
    this.ground.material = this.ptGround;
    this.scene.environment = env;
    this._envIntBackup = this.scene.environmentIntensity;
    this.scene.environmentIntensity = this.night ? 0.25 : 1.15;
    this.selHelper.visible = false;
    this.grid.visible = false;
    this.controls.autoRotate = false;
    this.onRenderProgress = onProgress;
    this._ptChange = () => this.pt.updateCamera();
    this.controls.addEventListener('change', this._ptChange);
    this.rendering = true;
    await this.rebuildRenderScene();
  }

  async rebuildRenderScene() {
    if (!this.rendering) return;
    this._ptBusy = true;
    this.scene.updateMatrixWorld(true);
    await new Promise((r) => setTimeout(r, 30));
    this.pt.setScene(this.scene, this.camera);
    this._ptBusy = false;
  }

  stopRender() {
    if (!this.rendering) return;
    this.rendering = false;
    this.scene.environment = this._envBackup;
    this.scene.environmentIntensity = this._envIntBackup;
    this.ground.material = this._groundBackup;
    this.grid.visible = true;
    this.controls.removeEventListener('change', this._ptChange);
    this.invalidate();
  }

  /** Resolves with a PNG of the next finished frame (works while path tracing). */
  grab() { return new Promise((res) => (this._grab = res)); }

  frame() {
    const dt = Math.min(this.clock.getDelta(), 0.1);
    if (this.rendering) {
      this.controls.update();
      if (this.updateWalls()) this.rebuildRenderScene();
      // three-gpu-pathtracer's own compile wait can stall on newer three.js: confirm compilation ourselves
      if (this.pt.isCompiling && !this._ptKick) {
        this._ptKick = true;
        const tracers = [this.pt._pathTracer, this.pt._lowResPathTracer].filter(Boolean);
        Promise.all(tracers.map((t) => this.renderer.compileAsync(t._fsQuad._mesh))).then(() => {
          tracers.forEach((t) => (t._compilePromise = null));
          this._ptKick = false;
        });
      }
      if (!this._ptBusy) {
        this.pt.renderSample();
        this.onRenderProgress?.(Math.floor(this.pt.samples));
      }
      if (this._grab) { this._grab(this.renderer.domElement.toDataURL('image/png')); this._grab = null; }
      return;
    }
    this.time += dt;
    if (this.camAnim) {
      const a = this.camAnim;
      a.k = Math.min(1, a.k + dt * 1.6);
      const k = 1 - Math.pow(1 - a.k, 3);
      this.camera.position.lerpVectors(a.p0, a.p1, k);
      this.controls.target.lerpVectors(a.t0, a.t1, k);
      if (a.k >= 1) this.camAnim = null;
    }
    const moved = this.controls.update() || !!this.camAnim;
    this.updateWalls();
    this.onFrame?.(dt);
    const now = performance.now();
    // clocks, fans and fish only need ~30 frames a second, and nothing at all when there are none
    const animate = (this._animated || this.cursors.size) && now - (this._lastAnim || 0) > 33;
    if (!this._dirty && !moved && !animate) { this._lastDraw = 0; return; }
    if (animate) {
      const adt = Math.min((now - (this._lastAnim || now)) / 1000, 0.1);
      this._lastAnim = now;
      for (const e of this.items.values()) if (e.def.tick) e.def.tick(e.obj, this.time, adt, this);
      for (const c of this.cursors.values()) {
        if (c.target) c.g.position.lerp(c.target, Math.min(1, adt * 10));
        c.cone.position.y = 0.3 + Math.sin(this.time * 4) * 0.04;
      }
    }
    this._dirty = false;
    if (this.quality === 'low') this.renderer.render(this.scene, this.camera);
    else this.composer.render();
    this.adaptResolution(now);
  }

  /** While frames are drawn back to back (orbiting, dragging), lower the resolution if the device can't keep up, and raise it again when it can. */
  adaptResolution(now) {
    if (this.quality === 'low') return;
    const prev = this._lastDraw;
    this._lastDraw = now;
    if (!prev || now - prev > 100) return;
    const ft = this._frameTimes;
    ft.push(now - prev);
    if (ft.length < 40) return;
    const avg = ft.reduce((a, b) => a + b, 0) / ft.length;
    ft.length = 0;
    let s = this._dprScale;
    if (avg > 26 && s > 0.55) s = Math.max(0.55, s - 0.15);
    else if (avg < 18 && s < 1) s = Math.min(1, s + 0.1);
    if (s === this._dprScale) return;
    this._dprScale = s;
    this.renderer.setPixelRatio(HI_DPR() * s);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.resize();
  }

  screenshot() {
    this.renderer.shadowMap.needsUpdate = true;
    const was = this.selHelper.visible;
    this.selHelper.visible = false;
    if (this.quality === 'low') this.renderer.render(this.scene, this.camera);
    else this.composer.render();
    const url = this.renderer.domElement.toDataURL('image/png');
    this.selHelper.visible = was;
    return url;
  }
}
