// Library panel: browse, search, and drag assets into the room.
import { CATALOG, CATEGORIES } from '../data/catalog.js';
import { isGoodFor } from '../data/professions.js';
import { thumb } from '../engine/thumbs.js';
import { $, h, esc, fmt } from './dom.js';
import { ic } from './icons.js';

export const CAT_ICON = { all: 'grid', furniture: 'sofa', tech: 'monitor', creative: 'palette', decor: 'image', lighting: 'lamp', plants: 'sprout' };

export class Store {
  constructor(root, app) {
    this.root = root;
    this.app = app;
    this.cat = 'all';
    this.q = '';
    this.mine = false;
    root.innerHTML = `<div class="panel">
      <div class="phead"><h3>Library</h3><span class="muted mono" data-count></span></div>
      <div class="lib-search">
        <label class="search">${ic('search', 14)}<input class="field" type="search" placeholder="Search assets" /></label>
        <button class="btn icon-only" data-mine title="Show only gear that suits this studio">${ic('star', 15)}</button>
      </div>
      <div class="lib-cats">${CATEGORIES.map((c) => `<button class="lib-cat" data-cat="${c.id}">${ic(CAT_ICON[c.id], 15)}<span>${c.name === 'All' ? 'All assets' : c.name}</span><span class="n">${c.id === 'all' ? CATALOG.length : CATALOG.filter((d) => d.cat === c.id).length}</span></button>`).join('')}</div>
      <div class="pbody"><div class="lib-grid"></div></div>
      </div>`;
    this.grid = $('.lib-grid', root);
    $('input', root).addEventListener('input', (e) => { this.q = e.target.value.toLowerCase(); this.render(); });
    $('[data-mine]', root).onclick = (e) => { this.mine = !this.mine; e.currentTarget.classList.toggle('on', this.mine); this.render(); };
    root.querySelectorAll('.lib-cat').forEach((b) => (b.onclick = () => { this.cat = b.dataset.cat; this.render(); }));
  }

  render() {
    const g = this.app.game;
    const st = g.studio;
    const prof = st?.profession;
    const lvl = g.level;
    this.root.querySelectorAll('.lib-cat').forEach((b) => b.classList.toggle('on', b.dataset.cat === this.cat));
    let list = CATALOG.filter((d) => (this.cat === 'all' || d.cat === this.cat) && (!this.q || d.name.toLowerCase().includes(this.q) || d.cat.includes(this.q)) && (!this.mine || isGoodFor(d, prof)));
    list = list.sort((a, b) => (isGoodFor(b, prof) - isGoodFor(a, prof)) || (a.lvl - b.lvl) || (a.price - b.price));
    $('[data-count]', this.root).textContent = list.length + ' items';
    this.grid.innerHTML = '';
    if (!list.length) { this.grid.innerHTML = '<div class="empty" style="grid-column:1/-1">No assets match that search.</div>'; return; }
    const ctx = this.app.world.ctx;
    for (const d of list) {
      const locked = d.lvl > lvl;
      const good = isGoodFor(d, prof);
      const poor = !locked && g.credits < d.price;
      const card = h(`<div class="asset ${locked ? 'locked' : ''} ${poor ? 'poor' : ''}" data-id="${d.id}" title="${esc(d.name)}${good ? ' · suits this studio' : ''}">
        <div class="th"><div class="loader"></div></div>
        ${good ? `<span class="flag">${ic('star', 11)}</span>` : ''}
        ${locked ? `<span class="lk">${ic('lock', 10)}L${d.lvl}</span>` : ''}
        <div class="nm">${esc(d.name)}</div>
        <div class="pr">${fmt(d.price)} cr</div></div>`);
      thumb(d, ctx).then((url) => { card.querySelector('.th').innerHTML = `<img src="${url}" alt="" draggable="false">`; });
      card.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        if (locked) { this.app.toast(`Unlocks at level ${d.lvl}. Earn XP from work sessions and client goals.`, 'warn', 3000, 'lock'); return; }
        if (poor) { this.app.notEnough(d.price); return; }
        e.preventDefault();
        this.app.inter.downAt = { x: e.clientX, y: e.clientY };
        this.app.inter.startPlacing(d, null, e.pointerType === 'mouse');
        this.app.sfx('pick');
        this.app.status(`Placing <b>${esc(d.name)}</b> · click to drop · <span class="kbd">Shift</span> keep placing · <span class="kbd">Esc</span> cancel`);
        if (e.pointerType !== 'mouse') this.app.toast(`Tap in the room to place the ${esc(d.name)}`);
        document.body.classList.remove('m-lib');
      });
      this.grid.appendChild(card);
    }
  }
}
