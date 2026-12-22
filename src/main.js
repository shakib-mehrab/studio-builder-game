import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './style.css';
import { World } from './engine/world.js';
import { Interaction } from './engine/interaction.js';
import { Game, uid, xpForLevel, ACHIEVEMENTS } from './game/game.js';
import { BY_ID, PALETTE, CATEGORIES } from './data/catalog.js';
import { PROF, PROFESSIONS, ROOM_SIZES, THEMES, WALL_COLORS } from './data/professions.js';
import { FLOORS, WALL_STYLES } from './engine/textures.js';
import { GALLERY } from './data/gallery.js';
import { Store, CAT_ICON } from './ui/store.js';
import { $, $$, h, esc, fmt, openModal, toast, floatText, copyText, topModal, avatar, AV_COLORS } from './ui/dom.js';
import { ic } from './ui/icons.js';
import { sfx, music } from './game/audio.js';
import { runCreateSession } from './game/minigame.js';
import { vibe as vibeOf } from './game/score.js';
import { encodeStudio, decodeStudio, shareUrl, shareTargets } from './net/share.js';
import { Live } from './net/live.js';
import { thumb, forgetThumb } from './engine/thumbs.js';
import { loadModels } from './data/models.js';

const REACTIONS = ['thumbs', 'heart', 'laugh', 'flame', 'party', 'star'];
const BADGE_ICON = { first_item: 'sparkles', decorator: 'sofa', collector: 'package', vibe50: 'thumbs', vibe80: 'award', vibe95: 'crown', flow1: 'zap', flow10: 'waves', combo: 'flame', share: 'share', friend: 'handshake', explorer: 'compass', lvl5: 'star', lvl10: 'trophy', hats: 'layers', rich: 'wallet', cat: 'cat', painter: 'paint' };
const PART_ICON = { work: 'armchair', comfort: 'sofa', light: 'bulb', nature: 'leaf', style: 'image' };
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const clone = (o) => JSON.parse(JSON.stringify(o));
const cr = (n) => `${fmt(n)} cr`;

class App {
  /** A detailed model finished loading: swap it into the room and refresh its previews. */
  modelReady(id) {
    for (const e of [...this.world.items.values()]) if (e.def.id === id) this.world.rebuild(e);
    if (this.world.rendering) this.world.rebuildRenderScene?.();
    forgetThumb(id);
    const def = BY_ID[id];
    $(`.asset[data-id="${id}"] .th, [data-thumb="${id}"], .unlocks [data-id="${id}"] .th`).forEach((th) =>
      thumb(def, this.world.ctx).then((url) => (th.innerHTML = `<img src="${url}" alt="" draggable="false">`)));
  }

  constructor() {
    this.game = new Game();
    this.world = new World($('#viewport'));
    loadModels(BY_ID, (id) => this.modelReady(id));
    this.live = new Live();
    this.mode = 'home'; // home | visit | guest
    this.undoStack = [];
    this.chat = [];
    this.inspTab = 'props';
    this._closed = new Set();
    this.inter = new Interaction(this.world, {
      canEdit: () => this.mode !== 'visit' && !this.world.rendering,
      onPlace: (def, pl, color) => this.place(def, pl, color),
      onMoved: (changed) => this.moved(changed),
      onSelect: (u) => this.onSelect(u),
      onInvalid: (msg) => { this.sfx('error'); toast(msg, 'warn'); },
      onCursor: (p) => this.live.active && this.live.send({ t: 'cursor', x: p.x, z: p.z, name: this.me.name }),
      onDragStart: () => this.sfx('pick'),
    });
    this.buildShell();
    this.store = new Store($('#library'), this);
    this.world.onFrame = () => this.inter.tick();
    if (innerWidth < 1000) document.body.classList.add('lib-closed');
    this.applySettings();
    this.bindUI();
    this.bindGame();
    this.bindLive();
    setInterval(() => this.passiveTick(), 45000);
    window.addEventListener('beforeunload', () => this.game.saveNow());
    this.route();
  }

  get me() { return this.game.data.player; }
  sfx(n) { sfx.play(n); }
  toast(m, k, ms, i) { toast(m, k, ms, i); }

  // ======================= shell =======================
  buildShell() {
    const t = (id, icon, tip, cls = '') => `<button class="tool ${cls}" id="${id}" data-tip="${tip}">${ic(icon, 18)}</button>`;
    $('#tools').innerHTML = [
      t('tLib', 'layers', 'Toggle Library'),
      '<div class="tool-sep"></div>',
      t('tSelect', 'select', 'Select / move', 'on'),
      t('tRotL', 'rotL', 'Rotate left  Q', 'edit-only'),
      t('tRotR', 'rotR', 'Rotate right  E', 'edit-only'),
      t('tDup', 'copy', 'Duplicate  D', 'edit-only'),
      t('tDel', 'trash', 'Sell / remove  Del', 'edit-only'),
      t('tUndo', 'undo', 'Undo  Ctrl+Z', 'edit-only'),
      '<div class="tool-sep"></div>',
      t('tFrame', 'frame', 'Frame room  F'),
      t('tTop', 'top', 'Top view  T'),
      t('tTour', 'orbit', 'Turntable'),
      t('tNight', 'moon', 'Night lighting  N'),
      t('tPhoto', 'camera', 'Presentation mode'),
      t('tRender', 'sparkles', 'Photoreal render'),
      '<div class="tool-grow"></div>',
      t('tInsp', 'sliders', 'Inspector', 'mobile-only'),
      t('tMusic', 'music2', 'Background music'),
      t('tHelp', 'help', 'Controls & help'),
    ].join('');
    $('#tUndo').disabled = true;
    $('.brand').insertAdjacentHTML('afterend', '<button class="hbtn mobile-only" id="btnMenuM" title="Menu">' + ic('grid', 17) + '</button>');
    $('#btnGift').innerHTML = ic('gift', 17);
    $('#btnSettings').innerHTML = ic('settings', 17);
    $('#btnWork').innerHTML = `${ic('zap', 15)}<span class="lbl-t">Work session</span>`;
    $('#vpViews').innerHTML = `<button data-v="persp" class="on">${ic('box', 14)}Persp</button><button data-v="top">Top</button><button data-v="front">Front</button><button data-v="side">Side</button>`;
    $('#stage').appendChild(h(`<button class="btn photo-exit">${ic('x', 14)}Exit presentation</button>`));
    $('#inspector').innerHTML = `<div class="panel"><div class="ptabs">
        <button data-it="props">${ic('sliders', 14)}Properties</button>
        <button data-it="scene">${ic('tree', 14)}Outliner</button>
        <button data-it="goals">${ic('target', 14)}Goals<span class="badge" data-goalbadge hidden></span></button>
      </div><div class="pbody" id="inspBody"></div></div>`;
  }

  status(html) { $('#stHint').innerHTML = html || this.defaultHint(); }
  defaultHint() {
    if (this.mode === 'visit') return `Viewing a shared studio · <span class="kbd">Drag</span> orbit · <span class="kbd">Scroll</span> zoom`;
    if (this.inter.selected) return `<span class="kbd">Q</span><span class="kbd">E</span> rotate · <span class="kbd">D</span> duplicate · <span class="kbd">Del</span> sell · <span class="kbd">Esc</span> deselect`;
    return `Drag assets from the Library into the room · <span class="kbd">Left-drag</span> orbit · <span class="kbd">Right-drag</span> pan · <span class="kbd">Scroll</span> zoom`;
  }

  // ======================= routing =======================
  async route() {
    const hash = location.hash;
    const join = new URLSearchParams(location.search).get('join');
    if (hash.startsWith('#s=')) {
      try {
        const st = await decodeStudio(hash.slice(3));
        st.code = hash.slice(3);
        this.rememberFriend(st);
        history.replaceState(null, '', location.pathname);
        this.visit(st);
        toast(`You're viewing ${esc(st.owner)}'s studio`);
        return;
      } catch (e) {
        console.warn(e);
        toast('That studio link could not be opened', 'warn');
        history.replaceState(null, '', location.pathname);
      }
    }
    if (join) {
      history.replaceState(null, '', location.pathname);
      if (!this.me.name) await this.askName('A friend invited you to build together. Enter a name so they know who joined.');
      this.joinLive(join);
      return;
    }
    if (this.game.isNew) this.openWelcome();
    else {
      this.loadHome();
      this.welcomeBack();
    }
  }

  ctxFor(st) {
    const p = PROF[st.profession] || PROFESSIONS[0];
    return { prof: p.id, screen: p.screen, neon: p.neon };
  }

  loadStudio(st, frame = true) {
    this.inter.cancel();
    this.inter.select(null);
    this.world.clearItems();
    this.world.setContext(this.ctxFor(st));
    this.world.setRoom(st.room);
    this.world.syncItems(st.items);
    if (frame) this.world.frameRoom(true);
    this.undoStack = [];
    $('#tUndo').disabled = true;
    this.store.render();
    this.refreshHUD();
    this.renderInspector();
    this.status();
  }

  loadHome() {
    this.mode = 'home';
    this.game.override = null;
    document.body.classList.remove('visiting', 'guest');
    if (!this.game.ownStudio) return this.openNewStudio(true);
    this.game.fillQuests();
    this.loadStudio(this.game.ownStudio);
    this.game.changed();
    this.coach();
  }

  // ======================= editing =======================
  place(def, pl, color) {
    const g = this.game;
    if (def.lvl > g.level) { toast(`Unlocks at level ${def.lvl}`, 'warn', 2800, 'lock'); return false; }
    if (!g.canAfford(def.price)) { this.notEnough(def.price); return false; }
    const st = g.studio;
    const before = clone(st.items);
    const first = !st.items.some((i) => i.id === def.id);
    const rec = { uid: uid(), id: def.id, x: pl.x, y: pl.y, z: pl.z, rot: pl.rot || 0, p: def.price };
    if (pl.wall) rec.wall = pl.wall;
    if (color != null) rec.c = color;
    st.items.push(rec);
    this.world.addItem(rec);
    this.pushUndo(before, -def.price);
    g.data.stats.placed++;
    g.earn(-def.price, 'buy');
    g.addXp(first ? 10 : 2);
    this.sfx('place');
    const lp = this.inter.lastPointer;
    if (lp) floatText(`-${fmt(def.price)}`, lp.x, lp.y - 20, 'neg');
    if (g.data.tutorial === 0) { g.data.tutorial = 1; this.coach(); }
    if (!this.inter.placing) this.status();
    this.afterEdit();
    return true;
  }

  moved(changed) {
    const st = this.game.studio;
    const map = new Map(changed.map((c) => [c.before.uid, c.before]));
    const before = st.items.map((i) => clone(map.get(i.uid) || i));
    this.pushUndo(before, 0);
    this.sfx('place');
    this.afterEdit();
  }

  sell(uidv) {
    const st = this.game.studio;
    const e = this.world.items.get(uidv);
    if (!e) return;
    const before = clone(st.items);
    const refund = Math.round((e.rec.p ?? e.def.price) * 0.6);
    const ontop = this.world.itemsOn(uidv);
    const p = this.world.project(e.box.getCenter(e.box.min.clone()));
    st.items = st.items.filter((i) => i.uid !== uidv);
    this.world.removeItem(uidv);
    for (const c of ontop) {
      c.rec.y = this.world.surfaceTop(c.rec.x, c.rec.z, new Set([c.rec.uid]));
      c.obj.position.y = c.rec.y;
      this.world.updateBox(c);
    }
    this.inter.select(null);
    this.pushUndo(before, refund);
    if (refund) { this.game.earn(refund, 'sell'); floatText(`+${fmt(refund)}`, p.x, p.y, 'pos'); this.sfx('sell'); } else this.sfx('whoosh');
    this.game.data.stats.sold++;
    this.afterEdit();
  }

  recolor(uidv, color) {
    const e = this.world.items.get(uidv);
    if (!e) return;
    const before = clone(this.game.studio.items);
    e.rec.c = color;
    this.world.rebuild(e);
    this.pushUndo(before, 0);
    this.game.data.stats.recolors++;
    this.sfx('pop');
    this.afterEdit();
  }

  pushUndo(items, delta) {
    this.undoStack.push({ items, delta });
    if (this.undoStack.length > 40) this.undoStack.shift();
    $('#tUndo').disabled = false;
  }

  undo() {
    const u = this.undoStack.pop();
    $('#tUndo').disabled = !this.undoStack.length;
    if (!u) return toast('Nothing to undo');
    const st = this.game.studio;
    st.items = u.items;
    this.inter.select(null);
    this.world.syncItems(st.items);
    if (u.delta) this.game.earn(-u.delta, 'undo');
    this.sfx('whoosh');
    this.afterEdit();
  }

  afterEdit() {
    this.game.changed();
    this.renderInspectorSoon();
    if (this.live.active) {
      clearTimeout(this._bt);
      this._bt = setTimeout(() => this.live.send({ t: 'items', items: this.game.studio.items }), 40);
    }
  }

  notEnough(price) {
    this.sfx('error');
    const need = price - this.game.credits;
    const s = $('#statCredits');
    s.classList.remove('shake'); void s.offsetWidth; s.classList.add('shake');
    toast(`You need ${cr(need)} more. <a href="#" data-earn>How to earn credits</a>`, 'warn', 4000, 'wallet');
  }

  duplicate(u) {
    const e = this.world.items.get(u);
    if (!e) return;
    if (!this.game.canAfford(e.def.price)) return this.notEnough(e.def.price);
    this.inter.startPlacing(e.def, e.rec.c ?? null, false);
    this.status(`Placing another <b>${esc(e.def.name)}</b> (${cr(e.def.price)}) · click in the room · <span class="kbd">Esc</span> cancel`);
  }

  onSelect(u) {
    if (u && this.game.data.tutorial === 1) { this.game.data.tutorial = 2; this.coach(); }
    if (u) { this.inspTab = this.inspTab === 'goals' ? 'props' : this.inspTab; if (innerWidth <= 900) document.body.classList.add('m-insp'); }
    this.status();
    this.renderInspector();
  }

  // ======================= Inspector =======================
  renderInspectorSoon() { clearTimeout(this._ri); this._ri = setTimeout(() => this.renderInspector(), 60); }

  renderInspector() {
    const body = $('#inspBody');
    if (!body) return;
    const ae = document.activeElement;
    if (ae && body.contains(ae) && ae.matches('input, select')) { this.renderInspectorSoon(); return; }
    $$('#inspector [data-it]').forEach((b) => b.classList.toggle('on', b.dataset.it === this.inspTab));
    const g = this.game;
    const claim = this.mode === 'home' ? g.data.quests.active.filter((q) => g.progressOf(q) >= q.target).length : 0;
    const gb = $('#inspector [data-goalbadge]');
    gb.hidden = !claim; gb.textContent = claim;
    const scroll = body.scrollTop;
    if (!g.studio) { body.innerHTML = ''; return; }
    if (this.inspTab === 'scene') body.innerHTML = this.outlinerHTML();
    else if (this.inspTab === 'goals') body.innerHTML = this.goalsHTML();
    else if (this.inter.selected && this.world.items.get(this.inter.selected)) body.innerHTML = this.objectHTML(this.world.items.get(this.inter.selected));
    else body.innerHTML = this.studioHTML();
    body.scrollTop = scroll;
    const th = body.querySelector('[data-thumb]');
    if (th) thumb(BY_ID[th.dataset.thumb], this.world.ctx).then((url) => (th.innerHTML = `<img src="${url}" alt="">`));
    $$('.section', body).forEach((s) => { if ((this._closed ||= new Set()).has(s.dataset.sec)) s.classList.add('closed'); });
  }

  sec(id, title, inner, icon = 'down') {
    return `<div class="section" data-sec="${id}"><button class="sh">${ic(icon, 13)}${title}</button><div class="sb">${inner}</div></div>`;
  }

  ratingHTML(st) {
    const v = vibeOf(st);
    const prof = PROF[st.profession];
    return this.sec('rating', 'Studio rating', `
      <div class="score"><b>${v.total}</b><em>/ 100</em><span>${v.label}</span></div>
      ${v.parts.map((p) => `<div class="vrow"><span>${esc(p.key === 'tools' ? prof.name + ' gear' : p.label)}</span><span class="mono">${Math.round(p.value)} / ${p.max}</span><div class="bar"><i style="width:${(p.value / p.max) * 100}%"></i></div></div>`).join('')}
      <div class="hint">${ic('bulb', 14)}<div>${esc(v.tip)}</div></div>
      <p class="muted" style="margin:10px 0 0;font-size:12px">A higher rating earns more from work sessions and from fans.</p>`);
  }

  studioHTML() {
    const st = this.game.studio;
    const r = st.room;
    const prof = PROF[st.profession];
    const own = this.mode !== 'visit';
    const objCount = st.items.length;
    const value = st.items.reduce((a, i) => a + (i.p ?? BY_ID[i.id]?.price ?? 0), 0);
    let html = `<div class="obj-head"><div class="th" style="color:${prof.color}">${ic(prof.icon, 26)}</div><div><b>${esc(st.name)}</b><small>${prof.name} studio${st.owner && !own ? ' · by ' + esc(st.owner) : ''}</small></div></div>`;
    if (!own) {
      html += this.sec('info', 'Studio', `<div class="kv"><span>Objects</span><b>${objCount}</b><span>Room</span><b>${r.w} × ${r.d} × ${r.h} m</b><span>Floor</span><b style="font-family:inherit">${FLOORS[r.floor]?.name || ''}</b></div>`);
      return html + this.ratingHTML(st);
    }
    html += this.sec('studio', 'Studio', `
      <div class="row"><label>Name</label><input class="field" data-f="name" maxlength="40" value="${esc(st.name)}"></div>
      <div class="row"><label>Objects</label><span class="read">${objCount} objects${value ? " · " + cr(value) : ""}</span></div>`);
    html += this.sec('room', 'Room', `
      <div class="row"><label>Size (m)</label><div class="fields3">
        <label class="num"><span>W</span><input class="field" type="number" data-dim="w" min="2.5" max="10" step="0.5" value="${r.w}"></label>
        <label class="num"><span>D</span><input class="field" type="number" data-dim="d" min="2.5" max="10" step="0.5" value="${r.d}"></label>
        <label class="num"><span>H</span><input class="field" type="number" data-dim="h" min="2.4" max="4" step="0.1" value="${r.h}"></label></div></div>
      <div class="row"><label>Preset</label><select class="field" data-f="preset"><option value="">Custom</option>${ROOM_SIZES.map((s) => `<option value="${s.id}" ${s.w === r.w && s.d === r.d ? 'selected' : ''}>${s.name} · ${s.w} × ${s.d}</option>`).join('')}</select></div>
      <div class="row"><label>Floor</label><select class="field" data-f="floor">${Object.entries(FLOORS).map(([k, v]) => `<option value="${k}" ${k === r.floor ? 'selected' : ''}>${v.name}</option>`).join('')}</select></div>
      <div class="row"><label>Wall finish</label><select class="field" data-f="wallStyle">${Object.entries(WALL_STYLES).map(([k, v]) => `<option value="${k}" ${k === r.wallStyle ? 'selected' : ''}>${v.name}</option>`).join('')}</select></div>
      <label class="lbl" style="margin-top:10px">Wall color</label>
      <div class="swatches">${WALL_COLORS.slice(0, 17).map((c) => `<button class="sw ${c.toLowerCase() === String(r.wall).toLowerCase() ? 'on' : ''}" data-wall="${c}" style="background:${c}" title="${c}"></button>`).join('')}<label class="sw custom" title="Custom color">${ic('plus', 12)}<input type="color" data-f="wallc" value="${r.wall}"></label></div>
      <label class="lbl">Style presets</label>
      <div class="themes" style="grid-template-columns:1fr 1fr">${THEMES.map((t) => `<button class="theme" data-theme="${t.id}"><i style="background:${t.wall}"></i><div><b>${t.name}</b><small>${FLOORS[t.floor].name}</small></div></button>`).join('')}</div>`);
    return html + this.ratingHTML(st);
  }

  objectHTML(e) {
    const d = e.def, rec = e.rec;
    const own = this.mode !== 'visit';
    const val = rec.p ?? d.price;
    const refund = Math.round(val * 0.6);
    const deg = ((Math.round((rec.rot || 0) * 180 / Math.PI) % 360) + 360) % 360;
    const on = rec.wall ? 'Wall' : d.mount === 'surface' && rec.y > 0.05 ? 'Surface' : 'Floor';
    const cat = CATEGORIES.find((c) => c.id === d.cat)?.name || d.cat;
    const cur = rec.c ?? d.col;
    let html = `<div class="obj-head"><div class="th" data-thumb="${d.id}"><div class="loader"></div></div><div><b>${esc(d.name)}</b><small>${cat} · ${val ? cr(val) : "Starter kit"}</small></div></div>`;
    html += this.sec('xf', 'Transform', `
      <div class="row"><label>Position</label><div class="fields3"><span class="read">X ${rec.x.toFixed(2)}</span><span class="read">Y ${rec.y.toFixed(2)}</span><span class="read">Z ${rec.z.toFixed(2)}</span></div></div>
      <div class="row"><label>Rotation</label><div class="btns" style="align-items:center"><span class="read" style="min-width:42px">${deg}°</span>${own && !rec.wall ? `<button class="btn icon-only" data-a="rl" title="Rotate left (Q)">${ic('rotL', 14)}</button><button class="btn icon-only" data-a="rr" title="Rotate right (E)">${ic('rotR', 14)}</button>` : ''}</div></div>
      <div class="row"><label>Placed on</label><span class="read">${on}</span></div>
      ${own ? '<p class="muted" style="font-size:12px;margin:6px 0 0">Drag the object in the viewport to move it. Things on top of a desk move with it.</p>' : ''}`);
    if (d.col != null && own && !d.model) {
      html += this.sec('mat', 'Color', `<div class="swatches">${PALETTE.map((c) => `<button class="sw ${c === cur ? 'on' : ''}" data-c="${c}" style="background:${hex(c)}"></button>`).join('')}<label class="sw custom" title="Custom color">${ic('plus', 12)}<input type="color" data-f="objc" value="${hex(cur ?? 0xffffff)}"></label></div>`);
    }
    if (own) {
      html += this.sec('act', 'Actions', `<div class="btns grid2">
        <button class="btn" data-a="dup">${ic('copy', 14)}Duplicate</button>
        <button class="btn" data-a="desel">${ic('check', 14)}Done</button></div>
        <button class="btn block danger" data-a="sell" style="margin-top:6px">${ic('trash', 14)}${refund ? `Sell for ${cr(refund)}` : 'Remove'}</button>`);
    }
    return html;
  }

  outlinerHTML() {
    const st = this.game.studio;
    const sel = this.inter.selected;
    if (!st.items.length) return '<div class="empty">The room is empty. Drag assets in from the Library.</div>';
    const groups = {};
    for (const r of st.items) { const d = BY_ID[r.id]; if (d) (groups[d.cat] ||= []).push({ r, d }); }
    let html = `<div class="outliner"><button class="ol-item ${sel ? '' : 'on'}" data-ol="">${ic('box', 14)}<span class="nm">${esc(st.name)}</span><span class="meta">${st.items.length}</span></button>`;
    for (const c of CATEGORIES) {
      const list = groups[c.id];
      if (!list) continue;
      html += `<div class="ol-group"><span>${c.name}</span><span>${list.length}</span></div>`;
      html += list.map(({ r, d }) => `<button class="ol-item ${r.uid === sel ? 'on' : ''}" data-ol="${r.uid}">${ic(CAT_ICON[d.cat], 14)}<span class="nm">${esc(d.name)}</span><span class="meta">${r.wall ? 'wall' : ''}</span></button>`).join('');
    }
    return html + '</div>';
  }

  goalsHTML() {
    const g = this.game;
    const lvl = g.level, x0 = xpForLevel(lvl), x1 = xpForLevel(lvl + 1);
    const pct = Math.min(100, ((g.data.xp - x0) / (x1 - x0)) * 100);
    let html = this.sec('lvl', 'Progress', `<div class="kv"><span>Level</span><b>${lvl}</b><span>Experience</span><b>${fmt(g.data.xp - x0)} / ${fmt(x1 - x0)}</b></div><div class="bar"><i style="width:${pct}%"></i></div>
      <p class="muted" style="font-size:12px;margin:8px 0 0">Each level adds bonus credits and unlocks new assets.</p>`);
    if (this.mode !== 'home') html += this.sec('goals', 'Client goals', '<div class="empty">Goals apply to your own studio.</div>');
    else {
      html += this.sec('goals', 'Client goals', g.data.quests.active.map((q) => {
        const p = Math.max(0, Math.min(q.target, g.progressOf(q)));
        const done = p >= q.target;
        return `<div class="goal ${done ? 'done' : ''}"><div class="from">${esc(q.client)}</div><div class="txt">${esc(q.text)}</div>
          <div class="bar"><i style="width:${(p / q.target) * 100}%"></i></div>
          <div class="foot"><span class="rw">${cr(q.reward)} · ${q.xp} XP</span><span class="pg">${p}/${q.target}</span>
          ${done ? `<button class="btn primary" data-claim="${q.uid}">Claim</button>` : `<button class="btn ghost" data-skip="${q.uid}" title="Replace with a different goal">Skip</button>`}</div></div>`;
      }).join('') + `<p class="muted" style="font-size:12px;margin:4px 0 0">${g.data.quests.done} goals completed</p>`);
    }
    const got = ACHIEVEMENTS.filter((a) => g.data.achievements[a.id]).length;
    html += this.sec('badges', `Badges · ${got}/${ACHIEVEMENTS.length}`, `<div class="badges">${ACHIEVEMENTS.map((a) => `<div class="bdg ${g.data.achievements[a.id] ? 'got' : ''}" title="${esc(a.desc)}">${ic(BADGE_ICON[a.id] || 'award', 18)}<b>${esc(a.name)}</b></div>`).join('')}</div>
      <p class="muted" style="font-size:12px;margin:8px 0 0">Each badge pays 100 cr and 40 XP. Hover for how to earn it.</p>`);
    return html;
  }

  bindInspector() {
    const box = $('#inspector');
    box.addEventListener('click', (e) => {
      const tb = e.target.closest('[data-it]');
      if (tb) { this.inspTab = tb.dataset.it; this.sfx('click'); return this.renderInspector(); }
      const sh = e.target.closest('.sh');
      if (sh) { const s = sh.parentElement; s.classList.toggle('closed'); this._closed[s.classList.contains('closed') ? 'add' : 'delete'](s.dataset.sec); return; }
      const ol = e.target.closest('[data-ol]');
      if (ol) { this.inter.select(ol.dataset.ol || null); if (ol.dataset.ol) { this.inspTab = 'scene'; this.renderInspector(); } return; }
      const claim = e.target.closest('[data-claim]')?.dataset.claim;
      if (claim) {
        const q = this.game.claimQuest(claim);
        if (q) { this.sfx('win'); toast(`${esc(q.client)}: goal complete · +${cr(q.reward)}`, 'gold', 3000, 'check'); }
        if (this.game.data.tutorial === 3) { this.game.data.tutorial = 4; this.coach(); }
        return this.renderInspector();
      }
      const skip = e.target.closest('[data-skip]')?.dataset.skip;
      if (skip) { this.game.skipQuest(skip); return this.renderInspector(); }
      if (this.mode === 'visit') return;
      const st = this.game.studio, r = st.room, u = this.inter.selected;
      const c = e.target.closest('[data-c]')?.dataset.c;
      if (c != null && u) return this.recolor(u, +c);
      const w = e.target.closest('[data-wall]')?.dataset.wall;
      if (w) { r.wall = w; return this.applyRoom(); }
      const th = e.target.closest('[data-theme]')?.dataset.theme;
      if (th) { const t = THEMES.find((x) => x.id === th); Object.assign(r, { wall: t.wall, wallStyle: t.wallStyle, floor: t.floor }); this.sfx('click'); return this.applyRoom(); }
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (!a || !u) return;
      this.sfx('click');
      if (a === 'rl') this.inter.rotate(-1);
      if (a === 'rr') this.inter.rotate(1);
      if (a === 'dup') this.duplicate(u);
      if (a === 'sell') this.sell(u);
      if (a === 'desel') this.inter.select(null);
    });
    box.addEventListener('change', (e) => {
      if (this.mode === 'visit') return;
      const st = this.game.studio, r = st.room;
      const t = e.target;
      const f = t.dataset.f;
      if (t.dataset.dim) {
        const lim = t.dataset.dim === 'h' ? [2.4, 4] : [2.5, 10];
        r[t.dataset.dim] = Math.min(lim[1], Math.max(lim[0], +t.value || r[t.dataset.dim]));
        t.blur();
        return this.applyRoom(true);
      }
      if (f === 'name') { st.name = t.value.trim() || st.name; t.blur(); this.afterEdit(); this.refreshHUD(); }
      if (f === 'preset' && t.value) { const s = ROOM_SIZES.find((x) => x.id === t.value); Object.assign(r, { w: s.w, d: s.d, h: s.h }); t.blur(); this.applyRoom(true); }
      if (f === 'floor' || f === 'wallStyle') { r[f] = t.value; t.blur(); this.applyRoom(); }
      if (f === 'objc' && this.inter.selected) { t.blur(); this.recolor(this.inter.selected, parseInt(t.value.slice(1), 16)); }
    });
    box.addEventListener('input', (e) => {
      if (e.target.dataset.f === 'wallc' && this.mode !== 'visit') { this.game.studio.room.wall = e.target.value; this.world.setRoom(this.game.studio.room); }
    });
    box.addEventListener('change', (e) => { if (e.target.dataset.f === 'wallc') { e.target.blur(); this.applyRoom(); } });
  }

  applyRoom(resize) {
    const st = this.game.studio;
    this.world.setRoom(st.room);
    if (resize) this.world.frameRoom();
    if (this.live.active) this.live.send({ t: 'room', room: st.room, items: st.items });
    this.afterEdit();
    this.refreshHUD();
  }

  // ======================= HUD =======================
  refreshHUD() {
    const g = this.game, st = g.studio;
    $('#statCredits .v').textContent = fmt(g.credits);
    const lvl = g.level, x0 = xpForLevel(lvl), x1 = xpForLevel(lvl + 1);
    $('#statLevel .v').textContent = lvl;
    $('#statLevel .meter i').style.width = Math.min(100, ((g.data.xp - x0) / (x1 - x0)) * 100) + '%';
    if (st) {
      const v = vibeOf(st);
      $('#statVibe .v').textContent = v.total;
      $('#statVibe .meter i').style.width = v.total + '%';
      $('#statVibe').title = `Studio rating: ${v.label}`;
      const p = PROF[st.profession];
      $('#docTitle').innerHTML = this.mode === 'visit' ? `Viewing · <b>${esc(st.name)}</b> · ${p.name}` : this.mode === 'guest' ? `Live · <b>${esc(st.name)}</b> · ${esc(st.owner || '')}` : `<b>${esc(st.name)}</b> · ${p.name}`;
      const r = st.room;
      $('#stInfo').textContent = `${r.w.toFixed(1)} × ${r.d.toFixed(1)} × ${r.h.toFixed(1)} m · ${st.items.length} objects`;
    }
    $('#btnGift').classList.toggle('ready', g.dailyReady());
    $('#btnWork').disabled = this.mode === 'visit';
    $('#stLive').innerHTML = this.live.active ? `<span class="rec"></span>Live · ${this.live.people.size + 1} people` : '';
  }

  bindGame() {
    const g = this.game;
    g.addEventListener('change', () => {
      this.refreshHUD();
      clearTimeout(this._sr); this._sr = setTimeout(() => this.store.render(), 150);
      if (this.inspTab !== 'props' || !this.inter.selected) this.renderInspectorSoon();
    });
    g.addEventListener('credits', (e) => {
      const { delta, from } = e.detail;
      const s = $('#statCredits');
      s.classList.remove('bump'); void s.offsetWidth; s.classList.add('bump');
      if (delta > 0 && from !== 'undo') { const r = s.getBoundingClientRect(); floatText(`+${fmt(delta)}`, r.left + r.width / 2, r.bottom + 4, 'pos'); this.sfx('coin'); }
    });
    g.addEventListener('levelup', (e) => this.levelUp(e.detail));
    g.addEventListener('achievement', (e) => {
      const a = e.detail;
      this.sfx('win');
      toast(`<b>Badge unlocked: ${esc(a.name)}</b><small>${esc(a.desc)} · +100 cr</small>`, 'gold', 4500, BADGE_ICON[a.id] || 'award');
      this.renderInspectorSoon();
    });
  }

  passiveTick() {
    if (this.mode !== 'home' || document.visibilityState !== 'visible' || !this.game.ownStudio) return;
    const n = this.game.passiveAmount();
    this.game.earn(n, 'fans');
  }

  // ======================= bindings =======================
  bindUI() {
    const on = (id, fn) => $(id).addEventListener('click', (e) => { this.sfx('click'); fn(e); });
    on('#btnWork', () => this.createSession());
    on('#btnGift', () => this.openGift());
    on('#btnSettings', () => this.openSettings());
    on('#btnMenuM', () => {
      const m = openModal('<div class="list">' + [['studios', 'folder', 'My studios'], ['gallery', 'globe', 'Gallery'], ['collab', 'users', 'Collaborate'], ['share', 'share', 'Share studio'], ['help', 'help', 'Controls and help']].map(([k, i, t]) => '<button class="li" data-mm="' + k + '"><div class="ico">' + ic(i, 16) + '</div><div class="tx"><b>' + t + '</b></div></button>').join('') + '</div>', { title: 'Menu', cls: 'sm' });
      m.el.addEventListener('click', (e) => { const k = e.target.closest('[data-mm]')?.dataset.mm; if (!k) return; m.close(); $('#menubar .menu [data-menu="' + k + '"]').click(); });
    });
    on('#statCredits', () => this.openEarn());
    on('#statVibe', () => { this.inter.select(null); this.inspTab = 'props'; this.renderInspector(); $('[data-sec="rating"]')?.scrollIntoView({ behavior: 'smooth' }); document.body.classList.add('m-insp'); });
    on('#statLevel', () => { this.inspTab = 'goals'; this.renderInspector(); document.body.classList.add('m-insp'); });
    on('#tLib', () => { document.body.classList.toggle(innerWidth <= 900 ? 'm-lib' : 'lib-closed'); document.body.classList.remove('m-insp'); });
    on('#tInsp', () => { document.body.classList.toggle('m-insp'); document.body.classList.remove('m-lib'); });
    on('#tSelect', () => { this.inter.cancel(); this.status(); });
    on('#tRotL', () => this.inter.selected ? this.inter.rotate(-1) : toast('Select an object first'));
    on('#tRotR', () => this.inter.selected ? this.inter.rotate(1) : toast('Select an object first'));
    on('#tDup', () => this.inter.selected ? this.duplicate(this.inter.selected) : toast('Select an object first'));
    on('#tDel', () => this.inter.selected ? this.sell(this.inter.selected) : toast('Select an object first'));
    on('#tUndo', () => this.undo());
    on('#tFrame', () => this.setView('persp'));
    on('#tTop', () => this.setView('top'));
    on('#tTour', () => this.setTour(!this.world.controls.autoRotate));
    on('#tNight', () => this.toggleNight());
    on('#tPhoto', () => this.photoMode());
    on('#tRender', () => (this.world.rendering ? this.stopRender() : this.startRender()));
    on('#tMusic', () => this.toggleMusic());
    on('#tHelp', () => this.openHelp());
    on('.photo-exit', () => this.photoMode(false));
    $('#vpViews').addEventListener('click', (e) => { const v = e.target.closest('[data-v]')?.dataset.v; if (v) this.setView(v); });
    $('#menubar .menu').addEventListener('click', (e) => {
      const m = e.target.closest('[data-menu]')?.dataset.menu;
      this.sfx('click');
      if (m === 'studios') this.openStudios();
      if (m === 'gallery') this.openGallery();
      if (m === 'collab') this.openFriends();
      if (m === 'share') this.openShare();
      if (m === 'help') this.openHelp();
    });
    document.addEventListener('click', (e) => { if (e.target.closest('[data-earn]')) { e.preventDefault(); this.openEarn(); } });
    this.bindInspector();

    window.addEventListener('keydown', (e) => {
      if (e.target.closest('input, textarea, select')) return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); if (this.mode !== 'visit') this.undo(); return; }
      if (k === 'escape') {
        if (this.world.rendering) return this.stopRender();
        if (document.body.classList.contains('photo')) return this.photoMode(false);
        if (topModal()) return topModal().close();
        if (this.inter.placing) { this.inter.cancel(); return this.status(); }
        return this.inter.select(null);
      }
      if (topModal() || e.ctrlKey || e.metaKey) return;
      if (k === 'f') this.setView('persp');
      if (k === 't') this.setView('top');
      if (k === 'n') this.toggleNight();
      if (this.mode === 'visit') return;
      if (k === 'r' || k === 'e') this.inter.rotate(1);
      if (k === 'q') this.inter.rotate(-1);
      if ((k === 'delete' || k === 'backspace') && this.inter.selected) this.sell(this.inter.selected);
      if (k === 'd' && this.inter.selected) this.duplicate(this.inter.selected);
    });

    $('#visitBar').addEventListener('click', (e) => {
      const a = e.target.closest('button')?.dataset.a;
      if (a === 'like') this.like();
      if (a === 'remix') this.remix();
      if (a === 'home') this.goHome();
    });
    $('#liveDock').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.r) this.react(b.dataset.r);
      if (b.dataset.a === 'leave') this.leaveLive();
      if (b.dataset.a === 'invite') this.openFriends();
      if (b.dataset.a === 'min') $('#liveDock').classList.toggle('min');
    });
  }

  setView(v) {
    if (v === 'persp') this.world.frameRoom();
    else if (v === 'top') this.world.topView();
    else this.world.axisView(v);
    $$('#vpViews [data-v]').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
    $('#vpLabel').innerHTML = `<b>${{ persp: 'Perspective', top: 'Top', front: 'Front', side: 'Side' }[v]}</b> · ${this.world.night ? 'Night' : 'Day'} lighting`;
    this._view = v;
  }

  async startRender() {
    this.inter.cancel();
    this.inter.select(null);
    this.setTour(false);
    $('.coach')?.remove();
    document.body.classList.add('rendering');
    $('#tRender').classList.add('on');
    const box = h(`<div class="render-hud"><span class="loader"></span><div><b>Photoreal render</b><small data-s>Preparing scene…</small></div>
      <button class="btn" data-a="save">${ic('download', 14)}Save image</button><button class="btn ghost" data-a="stop">${ic('x', 14)}Stop</button></div>`);
    box.addEventListener('click', async (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'stop') this.stopRender();
      if (a === 'save') {
        const url = await this.world.grab();
        const l = document.createElement('a');
        l.href = url; l.download = `${(this.game.studio?.name || 'studio').replace(/[^\w]+/g, '-')}-render.png`; l.click();
      }
    });
    $('#stage').appendChild(box);
    this.status('Path tracing: the image gets cleaner every second. Orbit to re-frame · <span class="kbd">Esc</span> stop');
    try {
      await this.world.startRender((n) => {
        const el = box.querySelector('[data-s]');
        if (el) el.textContent = n < 1 ? 'Warming up…' : `${n} samples${n >= 200 ? ' · done' : n >= 60 ? ' · looking clean' : ' · refining'}`;
        box.querySelector('.loader').style.display = n >= 200 ? 'none' : '';
        if (n >= 200) this.world.pt.pausePathTracing = true;
      });
    } catch (err) {
      console.warn(err);
      toast('This device could not start the photoreal renderer.', 'warn');
      this.stopRender();
    }
  }

  stopRender() {
    if (this.world.pt) this.world.pt.pausePathTracing = false;
    this.world.stopRender();
    document.body.classList.remove('rendering');
    $('#tRender')?.classList.remove('on');
    $('.render-hud')?.remove();
    this.status();
  }

  setTour(on) {
    this.world.controls.autoRotate = on;
    $('#tTour').classList.toggle('on', on);
  }

  applySettings() {
    const s = this.game.data.settings;
    sfx.setEnabled(s.sound);
    this.world.setQuality(s.quality);
    $('#tMusic').classList.toggle('on', !!s.music);
    if (s.music) {
      const start = () => { music.start(); window.removeEventListener('pointerdown', start); };
      window.addEventListener('pointerdown', start);
    }
  }

  toggleMusic() {
    const s = this.game.data.settings;
    s.music = !s.music;
    s.music ? music.start() : music.stop();
    $('#tMusic').classList.toggle('on', s.music);
    this.game.save();
  }

  toggleNight() {
    this.world.setNight(!this.world.night);
    $('#tNight').innerHTML = ic(this.world.night ? 'sun' : 'moon', 18);
    $('#tNight').dataset.tip = this.world.night ? 'Day lighting  N' : 'Night lighting  N';
    $('#tNight').classList.toggle('on', this.world.night);
    this.setViewLabel();
    this.sfx('whoosh');
  }
  setViewLabel() { $('#vpLabel').innerHTML = `<b>${{ persp: 'Perspective', top: 'Top', front: 'Front', side: 'Side' }[this._view || 'persp']}</b> · ${this.world.night ? 'Night' : 'Day'} lighting`; }

  photoMode(on = !document.body.classList.contains('photo')) {
    this.inter.select(null);
    document.body.classList.toggle('photo', on);
    this.setTour(on);
    if (on) toast('Presentation mode · drag to look around · Esc to exit', '', 3000, 'camera');
  }

  // ======================= onboarding hints =======================
  coach() {
    const step = this.game.data.tutorial;
    const tips = {
      0: 'Drag any asset from the <b>Library</b> on the left into the room. Clicking an asset and then clicking the room also works.',
      1: 'Click an object to select it. Drag it to move it. The <b>Inspector</b> on the right shows rotation, color and sell options.',
      2: 'Run a <b>Work session</b> (top right) to earn credits. A higher studio rating pays more.',
      3: 'Clients post requests in the Inspector\'s <b>Goals</b> tab. Finish them for credits and XP.',
    };
    $('.coach')?.remove();
    const t = tips[step];
    if (!t || this.mode !== 'home') return;
    const c = h(`<div class="coach s${step}"><div class="step">GETTING STARTED · ${step + 1}/4</div><div>${t}</div><div class="btns"><button class="btn ghost" data-a="skip">Skip tips</button><button class="btn primary" data-a="ok">Got it</button></div></div>`);
    c.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (!a) return;
      this.game.data.tutorial = a === 'skip' ? 9 : step + 1;
      this.game.save();
      this.coach();
    });
    $('#stage').appendChild(c);
    if (step === 3) { this.inspTab = 'goals'; this.renderInspector(); }
  }

  // ======================= Work session =======================
  async createSession() {
    if (this.mode === 'visit') return toast('Go back to your own studio to work');
    const st = this.game.studio;
    this.inter.cancel();
    this.inter.select(null);
    document.body.classList.add('in-game');
    this.setTour(true);
    const r = await runCreateSession({ prof: PROF[st.profession], vibe: vibeOf(st).total, host: $('#stage') });
    this.setTour(false);
    document.body.classList.remove('in-game');
    const s = this.game.data.stats;
    s.sessions++;
    s.bestCombo = Math.max(s.bestCombo, r.best);
    this.game.earn(r.coins, 'create');
    this.game.addXp(10 + r.pops);
    if (this.game.data.tutorial === 2) { this.game.data.tutorial = 3; this.coach(); }
  }

  // ======================= dialogs =======================
  levelUp({ level, bonus, unlocked }) {
    this.sfx('level');
    const m = openModal(`<div class="center"><div class="big-num" style="color:var(--acc)">${level}</div>
      <p>You reached level ${level} and received <b style="color:var(--gold)">${cr(bonus)}</b>.</p>
      ${unlocked.length ? `<label class="lbl">Now available in the Library</label><div class="unlocks">${unlocked.map((d) => `<div data-id="${d.id}"><div class="th"></div>${esc(d.name)}</div>`).join('')}</div>` : ''}</div>`,
    { title: 'Level up', cls: 'sm', foot: '<button class="btn primary" data-a="ok">Continue</button>' });
    $$('.unlocks [data-id]', m.el).forEach((u) => thumb(BY_ID[u.dataset.id], this.world.ctx).then((url) => (u.querySelector('.th').innerHTML = `<img src="${url}">`)));
    m.el.querySelector('[data-a="ok"]').onclick = m.close;
    this.store.render();
  }

  welcomeBack() {
    const n = this.game.offlineEarnings();
    if (n > 0) {
      this.game.earn(n, 'away');
      const m = openModal(`<p>Fans kept visiting your studio while you were away.</p><div class="kv"><span>Earned while away</span><b style="color:var(--gold)">+${cr(n)}</b></div>
        ${this.game.dailyReady() ? '<p class="muted">Your daily reward is also ready.</p>' : ''}`,
      { title: `Welcome back${this.me.name ? ', ' + esc(this.me.name) : ''}`, cls: 'sm', foot: '<button class="btn primary" data-a="ok">Continue</button>' });
      m.el.querySelector('[data-a="ok"]').onclick = () => { m.close(); if (this.game.dailyReady()) this.openGift(); };
    } else if (this.game.dailyReady()) setTimeout(() => this.openGift(), 600);
  }

  openGift() {
    const g = this.game;
    const streak = g.data.daily.streak;
    if (!g.dailyReady()) {
      return openModal(`<p>You've already claimed today's reward. The next one unlocks tomorrow.</p><div class="kv"><span>Current streak</span><b>${streak} day${streak === 1 ? '' : 's'}</b></div>`, { title: 'Daily reward', cls: 'sm' });
    }
    const m = openModal(`<p>A free credit reward every day. Come back on consecutive days to grow the streak and the reward.</p>
      <div class="kv"><span>Streak</span><b>${streak} day${streak === 1 ? '' : 's'}</b></div>`,
    { title: 'Daily reward', cls: 'sm', foot: '<button class="btn ghost" data-a="later">Later</button><button class="btn primary" data-a="claim">' + ic('gift', 14) + 'Claim reward</button>' });
    m.el.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'later') m.close();
      if (a === 'claim') {
        const n = g.claimDaily();
        this.sfx('win');
        m.body.innerHTML = `<div class="center"><div class="big-num">+${fmt(n)}</div><p>credits added · streak ${g.data.daily.streak} day${g.data.daily.streak === 1 ? '' : 's'}</p></div>`;
        m.el.querySelector('.m-foot').innerHTML = '<button class="btn primary" data-a="later">Done</button>';
      }
    });
  }

  openEarn() {
    const v = vibeOf(this.game.studio || { items: [], room: { w: 4, d: 4 }, profession: 'yt' }).total;
    const row = (icon, title, text, btn) => `<div class="earn-row"><div class="ico">${ic(icon, 16)}</div><div class="tx"><b>${title}</b><small>${text}</small></div>${btn || ''}</div>`;
    const m = openModal(`<p>Every credit is earned by playing. There is no real money in Studio Builder.</p>
      ${row('zap', 'Work sessions', 'A 20-second focus game. Each idea you catch pays more when your studio rating is higher.', '<button class="btn" data-a="create">Start</button>')}
      ${row('target', 'Client goals', 'Requests from clients in the Inspector\'s Goals tab. Each one pays credits and XP.', '<button class="btn" data-a="goals">View</button>')}
      ${row('gift', 'Daily reward', 'Free credits every day, growing with your streak.', `<button class="btn" data-a="gift" ${this.game.dailyReady() ? '' : 'disabled'}>${this.game.dailyReady() ? 'Claim' : 'Tomorrow'}</button>`)}
      ${row('users', 'Fans', `Your studio earns about ${cr(this.game.passiveAmount())} every 45 seconds at rating ${v}, and keeps earning while you're away.`)}
      ${row('trophy', 'Levels and badges', 'Every new level and every badge pays a bonus.')}
      ${row('coins', 'Selling', 'Sell anything you placed for 60% of what you paid.')}
      ${row('heart', 'Liking studios', 'Like other studios in the Gallery for 15 cr each.', '<button class="btn" data-a="gallery">Gallery</button>')}`,
    { title: 'Earning credits' });
    m.el.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (!a) return;
      m.close();
      if (a === 'create') this.createSession();
      if (a === 'goals') { this.inspTab = 'goals'; this.renderInspector(); document.body.classList.add('m-insp'); }
      if (a === 'gift') this.openGift();
      if (a === 'gallery') this.openGallery();
    });
  }

  openStudios() {
    const g = this.game;
    const m = openModal('<div class="list"></div>', { title: 'My studios', foot: `<span class="grow">Make a separate studio for each kind of work you do.</span><button class="btn primary" data-a="new">${ic('plus', 14)}New studio</button>` });
    const list = m.el.querySelector('.list');
    const render = () => {
      list.innerHTML = g.data.studios.map((s) => {
        const p = PROF[s.profession];
        const cur = s.id === g.data.current;
        return `<div class="li ${cur ? 'current' : ''}"><div class="ico" style="--c:${p.color}">${ic(p.icon, 16)}</div>
          <div class="tx"><b>${esc(s.name)}</b><small>${p.name} · ${s.items.length} objects · rating ${vibeOf(s).total}</small></div>
          ${cur ? '<span class="tag acc">Open</span>' : `<button class="btn" data-open="${s.id}">Open</button>`}
          ${g.data.studios.length > 1 ? `<button class="btn icon-only ghost" data-del="${s.id}" title="Delete studio">${ic('trash', 14)}</button>` : ''}</div>`;
      }).join('');
    };
    render();
    m.el.addEventListener('click', (e) => {
      const o = e.target.closest('[data-open]')?.dataset.open;
      if (o) { g.switchStudio(o); m.close(); this.loadHome(); return; }
      const d = e.target.closest('[data-del]')?.dataset.del;
      if (d) {
        const s = g.data.studios.find((x) => x.id === d);
        if (confirm(`Delete "${s.name}"? This can't be undone.`)) { const wasCur = g.data.current === d; g.deleteStudio(d); render(); if (wasCur) this.loadHome(); }
        return;
      }
      if (e.target.closest('[data-a="new"]')) { m.close(); this.openNewStudio(false); }
    });
  }

  colorPicker(sel) {
    return `<div class="colors">${AV_COLORS.map((c) => `<button data-col="${c}" class="${c === sel ? 'on' : ''}" style="background:${c}"></button>`).join('')}</div>`;
  }

  async askName(text) {
    return new Promise((res) => {
      if (!/^#/.test(this.me.avatar || '')) this.me.avatar = AV_COLORS[0];
      const m = openModal(`<p>${text}</p><label class="lbl">Display name</label><input class="field" style="height:32px" maxlength="20" value="${esc(this.me.name)}" placeholder="Your name">
        <label class="lbl">Color</label>${this.colorPicker(this.me.avatar)}`,
      { title: 'Your profile', cls: 'sm', dismissable: false, foot: '<button class="btn primary" data-a="go">Continue</button>' });
      setTimeout(() => m.el.querySelector('input').focus(), 50);
      m.el.addEventListener('click', (e) => {
        const c = e.target.closest('[data-col]');
        if (c) { this.me.avatar = c.dataset.col; $$('[data-col]', m.el).forEach((b) => b.classList.toggle('on', b === c)); }
        if (e.target.closest('[data-a="go"]')) { this.me.name = m.el.querySelector('input').value.trim() || 'Creator'; this.game.save(); m.close(); res(); }
      });
    });
  }

  openWelcome() {
    if (!/^#/.test(this.me.avatar || '')) this.me.avatar = AV_COLORS[0];
    const m = openModal(`<div class="welcome">
      <div class="art"><svg class="cube" width="150" height="150" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="0.6" stroke-linejoin="round"><path d="M12 2 21 7v10l-9 5-9-5V7Z"/><path d="M3 7l9 5 9-5M12 12v10"/><path d="M7.5 4.5 16.5 9.5" opacity=".4"/></svg>
        <h1>Studio Builder</h1><p>Design a 3D workspace for the work you love. Furnish it, rate it, share it and build it with friends.</p></div>
      <div class="form"><label class="lbl">Display name</label><input class="field" maxlength="20" placeholder="Your name" value="${esc(this.me.name)}">
        <label class="lbl">Profile color</label>${this.colorPicker(this.me.avatar)}
        <div class="kv" style="margin-top:18px"><span>Starting credits</span><b style="color:var(--gold)">1,500 cr</b><span>Account</span><b style="font-family:inherit">Not needed</b></div>
        <p class="muted" style="font-size:12px">Progress saves in this browser.</p>
        <div class="btns end" style="margin-top:10px"><button class="btn primary lg" data-a="go">Create your first studio ${ic('right', 14)}</button></div></div></div>`,
    { cls: 'lg', dismissable: false, flush: true });
    setTimeout(() => m.el.querySelector('input').focus(), 50);
    m.el.addEventListener('click', (e) => {
      const c = e.target.closest('[data-col]');
      if (c) { this.me.avatar = c.dataset.col; $$('[data-col]', m.el).forEach((b) => b.classList.toggle('on', b === c)); }
      if (e.target.closest('[data-a="go"]')) { this.me.name = m.el.querySelector('input').value.trim() || 'Creator'; this.game.save(); m.close(); this.openNewStudio(true); }
    });
    m.el.querySelector('input').addEventListener('keydown', (e) => { if (e.key === 'Enter') m.el.querySelector('[data-a="go"]').click(); });
  }

  openNewStudio(first) {
    const g = this.game;
    const sel = { profession: PROFESSIONS[0].id, sizeId: 'bedroom', themeId: 'scandi', name: '', touched: false };
    const m = openModal('<div class="ns"><div class="ns-list"></div><div class="ns-detail"></div></div>', {
      title: 'New studio', cls: 'xl', flush: true, dismissable: !first,
      foot: `<span class="grow">Comes with a free starter kit for the chosen work type.</span>${first ? '' : '<button class="btn ghost" data-a="cancel">Cancel</button>'}<button class="btn primary" data-a="go">Create studio</button>`,
    });
    const list = m.el.querySelector('.ns-list');
    const det = m.el.querySelector('.ns-detail');
    list.innerHTML = '<label class="lbl" style="margin:6px 8px 8px">Type of work</label>' + PROFESSIONS.map((p) => `<button class="ns-item" data-p="${p.id}"><div class="ico" style="--c:${p.color}">${ic(p.icon, 16)}</div><div><b>${p.name}</b><small>${p.desc}</small></div></button>`).join('');
    const render = () => {
      const p = PROF[sel.profession];
      if (!sel.touched) sel.name = `${this.me.name ? this.me.name + "'s " : ''}${p.name} Studio`;
      $$('[data-p]', list).forEach((b) => b.classList.toggle('on', b.dataset.p === sel.profession));
      det.innerHTML = `<h3><span style="color:${p.color}">${ic(p.icon, 20)}</span>${p.name}</h3><p>${p.desc}. Clients will ask for this gear, and it counts toward your rating:</p>
        <div class="gear">${p.keys.map((k) => BY_ID[k] ? `<span class="tag">${esc(BY_ID[k].name)}</span>` : '').join('')}</div>
        <label class="lbl">Studio name</label><input class="field" style="height:32px" data-name maxlength="40" value="${esc(sel.name)}">
        <label class="lbl">Room size</label><div class="presets">${ROOM_SIZES.map((s) => `<button class="preset ${sel.sizeId === s.id ? 'on' : ''}" data-s="${s.id}"><div class="fp"><i style="width:${s.w * 4.4}px;height:${s.d * 4.4}px"></i></div><b>${s.name}</b><small>${s.w} × ${s.d} m</small></button>`).join('')}</div>
        <label class="lbl">Style</label><div class="themes">${THEMES.map((t) => `<button class="theme ${sel.themeId === t.id ? 'on' : ''}" data-t="${t.id}"><i style="background:${t.wall}"></i><div><b>${t.name}</b><small>${FLOORS[t.floor].name}</small></div></button>`).join('')}</div>`;
      det.querySelector('[data-name]').addEventListener('input', (e) => { sel.name = e.target.value; sel.touched = true; });
    };
    m.el.addEventListener('click', (e) => {
      const t = e.target;
      const pb = t.closest('[data-p]');
      if (pb) { sel.profession = pb.dataset.p; this.sfx('click'); return render(); }
      const sb = t.closest('[data-s]');
      if (sb) { sel.sizeId = sb.dataset.s; this.sfx('click'); return render(); }
      const tb = t.closest('[data-t]');
      if (tb) { sel.themeId = tb.dataset.t; this.sfx('click'); return render(); }
      const a = t.closest('[data-a]')?.dataset.a;
      if (a === 'cancel') m.close();
      if (a === 'go') {
        g.newStudio({ name: sel.name.trim() || `${PROF[sel.profession].name} Studio`, profession: sel.profession, sizeId: sel.sizeId, themeId: sel.themeId });
        g.isNew = false;
        m.close();
        this.loadHome();
        this.sfx('level');
        toast('Studio created with a starter kit', 'ok', 3000);
      }
    });
    render();
  }

  openSettings() {
    const s = this.game.data.settings;
    const sw = (k, label, sub, checked) => `<label class="toggle-row"><span>${label}<small>${sub}</small></span><span class="switch"><input type="checkbox" data-s="${k}" ${checked ? 'checked' : ''}><i></i></span></label>`;
    const m = openModal(`<label class="lbl">Profile</label>
      <div class="li" style="border:1px solid var(--line);border-radius:5px">${avatar(this.me, 'lg')}<div class="tx"><b>${esc(this.me.name || 'Creator')}</b><small>Level ${this.game.level}</small></div><button class="btn" data-a="profile">Edit</button></div>
      <label class="lbl">Preferences</label>
      ${sw('sound', 'Sound effects', 'Clicks and placement sounds', s.sound)}
      ${sw('music', 'Background music', 'Quiet ambient loop', s.music)}
      ${sw('quality', 'High quality rendering', 'Soft shadows and glow. Turn off on slower devices.', s.quality !== 'low')}
      <label class="lbl">Data</label>
      <div class="btns"><button class="btn danger" data-a="reset">${ic('trash', 14)}Delete all progress</button></div>
      <p class="muted" style="font-size:12px;margin-top:14px">Studio Builder is built with free, open-source software: Three.js, PeerJS, Vite, Lucide icons, Inter and JetBrains Mono.</p>`,
    { title: 'Settings', cls: 'sm' });
    m.el.addEventListener('change', (e) => {
      const k = e.target.dataset.s;
      if (k === 'sound') s.sound = e.target.checked;
      if (k === 'music') { s.music = e.target.checked; s.music ? music.start() : music.stop(); $('#tMusic').classList.toggle('on', s.music); }
      if (k === 'quality') s.quality = e.target.checked ? 'high' : 'low';
      sfx.setEnabled(s.sound);
      this.world.setQuality(s.quality);
      this.game.save();
    });
    m.el.addEventListener('click', async (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'profile') { m.close(); await this.askName('Change how friends see you in live sessions and shared studios.'); this.refreshHUD(); }
      if (a === 'reset' && confirm('Delete all studios, credits and progress? This cannot be undone.')) { localStorage.clear(); location.reload(); }
    });
  }

  openHelp() {
    openModal(`<label class="lbl">Building</label>
      <div class="keys">
        <span class="kbd">Drag</span><span>Drag an asset from the Library into the room. Or click it, then click the room.</span>
        <span class="kbd">Click</span><span>Select an object. Drag it to move. The Inspector shows its options.</span>
        <span class="kbd">Shift</span><span>Hold while dropping to keep placing the same asset.</span>
        <span class="kbd">Q / E</span><span>Rotate the selection 45°</span>
        <span class="kbd">D</span><span>Duplicate the selection</span>
        <span class="kbd">Del</span><span>Sell the selection for 60% back</span>
        <span class="kbd">Ctrl+Z</span><span>Undo</span>
        <span class="kbd">Esc</span><span>Cancel or deselect</span></div>
      <label class="lbl">Camera</label>
      <div class="keys">
        <span class="kbd">Left-drag</span><span>Orbit around the room</span>
        <span class="kbd">Right-drag</span><span>Pan</span>
        <span class="kbd">Scroll</span><span>Zoom</span>
        <span class="kbd">F / T</span><span>Frame room / top view</span>
        <span class="kbd">N</span><span>Switch day and night lighting</span></div>
      <label class="lbl">Progress</label>
      <p>Your <b>studio rating</b> (0 to 100) goes up with gear that suits your work, a proper desk and chair, comfort, lighting, plants and wall decor. A higher rating pays more in work sessions and from fans. Clients post <b>goals</b> in the Inspector. Levels unlock more assets.</p>`,
    { title: 'Controls and help' });
  }

  // ======================= sharing =======================
  async openShare() {
    const st = this.game.studio;
    if (!st) return;
    this.inter.select(null);
    const shot = await this.snapshot(st);
    const code = await encodeStudio(st, this.mode === 'home' ? this.me : { name: st.owner, avatar: st.avatar });
    const url = shareUrl(code);
    const text = `My ${PROF[st.profession].name} studio "${st.name}", built in Studio Builder`;
    const m = openModal(`<img class="shot" src="${shot}" alt="Studio render">
      <label class="lbl">Link</label>
      <div class="linkbox"><input class="field" readonly value="${esc(url)}"><button class="btn primary" data-a="copy">${ic('link', 14)}Copy</button></div>
      <p class="muted" style="font-size:12px;margin-top:6px">Anyone with the link can open the studio in 3D, like it and remix it. The whole studio is stored in the link itself.</p>
      <label class="lbl">Post to</label>
      <div class="share-grid">${shareTargets(url, text).map((s) => `<a href="${s.href}" target="_blank" rel="noopener" data-a="soc">${s.name}</a>`).join('')}</div>`,
    { title: 'Share studio', foot: `${navigator.share ? `<button class="btn" data-a="native">${ic('share', 14)}More</button>` : ''}<button class="btn" data-a="dl">${ic('download', 14)}Save image</button>` });
    const counted = () => { if (!this._sharedOnce) { this._sharedOnce = true; this.game.data.stats.shares++; this.game.changed(); } };
    m.el.addEventListener('click', async (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'copy') { await copyText(url); toast('Link copied', 'ok'); counted(); }
      if (a === 'soc') counted();
      if (a === 'dl') { const l = document.createElement('a'); l.href = shot; l.download = `${st.name.replace(/[^\w]+/g, '-')}.png`; l.click(); counted(); }
      if (a === 'native') {
        try {
          const blob = await (await fetch(shot)).blob();
          const file = new File([blob], 'studio.png', { type: 'image/png' });
          const data = navigator.canShare?.({ files: [file] }) ? { files: [file], text, url } : { text, url };
          await navigator.share(data);
          counted();
        } catch { /* cancelled */ }
      }
    });
    if (url.length > 7000) toast('Large studios make long links. Copy works best.', 'warn');
    this._sharedOnce = false;
  }

  async snapshot(st) {
    const raw = this.world.screenshot();
    const img = new Image();
    img.src = raw;
    await img.decode();
    const W = 1200, H = Math.round((img.height / img.width) * W);
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0, W, H);
    x.fillStyle = 'rgba(15,16,18,0.82)';
    x.fillRect(0, H - 64, W, 64);
    x.fillStyle = '#4c8dff';
    x.fillRect(0, H - 64, 4, 64);
    x.fillStyle = '#e4e6eb';
    x.font = '600 24px "Inter Variable", sans-serif';
    x.fillText(st.name, 26, H - 27);
    x.font = '500 15px "JetBrains Mono Variable", monospace';
    x.fillStyle = '#a2a6ae';
    x.textAlign = 'right';
    x.fillText(`${PROF[st.profession].name.toUpperCase()} · RATING ${vibeOf(st).total} · STUDIO BUILDER`, W - 24, H - 27);
    return c.toDataURL('image/png');
  }

  // ======================= gallery & visiting =======================
  rememberFriend(st) {
    const f = this.game.data.friends;
    const key = st.code;
    const existing = f.findIndex((x) => x.code === key);
    const entry = { code: key, name: st.name, owner: st.owner, avatar: st.avatar, profession: st.profession, when: Date.now() };
    if (existing >= 0) f.splice(existing, 1);
    f.unshift(entry);
    f.length = Math.min(f.length, 24);
    this.game.save();
  }

  openGallery() {
    const g = this.game;
    const m = openModal('<div class="tabs"><button data-t="community">Showcase</button><button data-t="friends">From friends</button><button data-t="mine">My studios</button></div><div class="gal-grid"></div>', { title: 'Gallery', cls: 'lg' });
    const grid = m.el.querySelector('.gal-grid');
    const card = (s, attr, meta = '') => {
      const p = PROF[s.profession] || PROFESSIONS[0];
      const liked = g.data.liked[s.id || s.code];
      return `<button class="gal" ${attr}><div class="top"><div class="pic" style="--c:${p.color}">${ic(p.icon, 16)}</div><div><b>${esc(s.name)}</b><small>${s.owner ? esc(s.owner) + ' · ' : ''}${p.name}</small></div></div>
        <div class="meta"><span>${meta}</span>${liked ? `<span class="liked">${ic('heart', 12)}</span>` : ''}</div></button>`;
    };
    const render = (t) => {
      $$('.tabs button', m.el).forEach((b) => b.classList.toggle('on', b.dataset.t === t));
      if (t === 'community') grid.innerHTML = GALLERY.map((s) => card(s, `data-g="${s.id}"`, `RATING ${vibeOf(s).total} · ${s.items.length} OBJ`)).join('');
      if (t === 'friends') grid.innerHTML = g.data.friends.length ? g.data.friends.map((f, i) => card(f, `data-f="${i}"`, 'SHARED LINK')).join('') : '<div class="empty" style="grid-column:1/-1">Studios you open from friends\' links appear here.</div>';
      if (t === 'mine') grid.innerHTML = g.data.studios.map((s) => card({ ...s, owner: this.me.name }, `data-m="${s.id}"`, `RATING ${vibeOf(s).total} · ${s.items.length} OBJ`)).join('');
    };
    m.el.addEventListener('click', async (e) => {
      const t = e.target.closest('[data-t]')?.dataset.t;
      if (t) return render(t);
      const gid = e.target.closest('[data-g]')?.dataset.g;
      if (gid) { m.close(); return this.visit(clone(GALLERY.find((s) => s.id === gid))); }
      const fi = e.target.closest('[data-f]')?.dataset.f;
      if (fi != null) {
        const f = g.data.friends[+fi];
        try { const st = await decodeStudio(f.code); st.code = f.code; m.close(); this.visit(st); } catch { toast('Could not open that studio', 'warn'); }
        return;
      }
      const mid = e.target.closest('[data-m]')?.dataset.m;
      if (mid) { m.close(); if (this.mode !== 'home' || g.data.current !== mid) { g.switchStudio(mid); this.goHome(); } }
    });
    render('community');
  }

  visit(st) {
    if (this.live.active) this.leaveLive(true);
    this.mode = 'visit';
    this.game.override = st;
    document.body.classList.add('visiting');
    document.body.classList.remove('guest');
    $('.coach')?.remove();
    this.inspTab = 'props';
    this.loadStudio(st);
    this.setTour(true);
    const p = PROF[st.profession] || PROFESSIONS[0];
    const key = st.id && !st.id.startsWith('v_') ? st.id : st.code;
    st.likeKey = key;
    const liked = !!this.game.data.liked[key];
    $('#visitBar').innerHTML = `<div class="who">${avatar({ name: st.owner || p.name, avatar: st.avatar })}<div><b>${esc(st.name)}</b><small>${st.owner ? esc(st.owner) + ' · ' : ''}${p.name} · rating ${vibeOf(st).total}</small></div></div>
      <button class="btn ${liked ? 'on' : ''}" data-a="like">${ic('heart', 14)}${liked ? 'Liked' : 'Like'}</button>
      <button class="btn" data-a="remix">${ic('shuffle', 14)}Remix</button>
      <button class="btn primary" data-a="home">${ic('house', 14)}My studio</button>`;
    if (this.game.data.studios.length) { this.game.data.stats.visits++; this.game.changed(); }
    this.refreshHUD();
  }

  like() {
    const st = this.game.override;
    if (!st) return;
    const key = st.likeKey;
    if (this.game.data.liked[key]) return toast('You already liked this studio');
    this.game.data.liked[key] = 1;
    this.game.data.stats.likes++;
    const b = $('#visitBar [data-a="like"]');
    b.innerHTML = `${ic('heart', 14)}Liked`;
    b.classList.add('on');
    this.sfx('pop');
    this.game.earn(15, 'like');
    toast('Liked · +15 cr', 'ok', 2400, 'heart');
  }

  remix() {
    const st = this.game.override;
    if (!this.game.data.studios.length) { this.goHome(); return; }
    const value = st.items.reduce((a, i) => a + (BY_ID[i.id]?.price || 0), 0);
    const cost = Math.round(value * 0.4);
    const m = openModal(`<p>Copy <b>${esc(st.name)}</b> into your own studios, then change anything you like.</p>
      <div class="kv"><span>Objects</span><b>${st.items.length}</b><span>Library price</span><b>${cr(value)}</b><span>Remix price (60% off)</span><b style="color:var(--gold)">${cr(cost)}</b></div>`,
    { title: 'Remix studio', cls: 'sm', foot: `<button class="btn" data-a="empty">Room only (free)</button><button class="btn primary" data-a="full">Remix all · ${cr(cost)}</button>` });
    m.el.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (!a) return;
      if (a === 'full' && !this.game.canAfford(cost)) return this.notEnough(cost);
      const s = { id: uid(), name: `${st.name} (remix)`.slice(0, 40), profession: st.profession, room: clone(st.room), created: Date.now(),
        items: a === 'full' ? st.items.map((i) => ({ ...clone(i), uid: uid(), p: Math.round((BY_ID[i.id]?.price || 0) * 0.4) })) : [] };
      this.game.data.studios.push(s);
      this.game.data.current = s.id;
      this.game.data.quests.active = [];
      if (a === 'full') this.game.earn(-cost, 'remix');
      m.close();
      this.goHome();
      toast('Remix saved to your studios', 'ok');
    });
  }

  goHome() {
    this.setTour(false);
    if (this.live.role === 'guest') this.leaveLive(true);
    if (!this.game.data.studios.length) { this.mode = 'home'; this.game.override = null; document.body.classList.remove('visiting', 'guest'); return this.openNewStudio(true); }
    this.loadHome();
  }

  // ======================= collaborate =======================
  openFriends() {
    const L = this.live;
    const m = openModal('<div data-box></div>', { title: 'Collaborate' });
    const box = m.el.querySelector('[data-box]');
    const render = (link) => {
      const people = [...L.people.values()];
      box.innerHTML = `<label class="lbl">Live session</label>
        ${L.role === 'guest' ? `<p>You're building in a friend's studio.</p><button class="btn" data-a="leave">${ic('logout', 14)}Leave session</button>`
        : L.role === 'host' ? `<p>Send this link. Anyone who opens it joins this studio and builds with you in real time.</p>
            <div class="linkbox"><input class="field" readonly value="${esc(link || '')}"><button class="btn primary" data-a="copy">${ic('link', 14)}Copy</button></div>
            <label class="lbl">In this session</label>
            <div class="list">${[{ name: this.me.name + ' (you)', avatar: this.me.avatar }, ...people].map((p) => `<div class="li">${avatar(p)}<div class="tx"><b>${esc(p.name)}</b></div></div>`).join('')}</div>
            ${people.length ? '' : '<p class="muted" style="font-size:12px;margin-top:6px">Waiting for someone to join…</p>'}
            <div class="btns" style="margin-top:10px"><button class="btn danger" data-a="stop">End session</button></div>`
        : `<p>Invite friends into this studio. You see each other's cursors, chat, react, and place objects together.</p><button class="btn primary" data-a="host" ${this.mode !== 'home' ? 'disabled' : ''}>${ic('users', 14)}Start live session</button>`}
        <label class="lbl">Share a copy</label><p>Send a link so friends can view, like and remix the studio.</p><button class="btn" data-a="share">${ic('share', 14)}Share studio</button>
        <label class="lbl">Friends' studios</label><p>${this.game.data.friends.length} studio${this.game.data.friends.length === 1 ? '' : 's'} opened from friends' links.</p><button class="btn" data-a="gallery">${ic('globe', 14)}Open Gallery</button>`;
    };
    render(L.role === 'host' ? this.inviteLink : '');
    m.el.addEventListener('click', async (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'host') {
        const b = e.target.closest('button');
        b.disabled = true; b.textContent = 'Starting…';
        try {
          const id = await L.host(this.me);
          this.inviteLink = `${location.origin}${location.pathname}?join=${id}`;
          render(this.inviteLink);
          this.showLiveDock();
          this.refreshHUD();
        } catch (err) {
          console.warn(err);
          toast('Could not start a live session. Check the connection and try again.', 'warn');
          render();
        }
      }
      if (a === 'copy') { await copyText(this.inviteLink); toast('Invite link copied', 'ok'); }
      if (a === 'stop' || a === 'leave') { this.leaveLive(); m.close(); }
      if (a === 'share') { m.close(); this.openShare(); }
      if (a === 'gallery') { m.close(); this.openGallery(); }
    });
    this._friendsRender = () => m.wrap.isConnected && render(this.inviteLink);
  }

  async joinLive(hostId) {
    const wait = openModal('<div class="center" style="padding:10px 0"><div class="loader" style="margin:0 auto 12px;width:22px;height:22px"></div><p>Connecting to your friend\'s studio…</p></div>', { title: 'Joining session', cls: 'sm', dismissable: false });
    try {
      await this.live.join(hostId, this.me);
      this._joinWait = wait;
      setTimeout(() => { if (wait.wrap.isConnected) { wait.close(); toast('The session did not respond.', 'warn'); this.goHome(); } }, 12000);
    } catch (e) {
      console.warn(e);
      wait.close();
      openModal('<p>The session may have ended, or the network blocked the connection. Ask your friend for a new link.</p>', { title: 'Could not join', cls: 'sm' });
      this.live.stop();
      this.goHome();
    }
  }

  bindLive() {
    const L = this.live;
    L.addEventListener('join', (e) => {
      const p = e.detail;
      if (L.role === 'host') {
        L.send({ t: 'studio', studio: this.game.studio, host: this.me }, p.id);
        toast(`${esc(p.name)} joined your studio`, 'ok', 2800, 'users');
        this.game.data.stats.coop++;
        this.game.changed();
      }
      this.sfx('level');
      this.renderPeople();
      this.refreshHUD();
      this._friendsRender?.();
    });
    L.addEventListener('leave', (e) => {
      this.world.removeCursor(e.detail.id);
      if (e.detail.name) toast(`${esc(e.detail.name)} left`);
      this.renderPeople();
      this.refreshHUD();
      this._friendsRender?.();
    });
    L.addEventListener('ended', () => {
      if (this.mode === 'guest') { toast('The live session ended'); this.leaveLive(true); this.goHome(); }
    });
    L.addEventListener('msg', (e) => {
      const d = e.detail;
      switch (d.t) {
        case 'studio': {
          this._joinWait?.close();
          const st = d.studio;
          st.owner = d.host?.name; st.avatar = d.host?.avatar; st.id = 'live_' + st.id;
          this.mode = 'guest';
          this.game.override = st;
          document.body.classList.add('guest');
          document.body.classList.remove('visiting');
          this.loadStudio(st);
          this.showLiveDock();
          this.game.data.stats.coop++;
          this.game.changed();
          toast(`You're building in ${esc(d.host?.name || 'a friend')}'s studio. Anything you buy is a gift to them.`, '', 4500, 'handshake');
          break;
        }
        case 'items': {
          const st = this.game.studio;
          if (!st) return;
          st.items = d.items;
          const sel = this.inter.selected;
          if (this.inter.moving) return;
          this.world.syncItems(st.items);
          if (sel && !this.world.items.has(sel)) this.inter.select(null);
          this.game.changed();
          this.renderInspectorSoon();
          break;
        }
        case 'room': {
          const st = this.game.studio;
          st.room = d.room;
          if (d.items) st.items = d.items;
          this.world.setRoom(st.room);
          this.world.syncItems(st.items);
          this.game.changed();
          this.renderInspectorSoon();
          break;
        }
        case 'cursor': this.world.setCursor(d.from, d.name || 'Friend', L.colorOf(d.from), d); break;
        case 'chat': this.addChat(d.name, d.text); this.sfx('pop'); break;
        case 'react': this.showReaction(d.emoji, d.name); break;
      }
    });
  }

  showLiveDock() {
    document.body.classList.add('live');
    $('#liveDock').innerHTML = `<div class="ld-head"><span class="rec"></span><span class="grow">${this.live.role === 'host' ? 'Live session' : 'Live · guest'}</span>
        <div class="people"></div><button class="btn icon-only ghost" data-a="min" title="Collapse">${ic('down', 14)}</button></div>
      <div class="chat-log"><div class="msg sys">Chat with everyone in this session.</div></div>
      <form><input class="field" placeholder="Message" maxlength="140"><button class="btn icon-only primary">${ic('send', 13)}</button></form>
      <div class="reacts">${REACTIONS.map((r) => `<button data-r="${r}" title="React">${ic(r, 15)}</button>`).join('')}<span class="grow"></span>${this.live.role === 'host' ? `<button data-a="invite" title="Invite">${ic('plus', 15)}</button>` : ''}<button data-a="leave" title="Leave">${ic('logout', 15)}</button></div>`;
    $('#liveDock form').addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = $('#liveDock input');
      const text = inp.value.trim().slice(0, 140);
      if (!text) return;
      inp.value = '';
      this.live.send({ t: 'chat', name: this.me.name, avatar: this.me.avatar, text });
      this.addChat(this.me.name, text, true);
    });
    this.renderPeople();
    this.chat.forEach((c) => this.addChat(...c, true));
  }

  renderPeople() {
    const el = $('#liveDock .people');
    if (!el) return;
    el.innerHTML = [avatar({ name: this.me.name, avatar: this.me.avatar }), ...[...this.live.people.values()].map((p) => avatar(p))].join('');
  }

  addChat(name, text, silent) {
    if (!silent) this.chat.push([name, text]);
    const log = $('#liveDock .chat-log');
    if (!log) return;
    log.appendChild(h(`<div class="msg"><b>${esc(name)}</b> ${esc(text)}</div>`));
    while (log.children.length > 30) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
  }

  react(name) {
    this.live.send({ t: 'react', emoji: name, name: this.me.name });
    this.showReaction(name, this.me.name);
  }

  showReaction(name, who) {
    if (!REACTIONS.includes(name)) return;
    const f = h(`<div class="reaction">${ic(name, 16)}<small>${esc(who || '')}</small></div>`);
    f.style.left = 10 + Math.random() * 60 + '%';
    $('#stage').appendChild(f);
    this.sfx('pop');
    setTimeout(() => f.remove(), 2600);
  }

  leaveLive(silent) {
    const wasGuest = this.live.role === 'guest';
    this.live.stop();
    for (const id of [...this.world.cursors.keys()]) this.world.removeCursor(id);
    document.body.classList.remove('live');
    $('#liveDock').innerHTML = '';
    this.chat = [];
    this.inviteLink = null;
    this.refreshHUD();
    if (!silent) toast('Live session ended');
    if (wasGuest && !silent) this.goHome();
  }
}

window.app = new App();
