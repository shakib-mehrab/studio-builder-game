// Game state: credits, levels, studios, goals, achievements, daily gift. Saved in the browser.
import { BY_ID, CATALOG } from '../data/catalog.js';
import { PROF, ROOM_SIZES, THEMES } from '../data/professions.js';
import { vibe } from './score.js';

const KEY = 'studio-builder-save-v1';
export const START_CREDITS = 1500;
export const uid = () => Math.random().toString(36).slice(2, 9);
const today = () => new Date().toISOString().slice(0, 10);

export const xpForLevel = (L) => 60 * L * (L - 1);
export function levelOf(xp) { let L = 1; while (xp >= xpForLevel(L + 1)) L++; return L; }

const CLIENTS = [['Nova Records', '🎧'], ['Pixel Bakery', '🧁'], ['Moonlight Studio', '🌙'], ['Mr. Pebble', '🪨'], ['Bright Ideas Co.', '💡'], ['Luna, your #1 fan', '🦄'],
  ['Coffee & Code Club', '☕'], ['Tiny Giants Inc.', '🐘'], ['Grandma Rose', '🌹'], ['The Daily Doodle', '📰'], ['Rocket Kids', '🚀'], ['Cloud Nine Cafe', '☁️']];

export const ACHIEVEMENTS = [
  { id: 'first_item', emoji: '🪄', name: 'First Step', desc: 'Place your first item', test: (g) => g.data.stats.placed >= 1 },
  { id: 'decorator', emoji: '🛋️', name: 'Decorator', desc: 'Have 12 items in one studio', test: (g) => g.ownStudio && g.ownStudio.items.length >= 12 },
  { id: 'collector', emoji: '📦', name: 'Collector', desc: 'Place 50 items in total', test: (g) => g.data.stats.placed >= 50 },
  { id: 'vibe50', emoji: '😊', name: 'Good Vibes', desc: 'Reach a studio rating of 50', test: (g) => g.ownStudio && vibe(g.ownStudio).total >= 50 },
  { id: 'vibe80', emoji: '😎', name: 'Pro Studio', desc: 'Reach a studio rating of 80', test: (g) => g.ownStudio && vibe(g.ownStudio).total >= 80 },
  { id: 'vibe95', emoji: '👑', name: 'Legend', desc: 'Reach a studio rating of 95', test: (g) => g.ownStudio && vibe(g.ownStudio).total >= 95 },
  { id: 'flow1', emoji: '⚡', name: 'In the Flow', desc: 'Finish a work session', test: (g) => g.data.stats.sessions >= 1 },
  { id: 'flow10', emoji: '🌊', name: 'Flow Master', desc: 'Finish 10 work sessions', test: (g) => g.data.stats.sessions >= 10 },
  { id: 'combo', emoji: '🔥', name: 'Combo Star', desc: 'Get a x15 combo', test: (g) => g.data.stats.bestCombo >= 15 },
  { id: 'share', emoji: '📣', name: 'Show Off', desc: 'Share a studio', test: (g) => g.data.stats.shares >= 1 },
  { id: 'friend', emoji: '🤝', name: 'Better Together', desc: 'Build with a friend live', test: (g) => g.data.stats.coop >= 1 },
  { id: 'explorer', emoji: '🧭', name: 'Explorer', desc: 'Visit 3 studios', test: (g) => g.data.stats.visits >= 3 },
  { id: 'lvl5', emoji: '⭐', name: 'Rising Star', desc: 'Reach level 5', test: (g) => g.level >= 5 },
  { id: 'lvl10', emoji: '🌟', name: 'Superstar', desc: 'Reach level 10', test: (g) => g.level >= 10 },
  { id: 'hats', emoji: '🎩', name: 'Many Hats', desc: 'Own 3 studios', test: (g) => g.data.studios.length >= 3 },
  { id: 'rich', emoji: '💰', name: 'Big Saver', desc: 'Hold 5,000 credits', test: (g) => g.data.credits >= 5000 },
  { id: 'cat', emoji: '🐱', name: 'Cat Person', desc: 'Adopt a studio cat', test: (g) => g.ownStudio?.items.some((i) => i.id === 'cat') },
  { id: 'painter', emoji: '🎨', name: 'Color Lover', desc: 'Recolor 5 items', test: (g) => g.data.stats.recolors >= 5 },
];

function fresh() {
  return {
    v: 1, player: { name: '', avatar: '😀' }, credits: START_CREDITS, xp: 0, studios: [], current: null,
    stats: { placed: 0, sold: 0, sessions: 0, earned: 0, shares: 0, visits: 0, coop: 0, recolors: 0, bestCombo: 0, likes: 0 },
    quests: { active: [], done: 0 }, achievements: {}, daily: { last: null, streak: 0 }, lastSeen: Date.now(),
    liked: {}, friends: [], settings: { sound: true, music: false, quality: 'high' }, tutorial: 0,
  };
}

export class Game extends EventTarget {
  constructor() {
    super();
    try { this.data = JSON.parse(localStorage.getItem(KEY)); } catch { this.data = null; }
    if (this.data) this.data = { ...fresh(), ...this.data, stats: { ...fresh().stats, ...this.data.stats }, settings: { ...fresh().settings, ...this.data.settings } };
    this.isNew = !this.data || !this.data.studios.length;
    if (!this.data) this.data = fresh();
    this.override = null; // studio shown instead of ours (visit / live guest)
    this._vibe = null;
  }

  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  get studio() { return this.override || this.data.studios.find((s) => s.id === this.data.current) || null; }
  get ownStudio() { return this.data.studios.find((s) => s.id === this.data.current) || null; }
  get level() { return levelOf(this.data.xp); }
  get credits() { return this.data.credits; }

  vibe() {
    if (!this.studio) return { total: 0, parts: [], label: '', tip: '' };
    if (!this._vibe) this._vibe = vibe(this.studio);
    return this._vibe;
  }

  changed() {
    this._vibe = null;
    this.checkAchievements();
    this.emit('change');
    this.save();
  }

  save() {
    clearTimeout(this._t);
    this._t = setTimeout(() => {
      this.data.lastSeen = Date.now();
      try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { console.warn('save failed', e); }
    }, 300);
  }

  saveNow() { this.data.lastSeen = Date.now(); localStorage.setItem(KEY, JSON.stringify(this.data)); }

  // ---------- money & xp ----------
  earn(n, from = '') {
    n = Math.round(n);
    if (!n) return;
    this.data.credits += n;
    if (n > 0) this.data.stats.earned += n;
    this.emit('credits', { delta: n, from });
    this.changed();
  }

  canAfford(n) { return this.data.credits >= n; }

  addXp(n) {
    const before = this.level;
    this.data.xp += Math.round(n);
    const after = this.level;
    if (after > before) {
      const bonus = after * 100;
      this.data.credits += bonus;
      this.emit('levelup', { level: after, bonus, unlocked: CATALOG.filter((d) => d.lvl === after) });
    }
    this.changed();
  }

  // ---------- studios ----------
  newStudio({ name, profession, sizeId, themeId, custom }) {
    const size = ROOM_SIZES.find((s) => s.id === sizeId) || ROOM_SIZES[1];
    const theme = THEMES.find((t) => t.id === themeId) || THEMES[0];
    const room = { w: custom?.w || size.w, d: custom?.d || size.d, h: custom?.h || size.h, wall: theme.wall, wallStyle: theme.wallStyle, floor: theme.floor };
    const s = { id: uid(), name: name || `My ${PROF[profession].name} Studio`, profession, room, items: starterItems(room, profession), created: Date.now() };
    this.data.studios.push(s);
    this.data.current = s.id;
    this.data.quests.active = [];
    this.fillQuests();
    this.changed();
    return s;
  }

  switchStudio(id) {
    this.data.current = id;
    this.data.quests.active = [];
    this.fillQuests();
    this.changed();
  }

  deleteStudio(id) {
    this.data.studios = this.data.studios.filter((s) => s.id !== id);
    if (this.data.current === id) this.data.current = this.data.studios[0]?.id || null;
    this.changed();
  }

  // ---------- goals (client requests) ----------
  progressOf(q) {
    const st = this.studio, s = this.data.stats;
    if (!st) return 0;
    const defs = st.items.map((r) => BY_ID[r.id]).filter(Boolean);
    switch (q.type) {
      case 'have': return st.items.some((r) => r.id === q.id) ? 1 : 0;
      case 'plants': return defs.filter((d) => d.cat === 'plants').length;
      case 'lights': return defs.filter((d) => d.cat === 'lighting' || d.light).length;
      case 'wall': return defs.filter((d) => d.mount === 'wall').length;
      case 'count': return st.items.length;
      case 'vibe': return this.vibe().total;
      case 'sessions': return s.sessions - q.base;
      case 'share': return s.shares - q.base;
      case 'visits': return s.visits - q.base;
      case 'recolor': return s.recolors - q.base;
      default: return 0;
    }
  }

  fillQuests() {
    const st = this.ownStudio;
    if (!st) return;
    const act = this.data.quests.active;
    let guard = 0;
    while (act.length < 3 && guard++ < 40) {
      const q = this.makeQuest(st);
      if (q && !act.some((a) => a.type === q.type && a.id === q.id)) act.push(q);
    }
  }

  makeQuest(st) {
    const p = PROF[st.profession];
    const s = this.data.stats;
    const [client, cEmoji] = CLIENTS[Math.floor(Math.random() * CLIENTS.length)];
    const has = new Set(st.items.map((i) => i.id));
    const v = vibe(st).total;
    const defs = st.items.map((r) => BY_ID[r.id]).filter(Boolean);
    const roll = Math.random();
    let q;
    if (roll < 0.38) {
      const lvl = this.level;
      const want = p.keys.filter((k) => !has.has(k) && BY_ID[k].lvl <= lvl + 1);
      if (!want.length) return null;
      const d = BY_ID[want[Math.floor(Math.random() * want.length)]];
      q = { type: 'have', id: d.id, target: 1, text: `Get a ${d.name} for your studio`, reward: Math.round(d.price * 0.45 + 40) };
    } else if (roll < 0.5) {
      if (v >= 95) return null;
      const t = Math.min(100, Math.ceil((v + 8) / 5) * 5);
      q = { type: 'vibe', target: t, text: `Reach a studio rating of ${t}`, reward: 60 + t * 2 };
    } else if (roll < 0.62) {
      q = { type: 'sessions', base: s.sessions, target: 2, text: 'Finish 2 work sessions', reward: 120 };
    } else if (roll < 0.7) {
      const n = defs.filter((d) => d.cat === 'plants').length + 2;
      q = { type: 'plants', target: n, text: `Have ${n} plants`, reward: 70 + n * 10 };
    } else if (roll < 0.77) {
      const n = defs.filter((d) => d.cat === 'lighting' || d.light).length + 1;
      q = { type: 'lights', target: n, text: `Have ${n} light${n > 1 ? 's' : ''}`, reward: 80 + n * 10 };
    } else if (roll < 0.84) {
      const n = defs.filter((d) => d.mount === 'wall').length + 2;
      q = { type: 'wall', target: n, text: `Hang ${n} things on your walls`, reward: 90 + n * 8 };
    } else if (roll < 0.9) {
      q = { type: 'visits', base: s.visits, target: 1, text: 'Visit a studio in the Gallery', reward: 80 };
    } else if (roll < 0.95) {
      q = { type: 'recolor', base: s.recolors, target: 1, text: 'Give an item a new color', reward: 50 };
    } else {
      q = { type: 'share', base: s.shares, target: 1, text: 'Share your studio with a friend', reward: 150 };
    }
    return { ...q, uid: uid(), client, cEmoji, xp: Math.round(q.reward / 3) };
  }

  claimQuest(qid) {
    const act = this.data.quests.active;
    const q = act.find((a) => a.uid === qid);
    if (!q || this.progressOf(q) < q.target) return null;
    this.data.quests.active = act.filter((a) => a !== q);
    this.data.quests.done++;
    this.earn(q.reward, 'goal');
    this.addXp(q.xp);
    this.fillQuests();
    this.changed();
    return q;
  }

  skipQuest(qid) {
    this.data.quests.active = this.data.quests.active.filter((a) => a.uid !== qid);
    this.fillQuests();
    this.changed();
  }

  // ---------- achievements ----------
  checkAchievements() {
    for (const a of ACHIEVEMENTS) {
      if (!this.data.achievements[a.id] && a.test(this)) {
        this.data.achievements[a.id] = Date.now();
        this.data.credits += 100;
        this.data.xp += 40;
        setTimeout(() => this.emit('achievement', a), 400);
      }
    }
  }

  // ---------- daily gift & passive income ----------
  dailyReady() { return this.data.daily.last !== today(); }

  claimDaily() {
    if (!this.dailyReady()) return 0;
    const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    this.data.daily.streak = this.data.daily.last === y ? this.data.daily.streak + 1 : 1;
    this.data.daily.last = today();
    const n = 150 + 50 * Math.min(this.data.daily.streak - 1, 6) + Math.floor(Math.random() * 10) * 10;
    this.earn(n, 'gift');
    this.addXp(25);
    return n;
  }

  offlineEarnings() {
    const mins = (Date.now() - (this.data.lastSeen || Date.now())) / 60000;
    if (mins < 5 || !this.ownStudio) return 0;
    const v = vibe(this.ownStudio).total;
    return Math.round(Math.min(mins / 60, 8) * (20 + v * 2));
  }

  passiveAmount() { return Math.max(1, Math.round(this.vibe().total / 7)); }
}

// A ready-to-use starter room for each profession
export function starterItems(room, prof) {
  const { w, d } = room;
  const back = -d / 2;
  const items = [
    { id: 'rug_round', x: 0, y: 0, z: 0.4, rot: 0 },
    { id: 'desk_basic', x: 0, y: 0, z: back + 0.36, rot: 0 },
    { id: 'chair_office', x: 0.1, y: 0, z: back + 0.95, rot: 0.3 },
    { id: 'plant_pot', x: w / 2 - 0.3, y: 0, z: back + 0.3, rot: 0 },
    { id: 'window', x: -w / 2 + 0.95, y: 1.5, z: back, rot: 0, wall: 'back' },
    { id: 'lamp_desk', x: 0.45, y: 0.76, z: back + 0.3, rot: -0.4 },
  ];
  const key = BY_ID[PROF[prof].starterKey];
  if (key.mount === 'surface') items.push({ id: key.id, x: -0.2, y: 0.76, z: back + 0.36, rot: 0 });
  else items.push({ id: key.id, x: w / 2 - 0.75, y: 0, z: 0.2, rot: -Math.PI / 2 });
  return items.map((i) => ({ ...i, uid: uid(), p: 0 }));
}
