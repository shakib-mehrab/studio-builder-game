// Mouse / touch: drag items from the store, pick up and move placed items, rotate them.
import * as THREE from 'three';
import { buildItem } from '../data/catalog.js';

const STEP = Math.PI / 4;

export class Interaction {
  constructor(world, hooks) {
    this.w = world;
    this.h = hooks; // { canEdit, onPlace, onMoved, onSelect, onCursor, onInvalid }
    this.placing = null;
    this.moving = null;
    this.selected = null;
    this.lastRot = 0;
    this.lastPointer = null;
    const cv = world.renderer.domElement;
    this.canvas = cv;
    cv.addEventListener('pointerdown', (e) => this.down(e), { capture: true });
    window.addEventListener('pointermove', (e) => this.move(e));
    window.addEventListener('pointerup', (e) => this.up(e));
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // ---------- placing new items ----------
  startPlacing(def, color, viaDrag = false) {
    this.cancel();
    this.select(null);
    const obj = buildItem(def, color ?? def.col, this.w.ctx);
    obj.traverse((m) => {
      if (!m.isMesh) return;
      m.material = m.material.clone();
      m.material.transparent = true;
      m.material.opacity = Math.min(m.material.opacity, 0.65);
      m.material.depthWrite = false;
      m.castShadow = false;
    });
    obj.visible = false;
    this.w.scene.add(obj);
    this.placing = { def, color, obj, rot: def.mount === 'wall' ? 0 : this.lastRot, viaDrag, pl: null, moved: false };
    document.body.classList.add('is-placing');
    if (this.lastPointer && this.lastPointer.overCanvas) this.updateGhost(this.lastPointer.x, this.lastPointer.y);
  }

  updateGhost(cx, cy) {
    const P = this.placing;
    if (!P) return;
    const pl = this.w.placeAt(P.obj, P.def, this.w.ndc(cx, cy), P.rot);
    P.pl = pl;
    P.obj.visible = !!pl;
    if (pl) {
      const box = new THREE.Box3().setFromObject(P.obj);
      this.w.showSelection(box, pl.valid);
    } else this.w.showSelection(null);
  }

  commitPlacing(keep) {
    const P = this.placing;
    if (!P || !P.pl) return;
    if (!P.pl.valid) { this.h.onInvalid?.('That spot is taken. Try somewhere else!'); return; }
    const ok = this.h.onPlace(P.def, P.pl, P.color);
    if (ok && !keep) this.cancel();
  }

  cancel() {
    if (this.placing) {
      this.w.scene.remove(this.placing.obj);
      this.placing = null;
      this.w.showSelection(null);
      document.body.classList.remove('is-placing');
      this.h.onCancel?.();
    }
  }

  // ---------- selection ----------
  select(uid) {
    this.selected = uid;
    const e = uid && this.w.items.get(uid);
    this.w.showSelection(e ? e.box : null);
    this.h.onSelect?.(uid);
  }

  tick() {
    if (this.selected && !this.moving) {
      const e = this.w.items.get(this.selected);
      if (!e) return this.select(null);
      if (e.def.tick) this.w.updateBox(e);
      this.w.showSelection(e.obj.visible ? e.box : null);
    }
  }

  // ---------- pointer ----------
  down(e) {
    const editable = this.h.canEdit();
    if (e.button === 2) { if (this.placing) { this.cancel(); e.stopImmediatePropagation(); } return; }
    if (e.button !== 0) return;
    this.downAt = { x: e.clientX, y: e.clientY };
    if (this.placing) {
      this.w.controls.enabled = false;
      this.updateGhost(e.clientX, e.clientY);
      this.commitPlacing(e.shiftKey);
      return;
    }
    if (!editable) return;
    const uid = this.w.pick(this.w.ndc(e.clientX, e.clientY));
    if (!uid) { this.pendingDeselect = true; return; }
    this.pendingDeselect = false;
    const ent = this.w.items.get(uid);
    this.select(uid);
    this.w.controls.enabled = false;
    const center = ent.box.getCenter(new THREE.Vector3());
    // floor items are dragged by the floor point under them, wall items by their center
    const anchor = ent.def.mount === 'wall' ? ent.obj.position.clone() : new THREE.Vector3(ent.obj.position.x, 0, ent.obj.position.z);
    const sp = this.w.project(anchor);
    this.moving = {
      uid, ent, started: false,
      before: { ...ent.rec },
      off: { x: sp.x - e.clientX, y: sp.y - e.clientY },
      carried: this.w.itemsOn(uid).map((c) => ({ c, before: { ...c.rec }, dx: c.rec.x - ent.rec.x, dy: c.rec.y - ent.rec.y, dz: c.rec.z - ent.rec.z })),
      center,
    };
  }

  move(e) {
    const overCanvas = e.target === this.canvas;
    this.lastPointer = { x: e.clientX, y: e.clientY, overCanvas };
    if (this.placing) {
      if (this.placing.viaDrag && this.downAt && Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y) > 6) this.placing.moved = true;
      if (overCanvas) this.updateGhost(e.clientX, e.clientY);
      else { this.placing.obj.visible = false; this.placing.pl = null; this.w.showSelection(null); }
    }
    const M = this.moving;
    if (M) {
      if (!M.started && Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y) > 5) {
        M.started = true;
        this.w.dragging = M.ent.obj;
        this.h.onDragStart?.();
      }
      if (M.started) {
        const ex = new Set([M.uid, ...M.carried.map((c) => c.c.rec.uid)]);
        const pl = this.w.placeAt(M.ent.obj, M.ent.def, this.w.ndc(e.clientX + M.off.x, e.clientY + M.off.y), M.ent.rec.rot || 0, ex);
        if (pl) {
          M.pl = pl;
          for (const c of M.carried) c.c.obj.position.set(pl.x + c.dx, pl.y + c.dy, pl.z + c.dz);
          const box = new THREE.Box3().setFromObject(M.ent.obj);
          this.w.showSelection(box, pl.valid);
        }
      }
    }
    if (overCanvas && this.h.onCursor) {
      const now = performance.now();
      if (!this._lc || now - this._lc > 90) {
        this._lc = now;
        const p = this.w.floorPoint(this.w.ndc(e.clientX, e.clientY));
        if (p) this.h.onCursor(p);
      }
    }
  }

  up(e) {
    const overCanvas = e.target === this.canvas;
    if (this.placing && this.placing.viaDrag) {
      if (overCanvas && this.placing.moved) { this.updateGhost(e.clientX, e.clientY); this.commitPlacing(e.shiftKey); if (this.placing) this.placing.viaDrag = false; }
      else if (this.placing.moved) this.cancel();
      else this.placing.viaDrag = false; // it was a click on the card: now click in the room to place
    }
    const M = this.moving;
    if (M) {
      this.moving = null;
      this.w.dragging = null;
      if (M.started) {
        const rec = M.ent.rec;
        if (M.pl && M.pl.valid) {
          const changed = [{ before: M.before, rec }];
          Object.assign(rec, { x: M.pl.x, y: M.pl.y, z: M.pl.z, rot: M.pl.rot });
          if (M.pl.wall) rec.wall = M.pl.wall; else delete rec.wall;
          for (const c of M.carried) {
            Object.assign(c.c.rec, { x: M.pl.x + c.dx, y: M.pl.y + c.dy, z: M.pl.z + c.dz });
            this.w.updateBox(c.c);
            changed.push({ before: c.before, rec: c.c.rec });
          }
          this.w.updateBox(M.ent);
          this.w.refreshLights();
          this.h.onMoved(changed);
        } else {
          if (M.pl && !M.pl.valid) this.h.onInvalid?.('Not enough room there');
          this.restore(M.ent, M.before);
          for (const c of M.carried) this.restore(c.c, c.before);
        }
        this.w.showSelection(M.ent.box);
      }
    } else if (this.pendingDeselect && this.downAt && Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y) < 5 && overCanvas) {
      this.select(null);
    }
    this.pendingDeselect = false;
    this.downAt = null;
    this.w.controls.enabled = true;
  }

  restore(ent, rec) {
    Object.assign(ent.rec, rec);
    ent.obj.position.set(rec.x, rec.y, rec.z);
    ent.obj.rotation.y = rec.rot || 0;
    this.w.updateBox(ent);
  }

  // ---------- rotate ----------
  rotate(dir = 1) {
    if (this.placing) {
      if (this.placing.def.mount === 'wall') return;
      this.placing.rot += dir * STEP;
      this.lastRot = this.placing.rot;
      if (this.lastPointer?.overCanvas) this.updateGhost(this.lastPointer.x, this.lastPointer.y);
      return true;
    }
    const ent = this.selected && this.w.items.get(this.selected);
    if (!ent || ent.def.mount === 'wall') return false;
    const before = { ...ent.rec };
    const carried = this.w.itemsOn(ent.rec.uid).map((c) => ({ c, before: { ...c.rec } }));
    const ex = new Set([ent.rec.uid, ...carried.map((c) => c.c.rec.uid)]);
    const rot = (ent.rec.rot || 0) + dir * STEP;
    ent.obj.rotation.y = rot;
    ent.obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(ent.obj);
    const s = this.w.fitShift(box, this.w.room.w, this.w.room.d);
    ent.obj.position.x += s.x; ent.obj.position.z += s.z;
    ent.obj.updateMatrixWorld(true);
    box.setFromObject(ent.obj);
    if (this.w.collides(box, ent.def, ex)) {
      this.restore(ent, before);
      this.h.onInvalid?.('No room to turn it here');
      return false;
    }
    Object.assign(ent.rec, { rot, x: ent.obj.position.x, z: ent.obj.position.z });
    const changed = [{ before, rec: ent.rec }];
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), dir * STEP);
    for (const c of carried) {
      const off = new THREE.Vector3(c.before.x - before.x, 0, c.before.z - before.z).applyQuaternion(q);
      Object.assign(c.c.rec, { x: ent.rec.x + off.x, z: ent.rec.z + off.z, rot: (c.c.rec.rot || 0) + dir * STEP });
      c.c.obj.position.set(c.c.rec.x, c.c.rec.y, c.c.rec.z);
      c.c.obj.rotation.y = c.c.rec.rot;
      this.w.updateBox(c.c);
      changed.push({ before: c.before, rec: c.c.rec });
    }
    this.w.updateBox(ent);
    this.w.refreshLights();
    this.h.onMoved(changed);
    return true;
  }
}
