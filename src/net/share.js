// Share links: a whole studio packed into the URL (compressed), no server needed.
import { uid } from '../game/game.js';

const r2 = (n) => Math.round(n * 100) / 100;

export function pack(studio, owner) {
  return {
    n: studio.name, p: studio.profession, o: owner?.name || 'A friend', a: owner?.avatar || '😀',
    r: [studio.room.w, studio.room.d, studio.room.h, studio.room.wall, studio.room.wallStyle, studio.room.floor],
    i: studio.items.map((it) => [it.id, r2(it.x), r2(it.y), r2(it.z), r2(it.rot || 0), it.wall || 0, it.c ?? 0]),
  };
}

export function unpack(o) {
  return {
    id: 'v_' + uid(), name: o.n, profession: o.p, owner: o.o, avatar: o.a,
    room: { w: o.r[0], d: o.r[1], h: o.r[2], wall: o.r[3], wallStyle: o.r[4], floor: o.r[5] },
    items: o.i.map(([id, x, y, z, rot, wall, c]) => ({ uid: uid(), id, x, y, z, rot, ...(wall ? { wall } : {}), ...(c ? { c } : {}) })),
  };
}

const b64u = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function stream(bytes, T) {
  const s = new Blob([bytes]).stream().pipeThrough(new T('deflate-raw'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

export async function encodeStudio(studio, owner) {
  const json = new TextEncoder().encode(JSON.stringify(pack(studio, owner)));
  try { return 'z' + b64u(await stream(json, CompressionStream)); } catch { return 'j' + b64u(json); }
}

export async function decodeStudio(code) {
  const kind = code[0], data = unb64u(code.slice(1));
  const bytes = kind === 'z' ? await stream(data, DecompressionStream) : data;
  return unpack(JSON.parse(new TextDecoder().decode(bytes)));
}

export function shareUrl(code) {
  return `${location.origin}${location.pathname}#s=${code}`;
}

export function shareTargets(url, text) {
  const u = encodeURIComponent(url), t = encodeURIComponent(text);
  return [
    { name: 'X', emoji: '𝕏', href: `https://twitter.com/intent/tweet?text=${t}&url=${u}` },
    { name: 'Facebook', emoji: 'f', href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
    { name: 'WhatsApp', emoji: '💬', href: `https://wa.me/?text=${t}%20${u}` },
    { name: 'Reddit', emoji: '👽', href: `https://www.reddit.com/submit?url=${u}&title=${t}` },
    { name: 'LinkedIn', emoji: 'in', href: `https://www.linkedin.com/sharing/share-offsite/?url=${u}` },
    { name: 'Telegram', emoji: '✈️', href: `https://t.me/share/url?url=${u}&text=${t}` },
  ];
}
