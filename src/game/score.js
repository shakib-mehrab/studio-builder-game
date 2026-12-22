// "Vibe" score: a friendly 0-100 rating of how good a studio feels.
import { BY_ID } from '../data/catalog.js';
import { PROF, isGoodFor } from '../data/professions.js';

export function vibe(studio) {
  const defs = studio.items.map((r) => BY_ID[r.id]).filter(Boolean);
  const prof = PROF[studio.profession];
  const ids = new Set(defs.map((d) => d.id));
  const count = (f) => defs.filter(f).length;

  const keyHits = new Set(defs.filter((d) => isGoodFor(d, studio.profession)).map((d) => d.id)).size;
  const parts = [
    { key: 'tools', label: `${prof?.name || 'Creator'} gear`, emoji: prof?.emoji || '⭐', max: 35, value: Math.min(35, keyHits * 7),
      tip: () => { const miss = prof.keys.find((k) => !ids.has(k)); return miss ? `Add a ${BY_ID[miss].name}` : 'All set!'; } },
    { key: 'work', label: 'Work spot', emoji: '🪑', max: 15,
      value: (defs.some((d) => d.surface && d.mount === 'floor') ? 8 : 0) + (defs.some((d) => d.seat) ? 7 : 0),
      tip: () => (defs.some((d) => d.surface && d.mount === 'floor') ? 'Add a chair' : 'Add a desk or table') },
    { key: 'comfort', label: 'Comfort', emoji: '🛋️', max: 15, value: Math.min(15, count((d) => d.comfy) * 4),
      tip: () => 'Add a rug, sofa, bean bag or a cat' },
    { key: 'light', label: 'Lighting', emoji: '💡', max: 10, value: Math.min(10, count((d) => d.cat === 'lighting' || d.light) * 3.5 + (ids.has('window') ? 3 : 0)),
      tip: () => 'Add a lamp or a window' },
    { key: 'nature', label: 'Nature', emoji: '🪴', max: 10, value: Math.min(10, count((d) => d.cat === 'plants') * 3.5),
      tip: () => 'Add some plants' },
    { key: 'style', label: 'Personality', emoji: '🖼️', max: 15,
      value: Math.min(15, count((d) => d.mount === 'wall') * 3 + new Set(defs.map((d) => d.cat)).size * 1.2),
      tip: () => 'Decorate your walls' },
  ];
  // cramped penalty
  const area = studio.room.w * studio.room.d;
  const used = studio.items.reduce((a, r) => { const d = BY_ID[r.id]; return a + (d && d.mount === 'floor' && !d.flat ? 0.6 : 0); }, 0);
  let total = parts.reduce((a, p) => a + p.value, 0);
  const cramped = used / area > 0.55;
  if (cramped) total -= 10;
  total = Math.max(0, Math.round(total));
  const weakest = parts.filter((p) => p.value < p.max).sort((a, b) => (b.max - b.value) - (a.max - a.value))[0];
  return { total, parts, label: label(total), tip: cramped ? 'It feels crowded: give things some space' : weakest ? weakest.tip() : 'Everything is in place. Great studio.' };
}

export function label(v) {
  if (v < 15) return 'Empty Box';
  if (v < 30) return 'Getting Started';
  if (v < 50) return 'Cozy';
  if (v < 70) return 'Inspiring';
  if (v < 85) return 'Pro Studio';
  return 'Legendary';
}
