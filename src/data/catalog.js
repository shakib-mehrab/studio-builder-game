// Store catalog. Every item is a small procedural 3D model built from simple shapes.
// Conventions (meters):
//  floor / surface items: centered on x/z, bottom at y=0, front faces +z
//  wall items: centered on x/y, back touching z=0, front faces +z
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MODEL_FOR, modelInstance } from './models.js';
import { screenTexture, artTexture, textTexture, skyTexture, rng, surfaceMaps } from '../engine/textures.js';

// ---------- shared geometry / material caches ----------
const geos = new Map();
// UVs in meters, projected along each face's main axis, so surface textures keep a real-world scale.
function boxUV(g) {
  const p = g.attributes.position, n = g.attributes.normal;
  if (!n) return g;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ax >= ay && ax >= az) { u = p.getZ(i); v = p.getY(i); }
    else if (ay >= az) { u = p.getX(i); v = p.getZ(i); }
    else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u; uv[i * 2 + 1] = v;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
const geo = (key, fn) => { if (!geos.has(key)) geos.set(key, key[0] === 'p' ? fn() : boxUV(fn())); return geos.get(key); };

// Which real-world surface a plain color most likely is.
const _hsl = {};
function surfKind(color, o) {
  if (o.op != null || o.e != null || o.noTex) return null;
  if ((o.m ?? 0) >= 0.5) return 'metal';
  new THREE.Color(color).getHSL(_hsl);
  const hue = _hsl.h * 360;
  if (hue >= 20 && hue <= 45 && _hsl.s > 0.2 && _hsl.l > 0.12 && _hsl.l < 0.7) return 'wood';
  if ((o.r ?? 0.62) >= 0.85) return 'fabric';
  return 'plastic';
}
const mats = new Map();

export function mat(color, o = {}) {
  const key = [color, o.r, o.m, o.e, o.ei, o.op, o.flat, o.side, o.noTex].join('|');
  if (!mats.has(key)) {
    const kind = surfKind(color, o);
    const col = new THREE.Color(color);
    if (o.e == null) { col.getHSL(_hsl); col.setHSL(_hsl.h, _hsl.s * 0.72, _hsl.l); }
    const maps = kind ? surfaceMaps(kind) : {};
    const rough = o.r ?? (kind === 'metal' ? 0.3 : 0.62);
    mats.set(key, new THREE.MeshStandardMaterial({
      ...maps, normalScale: new THREE.Vector2(0.6, 0.6),
      color: col, roughness: kind === 'wood' || kind === 'fabric' ? 1 : kind ? Math.min(1, rough / (kind === 'metal' ? 0.45 : 0.5)) : rough, metalness: o.m ?? 0,
      emissive: o.e ?? 0x000000, emissiveIntensity: o.ei ?? 1,
      transparent: o.op != null, opacity: o.op ?? 1, flatShading: !!o.flat,
      side: o.side ?? THREE.FrontSide, depthWrite: o.op == null || o.op > 0.6,
    }));
  }
  return mats.get(key);
}

export function glow(color, power = 2.5) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) });
  m.userData.glow = true;
  return m;
}

export const windowGlass = new THREE.MeshBasicMaterial({ map: skyTexture(false) });

function put(g, geometry, material, x, y, z) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  g.add(m);
  return m;
}

const q = (n) => Math.round(n * 1000) / 1000;
// Box, anchored at its bottom
function B(g, w, h, d, c, x = 0, y = 0, z = 0, o = {}) {
  const rad = Math.min(o.rad ?? 0.012, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
  const gm = rad > 0.002
    ? geo(`rb${q(w)},${q(h)},${q(d)},${q(rad)}`, () => new RoundedBoxGeometry(w, h, d, 2, rad))
    : geo(`b${q(w)},${q(h)},${q(d)}`, () => new THREE.BoxGeometry(w, h, d));
  return put(g, gm, o.mat || mat(c, o), x, y + h / 2, z);
}
// Cylinder, anchored at its bottom
function C(g, r, h, c, x = 0, y = 0, z = 0, o = {}) {
  const rt = o.rt ?? r, seg = o.seg ?? 24;
  const gm = geo(`c${q(rt)},${q(r)},${q(h)},${seg},${!!o.open}`, () => new THREE.CylinderGeometry(rt, r, h, seg, 1, !!o.open));
  return put(g, gm, o.mat || mat(c, o), x, y + h / 2, z);
}
// Sphere, centered
function S(g, r, c, x = 0, y = 0, z = 0, o = {}) {
  const gm = o.low
    ? geo(`ico${q(r)}`, () => new THREE.IcosahedronGeometry(r, 1))
    : geo(`s${q(r)}`, () => new THREE.SphereGeometry(r, 20, 14));
  const m = put(g, gm, o.mat || mat(c, { ...o, flat: o.low }), x, y, z);
  if (o.s) m.scale.set(...o.s);
  return m;
}
function T(g, R, tube, c, x = 0, y = 0, z = 0, o = {}) {
  const arc = o.arc ?? Math.PI * 2;
  const gm = geo(`t${q(R)},${q(tube)},${q(arc)}`, () => new THREE.TorusGeometry(R, tube, 10, 32, arc));
  return put(g, gm, o.mat || mat(c, o), x, y, z);
}
function plane(g, w, h, material, x, y, z) {
  const m = new THREE.Mesh(geo(`p${q(w)},${q(h)}`, () => new THREE.PlaneGeometry(w, h)), material);
  m.position.set(x, y, z);
  g.add(m);
  return m;
}
const screenMats = new Map();
function screen(g, w, h, kind, x, y, z) {
  if (!screenMats.has(kind)) screenMats.set(kind, new THREE.MeshBasicMaterial({ map: screenTexture(kind) }));
  return plane(g, w, h, screenMats.get(kind), x, y, z);
}
function artMat(kind, color) {
  return new THREE.MeshStandardMaterial({ map: artTexture(kind, color), roughness: 0.8 });
}
// thin rod between two points
function rod(g, a, b, r, c, o = {}) {
  const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b);
  const len = A.distanceTo(Bv);
  const m = put(g, geo(`rod${q(r)},${q(len)}`, () => new THREE.CylinderGeometry(r, r, len, 10)), o.mat || mat(c, o), 0, 0, 0);
  m.position.copy(A).add(Bv).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), Bv.sub(A).normalize());
  return m;
}
function tripod(g, h, c = 0x222222) {
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    rod(g, [Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3], [0, h * 0.45, 0], 0.012, c);
  }
  C(g, 0.016, h * 0.6, c, 0, h * 0.42, 0);
}

const DARK = 0x2b2d33, METAL = 0xb8bec7, WHITE = 0xf4f3ef, BLACK = 0x18181b, WOOD = 0xc49a6c, LEAF = 0x5a9e4b, POT = 0xd47e5a;
const BOOK_COLORS = [0x8c3b36, 0x3e5a70, 0xc9b28f, 0x2f5d57, 0x5a4a6b, 0xb89a5a, 0x2b3a40, 0xd8d2c4, 0x7a5236, 0x1f2a33];
const shade = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex();

function books(g, x0, x1, y, z, depth, seed) {
  const r = rng(seed);
  let x = x0;
  while (x < x1 - 0.03) {
    const w = 0.025 + r() * 0.035, h = 0.18 + r() * 0.12;
    if (r() < 0.12) { x += w * 2; continue; }
    const b = B(g, w, h, depth, BOOK_COLORS[Math.floor(r() * BOOK_COLORS.length)], x + w / 2, y, z, { rad: 0.003 });
    if (r() < 0.1) b.rotation.z = 0.15;
    x += w + 0.004;
  }
}
function legs4(g, w, d, h, c, inset = 0.04, t = 0.04) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(g, t, h, t, c, sx * (w / 2 - inset), 0, sz * (d / 2 - inset), { rad: 0.005 });
}
function pot(g, r, h, c = POT, x = 0, z = 0) {
  C(g, r * 0.75, h, c, x, 0, z, { rt: r, seg: 18 });
  C(g, r * 0.9, 0.01, 0x4a3426, x, h - 0.03, z, { seg: 18 });
}
function bush(g, x, y, z, s, seed, col = LEAF) {
  const r = rng(seed);
  for (let i = 0; i < 6; i++) {
    S(g, s * (0.5 + r() * 0.4), shade(col, 0.8 + r() * 0.4), x + (r() - 0.5) * s, y + r() * s * 0.9, z + (r() - 0.5) * s, { low: true, r: 0.9 });
  }
}
function leaf(g, len, wid, c, x, y, z, yaw, pitch) {
  const p = new THREE.Group();
  p.position.set(x, y, z);
  p.rotation.set(0, yaw, 0);
  const inner = new THREE.Group();
  inner.rotation.x = pitch;
  p.add(inner);
  S(inner, 0.5, c, 0, 0, len / 2, { s: [wid, 0.03, len], r: 0.7 });
  g.add(p);
}

// ---------- catalog ----------
// cat: furniture | tech | creative | decor | lighting | plants
// mount: floor | surface (can sit on desks or the floor) | wall
// surface: true = other items can be put on top
// seat: chairs slide under desks; flat: rugs (no collisions)
export const CATALOG = [
  // ===================== FURNITURE =====================
  { id: 'desk_basic', name: 'Simple Desk', cat: 'furniture', price: 120, mount: 'floor', surface: true, col: WOOD,
    build(c) { const g = new THREE.Group(); B(g, 1.2, 0.04, 0.62, c, 0, 0.72, 0); legs4(g, 1.2, 0.62, 0.72, DARK); return g; } },
  { id: 'desk_l', name: 'Corner Desk', cat: 'furniture', price: 260, mount: 'floor', surface: true, col: 0xf1f1ee,
    build(c) {
      const g = new THREE.Group();
      B(g, 1.6, 0.04, 0.62, c, 0, 0.72, -0.39); B(g, 0.62, 0.04, 0.8, c, -0.49, 0.72, 0.31);
      B(g, 0.04, 0.72, 0.58, DARK, 0.76, 0, -0.39); B(g, 0.04, 0.72, 0.58, DARK, -0.76, 0, -0.39); B(g, 0.58, 0.72, 0.04, DARK, -0.49, 0, 0.68);
      B(g, 0.4, 0.5, 0.55, shade(c, 0.9), 0.5, 0.2, -0.4); return g;
    } },
  { id: 'desk_stand', name: 'Standing Desk', cat: 'furniture', price: 340, lvl: 2, mount: 'floor', surface: true, col: 0x3d405b,
    build(c) {
      const g = new THREE.Group();
      B(g, 1.4, 0.04, 0.7, c, 0, 1.0, 0);
      for (const s of [-1, 1]) { B(g, 0.07, 1.0, 0.07, METAL, s * 0.6, 0, 0, { m: 0.7, r: 0.3 }); B(g, 0.08, 0.04, 0.66, METAL, s * 0.6, 0, 0, { m: 0.7, r: 0.3 }); }
      B(g, 0.1, 0.03, 0.05, BLACK, 0.55, 0.98, 0.33); return g;
    } },
  { id: 'drafting', name: 'Drafting Table', cat: 'furniture', price: 280, mount: 'floor', col: 0xe9e4d8, tags: ['art'],
    build(c) {
      const g = new THREE.Group();
      for (const s of [-1, 1]) { rod(g, [s * 0.45, 0, 0.3], [s * 0.45, 0.85, 0], 0.02, DARK); rod(g, [s * 0.45, 0, -0.3], [s * 0.45, 0.85, 0], 0.02, DARK); }
      rod(g, [-0.45, 0.3, 0.1], [0.45, 0.3, 0.1], 0.015, DARK);
      const top = new THREE.Group(); top.position.set(0, 0.9, 0); top.rotation.x = 0.4; g.add(top);
      B(top, 1.0, 0.03, 0.7, c, 0, -0.015, 0);
      B(top, 0.6, 0.004, 0.42, 0xffffff, -0.05, 0.015, 0, { r: 0.9 });
      B(top, 0.98, 0.02, 0.03, DARK, 0, 0.015, 0.1);
      rod(top, [0.3, 0.03, -0.1], [0.42, 0.03, 0.1], 0.006, 0xf4a261);
      return g;
    } },
  { id: 'chair_office', name: 'Office Chair', cat: 'furniture', price: 90, mount: 'floor', seat: true, col: 0x3a3f5c,
    build(c) {
      const g = new THREE.Group();
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; rod(g, [0, 0.07, 0], [Math.cos(a) * 0.28, 0.04, Math.sin(a) * 0.28], 0.018, DARK); S(g, 0.03, BLACK, Math.cos(a) * 0.28, 0.03, Math.sin(a) * 0.28); }
      C(g, 0.03, 0.38, METAL, 0, 0.06, 0, { m: 0.7, r: 0.3 });
      B(g, 0.5, 0.09, 0.5, c, 0, 0.44, 0, { rad: 0.04 });
      B(g, 0.48, 0.56, 0.07, c, 0, 0.58, 0.24, { rad: 0.04 });
      for (const s of [-1, 1]) { B(g, 0.05, 0.2, 0.04, DARK, s * 0.27, 0.5, 0.05); B(g, 0.06, 0.03, 0.3, DARK, s * 0.27, 0.69, 0.02); }
      return g;
    } },
  { id: 'chair_gaming', name: 'Gaming Chair', cat: 'furniture', price: 220, mount: 'floor', seat: true, col: 0x1d1d24,
    build(c) {
      const g = new THREE.Group();
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; rod(g, [0, 0.07, 0], [Math.cos(a) * 0.3, 0.04, Math.sin(a) * 0.3], 0.02, BLACK); S(g, 0.032, BLACK, Math.cos(a) * 0.3, 0.03, Math.sin(a) * 0.3); }
      C(g, 0.035, 0.36, BLACK, 0, 0.06, 0);
      B(g, 0.54, 0.1, 0.52, c, 0, 0.42, 0, { rad: 0.05 });
      const back = B(g, 0.54, 0.9, 0.1, c, 0, 0.5, 0.27, { rad: 0.05 }); back.rotation.x = 0.08;
      for (const s of [-1, 1]) { const st = B(g, 0.08, 0.86, 0.11, 0xe63946, s * 0.16, 0.52, 0.27, { rad: 0.03 }); st.rotation.x = 0.08; }
      B(g, 0.28, 0.12, 0.08, 0xe63946, 0, 1.22, 0.34, { rad: 0.04 });
      for (const s of [-1, 1]) B(g, 0.07, 0.04, 0.32, BLACK, s * 0.31, 0.68, 0.02);
      return g;
    } },
  { id: 'armchair', name: 'Comfy Armchair', cat: 'furniture', price: 180, mount: 'floor', seat: true, comfy: true, col: 0xe9c46a,
    build(c) {
      const g = new THREE.Group();
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) C(g, 0.025, 0.12, 0x6b4226, sx * 0.34, 0, sz * 0.32, { rt: 0.02 });
      B(g, 0.86, 0.32, 0.8, c, 0, 0.1, 0, { rad: 0.07 });
      B(g, 0.58, 0.1, 0.62, shade(c, 1.08), 0, 0.4, -0.03, { rad: 0.05 });
      B(g, 0.86, 0.52, 0.2, c, 0, 0.4, 0.31, { rad: 0.08 });
      for (const s of [-1, 1]) B(g, 0.15, 0.3, 0.8, c, s * 0.355, 0.4, 0, { rad: 0.07 });
      return g;
    } },
  { id: 'sofa', name: 'Sofa', cat: 'furniture', price: 320, lvl: 2, mount: 'floor', seat: true, comfy: true, col: 0x6d8ea0,
    build(c) {
      const g = new THREE.Group();
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) C(g, 0.025, 0.1, 0x6b4226, sx * 0.85, 0, sz * 0.33);
      B(g, 1.9, 0.32, 0.85, c, 0, 0.08, 0, { rad: 0.07 });
      for (const s of [-1, 1]) B(g, 0.76, 0.12, 0.64, shade(c, 1.08), s * 0.39, 0.39, -0.06, { rad: 0.05 });
      B(g, 1.9, 0.5, 0.2, c, 0, 0.38, 0.33, { rad: 0.08 });
      for (const s of [-1, 1]) B(g, 0.2, 0.3, 0.85, c, s * 0.85, 0.38, 0, { rad: 0.08 });
      for (const s of [-1, 1]) { const p = B(g, 0.32, 0.3, 0.1, s > 0 ? 0xf4a261 : 0xf6bd60, s * 0.55, 0.5, 0.18, { rad: 0.05 }); p.rotation.x = 0.25; }
      return g;
    } },
  { id: 'beanbag', name: 'Bean Bag', cat: 'furniture', price: 70, mount: 'floor', seat: true, comfy: true, col: 0xf28482,
    build(c) { const g = new THREE.Group(); S(g, 0.42, c, 0, 0.26, 0, { s: [1, 0.62, 1], r: 0.9 }); S(g, 0.3, c, 0, 0.42, 0.18, { s: [1.1, 0.8, 0.6], r: 0.9 }); return g; } },
  { id: 'stool', name: 'Bar Stool', cat: 'furniture', price: 40, mount: 'floor', seat: true, col: 0x2a9d8f,
    build(c) { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283; rod(g, [Math.cos(a) * 0.17, 0, Math.sin(a) * 0.17], [Math.cos(a) * 0.1, 0.6, Math.sin(a) * 0.1], 0.014, DARK); } C(g, 0.19, 0.06, c, 0, 0.6, 0, { rad: 0 }); return g; } },
  { id: 'bookshelf', name: 'Bookshelf', cat: 'furniture', price: 150, mount: 'floor', col: 0x8d6e63,
    build(c) {
      const g = new THREE.Group();
      for (const s of [-1, 1]) B(g, 0.04, 1.8, 0.32, c, s * 0.48, 0, 0);
      B(g, 1.0, 1.8, 0.02, shade(c, 0.85), 0, 0, -0.15);
      [0, 0.44, 0.88, 1.32, 1.77].forEach((y) => B(g, 0.96, 0.03, 0.3, c, 0, y, 0));
      [0.03, 0.47, 0.91, 1.35].forEach((y, i) => books(g, -0.45, 0.45, y, 0, 0.22, 'bs' + i));
      return g;
    } },
  { id: 'cabinet', name: 'Drawer Cabinet', cat: 'furniture', price: 100, mount: 'floor', surface: true, col: 0xf1faee,
    build(c) {
      const g = new THREE.Group(); B(g, 0.6, 0.66, 0.45, c, 0, 0, 0);
      for (let i = 0; i < 3; i++) { B(g, 0.55, 0.18, 0.01, shade(c, 0.93), 0, 0.04 + i * 0.205, 0.226); B(g, 0.16, 0.02, 0.025, METAL, 0, 0.12 + i * 0.205, 0.235, { m: 0.8, r: 0.3 }); }
      return g;
    } },
  { id: 'side_table', name: 'Side Table', cat: 'furniture', price: 50, mount: 'floor', surface: true, col: 0xffffff,
    build(c) { const g = new THREE.Group(); C(g, 0.18, 0.02, DARK, 0, 0, 0); C(g, 0.02, 0.52, DARK, 0, 0.02, 0); C(g, 0.24, 0.03, c, 0, 0.54, 0); return g; } },
  { id: 'coffee_table', name: 'Coffee Table', cat: 'furniture', price: 90, mount: 'floor', surface: true, col: 0x9c6644,
    build(c) { const g = new THREE.Group(); B(g, 1.0, 0.05, 0.55, c, 0, 0.36, 0, { rad: 0.02 }); legs4(g, 1.0, 0.55, 0.36, DARK, 0.06, 0.035); B(g, 0.9, 0.02, 0.45, shade(c, 0.9), 0, 0.1, 0); return g; } },
  { id: 'workbench', name: 'Maker Workbench', cat: 'furniture', price: 240, lvl: 2, mount: 'floor', surface: true, col: 0x5c677d,
    build(c) {
      const g = new THREE.Group();
      B(g, 1.6, 0.06, 0.7, 0xc8a27a, 0, 0.86, 0); legs4(g, 1.6, 0.7, 0.86, c, 0.05, 0.06); B(g, 1.5, 0.03, 0.6, c, 0, 0.2, 0);
      B(g, 1.6, 0.7, 0.03, 0xd8b98c, 0, 0.92, -0.335);
      const r = rng('peg'); for (let i = 0; i < 7; i++) B(g, 0.03, 0.12 + r() * 0.15, 0.02, [0xe63946, 0x457b9d, 0xf4a261, METAL][i % 4], -0.6 + i * 0.2, 1.2 + r() * 0.15, -0.31);
      return g;
    } },
  { id: 'bed', name: 'Day Bed', cat: 'furniture', price: 260, lvl: 2, mount: 'floor', comfy: true, col: 0xa98467,
    build(c) {
      const g = new THREE.Group(); B(g, 1.0, 0.28, 2.0, c, 0, 0, 0); B(g, 1.0, 0.72, 0.08, c, 0, 0, -0.96);
      B(g, 0.95, 0.18, 1.88, WHITE, 0, 0.28, 0.02, { rad: 0.05 }); B(g, 0.6, 0.12, 0.3, 0xffffff, 0, 0.46, -0.72, { rad: 0.05 });
      B(g, 0.98, 0.06, 1.1, 0x90be6d, 0, 0.44, 0.38, { rad: 0.03 }); return g;
    } },
  { id: 'clothes_rack', name: 'Clothing Rack', cat: 'furniture', price: 150, mount: 'floor', col: 0xd4af37,
    build(c) {
      const g = new THREE.Group();
      for (const s of [-1, 1]) { C(g, 0.015, 1.5, c, s * 0.6, 0, 0, { m: 0.8, r: 0.3 }); B(g, 0.04, 0.03, 0.4, c, s * 0.6, 0, 0, { m: 0.8, r: 0.3 }); }
      rod(g, [-0.6, 1.48, 0], [0.6, 1.48, 0], 0.012, c, { m: 0.8, r: 0.3 });
      const cols = [0xe63946, 0xf1faee, 0xa8dadc, 0x457b9d, 0x1d3557, 0xffb4a2, 0x2a9d8f];
      cols.forEach((cc, i) => { const sh = B(g, 0.05, 0.7, 0.42, cc, -0.48 + i * 0.16, 0.74, 0, { rad: 0.02, r: 0.95 }); sh.rotation.y = (i % 2 ? 0.1 : -0.1); });
      return g;
    } },
  { id: 'mannequin', name: 'Dress Form', cat: 'furniture', price: 130, mount: 'floor', col: 0xe5989b,
    build(c) {
      const g = new THREE.Group(); C(g, 0.18, 0.03, DARK, 0, 0, 0); C(g, 0.015, 0.75, DARK, 0, 0.03, 0);
      S(g, 0.17, 0xf2e8cf, 0, 1.2, 0, { s: [1, 1.7, 0.72] });
      C(g, 0.3, 0.5, c, 0, 0.62, 0, { rt: 0.13, r: 0.9 }); C(g, 0.03, 0.12, 0xf2e8cf, 0, 1.45, 0); S(g, 0.035, DARK, 0, 1.58, 0);
      return g;
    } },

  // ===================== TECH =====================
  { id: 'laptop', name: 'Laptop', cat: 'tech', price: 300, mount: 'surface', col: 0xb0b5bd,
    build(c, ctx) {
      const g = new THREE.Group();
      B(g, 0.34, 0.018, 0.24, c, 0, 0, 0, { m: 0.6, r: 0.35, rad: 0.006 });
      B(g, 0.3, 0.002, 0.11, BLACK, 0, 0.018, 0.03, { rad: 0 });
      const lid = new THREE.Group(); lid.position.set(0, 0.018, -0.115); lid.rotation.x = -0.28; g.add(lid);
      B(lid, 0.34, 0.22, 0.012, c, 0, 0, -0.006, { m: 0.6, r: 0.35, rad: 0.005 });
      screen(lid, 0.31, 0.19, ctx.screen || 'code', 0, 0.11, 0.001);
      return g;
    } },
  { id: 'monitor', name: 'Monitor', cat: 'tech', price: 220, mount: 'surface', col: BLACK,
    build(c, ctx) {
      const g = new THREE.Group();
      B(g, 0.24, 0.015, 0.16, c, 0, 0, 0, { m: 0.4 }); B(g, 0.04, 0.2, 0.03, c, 0, 0.015, -0.04);
      B(g, 0.6, 0.36, 0.03, c, 0, 0.18, -0.03, { rad: 0.008 });
      screen(g, 0.57, 0.33, ctx.screen || 'desktop', 0, 0.36, -0.014);
      return g;
    } },
  { id: 'monitor_dual', name: 'Dual Monitors', cat: 'tech', price: 420, lvl: 2, mount: 'surface', col: BLACK,
    build(c, ctx) {
      const g = new THREE.Group(); B(g, 0.3, 0.015, 0.18, c, 0, 0, -0.02); C(g, 0.02, 0.4, c, 0, 0.015, -0.06);
      for (const s of [-1, 1]) {
        const p = new THREE.Group(); p.position.set(s * 0.31, 0.38, -0.02); p.rotation.y = -s * 0.25; g.add(p);
        B(p, 0.58, 0.34, 0.03, c, 0, -0.17, 0, { rad: 0.008 });
        screen(p, 0.55, 0.31, s < 0 ? (ctx.screen || 'code') : 'chart', 0, 0, 0.016);
      }
      return g;
    } },
  { id: 'allinone', name: 'All-in-One Computer', cat: 'tech', price: 500, lvl: 3, mount: 'surface', col: 0xf1f1f1,
    build(c, ctx) {
      const g = new THREE.Group(); B(g, 0.2, 0.012, 0.16, c, 0, 0, 0, { m: 0.5 });
      const st = B(g, 0.12, 0.24, 0.02, c, 0, 0.01, -0.05, { m: 0.5 }); st.rotation.x = -0.15;
      B(g, 0.68, 0.46, 0.022, c, 0, 0.14, -0.03, { m: 0.3, rad: 0.01 });
      screen(g, 0.64, 0.36, ctx.screen || 'photo', 0, 0.42, -0.018);
      B(g, 0.4, 0.008, 0.12, c, 0, 0, 0.18);
      return g;
    } },
  { id: 'pc_tower', name: 'Gaming PC', cat: 'tech', price: 450, lvl: 2, mount: 'surface', col: 0x9d4edd,
    build(c) {
      const g = new THREE.Group(); B(g, 0.22, 0.48, 0.45, BLACK, 0, 0, 0, { rad: 0.01 });
      B(g, 0.004, 0.4, 0.38, 0x000000, 0.111, 0.04, 0, { mat: mat(0x223344, { op: 0.5, r: 0.1 }), rad: 0 });
      B(g, 0.01, 0.38, 0.01, c, 0.1, 0.05, 0.17, { mat: glow(c, 3), rad: 0 });
      B(g, 0.01, 0.01, 0.34, c, 0.1, 0.42, 0, { mat: glow(c, 3), rad: 0 });
      for (let i = 0; i < 3; i++) { const t = T(g, 0.055, 0.008, c, 0, 0.09 + i * 0.14, 0.226, { mat: glow(c, 2.5) }); }
      return g;
    } },
  { id: 'keyboard', name: 'Keyboard & Mouse', cat: 'tech', price: 60, mount: 'surface', col: 0x2b2d42,
    build(c) {
      const g = new THREE.Group(); B(g, 0.44, 0.02, 0.14, c, -0.06, 0, 0, { rad: 0.008 });
      for (let r = 0; r < 4; r++) for (let k = 0; k < 13; k++) B(g, 0.026, 0.01, 0.024, shade(c, 1.6), -0.24 + k * 0.03, 0.02, -0.045 + r * 0.03, { rad: 0.003 });
      S(g, 0.03, c, 0.26, 0.015, 0.02, { s: [0.9, 0.5, 1.4] }); return g;
    } },
  { id: 'ringlight', name: 'Ring Light', cat: 'tech', price: 160, mount: 'floor', col: 0xffffff, light: { y: 1.55, color: 0xfff1e0, power: 1.3 },
    build(c) {
      const g = new THREE.Group(); tripod(g, 1.3);
      T(g, 0.22, 0.022, c, 0, 1.55, 0, { mat: glow(c, 1.5) });
      B(g, 0.08, 0.14, 0.01, BLACK, 0, 1.48, 0.01); return g;
    } },
  { id: 'camera_tripod', name: 'Video Camera', cat: 'tech', price: 380, mount: 'floor', col: 0x222222,
    build(c) {
      const g = new THREE.Group(); tripod(g, 1.25);
      B(g, 0.15, 0.11, 0.1, c, 0, 1.3, 0, { rad: 0.015 });
      const l = C(g, 0.035, 0.1, BLACK, 0, 1.355, 0.08, { r: 0.2 }); l.rotation.x = Math.PI / 2; l.position.y = 1.355;
      S(g, 0.012, 0xe63946, 0.05, 1.43, 0.02, { mat: glow(0xff2222, 3) }); return g;
    } },
  { id: 'mic_stand', name: 'Studio Mic', cat: 'tech', price: 200, mount: 'floor', col: 0x9aa0a6,
    build(c) {
      const g = new THREE.Group(); C(g, 0.15, 0.025, BLACK, 0, 0, 0); C(g, 0.012, 1.25, BLACK, 0, 0.02, 0);
      rod(g, [0, 1.25, 0], [0, 1.42, 0.3], 0.01, BLACK);
      T(g, 0.06, 0.006, BLACK, 0, 1.42, 0.3, { m: 0.5 });
      C(g, 0.035, 0.13, c, 0, 1.38, 0.3, { m: 0.8, r: 0.25 }); S(g, 0.037, shade(c, 0.7), 0, 1.51, 0.3, { m: 0.8, r: 0.4 }); return g;
    } },
  { id: 'mic_desk', name: 'Desk Mic', cat: 'tech', price: 120, mount: 'surface', col: 0x2b2d42,
    build(c) {
      const g = new THREE.Group(); C(g, 0.06, 0.015, BLACK, 0, 0, 0); rod(g, [0, 0.015, 0], [0, 0.2, 0.05], 0.008, BLACK);
      C(g, 0.03, 0.12, c, 0, 0.17, 0.06, { m: 0.5 }); S(g, 0.031, shade(c, 1.4), 0, 0.29, 0.06, { m: 0.6 });
      return g;
    } },
  { id: 'headphones', name: 'Headphones', cat: 'tech', price: 80, mount: 'surface', col: 0xff6b6b,
    build(c) {
      const g = new THREE.Group(); C(g, 0.06, 0.012, BLACK, 0, 0, 0); C(g, 0.008, 0.24, BLACK, 0, 0.01, 0);
      T(g, 0.08, 0.012, c, 0, 0.18, 0, { arc: Math.PI });
      for (const s of [-1, 1]) { const e = C(g, 0.04, 0.04, c, s * 0.08, 0.16, 0); e.rotation.z = Math.PI / 2; e.position.y = 0.16; }
      return g;
    } },
  { id: 'speakers', name: 'Studio Speakers', cat: 'tech', price: 240, mount: 'surface', col: 0x222222,
    build(c) {
      const g = new THREE.Group();
      for (const s of [-1, 1]) {
        B(g, 0.17, 0.27, 0.2, c, s * 0.38, 0, 0, { rad: 0.015 });
        for (const [y, r] of [[0.08, 0.06], [0.2, 0.03]]) { const w = C(g, r, 0.01, 0xffd166, s * 0.38, y, 0.1); w.rotation.x = Math.PI / 2; w.position.y = y; }
      }
      return g;
    } },
  { id: 'tv', name: 'Wall TV', cat: 'tech', price: 400, lvl: 2, mount: 'wall', col: BLACK,
    build(c, ctx) { const g = new THREE.Group(); B(g, 1.2, 0.7, 0.04, c, 0, -0.35, 0.02, { rad: 0.01 }); screen(g, 1.15, 0.65, ctx.prof === 'game' || ctx.prof === 'stream' ? 'game' : 'video', 0, 0, 0.041); return g; } },
  { id: 'printer3d', name: '3D Printer', cat: 'tech', price: 520, lvl: 3, mount: 'surface', col: 0xff7b00,
    build(c) {
      const g = new THREE.Group(); B(g, 0.42, 0.06, 0.42, DARK, 0, 0, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(g, 0.025, 0.45, 0.025, c, sx * 0.19, 0.06, sz * 0.19, { rad: 0 });
      B(g, 0.42, 0.03, 0.42, c, 0, 0.5, 0, { rad: 0 });
      B(g, 0.3, 0.01, 0.3, BLACK, 0, 0.1, 0);
      C(g, 0.05, 0.09, 0x00b4d8, 0, 0.11, 0, { rt: 0.025, seg: 6 }); B(g, 0.05, 0.06, 0.05, METAL, 0.05, 0.32, 0, { m: 0.8 });
      return g;
    } },
  { id: 'server', name: 'Server Rack', cat: 'tech', price: 700, lvl: 3, mount: 'floor', col: 0x1b1b1f,
    build(c) {
      const g = new THREE.Group(); B(g, 0.6, 1.8, 0.8, c, 0, 0, 0, { rad: 0.01 });
      g.userData.leds = [];
      for (let i = 0; i < 11; i++) {
        B(g, 0.54, 0.12, 0.01, 0x2a2a30, 0, 0.12 + i * 0.145, 0.401);
        for (let k = 0; k < 3; k++) { const m = glow(k === 0 ? 0x22ff88 : 0x22aaff, 2.5); const l = B(g, 0.015, 0.015, 0.01, 0, 0.18 + k * 0.03, 0.17 + i * 0.145, 0.405, { mat: m, rad: 0 }); g.userData.leds.push(m); }
      }
      return g;
    },
    tick(o, t) { (o.userData.leds || []).forEach((m, i) => { m.color.setScalar(Math.sin(t * 6 + i * 1.7) > 0.2 ? 2.5 : 0.2).multiply(new THREE.Color(i % 3 ? 0x22aaff : 0x22ff88)); }); } },
  { id: 'tablet', name: 'Drawing Tablet', cat: 'tech', price: 260, mount: 'surface', col: 0x222222,
    build(c) { const g = new THREE.Group(); B(g, 0.38, 0.014, 0.26, c, 0, 0, 0, { rad: 0.008 }); const s = screen(g, 0.32, 0.2, 'paint', 0, 0.0145, 0); s.rotation.x = -Math.PI / 2; rod(g, [0.22, 0.015, -0.05], [0.24, 0.015, 0.1], 0.005, 0xdddddd); return g; } },
  { id: 'vr', name: 'VR Headset', cat: 'tech', price: 350, mount: 'surface', col: 0xf5f5f5,
    build(c) { const g = new THREE.Group(); B(g, 0.19, 0.1, 0.1, c, 0, 0, 0, { rad: 0.035 }); B(g, 0.16, 0.06, 0.01, BLACK, 0, 0.02, 0.05, { rad: 0.005 }); const s = T(g, 0.09, 0.01, DARK, 0, 0.05, -0.08, { arc: Math.PI }); s.rotation.x = Math.PI / 2; return g; } },
  { id: 'console', name: 'Game Console', cat: 'tech', price: 300, mount: 'surface', col: 0xf8f9fa,
    build(c) { const g = new THREE.Group(); B(g, 0.3, 0.06, 0.22, c, 0, 0, 0, { rad: 0.015 }); B(g, 0.2, 0.004, 0.01, 0x48cae4, 0, 0.03, 0.111, { mat: glow(0x48cae4, 2), rad: 0 }); S(g, 0.05, DARK, 0.25, 0.025, 0.08, { s: [1.4, 0.5, 0.9] }); return g; } },
  { id: 'softbox', name: 'Softbox Light', cat: 'tech', price: 180, mount: 'floor', col: 0x222222, light: { y: 1.5, color: 0xffffff, power: 1.3 },
    build(c) {
      const g = new THREE.Group(); tripod(g, 1.3);
      const box = C(g, 0.42, 0.38, c, 0, 1.31, 0, { rt: 0.08, seg: 4, open: true, side: THREE.DoubleSide }); box.rotation.x = -Math.PI / 2; box.rotation.y = Math.PI / 4; box.position.set(0, 1.5, 0.05);
      const f = plane(g, 0.58, 0.58, glow(0xffffff, 1.8), 0, 1.5, 0.245); return g;
    } },
  { id: 'greenscreen', name: 'Green Screen', cat: 'tech', price: 220, mount: 'floor', col: 0x2ecc40,
    build(c) {
      const g = new THREE.Group();
      for (const s of [-1, 1]) { tripodAt(g, s * 1.0, 2.1); }
      rod(g, [-1.0, 2.1, 0], [1.0, 2.1, 0], 0.015, DARK);
      B(g, 1.9, 1.95, 0.01, c, 0, 0.12, 0, { r: 0.95, rad: 0 });
      return g;
    } },
  { id: 'mixer', name: 'Mixing Desk', cat: 'tech', price: 480, lvl: 2, mount: 'surface', col: 0x2b2b2b,
    build(c) {
      const g = new THREE.Group(); const top = B(g, 0.62, 0.07, 0.4, c, 0, 0, 0, { rad: 0.01 });
      for (let i = 0; i < 8; i++) {
        for (let k = 0; k < 3; k++) C(g, 0.012, 0.02, [0xef476f, 0xffd166, 0x06d6a0][k], -0.26 + i * 0.074, 0.07, -0.14 + k * 0.05);
        B(g, 0.01, 0.005, 0.12, BLACK, -0.26 + i * 0.074, 0.07, 0.1, { rad: 0 });
        B(g, 0.03, 0.02, 0.02, 0xeeeeee, -0.26 + i * 0.074, 0.07, 0.07 + (i % 3) * 0.03, { rad: 0.004 });
      }
      return g;
    } },
  { id: 'synth', name: 'Synth Keyboard', cat: 'tech', price: 380, mount: 'floor', col: 0x1d1d1d,
    build(c) {
      const g = new THREE.Group();
      for (const s of [-1, 1]) { rod(g, [s * 0.35, 0, -0.2], [s * 0.35, 0.75, 0.15], 0.015, DARK); rod(g, [s * 0.35, 0, 0.2], [s * 0.35, 0.75, -0.15], 0.015, DARK); }
      B(g, 1.0, 0.08, 0.32, c, 0, 0.75, 0, { rad: 0.015 });
      const k = plane(g, 0.88, 0.16, new THREE.MeshStandardMaterial({ map: artTexture('keys'), roughness: 0.5 }), 0, 0.832, 0.06); k.rotation.x = -Math.PI / 2;
      for (let i = 0; i < 6; i++) C(g, 0.01, 0.02, 0xffd166, -0.4 + i * 0.05, 0.83, -0.08);
      return g;
    } },
  { id: 'microscope', name: 'Microscope', cat: 'tech', price: 320, mount: 'surface', col: 0xf2f2f2,
    build(c) {
      const g = new THREE.Group(); B(g, 0.18, 0.03, 0.22, c, 0, 0, 0); B(g, 0.05, 0.3, 0.06, c, 0, 0.03, -0.07);
      B(g, 0.13, 0.012, 0.12, DARK, 0, 0.12, 0.02);
      const tube = C(g, 0.025, 0.2, c, 0, 0.22, 0, {}); tube.rotation.x = 0.4; tube.position.set(0, 0.28, -0.02);
      C(g, 0.015, 0.06, BLACK, 0, 0.36, -0.07); C(g, 0.012, 0.05, METAL, 0, 0.15, 0.02, { m: 0.8 });
      return g;
    } },
  { id: 'printer', name: 'Printer', cat: 'tech', price: 140, mount: 'surface', col: 0xe9ecef,
    build(c) { const g = new THREE.Group(); B(g, 0.45, 0.2, 0.36, c, 0, 0, 0, { rad: 0.02 }); B(g, 0.3, 0.003, 0.12, 0xffffff, 0, 0.11, 0.2, { rad: 0 }); B(g, 0.32, 0.01, 0.02, BLACK, 0, 0.2, -0.1); return g; } },
  { id: 'camera_desk', name: 'Photo Camera', cat: 'tech', price: 250, mount: 'surface', col: 0x1f1f1f,
    build(c) { const g = new THREE.Group(); B(g, 0.14, 0.09, 0.07, c, 0, 0, 0, { rad: 0.012 }); const l = C(g, 0.035, 0.08, BLACK, 0, 0.045, 0.07); l.rotation.x = Math.PI / 2; l.position.y = 0.045; B(g, 0.05, 0.03, 0.04, c, -0.03, 0.09, 0); C(g, 0.008, 0.012, 0xe63946, 0.045, 0.09, 0); return g; } },

  // ===================== CREATIVE =====================
  { id: 'easel', name: 'Easel & Canvas', cat: 'creative', price: 140, mount: 'floor', col: 0xb08968,
    build(c) {
      const g = new THREE.Group();
      rod(g, [-0.3, 0, 0.15], [0, 1.7, 0], 0.02, c); rod(g, [0.3, 0, 0.15], [0, 1.7, 0], 0.02, c); rod(g, [0, 0, -0.4], [0, 1.6, 0], 0.02, c);
      B(g, 0.7, 0.03, 0.08, c, 0, 0.7, 0.13);
      const cv = new THREE.Group(); cv.position.set(0, 1.1, 0.12); cv.rotation.x = -0.09; g.add(cv);
      B(cv, 0.62, 0.78, 0.03, 0xffffff, 0, -0.39, 0, { rad: 0 });
      plane(cv, 0.6, 0.76, artMat('painting'), 0, 0, 0.016);
      return g;
    } },
  { id: 'paint_set', name: 'Paint Palette', cat: 'creative', price: 40, mount: 'surface', col: 0xd4a373,
    build(c) {
      const g = new THREE.Group(); C(g, 0.14, 0.012, c, 0, 0, 0); [0xe63946, 0xffd166, 0x06d6a0, 0x118ab2, 0x8338ec, 0xffffff].forEach((cc, i) => { const a = i * 0.9; S(g, 0.018, cc, Math.cos(a) * 0.09, 0.015, Math.sin(a) * 0.09, { s: [1, 0.4, 1] }); });
      C(g, 0.035, 0.1, 0xa8dadc, 0.2, 0, 0, { op: 0.5 }); for (let i = 0; i < 3; i++) rod(g, [0.2, 0.02, 0], [0.18 + i * 0.02, 0.2, (i - 1) * 0.02], 0.004, 0x6b4226);
      return g;
    } },
  { id: 'guitar', name: 'Guitar on Stand', cat: 'creative', price: 260, mount: 'floor', col: 0xd4a373,
    build(c) {
      const g = new THREE.Group(); rod(g, [-0.15, 0, 0.1], [0, 0.35, -0.05], 0.01, BLACK); rod(g, [0.15, 0, 0.1], [0, 0.35, -0.05], 0.01, BLACK); rod(g, [0, 0, -0.2], [0, 0.6, -0.08], 0.01, BLACK);
      const gt = new THREE.Group(); gt.position.set(0, 0.06, 0); gt.rotation.x = -0.15; g.add(gt);
      S(gt, 0.19, c, 0, 0.22, 0, { s: [1, 1, 0.42] }); S(gt, 0.14, c, 0, 0.46, 0, { s: [1, 1, 0.42] });
      const h = C(gt, 0.045, 0.01, BLACK, 0, 0.33, 0.04); h.rotation.x = Math.PI / 2; h.position.y = 0.36;
      B(gt, 0.05, 0.5, 0.025, 0x5e3a1a, 0, 0.55, 0.0); B(gt, 0.07, 0.12, 0.025, BLACK, 0, 1.04, 0);
      return g;
    } },
  { id: 'drums', name: 'Drum Kit', cat: 'creative', price: 600, lvl: 3, mount: 'floor', col: 0xc1121f,
    build(c) {
      const g = new THREE.Group();
      const kick = C(g, 0.27, 0.38, c, 0, 0.27, 0); kick.rotation.x = Math.PI / 2; kick.position.set(0, 0.28, 0);
      const drum = (x, y, z, r, h) => { C(g, r, h, c, x, y, z); C(g, r * 1.01, 0.005, 0xf8f8f8, x, y + h, z); C(g, 0.008, y, METAL, x, 0, z, { m: 0.8 }); };
      drum(-0.4, 0.55, 0.2, 0.17, 0.14); drum(0.45, 0.42, 0.25, 0.2, 0.3); drum(-0.14, 0.62, -0.08, 0.12, 0.12); drum(0.14, 0.62, -0.08, 0.12, 0.12);
      for (const [x, y, z] of [[-0.6, 1.05, -0.1], [0.55, 1.15, -0.2], [-0.62, 0.8, 0.35]]) { C(g, 0.009, y, METAL, x, 0, z, { m: 0.8 }); C(g, 0.21, 0.008, 0xd4af37, x, y, z, { rt: 0.04, m: 0.9, r: 0.25 }); }
      C(g, 0.16, 0.06, BLACK, 0.05, 0.48, 0.65); C(g, 0.02, 0.48, METAL, 0.05, 0, 0.65);
      return g;
    } },
  { id: 'arch_model', name: 'Building Model', cat: 'creative', price: 200, mount: 'surface', col: 0xf8f8f8,
    build(c) {
      const g = new THREE.Group(); B(g, 0.52, 0.02, 0.42, 0xdedede, 0, 0, 0, { rad: 0 });
      [[-0.15, -0.1, 0.12, 0.3], [0.05, -0.08, 0.14, 0.18], [0.16, 0.08, 0.1, 0.12], [-0.12, 0.1, 0.16, 0.08]].forEach(([x, z, w, h]) => B(g, w, h, w, c, x, 0.02, z, { rad: 0.003 }));
      B(g, 0.09, 0.22, 0.09, 0xa8dadc, 0.15, 0.02, -0.12, { op: 0.55, r: 0.05 });
      for (let i = 0; i < 4; i++) S(g, 0.025, LEAF, -0.22 + i * 0.13, 0.05, 0.18, { low: true });
      return g;
    } },
  { id: 'globe', name: 'Desk Globe', cat: 'creative', price: 70, mount: 'surface', col: 0xb08968,
    build(c) { const g = new THREE.Group(); C(g, 0.07, 0.02, c, 0, 0, 0); C(g, 0.01, 0.08, c, 0, 0.02, 0); const s = S(g, 0.11, 0, 0, 0.21, 0, { mat: new THREE.MeshStandardMaterial({ map: artTexture('globe'), roughness: 0.5 }) }); s.rotation.z = 0.4; g.userData.spin = s; const a = T(g, 0.125, 0.006, 0xd4af37, 0, 0.21, 0, { arc: Math.PI, m: 0.8 }); a.rotation.z = 0.4 + Math.PI / 2; return g; },
    tick(o, t, dt) { if (o.userData.spin) o.userData.spin.rotation.y += dt * 0.4; } },
  { id: 'telescope', name: 'Telescope', cat: 'creative', price: 300, lvl: 2, mount: 'floor', col: 0xf1f1f1,
    build(c) { const g = new THREE.Group(); tripod(g, 1.1, DARK); const t = C(g, 0.06, 0.8, c, 0, 0, 0, { rt: 0.045 }); t.rotation.x = -0.9; t.position.set(0, 1.2, 0.1); C(g, 0.012, 0.08, BLACK, 0, 0.98, -0.2); return g; } },
  { id: 'typewriter', name: 'Typewriter', cat: 'creative', price: 180, mount: 'surface', col: 0x2d6a4f,
    build(c) {
      const g = new THREE.Group(); const b = B(g, 0.38, 0.1, 0.3, c, 0, 0, 0, { rad: 0.025 });
      for (let r = 0; r < 3; r++) for (let k = 0; k < 9; k++) C(g, 0.011, 0.02, WHITE, -0.13 + k * 0.032 + r * 0.008, 0.08 + r * 0.012, 0.1 - r * 0.035, { seg: 10 });
      const roll = C(g, 0.025, 0.42, BLACK, 0, 0, 0); roll.rotation.z = Math.PI / 2; roll.position.set(0, 0.13, -0.09);
      const p = B(g, 0.22, 0.2, 0.004, 0xffffff, 0, 0.13, -0.1, { rad: 0 }); p.rotation.x = -0.2;
      return g;
    } },
  { id: 'sewing', name: 'Sewing Machine', cat: 'creative', price: 220, mount: 'surface', col: 0xf1faee,
    build(c) {
      const g = new THREE.Group(); B(g, 0.42, 0.06, 0.18, c, 0, 0, 0, { rad: 0.02 }); B(g, 0.09, 0.24, 0.15, c, 0.15, 0.06, 0, { rad: 0.02 });
      B(g, 0.4, 0.08, 0.15, c, -0.01, 0.26, 0, { rad: 0.03 }); B(g, 0.06, 0.08, 0.1, c, -0.17, 0.18, 0, { rad: 0.015 });
      C(g, 0.002, 0.08, METAL, -0.17, 0.1, 0.02); C(g, 0.018, 0.04, 0xe63946, 0.05, 0.34, 0); B(g, 0.1, 0.03, 0.155, 0xe5989b, 0.0, 0.29, 0, { rad: 0.01 });
      return g;
    } },
  { id: 'whiteboard', name: 'Whiteboard', cat: 'creative', price: 130, mount: 'floor', col: 0xbfc5cc,
    build(c) {
      const g = new THREE.Group();
      for (const s of [-1, 1]) { B(g, 0.04, 1.6, 0.04, c, s * 0.62, 0, 0, { m: 0.5 }); B(g, 0.05, 0.04, 0.5, c, s * 0.62, 0, 0, { m: 0.5 }); }
      B(g, 1.24, 0.84, 0.04, c, 0, 0.75, 0, { m: 0.5, rad: 0.01 });
      plane(g, 1.18, 0.78, artMat('whiteboard'), 0, 1.17, 0.021);
      B(g, 1.0, 0.03, 0.06, c, 0, 0.72, 0.04);
      return g;
    } },
  { id: 'books', name: 'Book Stack', cat: 'creative', price: 30, mount: 'surface', col: null,
    build() { const g = new THREE.Group(); const r = rng('stack'); let y = 0; for (let i = 0; i < 5; i++) { const h = 0.03 + r() * 0.03; const b = B(g, 0.2 + r() * 0.06, h, 0.15 + r() * 0.04, BOOK_COLORS[i], 0, y, 0, { rad: 0.004 }); b.rotation.y = (r() - 0.5) * 0.5; y += h; } return g; } },
  { id: 'flasks', name: 'Lab Flasks', cat: 'creative', price: 90, mount: 'surface', col: 0x7bf1a8,
    build(c) {
      const g = new THREE.Group(); B(g, 0.36, 0.015, 0.12, 0x8d6e63, 0, 0, 0);
      [[-0.11, c], [0, 0xff70a6], [0.11, 0x70d6ff]].forEach(([x, cc]) => { C(g, 0.045, 0.08, cc, x, 0.015, 0, { rt: 0.015, mat: glow(cc, 1.3) }); C(g, 0.05, 0.12, 0xffffff, x, 0.015, 0, { rt: 0.016, op: 0.25, r: 0.05 }); C(g, 0.016, 0.07, 0xffffff, x, 0.13, 0, { op: 0.25, r: 0.05 }); });
      return g;
    } },
  { id: 'vinyl', name: 'Record Player', cat: 'creative', price: 200, mount: 'surface', col: 0x7f5539,
    build(c) {
      const g = new THREE.Group(); B(g, 0.42, 0.1, 0.34, c, 0, 0, 0, { rad: 0.012 });
      const rec = new THREE.Group(); rec.position.set(-0.04, 0.1, 0); g.add(rec); g.userData.spin = rec;
      C(rec, 0.14, 0.006, BLACK, 0, 0, 0, { r: 0.3 }); C(rec, 0.045, 0.007, 0xe63946, 0, 0, 0); S(rec, 0.008, METAL, 0.09, 0.008, 0);
      rod(g, [0.17, 0.12, -0.12], [0.05, 0.12, 0.05], 0.005, METAL, { m: 0.9 });
      return g;
    },
    tick(o, t, dt) { if (o.userData.spin) o.userData.spin.rotation.y -= dt * 3.5; } },

  // ===================== DECOR =====================
  { id: 'rug_round', name: 'Round Rug', cat: 'decor', price: 60, mount: 'floor', flat: true, comfy: true, col: 0xe76f51,
    build(c) { const g = new THREE.Group(); C(g, 0.9, 0.012, c, 0, 0, 0, { seg: 48, r: 1 }); C(g, 0.68, 0.013, shade(c, 1.25), 0, 0, 0, { seg: 48, r: 1 }); C(g, 0.36, 0.014, shade(c, 0.8), 0, 0, 0, { seg: 48, r: 1 }); g.traverse((m) => m.isMesh && (m.castShadow = false)); return g; } },
  { id: 'rug_rect', name: 'Big Rug', cat: 'decor', price: 90, mount: 'floor', flat: true, comfy: true, col: 0x264653,
    build(c) { const g = new THREE.Group(); B(g, 2.2, 0.012, 1.5, c, 0, 0, 0, { rad: 0, r: 1 }); B(g, 2.0, 0.013, 1.3, 0xe9c46a, 0, 0, 0, { rad: 0, r: 1 }); B(g, 1.9, 0.014, 1.2, c, 0, 0, 0, { rad: 0, r: 1 }); B(g, 0.6, 0.015, 0.6, 0xe9c46a, 0, 0, 0, { rad: 0, r: 1 }).rotation.y = Math.PI / 4; g.traverse((m) => m.isMesh && (m.castShadow = false)); return g; } },
  { id: 'poster', name: 'Poster', cat: 'decor', price: 30, mount: 'wall', col: 0xffb4a2,
    build(c) { const g = new THREE.Group(); plane(g, 0.5, 0.7, new THREE.MeshStandardMaterial({ map: artTexture('poster', '#' + new THREE.Color(c).getHexString()), roughness: 0.8 }), 0, 0, 0.006); return g; } },
  { id: 'frame', name: 'Framed Art', cat: 'decor', price: 70, mount: 'wall', col: 0x3d2c2e,
    build(c) { const g = new THREE.Group(); B(g, 0.7, 0.52, 0.035, c, 0, -0.26, 0.0175, { rad: 0.006 }); plane(g, 0.6, 0.42, artMat('landscape'), 0, 0, 0.036); return g; } },
  { id: 'clock', name: 'Wall Clock', cat: 'decor', price: 40, mount: 'wall', col: 0x1d3557,
    build(c) {
      const g = new THREE.Group(); const f = C(g, 0.19, 0.04, c, 0, 0, 0, { seg: 40 }); f.rotation.x = Math.PI / 2; f.position.set(0, 0, 0.02);
      const face = C(g, 0.17, 0.005, 0xffffff, 0, 0, 0, { seg: 40 }); face.rotation.x = Math.PI / 2; face.position.set(0, 0, 0.042);
      const h = new THREE.Group(); h.position.z = 0.047; g.add(h); B(h, 0.014, 0.09, 0.005, BLACK, 0, 0, 0, { rad: 0 });
      const m = new THREE.Group(); m.position.z = 0.05; g.add(m); B(m, 0.008, 0.14, 0.005, BLACK, 0, 0, 0, { rad: 0 });
      g.userData.hands = [h, m]; return g;
    },
    tick(o) {
      const mh = o.userData.modelHands;
      if (mh) {
        const d = new Date(), q = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1);
        const ang = [((d.getHours() % 12) + d.getMinutes() / 60) / 12, (d.getMinutes() + d.getSeconds() / 60) / 60, d.getSeconds() / 60];
        mh.forEach((h, i) => h.quaternion.copy(h.userData.base).multiply(q.setFromAxisAngle(z, -ang[i] * Math.PI * 2)));
        return;
      }
      const [h, m] = o.userData.hands || []; if (!h) return; const d = new Date(); m.rotation.z = -(d.getMinutes() + d.getSeconds() / 60) / 60 * Math.PI * 2; h.rotation.z = -((d.getHours() % 12) + d.getMinutes() / 60) / 12 * Math.PI * 2; } },
  { id: 'neon', name: 'Neon Sign', cat: 'decor', price: 150, mount: 'wall', col: 0xff4fd8,
    build(c, ctx) {
      const g = new THREE.Group(); B(g, 0.9, 0.3, 0.015, 0xffffff, 0, -0.15, 0.03, { op: 0.15, r: 0.1, rad: 0 });
      const m = new THREE.MeshBasicMaterial({ map: textTexture(ctx.neon || 'CREATE', '#' + new THREE.Color(c).getHexString()), transparent: true, color: new THREE.Color(0xffffff).multiplyScalar(2.2), depthWrite: false });
      plane(g, 0.9, 0.28, m, 0, 0, 0.04); return g;
    } },
  { id: 'shelf_wall', name: 'Floating Shelf', cat: 'decor', price: 50, mount: 'wall', col: 0xc49a6c,
    build(c) { const g = new THREE.Group(); B(g, 0.8, 0.03, 0.22, c, 0, -0.1, 0.11); books(g, -0.37, -0.05, -0.07, 0.11, 0.16, 'shelfw'); pot(g, 0.05, 0.08, POT, 0.18, 0.11); g.children.slice(-2).forEach((m) => (m.position.y -= 0.07)); bush(g, 0.18, 0.04, 0.11, 0.07, 'sw'); S(g, 0.04, 0xd4af37, 0.32, -0.03, 0.11, { m: 0.8, r: 0.3 }); return g; } },
  { id: 'acoustic', name: 'Acoustic Panels', cat: 'decor', price: 120, mount: 'wall', col: 0x264653,
    build(c) { const g = new THREE.Group(); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) B(g, 0.3, 0.3, 0.05, (i + j) % 2 ? c : shade(c, 1.5), -0.32 + i * 0.32, -0.31 + j * 0.32, 0.025, { rad: 0.015, r: 1 }); return g; } },
  { id: 'window', name: 'Window', cat: 'decor', price: 150, mount: 'wall', col: 0xffffff, sunny: true,
    build(c) {
      const g = new THREE.Group(); plane(g, 0.9, 1.1, windowGlass, 0, 0, 0.01);
      B(g, 1.0, 0.06, 0.08, c, 0, 0.55, 0.04); B(g, 1.0, 0.06, 0.08, c, 0, -0.61, 0.04); B(g, 0.06, 1.2, 0.08, c, -0.47, -0.6, 0.04); B(g, 0.06, 1.2, 0.08, c, 0.47, -0.6, 0.04);
      B(g, 0.03, 1.1, 0.04, c, 0, -0.55, 0.03); B(g, 0.9, 0.03, 0.04, c, 0, -0.015, 0.03); B(g, 1.1, 0.04, 0.16, c, 0, -0.65, 0.08);
      return g;
    } },
  { id: 'moodboard', name: 'Mood Board', cat: 'decor', price: 80, mount: 'wall', col: 0xc8a47e,
    build(c) { const g = new THREE.Group(); B(g, 0.9, 0.6, 0.03, c, 0, -0.3, 0.015, { r: 1, rad: 0.005 }); const r = rng('mood'); for (let i = 0; i < 9; i++) { const p = plane(g, 0.14 + r() * 0.06, 0.12 + r() * 0.06, mat([0xffd166, 0xffffff, 0xa8dadc, 0xffafcc, 0xcdb4db, 0x90be6d][i % 6]), -0.33 + (i % 5) * 0.165, -0.15 + Math.floor(i / 5) * 0.27 + (r() - 0.5) * 0.04, 0.032 + i * 0.0005); p.rotation.z = (r() - 0.5) * 0.3; S(g, 0.01, 0xe63946, p.position.x, p.position.y + 0.06, 0.035); } return g; } },
  { id: 'map', name: 'World Map', cat: 'decor', price: 60, mount: 'wall', col: 0x2b2d42,
    build(c) { const g = new THREE.Group(); B(g, 1.0, 0.66, 0.03, c, 0, -0.33, 0.015, { rad: 0.004 }); plane(g, 0.94, 0.6, artMat('map'), 0, 0, 0.031); return g; } },
  { id: 'cat', name: 'Studio Cat', cat: 'decor', price: 250, lvl: 2, mount: 'floor', comfy: true, noCollide: true, col: 0xf4a261,
    build(c) {
      const g = new THREE.Group(); const body = new THREE.Group(); g.add(body); g.userData.body = body;
      S(body, 0.13, c, 0, 0.17, 0, { s: [0.8, 0.75, 1.3] }); S(body, 0.08, c, 0, 0.27, 0.17);
      for (const s of [-1, 1]) { C(body, 0.025, 0.05, c, s * 0.04, 0.33, 0.17, { rt: 0.001, seg: 4 }); S(body, 0.012, BLACK, s * 0.03, 0.29, 0.24); }
      S(body, 0.01, 0xff8fab, 0, 0.26, 0.25);
      for (const [x, z] of [[-0.05, 0.09], [0.05, 0.09], [-0.05, -0.09], [0.05, -0.09]]) C(body, 0.022, 0.1, c, x, 0, z);
      rod(body, [0, 0.2, -0.15], [0, 0.38, -0.26], 0.017, shade(c, 0.85));
      return g;
    },
    tick(o, t, dt, world) {
      const u = o.userData;
      if (!world || world.dragging === o) return;
      if (!u.target || u.wait > 0) {
        u.wait = (u.wait ?? 2) - dt;
        if (u.wait <= 0) { const b = world.room; u.target = new THREE.Vector3((Math.random() - 0.5) * (b.w - 0.6), 0, (Math.random() - 0.5) * (b.d - 0.6)); }
        if (u.body) u.body.position.y = Math.abs(Math.sin(t * 2)) * 0.003;
        return;
      }
      const p = o.position, d = u.target.clone().sub(p); d.y = 0;
      const dist = d.length();
      if (dist < 0.05) { u.target = null; u.wait = 2 + Math.random() * 5; return; }
      d.normalize();
      p.addScaledVector(d, Math.min(dist, dt * 0.45));
      o.rotation.y = Math.atan2(d.x, d.z);
      if (u.body) u.body.position.y = Math.abs(Math.sin(t * 12)) * 0.015;
    } },
  { id: 'aquarium', name: 'Aquarium', cat: 'decor', price: 280, lvl: 2, mount: 'surface', comfy: true, col: 0x48cae4,
    build(c) {
      const g = new THREE.Group(); B(g, 0.64, 0.04, 0.32, DARK, 0, 0, 0); B(g, 0.64, 0.04, 0.32, DARK, 0, 0.42, 0);
      B(g, 0.6, 0.36, 0.28, c, 0, 0.05, 0, { op: 0.35, r: 0.05, rad: 0 }); B(g, 0.6, 0.04, 0.28, 0xe9d8a6, 0, 0.04, 0, { rad: 0 });
      for (let i = 0; i < 4; i++) rod(g, [-0.22 + i * 0.13, 0.06, -0.06], [-0.2 + i * 0.13, 0.22 + (i % 2) * 0.1, -0.08], 0.01, 0x52b788);
      g.userData.fish = [0xff7b00, 0xffd60a, 0xff006e].map((cc, i) => S(g, 0.025, cc, 0, 0.2 + i * 0.06, 0.04, { s: [1.6, 1, 0.6] }));
      return g;
    },
    tick(o, t) { (o.userData.fish || []).forEach((f, i) => { const a = t * (0.6 + i * 0.25) + i * 2; f.position.x = Math.sin(a) * 0.22; f.position.z = Math.cos(a * 0.7) * 0.06; f.rotation.y = Math.cos(a) > 0 ? 0 : Math.PI; }); } },
  { id: 'fridge', name: 'Mini Fridge', cat: 'decor', price: 160, mount: 'floor', surface: true, comfy: true, col: 0x9bf6ff,
    build(c) { const g = new THREE.Group(); B(g, 0.5, 0.82, 0.52, c, 0, 0, 0, { rad: 0.04 }); B(g, 0.03, 0.3, 0.03, METAL, 0.18, 0.4, 0.27, { m: 0.8 }); B(g, 0.46, 0.005, 0.01, shade(c, 0.85), 0, 0.6, 0.262, { rad: 0 }); return g; } },
  { id: 'coffee', name: 'Coffee Machine', cat: 'decor', price: 120, mount: 'surface', comfy: true, col: 0x343a40,
    build(c) { const g = new THREE.Group(); B(g, 0.2, 0.04, 0.24, c, 0, 0, 0); B(g, 0.2, 0.3, 0.1, c, 0, 0, -0.07, { rad: 0.02 }); B(g, 0.2, 0.06, 0.2, c, 0, 0.28, -0.02, { rad: 0.02 }); C(g, 0.035, 0.07, 0xffffff, 0, 0.04, 0.04); S(g, 0.008, 0x06d6a0, 0.06, 0.32, 0.08, { mat: glow(0x06d6a0, 3) }); return g; } },
  { id: 'mug', name: 'Coffee Mug', cat: 'decor', price: 10, mount: 'surface', col: 0xff006e,
    build(c) { const g = new THREE.Group(); C(g, 0.04, 0.09, c, 0, 0, 0); C(g, 0.035, 0.005, 0x4a2c2a, 0, 0.08, 0); const h = T(g, 0.025, 0.007, c, 0.045, 0.045, 0); return g; } },
  { id: 'trophy', name: 'Creator Cup', cat: 'decor', price: 500, lvl: 4, mount: 'surface', col: 0xffd166,
    build(c) { const g = new THREE.Group(); B(g, 0.14, 0.06, 0.14, BLACK, 0, 0, 0); C(g, 0.02, 0.08, c, 0, 0.06, 0, { m: 0.9, r: 0.2 }); C(g, 0.08, 0.13, c, 0, 0.14, 0, { rt: 0.04, m: 0.9, r: 0.2 }); for (const s of [-1, 1]) { const h = T(g, 0.035, 0.008, c, s * 0.08, 0.22, 0, { m: 0.9, r: 0.2 }); } S(g, 0.03, c, 0, 0.32, 0, { m: 0.9, r: 0.2, low: true }); return g; } },
  { id: 'fan', name: 'Floor Fan', cat: 'decor', price: 60, mount: 'floor', col: 0xf1f1f1,
    build(c) {
      const g = new THREE.Group(); C(g, 0.16, 0.03, c, 0, 0, 0); C(g, 0.015, 0.9, c, 0, 0.03, 0);
      const head = new THREE.Group(); head.position.set(0, 1.02, 0.05); g.add(head);
      const cage = T(head, 0.18, 0.006, c, 0, 0, 0.03); const bl = new THREE.Group(); bl.position.z = 0.03; head.add(bl); g.userData.spin = bl;
      for (let i = 0; i < 3; i++) { const b = S(bl, 0.08, 0x8ecae6, 0, 0, 0, { s: [0.5, 1, 0.1] }); b.position.set(Math.cos(i * 2.09) * 0.08, Math.sin(i * 2.09) * 0.08, 0); b.rotation.z = i * 2.09 + Math.PI / 2; }
      C(head, 0.04, 0.1, c, 0, 0, -0.05).rotation.x = Math.PI / 2;
      return g;
    },
    tick(o, t, dt) { if (o.userData.spin) o.userData.spin.rotation.z += dt * 14; } },

  // ===================== LIGHTING =====================
  { id: 'lamp_floor', name: 'Floor Lamp', cat: 'lighting', price: 80, mount: 'floor', col: 0xf6e7cb, light: { y: 1.45, color: 0xffd8a8, power: 2.2 },
    build(c) { const g = new THREE.Group(); C(g, 0.15, 0.03, DARK, 0, 0, 0); C(g, 0.012, 1.42, DARK, 0, 0.03, 0); C(g, 0.22, 0.26, c, 0, 1.36, 0, { rt: 0.15, open: true, side: THREE.DoubleSide, r: 0.9 }); S(g, 0.05, 0, 0, 1.45, 0, { mat: glow(0xffe0a8, 2) }); return g; } },
  { id: 'lamp_desk', name: 'Desk Lamp', cat: 'lighting', price: 45, mount: 'surface', col: 0xffd166, light: { y: 0.42, z: 0.1, color: 0xffe2b0, power: 1.2 },
    build(c) {
      const g = new THREE.Group(); C(g, 0.07, 0.02, c, 0, 0, 0); rod(g, [0, 0.02, -0.03], [0, 0.32, -0.05], 0.009, c); rod(g, [0, 0.32, -0.05], [0, 0.42, 0.1], 0.009, c);
      const h = C(g, 0.07, 0.1, c, 0, 0, 0, { rt: 0.025, open: true, side: THREE.DoubleSide }); h.position.set(0, 0.38, 0.12); h.rotation.x = 0.5; S(g, 0.025, 0, 0, 0.36, 0.13, { mat: glow(0xfff0c0, 2) }); return g;
    } },
  { id: 'lamp_lava', name: 'Lava Lamp', cat: 'lighting', price: 55, mount: 'surface', col: 0xff477e, light: { y: 0.25, color: 0xff477e, power: 0.6 },
    build(c) {
      const g = new THREE.Group(); C(g, 0.06, 0.08, METAL, 0, 0, 0, { rt: 0.04, m: 0.8, r: 0.3 }); C(g, 0.04, 0.22, c, 0, 0.08, 0, { rt: 0.025, op: 0.45, r: 0.1 }); C(g, 0.025, 0.05, METAL, 0, 0.3, 0, { rt: 0.015, m: 0.8 });
      g.userData.blobs = [0, 1, 2].map((i) => S(g, 0.016, 0, 0, 0.12 + i * 0.05, 0, { mat: glow(c, 2.2) }));
      return g;
    },
    tick(o, t) { (o.userData.blobs || []).forEach((b, i) => { b.position.y = 0.11 + ((Math.sin(t * 0.6 + i * 2.1) + 1) / 2) * 0.16; b.scale.setScalar(0.8 + Math.sin(t + i) * 0.3); }); } },
  { id: 'led_strip', name: 'LED Light Bar', cat: 'lighting', price: 70, mount: 'wall', col: 0x00f5d4, light: { y: 0, z: 0.2, color: 0x00f5d4, power: 0.9, tint: true },
    build(c) { const g = new THREE.Group(); B(g, 1.2, 0.035, 0.035, c, 0, -0.0175, 0.0175, { mat: glow(c, 3), rad: 0 }); return g; } },
  { id: 'string_lights', name: 'Fairy Lights', cat: 'lighting', price: 60, mount: 'wall', col: 0xffd166,
    build(c) {
      const g = new THREE.Group(); const pts = []; for (let i = 0; i <= 20; i++) { const x = -0.7 + i * 0.07; pts.push(new THREE.Vector3(x, -Math.sin((i / 20) * Math.PI) * 0.18, 0.03)); }
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.003, 4), mat(0x333333)); g.add(tube);
      pts.forEach((p, i) => { if (i % 2) S(g, 0.016, 0, p.x, p.y - 0.015, p.z, { mat: glow(i % 4 === 1 ? c : 0xffffff, 2.4) }); });
      return g;
    } },

  // ===================== PLANTS =====================
  { id: 'plant_pot', name: 'Potted Plant', cat: 'plants', price: 35, mount: 'surface', col: POT,
    build(c) { const g = new THREE.Group(); pot(g, 0.14, 0.24, c); bush(g, 0, 0.33, 0, 0.2, 'pp'); return g; } },
  { id: 'monstera', name: 'Monstera', cat: 'plants', price: 70, mount: 'floor', col: 0xf2f2f2,
    build(c) {
      const g = new THREE.Group(); pot(g, 0.19, 0.32, c);
      const r = rng('mon'); for (let i = 0; i < 9; i++) { const yaw = (i / 9) * Math.PI * 2 + r(); const h = 0.5 + r() * 0.5; rod(g, [0, 0.3, 0], [Math.sin(yaw) * 0.15, h, Math.cos(yaw) * 0.15], 0.007, 0x52734d); leaf(g, 0.36, 0.28, shade(0x2d6a4f, 0.9 + r() * 0.3), Math.sin(yaw) * 0.15, h, Math.cos(yaw) * 0.15, yaw, 0.4 + r() * 0.4); }
      return g;
    } },
  { id: 'cactus', name: 'Cactus', cat: 'plants', price: 20, mount: 'surface', col: 0xffffff,
    build(c) { const g = new THREE.Group(); pot(g, 0.06, 0.08, c); C(g, 0.035, 0.18, 0x588157, 0, 0.07, 0, { seg: 8 }); S(g, 0.035, 0x588157, 0, 0.25, 0, { flat: true }); C(g, 0.02, 0.07, 0x588157, 0.045, 0.14, 0, { seg: 8 }); S(g, 0.012, 0xff70a6, 0, 0.29, 0); return g; } },
  { id: 'succulent', name: 'Succulent Trio', cat: 'plants', price: 30, mount: 'surface', col: 0xe9edc9,
    build(c) { const g = new THREE.Group(); [-0.09, 0, 0.09].forEach((x, i) => { pot(g, 0.04, 0.06, c, x, 0); for (let k = 0; k < 6; k++) { const a = k * 1.05; const l = C(g, 0.012, 0.05, [0x95d5b2, 0xb7e4c7, 0x74c69d][i], x + Math.cos(a) * 0.015, 0.06, Math.sin(a) * 0.015, { rt: 0.001, seg: 5 }); l.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); } }); return g; } },
  { id: 'tree', name: 'Fiddle Leaf Tree', cat: 'plants', price: 120, lvl: 2, mount: 'floor', col: 0x3d3d3d,
    build(c) {
      const g = new THREE.Group(); pot(g, 0.2, 0.36, c); rod(g, [0, 0.3, 0], [0.03, 1.2, 0], 0.025, 0x6b4f3a);
      const r = rng('fig'); for (let i = 0; i < 22; i++) { const yaw = r() * Math.PI * 2; const y = 0.8 + r() * 0.9; leaf(g, 0.22, 0.18, shade(0x40916c, 0.8 + r() * 0.4), Math.sin(yaw) * 0.08, y, Math.cos(yaw) * 0.08, yaw, 0.2 + r() * 0.7); }
      return g;
    } },
  { id: 'plant_hanging', name: 'Hanging Plant', cat: 'plants', price: 50, mount: 'wall', col: 0xf4f1de,
    build(c) {
      const g = new THREE.Group(); B(g, 0.02, 0.02, 0.25, DARK, 0, 0.28, 0.125); rod(g, [0, 0.29, 0.24], [0, 0.05, 0.24], 0.003, 0x888888);
      C(g, 0.08, 0.1, c, 0, -0.05, 0.24, { rt: 0.11 }); bush(g, 0, 0.06, 0.24, 0.1, 'hp');
      const r = rng('vine'); for (let v = 0; v < 5; v++) { const a = v * 1.25; for (let k = 0; k < 6; k++) S(g, 0.022, shade(LEAF, 0.8 + r() * 0.4), Math.cos(a) * 0.11, 0.0 - k * 0.07, 0.24 + Math.sin(a) * 0.11, { low: true }); }
      return g;
    } },
  // ---- added with the detailed model set ----
  { id: 'ottoman', name: 'Leather Ottoman', cat: 'furniture', price: 80, mount: 'floor', seat: true, comfy: true, col: 0x3b2a22,
    build(c) { const g = new THREE.Group(); B(g, 0.88, 0.4, 0.62, c, 0, 0.06, 0, { rad: 0.06, r: 0.5 }); legs4(g, 0.8, 0.54, 0.06, BLACK); return g; } },
  { id: 'lounge_chair', name: 'Lounge Chair', cat: 'furniture', price: 280, lvl: 2, mount: 'floor', seat: true, comfy: true, col: 0x6b4a32,
    build(c) { const g = new THREE.Group(); C(g, 0.3, 0.04, METAL, 0, 0, 0, { m: 0.8 }); C(g, 0.03, 0.36, METAL, 0, 0.04, 0, { m: 0.8 }); B(g, 0.8, 0.16, 0.8, c, 0, 0.4, 0, { rad: 0.06, r: 0.5 }); const b = B(g, 0.8, 0.8, 0.14, c, 0, 0.5, -0.36, { rad: 0.06, r: 0.5 }); b.rotation.x = -0.25; return g; } },
  { id: 'vase', name: 'Ceramic Vase', cat: 'decor', price: 45, mount: 'surface', col: 0xf2f0ea,
    build(c) { const g = new THREE.Group(); C(g, 0.06, 0.28, c, 0, 0, 0, { rt: 0.04, r: 0.2 }); S(g, 0.1, c, 0, 0.12, 0, { r: 0.2 }); return g; } },
  { id: 'shelf_steel', name: 'Steel Shelving', cat: 'furniture', price: 140, mount: 'floor', col: 0xc49a6c,
    build(c) { const g = new THREE.Group(); for (const x of [-0.28, 0.28]) for (const z of [-0.23, 0.23]) B(g, 0.025, 2.1, 0.025, BLACK, x, 0, z, { m: 0.6 }); for (let i = 0; i < 5; i++) B(g, 0.58, 0.025, 0.48, c, 0, 0.1 + i * 0.48, 0); return g; } },
];

function tripodAt(g, x, h) {
  const t = new THREE.Group(); t.position.x = x; g.add(t);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + Math.PI / 2; rod(t, [Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25], [0, 0.4, 0], 0.01, DARK); }
  C(t, 0.014, h, DARK, 0, 0, 0);
}

export const CATEGORIES = [
  { id: 'all', name: 'All', emoji: '✨' },
  { id: 'furniture', name: 'Furniture', emoji: '🛋️' },
  { id: 'tech', name: 'Tech', emoji: '💻' },
  { id: 'creative', name: 'Creative', emoji: '🎨' },
  { id: 'decor', name: 'Decor', emoji: '🖼️' },
  { id: 'lighting', name: 'Lights', emoji: '💡' },
  { id: 'plants', name: 'Plants', emoji: '🪴' },
];

export const BY_ID = Object.fromEntries(CATALOG.map((d) => [d.id, d]));
CATALOG.forEach((d) => { d.lvl = d.lvl || 1; d.tags = d.tags || []; });

export const PALETTE = [0xffffff, 0xf4f3ef, 0x2b2d33, 0x18181b, 0xc49a6c, 0x8d6e63, 0xe63946, 0xff6b6b, 0xf4a261, 0xffd166, 0x90be6d, 0x2a9d8f, 0x48cae4, 0x457b9d, 0x3a3f5c, 0x9d4edd, 0xff4fd8, 0xffafcc];

// Build a placed item model. ctx = { prof, screen, neon }
export function buildItem(def, color, ctx = {}) {
  const g = modelInstance(def.id) || def.build(color ?? def.col, ctx);
  g.userData.def = def;
  return g;
}

// items that use a detailed model can't be recolored
for (const id of Object.keys(MODEL_FOR)) if (BY_ID[id]) BY_ID[id].model = true;
