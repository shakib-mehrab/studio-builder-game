// Small DOM helpers: element creation, dialogs, toasts.
import { ic } from './icons.js';

export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];
export const fmt = (n) => Math.round(n).toLocaleString('en-US');
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

let modalStack = [];
/** Opens a dialog. `title` builds a header; `foot` adds a footer bar; `flush` removes body padding. */
export function openModal(html, { title = '', foot = '', cls = '', onClose, dismissable = true, flush = false } = {}) {
  const head = title ? `<div class="m-head"><h2>${title}</h2>${dismissable ? `<button class="m-x" aria-label="Close">${ic('x', 16)}</button>` : ''}</div>` : '';
  const wrap = h(`<div class="modal-wrap ${cls}"><div class="modal">${head}<div class="m-body ${flush ? 'flush' : ''}">${html}</div>${foot ? `<div class="m-foot">${foot}</div>` : ''}</div></div>`);
  document.body.appendChild(wrap);
  requestAnimationFrame(() => wrap.classList.add('in'));
  const close = () => {
    if (!wrap.isConnected) return;
    wrap.classList.remove('in');
    setTimeout(() => wrap.remove(), 180);
    modalStack = modalStack.filter((m) => m !== api);
    onClose?.();
  };
  const api = { el: wrap.querySelector('.modal'), body: wrap.querySelector('.m-body'), wrap, close };
  if (dismissable) {
    wrap.querySelector('.m-x')?.addEventListener('click', close);
    wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap) close(); });
  }
  modalStack.push(api);
  return api;
}
export const topModal = () => modalStack[modalStack.length - 1];
export const closeAllModals = () => [...modalStack].forEach((m) => m.close());

const TOAST_ICON = { '': 'info', ok: 'check', warn: 'info', gold: 'award' };
/** toast(text, kind, ms, icon) — kind: '' | ok | warn | gold */
export function toast(msg, kind = '', ms = 2800, icon) {
  const box = $('#toasts');
  const t = h(`<div class="toast ${kind}">${ic(icon || TOAST_ICON[kind] || 'info', 16)}<div>${msg}</div></div>`);
  box.appendChild(t);
  requestAnimationFrame(() => t.classList.add('in'));
  setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 300); }, ms);
  while (box.children.length > 4) box.firstChild.remove();
}

export function floatText(text, x, y, cls = '') {
  const f = h(`<div class="float-text ${cls}">${text}</div>`);
  f.style.left = x + 'px';
  f.style.top = y + 'px';
  document.body.appendChild(f);
  setTimeout(() => f.remove(), 1300);
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    const ta = h('<textarea></textarea>');
    ta.value = text; document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove(); return ok;
  }
}

/** Initial-letter avatar on a color (replaces emoji avatars). */
export const AV_COLORS = ['#4c8dff', '#3fb950', '#d29922', '#e5534b', '#b083f0', '#3fb6c6', '#dc6d9a', '#c69026'];
export function avColor(p) {
  if (p?.avatar && /^#/.test(p.avatar)) return p.avatar;
  if (p?.color) return p.color;
  const s = String(p?.name || '?');
  let n = 0; for (const c of s) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return AV_COLORS[n % AV_COLORS.length];
}
export function avatar(p, cls = '') {
  const letter = esc((String(p?.name || '?').trim()[0] || '?').toUpperCase());
  return `<span class="av ${cls}" style="background:${avColor(p)}" title="${esc(p?.name || '')}">${letter}</span>`;
}
