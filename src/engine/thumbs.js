// Renders small preview pictures of store items (one shared offscreen renderer).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildItem } from '../data/catalog.js';

let renderer, scene, camera;
const cache = new Map();
const queue = [];
let busy = false;

function init() {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(160, 160);
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.7;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x888899, 1.4));
  const d = new THREE.DirectionalLight(0xffffff, 1.6);
  d.position.set(-2, 4, 3);
  scene.add(d);
  camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
}

function render(def, ctx) {
  if (!renderer) init();
  const obj = buildItem(def, def.col, ctx);
  scene.add(obj);
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const r = Math.max(size.x, size.y, size.z) * 0.5 + 0.02;
  const dist = r / Math.sin((camera.fov * Math.PI) / 360) * 0.95;
  const dir = def.mount === 'wall' ? new THREE.Vector3(0.35, 0.15, 1) : new THREE.Vector3(0.8, 0.65, 1);
  camera.position.copy(center).add(dir.normalize().multiplyScalar(dist));
  camera.lookAt(center);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');
  scene.remove(obj);
  return url;
}

/** Drops cached pictures of an item (e.g. once its detailed model has loaded). */
export function forgetThumb(id) {
  for (const k of [...cache.keys()]) if (k.startsWith(id + ':')) cache.delete(k);
}

export function thumb(def, ctx = {}) {
  const key = def.id + ':' + (ctx.screen || '') + (ctx.neon || '');
  if (cache.has(key)) return Promise.resolve(cache.get(key));
  return new Promise((res) => {
    queue.push({ def, ctx, key, res });
    pump();
  });
}

function pump() {
  if (busy || !queue.length) return;
  busy = true;
  const run = () => {
    const t0 = performance.now();
    while (queue.length && performance.now() - t0 < 12) {
      const j = queue.shift();
      if (!cache.has(j.key)) { try { cache.set(j.key, render(j.def, j.ctx)); } catch (e) { console.warn('thumb', j.def.id, e); cache.set(j.key, ''); } }
      j.res(cache.get(j.key));
    }
    if (queue.length) setTimeout(run, 0);
    else busy = false;
  };
  setTimeout(run, 16);
}
