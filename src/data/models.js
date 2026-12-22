// Detailed CC0 models from Poly Haven (polyhaven.com), loaded on demand.
// Each catalog item listed here swaps its code-built shape for the real model once the file has loaded.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** item id -> Poly Haven asset (files live in public/models/<asset>/<asset>_1k.gltf) */
export const MODEL_FOR = {
  armchair: 'modern_arm_chair_01',
  sofa: 'sofa_02',
  coffee_table: 'modern_coffee_table_01',
  side_table: 'side_table_01',
  bookshelf: 'wooden_display_shelves_01',
  stool: 'bar_chair_round_01',
  bed: 'vintage_day_bed',
  tree: 'potted_plant_01',
  monstera: 'potted_plant_02',
  plant_pot: 'potted_plant_04',
  lamp_desk: 'desk_lamp_arm_01',
  clock: 'wall_clock',
  frame: 'hanging_picture_frame_02',
  camera_desk: 'Camera_01',
  console: 'gaming_console',
  books: 'book_encyclopedia_set_01',
  microscope: 'industrial_microscope',
  cabinet: 'painted_wooden_nightstand',
  ottoman: 'Ottoman_01',
  lounge_chair: 'mid_century_lounge_chair',
  vase: 'ceramic_vase_01',
  shelf_steel: 'steel_frame_shelves_02',
};

/** Per-item fixes: yaw to make the model face +z, and a scale when the real size suits the room badly. */
const FIX = {
  books: { scale: 0.6 },
  lamp_desk: { scale: 0.7 },
};

const loader = new GLTFLoader();
const ready = new Map(); // item id -> prepared template
const base = import.meta.env.BASE_URL || '/';

export const hasModel = (id) => ready.has(id);

/** Anchors the template to the game's conventions: floor items sit on y=0 centered on x/z; wall items are centered on x/y with their back at z=0. */
function prepare(id, root, mount) {
  const fix = FIX[id] || {};
  const inner = new THREE.Group();
  inner.add(root);
  if (fix.yaw) root.rotation.y = fix.yaw;
  if (fix.scale) root.scale.setScalar(fix.scale);
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach((m) => {
        if (m.map) m.map.anisotropy = 8;
        // glass panes ship with an opaque texture; make them a thin clear layer so the art behind shows
        if (/glass/i.test(m.name)) {
          m.map = null; m.color.set(0xffffff); m.transparent = true; m.opacity = 0.12;
          m.roughness = 0.05; m.metalness = 0; m.depthWrite = false;
          o.castShadow = false;
        }
      });
    }
  });
  inner.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner);
  const c = box.getCenter(new THREE.Vector3());
  if (mount === 'wall') root.position.sub(new THREE.Vector3(c.x, c.y, box.min.z));
  else root.position.sub(new THREE.Vector3(c.x, box.min.y, c.z));
  const size = box.getSize(new THREE.Vector3());
  return { inner, size };
}

/** Loads every model in the background; onReady(itemId) fires as each one arrives. */
export function loadModels(defsById, onReady) {
  const ids = Object.keys(MODEL_FOR).filter((id) => defsById[id]);
  let i = 0;
  const next = () => {
    if (i >= ids.length) return;
    const id = ids[i++];
    const asset = MODEL_FOR[id];
    loader.load(`${base}models/${asset}/${asset}_1k.gltf`, (gltf) => {
      const def = defsById[id];
      const t = prepare(id, gltf.scene, def.mount);
      ready.set(id, t);
      // move the item's light to the model's lamp head
      if (id === 'lamp_desk' && def.light) Object.assign(def.light, { y: t.size.y * 0.82, z: t.size.z * 0.25 });
      onReady?.(id);
      next();
    }, undefined, (err) => { console.warn('model failed', asset, err); next(); });
  };
  // a few parallel streams keep the network busy without blocking the first paint
  for (let k = 0; k < 4; k++) next();
}

/** A new instance of the item's model, or null while it is still loading. */
export function modelInstance(id) {
  const t = ready.get(id);
  if (!t) return null;
  const g = new THREE.Group();
  const inst = t.inner.clone(true);
  g.add(inst);
  g.userData.model = true;
  if (id === 'clock') {
    const find = (n) => inst.getObjectByName(n);
    const hands = [find('wall_clock_hours_hand'), find('wall_clock_minute_hand'), find('wall_clock_second_hand')];
    if (hands.every(Boolean)) {
      hands.forEach((h) => (h.userData.base = h.quaternion.clone()));
      g.userData.modelHands = hands;
    }
  }
  return g;
}
