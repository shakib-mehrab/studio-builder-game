// Procedural canvas textures: no image files needed, everything is drawn in code.
import * as THREE from 'three';

const cache = new Map();

export function rng(seed = 1) {
  let a = typeof seed === 'string' ? [...seed].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7) : seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function toTex(c, { repeat = false, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 8;
  return t;
}

function cached(key, fn) {
  if (!cache.has(key)) cache.set(key, fn());
  return cache.get(key);
}

function noise(ctx, w, h, amount, r, alpha = 0.08) {
  for (let i = 0; i < amount; i++) {
    const v = Math.floor(r() * 255);
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha * r()})`;
    ctx.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3);
  }
}

// ---------- Floors (each texture covers 2m x 2m) ----------
export const FLOORS = {
  oak: { name: 'Light Oak', emoji: '🪵' },
  walnut: { name: 'Walnut', emoji: '🟫' },
  herring: { name: 'Herringbone', emoji: '🧩' },
  tiles: { name: 'White Tiles', emoji: '⬜' },
  checker: { name: 'Checkers', emoji: '🏁' },
  concrete: { name: 'Concrete', emoji: '🩶' },
  carpet: { name: 'Soft Carpet', emoji: '🧶' },
  marble: { name: 'Marble', emoji: '🤍' },
};

export function floorTexture(kind) {
  return cached('floor:' + kind, () => {
    const S = 512;
    const [c, ctx] = canvas(S * 2);
    ctx.scale(2, 2);
    const r = rng(kind);
    if (kind === 'oak' || kind === 'walnut') {
      const base = kind === 'oak' ? [206, 176, 140] : [112, 78, 54];
      const ph = S / 8;
      for (let row = 0; row < 8; row++) {
        let x = -r() * 200;
        while (x < S) {
          const len = 180 + r() * 220;
          const v = (r() - 0.5) * 36;
          ctx.fillStyle = `rgb(${base[0] + v},${base[1] + v * 0.8},${base[2] + v * 0.6})`;
          ctx.fillRect(x, row * ph, len, ph);
          for (let g = 0; g < 26; g++) {
            ctx.lineWidth = 0.4 + r() * 0.9;
            ctx.strokeStyle = `rgba(60,30,10,${0.03 + r() * 0.07})`;
            ctx.beginPath();
            const gy = row * ph + r() * ph;
            ctx.moveTo(x, gy);
            ctx.bezierCurveTo(x + len / 3, gy + (r() - 0.5) * 8, x + (2 * len) / 3, gy + (r() - 0.5) * 8, x + len, gy);
            ctx.stroke();
          }
          ctx.fillStyle = 'rgba(0,0,0,0.25)';
          ctx.fillRect(x, row * ph, 2, ph);
          x += len;
        }
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(0, row * ph, S, 2);
      }
    } else if (kind === 'herring') {
      ctx.fillStyle = '#b48e68'; ctx.fillRect(0, 0, S, S);
      const L = 128, W = 32;
      ctx.save();
      for (let y = -S; y < S * 2; y += W) {
        for (let x = -S; x < S * 2; x += L) {
          const v = (r() - 0.5) * 40;
          ctx.fillStyle = `rgb(${186 + v},${148 + v * 0.8},${112 + v * 0.6})`;
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.translate(S / 2, S / 2); ctx.rotate(Math.PI / 4); ctx.translate(-S / 2, -S / 2);
          const off = (Math.floor(y / W) % 2) * (L / 2);
          ctx.fillRect(x + off, y, L - 2, W - 2);
        }
      }
      ctx.restore();
    } else if (kind === 'tiles' || kind === 'checker') {
      const n = kind === 'tiles' ? 4 : 8;
      const t = S / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const v = (r() - 0.5) * 10;
        if (kind === 'tiles') ctx.fillStyle = `rgb(${236 + v},${236 + v},${232 + v})`;
        else ctx.fillStyle = (i + j) % 2 ? `rgb(${40 + v},${42 + v},${50 + v})` : `rgb(${236 + v},${232 + v},${226 + v})`;
        ctx.fillRect(i * t, j * t, t, t);
      }
      ctx.strokeStyle = kind === 'tiles' ? 'rgba(150,150,150,0.6)' : 'rgba(0,0,0,0.15)';
      ctx.lineWidth = 3;
      for (let i = 0; i <= n; i++) {
        ctx.beginPath(); ctx.moveTo(i * t, 0); ctx.lineTo(i * t, S); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i * t); ctx.lineTo(S, i * t); ctx.stroke();
      }
    } else if (kind === 'concrete') {
      ctx.fillStyle = '#a7a7a2'; ctx.fillRect(0, 0, S, S);
      noise(ctx, S, S, 9000, r, 0.25);
      for (let i = 0; i < 30; i++) {
        ctx.fillStyle = `rgba(${r() > 0.5 ? 255 : 0},${r() > 0.5 ? 255 : 0},${r() > 0.5 ? 255 : 0},0.0)`;
        const g = ctx.createRadialGradient(r() * S, r() * S, 0, r() * S, r() * S, 80 + r() * 120);
        g.addColorStop(0, `rgba(0,0,0,${0.06 * r()})`); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, S - 2, S - 2);
    } else if (kind === 'carpet') {
      ctx.fillStyle = '#8a8fa8'; ctx.fillRect(0, 0, S, S);
      noise(ctx, S, S, 30000, r, 0.3);
    } else if (kind === 'marble') {
      ctx.fillStyle = '#f1efea'; ctx.fillRect(0, 0, S, S);
      for (let i = 0; i < 14; i++) {
        ctx.strokeStyle = `rgba(120,120,130,${0.1 + r() * 0.2})`;
        ctx.lineWidth = 0.5 + r() * 2;
        ctx.beginPath();
        let x = r() * S, y = r() * S;
        ctx.moveTo(x, y);
        for (let k = 0; k < 8; k++) { x += (r() - 0.3) * 90; y += (r() - 0.5) * 90; ctx.lineTo(x, y); }
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.08)'; ctx.lineWidth = 2;
      ctx.strokeRect(0, 0, S / 2, S / 2); ctx.strokeRect(S / 2, S / 2, S / 2, S / 2);
    }
    return toTex(c, { repeat: true });
  });
}

// ---------- Walls (grayscale-ish, tinted by wall color) ----------
export const WALL_STYLES = {
  paint: { name: 'Smooth Paint', emoji: '🖌️' },
  brick: { name: 'Brick', emoji: '🧱' },
  panels: { name: 'Wood Panels', emoji: '🪵' },
  stripes: { name: 'Stripes', emoji: '〰️' },
  concrete: { name: 'Concrete', emoji: '🏢' },
};

export function wallTexture(kind) {
  return cached('wall:' + kind, () => {
    const S = 512;
    const [c, ctx] = canvas(S * 2);
    ctx.scale(2, 2);
    const r = rng('w' + kind);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, S, S);
    if (kind === 'paint') {
      noise(ctx, S, S, 4000, r, 0.05);
    } else if (kind === 'brick') {
      const bh = S / 16, bw = S / 4;
      for (let row = 0; row < 16; row++) {
        const off = row % 2 ? bw / 2 : 0;
        for (let x = -bw; x < S + bw; x += bw) {
          const v = 200 + (r() - 0.5) * 50;
          ctx.fillStyle = `rgb(${v},${v * 0.92},${v * 0.88})`;
          ctx.fillRect(x + off + 2, row * bh + 2, bw - 4, bh - 4);
        }
      }
      noise(ctx, S, S, 5000, r, 0.12);
    } else if (kind === 'panels') {
      const n = 10;
      for (let i = 0; i < n; i++) {
        const v = 230 + (r() - 0.5) * 30;
        ctx.fillStyle = `rgb(${v},${v * 0.95},${v * 0.9})`;
        ctx.fillRect(i * (S / n), 0, S / n, S);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(i * (S / n), 0, 3, S);
      }
    } else if (kind === 'stripes') {
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = i % 2 ? '#ffffff' : '#e4e4e4';
        ctx.fillRect(i * (S / 16), 0, S / 16, S);
      }
    } else if (kind === 'concrete') {
      ctx.fillStyle = '#d6d6d6'; ctx.fillRect(0, 0, S, S);
      noise(ctx, S, S, 12000, r, 0.25);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      for (let i = 1; i < 4; i++) for (let j = 1; j < 4; j++) {
        ctx.beginPath(); ctx.arc(i * S / 4, j * S / 4, 4, 0, Math.PI * 2); ctx.fill();
      }
    }
    return toTex(c, { repeat: true });
  });
}

// ---------- Screens ----------
const SCREEN_W = 512, SCREEN_H = 320;

export function screenTexture(kind) {
  return cached('screen:' + kind, () => {
    const [c, ctx] = canvas(SCREEN_W, SCREEN_H);
    const W = SCREEN_W, H = SCREEN_H;
    const r = rng('s' + kind);
    const bar = (col) => { ctx.fillStyle = col; ctx.fillRect(0, 0, W, 18); ['#ff5f56', '#ffbd2e', '#27c93f'].forEach((cc, i) => { ctx.fillStyle = cc; ctx.beginPath(); ctx.arc(12 + i * 14, 9, 4, 0, 7); ctx.fill(); }); };
    if (kind === 'code') {
      ctx.fillStyle = '#1e1f29'; ctx.fillRect(0, 0, W, H);
      bar('#15161e');
      ctx.fillStyle = '#191a23'; ctx.fillRect(0, 18, 90, H);
      for (let i = 0; i < 12; i++) { ctx.fillStyle = '#3b3d4f'; ctx.fillRect(10, 30 + i * 20, 30 + r() * 40, 7); }
      const cols = ['#ff79c6', '#8be9fd', '#50fa7b', '#f1fa8c', '#bd93f9', '#ffb86c', '#6272a4'];
      for (let l = 0; l < 17; l++) {
        let x = 110 + (l % 5 === 0 ? 0 : 20 + Math.floor(r() * 3) * 20);
        const y = 30 + l * 17;
        const n = 1 + Math.floor(r() * 4);
        for (let k = 0; k < n; k++) { const w = 20 + r() * 70; ctx.fillStyle = cols[Math.floor(r() * cols.length)]; ctx.fillRect(x, y, w, 8); x += w + 8; }
      }
    } else if (kind === 'video') {
      ctx.fillStyle = '#202124'; ctx.fillRect(0, 0, W, H);
      const g = ctx.createLinearGradient(0, 0, W, 200);
      g.addColorStop(0, '#ff9a8b'); g.addColorStop(1, '#6a82fb');
      ctx.fillStyle = g; ctx.fillRect(20, 20, W - 140, 190);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.moveTo(170, 80); ctx.lineTo(170, 150); ctx.lineTo(230, 115); ctx.fill();
      for (let i = 0; i < 4; i++) { ctx.fillStyle = ['#ffd166', '#06d6a0', '#118ab2', '#ef476f'][i]; ctx.fillRect(W - 110, 20 + i * 48, 90, 40); }
      for (let t = 0; t < 3; t++) {
        let x = 20;
        while (x < W - 20) { const w = 20 + r() * 80; ctx.fillStyle = ['#4cc9f0', '#f72585', '#b5179e', '#7209b7'][t]; ctx.fillRect(x, 230 + t * 26, w - 4, 20); x += w; }
      }
      ctx.fillStyle = '#fff'; ctx.fillRect(160, 222, 2, 90);
    } else if (kind === 'cad') {
      ctx.fillStyle = '#0d2137'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(100,170,255,0.15)';
      for (let i = 0; i < W; i += 16) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, H); ctx.stroke(); }
      for (let i = 0; i < H; i += 16) { ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(W, i); ctx.stroke(); }
      ctx.strokeStyle = '#8fd3ff'; ctx.lineWidth = 3;
      ctx.strokeRect(80, 60, 220, 180); ctx.strokeRect(300, 60, 130, 110);
      ctx.beginPath(); ctx.moveTo(80, 150); ctx.lineTo(200, 150); ctx.lineTo(200, 240); ctx.stroke();
      ctx.beginPath(); ctx.arc(300, 170, 50, Math.PI, Math.PI * 1.5); ctx.stroke();
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(80, 270); ctx.lineTo(430, 270); ctx.stroke();
    } else if (kind === 'chart') {
      ctx.fillStyle = '#f8f9fb'; ctx.fillRect(0, 0, W, H);
      bar('#e3e6ec');
      ctx.strokeStyle = '#ccc'; ctx.beginPath(); ctx.moveTo(40, 40); ctx.lineTo(40, 290); ctx.lineTo(300, 290); ctx.stroke();
      for (let i = 0; i < 8; i++) { const h = 40 + r() * 200; ctx.fillStyle = ['#4361ee', '#4cc9f0'][i % 2]; ctx.fillRect(55 + i * 30, 290 - h, 20, h); }
      ctx.strokeStyle = '#f72585'; ctx.lineWidth = 3; ctx.beginPath();
      for (let i = 0; i < 9; i++) { const y = 240 - i * 20 + (r() - 0.5) * 40; i ? ctx.lineTo(55 + i * 30, y) : ctx.moveTo(55, y); }
      ctx.stroke();
      ctx.fillStyle = '#7209b7'; ctx.beginPath(); ctx.moveTo(410, 160); ctx.arc(410, 160, 70, 0, 4); ctx.fill();
      ctx.fillStyle = '#4cc9f0'; ctx.beginPath(); ctx.moveTo(410, 160); ctx.arc(410, 160, 70, 4, 6.283); ctx.fill();
    } else if (kind === 'wave') {
      ctx.fillStyle = '#16161d'; ctx.fillRect(0, 0, W, H);
      for (let tr = 0; tr < 5; tr++) {
        const y0 = 30 + tr * 58;
        ctx.fillStyle = '#22222c'; ctx.fillRect(0, y0, W, 50);
        ctx.fillStyle = ['#06d6a0', '#ffd166', '#ef476f', '#118ab2', '#c77dff'][tr];
        for (let x = 60; x < W - 10; x += 3) { const a = Math.abs(Math.sin(x * 0.05 + tr) * Math.sin(x * 0.013)) * 22 * (0.5 + r()); ctx.fillRect(x, y0 + 25 - a, 2, a * 2); }
        ctx.fillStyle = '#333'; ctx.fillRect(0, y0, 50, 50);
      }
    } else if (kind === 'paint') {
      ctx.fillStyle = '#2b2b2b'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff'; ctx.fillRect(60, 20, W - 120, H - 40);
      for (let i = 0; i < 18; i++) {
        ctx.fillStyle = `hsla(${r() * 360},80%,60%,0.7)`;
        ctx.beginPath(); ctx.ellipse(80 + r() * (W - 160), 40 + r() * (H - 80), 10 + r() * 50, 10 + r() * 40, r() * 3, 0, 7); ctx.fill();
      }
      for (let i = 0; i < 8; i++) { ctx.fillStyle = `hsl(${i * 45},70%,55%)`; ctx.fillRect(15, 25 + i * 32, 30, 26); }
    } else if (kind === 'doc') {
      ctx.fillStyle = '#e9e9ee'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff'; ctx.fillRect(110, 10, W - 220, H);
      ctx.fillStyle = '#333'; ctx.fillRect(140, 35, 160, 12);
      for (let l = 0; l < 13; l++) { ctx.fillStyle = '#9aa'; ctx.fillRect(140, 65 + l * 18, (W - 280) * (l % 4 === 3 ? 0.5 : 0.9 + r() * 0.1), 6); }
    } else if (kind === 'photo') {
      ctx.fillStyle = '#1b1b1f'; ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 12; i++) {
        const x = 15 + (i % 4) * 125, y = 15 + Math.floor(i / 4) * 100;
        const g = ctx.createLinearGradient(x, y, x + 110, y + 85);
        g.addColorStop(0, `hsl(${r() * 360},60%,60%)`); g.addColorStop(1, `hsl(${r() * 360},60%,35%)`);
        ctx.fillStyle = g; ctx.fillRect(x, y, 110, 85);
      }
    } else if (kind === 'game') {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#5ee7df'); g.addColorStop(1, '#b490ca');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#3a7d44';
      ctx.beginPath(); ctx.moveTo(0, H); for (let x = 0; x <= W; x += 32) ctx.lineTo(x, 220 + Math.sin(x * 0.02) * 30); ctx.lineTo(W, H); ctx.fill();
      ctx.fillStyle = '#ffd166';
      for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(100 + i * 60, 140 + Math.sin(i) * 20, 9, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#ef476f'; ctx.fillRect(60, 180, 26, 34);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 22px sans-serif'; ctx.fillText('SCORE 1280', 20, 34);
    } else {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#667eea'); g.addColorStop(1, '#f093fb');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 5; i++) { ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(20, 30 + i * 50, 36, 36); }
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(0, H - 26, W, 26);
    }
    return toTex(c);
  });
}

// ---------- Art & decor ----------
export function artTexture(kind, color = '#ffb4a2') {
  return cached(`art:${kind}:${color}`, () => {
    const [c, ctx] = canvas(256, 256);
    const r = rng(kind + color);
    const S = 256;
    if (kind === 'poster') {
      ctx.fillStyle = color; ctx.fillRect(0, 0, S, S);
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = `hsla(${r() * 360},75%,60%,0.85)`;
        const t = r();
        if (t < 0.33) { ctx.beginPath(); ctx.arc(r() * S, r() * S * 0.7, 20 + r() * 50, 0, 7); ctx.fill(); }
        else if (t < 0.66) ctx.fillRect(r() * S * 0.8, r() * S * 0.6, 30 + r() * 80, 30 + r() * 80);
        else { ctx.beginPath(); ctx.moveTo(r() * S, r() * S * 0.7); ctx.lineTo(r() * S, r() * S * 0.7); ctx.lineTo(r() * S, r() * S * 0.7); ctx.fill(); }
      }
      ctx.fillStyle = '#1d1d1d'; ctx.font = 'bold 40px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('CREATE', S / 2, S - 30);
    } else if (kind === 'landscape') {
      const g = ctx.createLinearGradient(0, 0, 0, S);
      g.addColorStop(0, '#ffcf99'); g.addColorStop(0.6, '#ff8fab'); g.addColorStop(1, '#6d597a');
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.arc(170, 110, 34, 0, 7); ctx.fill();
      ctx.fillStyle = '#355070'; ctx.beginPath(); ctx.moveTo(0, S); ctx.lineTo(70, 130); ctx.lineTo(140, 200); ctx.lineTo(200, 150); ctx.lineTo(S, 210); ctx.lineTo(S, S); ctx.fill();
      ctx.fillStyle = '#2a3d55'; ctx.fillRect(0, 220, S, 40);
    } else if (kind === 'painting') {
      ctx.fillStyle = '#fbf8f1'; ctx.fillRect(0, 0, S, S);
      for (let i = 0; i < 40; i++) {
        ctx.strokeStyle = `hsla(${(r() * 120 + 180) % 360},70%,55%,0.6)`;
        ctx.lineWidth = 4 + r() * 14; ctx.lineCap = 'round';
        ctx.beginPath(); const x = r() * S, y = r() * S; ctx.moveTo(x, y); ctx.quadraticCurveTo(x + (r() - 0.5) * 120, y + (r() - 0.5) * 120, x + (r() - 0.5) * 100, y + (r() - 0.5) * 100); ctx.stroke();
      }
    } else if (kind === 'whiteboard') {
      ctx.fillStyle = '#fdfdfd'; ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = '#2b59c3'; ctx.lineWidth = 3;
      [[30, 40], [150, 40], [90, 140]].forEach(([x, y]) => ctx.strokeRect(x, y, 70, 40));
      ctx.beginPath(); ctx.moveTo(100, 60); ctx.lineTo(150, 60); ctx.moveTo(65, 80); ctx.lineTo(110, 140); ctx.moveTo(185, 80); ctx.lineTo(150, 140); ctx.stroke();
      ctx.strokeStyle = '#d62828'; ctx.beginPath(); ctx.moveTo(30, 220); for (let x = 30; x < 230; x += 10) ctx.lineTo(x, 220 - Math.sin(x / 20) * 20 - x / 8); ctx.stroke();
      ctx.fillStyle = '#2a9d8f'; ctx.font = 'bold 18px sans-serif'; ctx.fillText('IDEAS!', 150, 230);
    } else if (kind === 'map') {
      ctx.fillStyle = '#a9d6e5'; ctx.fillRect(0, 0, S, S);
      ctx.fillStyle = '#e9c46a';
      for (let i = 0; i < 7; i++) {
        ctx.beginPath(); const cx = r() * S, cy = 40 + r() * (S - 80);
        for (let a = 0; a < 6.3; a += 0.5) { const rr = 15 + r() * 30; ctx.lineTo(cx + Math.cos(a) * rr * 1.4, cy + Math.sin(a) * rr); }
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.1)';
      for (let i = 0; i < S; i += 32) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, S); ctx.moveTo(0, i); ctx.lineTo(S, i); ctx.stroke(); }
    } else if (kind === 'globe') {
      ctx.fillStyle = '#4ea8de'; ctx.fillRect(0, 0, S, S);
      ctx.fillStyle = '#80b918';
      for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.ellipse(r() * S, 30 + r() * (S - 60), 15 + r() * 35, 10 + r() * 30, r() * 3, 0, 7); ctx.fill(); }
    } else if (kind === 'keys') {
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, S, S);
      const n = 21, w = S / n;
      ctx.fillStyle = '#999'; for (let i = 0; i <= n; i++) ctx.fillRect(i * w, 0, 1, S);
      ctx.fillStyle = '#111';
      for (let i = 0; i < n; i++) { const m = i % 7; if (m !== 2 && m !== 6) ctx.fillRect(i * w + w * 0.65, 0, w * 0.7, S * 0.6); }
    }
    return toTex(c);
  });
}

export function textTexture(text, color = '#ff4fd8') {
  return cached(`text:${text}:${color}`, () => {
    const [c, ctx] = canvas(512, 160);
    ctx.clearRect(0, 0, 512, 160);
    ctx.font = 'bold 96px "Nunito Variable", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = color; ctx.shadowBlur = 18;
    ctx.fillStyle = color;
    ctx.fillText(text, 256, 84);
    return toTex(c);
  });
}

export function skyTexture(night) {
  return cached('sky:' + night, () => {
    const [c, ctx] = canvas(128, 256);
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    if (night) { g.addColorStop(0, '#0b1030'); g.addColorStop(1, '#2b2f77'); }
    else { g.addColorStop(0, '#7ec8ff'); g.addColorStop(1, '#e0f4ff'); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 256);
    const r = rng('sky' + night);
    if (night) {
      for (let i = 0; i < 60; i++) { ctx.fillStyle = `rgba(255,255,255,${0.4 + r() * 0.6})`; ctx.fillRect(r() * 128, r() * 200, 1.5, 1.5); }
      ctx.fillStyle = '#fff6cc'; ctx.beginPath(); ctx.arc(90, 50, 14, 0, 7); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (let i = 0; i < 4; i++) { const x = r() * 128, y = 30 + r() * 120; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(x + k * 9, y + Math.sin(k) * 4, 9, 0, 7); ctx.fill(); } }
      ctx.fillStyle = '#7fb069'; ctx.fillRect(0, 220, 128, 36);
    }
    return toTex(c);
  });
}

export function backgroundTexture(night) {
  return cached('bg:' + night, () => {
    const [c, ctx] = canvas(32, 512);
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    if (night) { g.addColorStop(0, '#0f0c29'); g.addColorStop(0.6, '#302b63'); g.addColorStop(1, '#24243e'); }
    else { g.addColorStop(0, '#ffe8d6'); g.addColorStop(0.55, '#f8c8dc'); g.addColorStop(1, '#c3b1e1'); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 512);
    return toTex(c);
  });
}

// ---------- PBR helpers: normal and roughness maps derived from a pattern ----------
function lumOf(src) {
  const { width: w, height: h } = src;
  const d = src.getContext('2d').getImageData(0, 0, w, h).data;
  const L = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) L[i] = (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114) / 255;
  return L;
}

/** Tangent-space normal map from the brightness of a canvas (dark = recessed). */
export function normalFromCanvas(src, strength = 2, L = lumOf(src)) {
  const { width: w, height: h } = src;
  const [c, ctx] = canvas(w, h);
  const img = ctx.createImageData(w, h);
  const o = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const l = L[y * w + ((x - 1 + w) % w)], r = L[y * w + ((x + 1) % w)];
      const t = L[((y - 1 + h) % h) * w + x], b = L[((y + 1) % h) * w + x];
      let nx = (l - r) * strength, ny = (b - t) * strength, nz = 1;
      const len = Math.hypot(nx, ny, nz);
      const i = (y * w + x) * 4;
      o[i] = ((nx / len) * 0.5 + 0.5) * 255;
      o[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
      o[i + 2] = ((nz / len) * 0.5 + 0.5) * 255;
      o[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return toTex(c, { repeat: true, srgb: false });
}

/** Roughness map: base roughness, rougher where the pattern is dark (grout, seams, grain). */
export function roughFromCanvas(src, base = 0.6, k = 0.3, L = lumOf(src)) {
  const { width: w, height: h } = src;
  const [c, ctx] = canvas(w, h);
  const img = ctx.createImageData(w, h);
  const o = img.data;
  for (let i = 0; i < w * h; i++) {
    const v = Math.max(0, Math.min(1, base + (1 - L[i]) * k)) * 255;
    o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = v;
    o[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return toTex(c, { repeat: true, srgb: false });
}

const FLOOR_PBR = { oak: [0.5, 0.35, 3], walnut: [0.45, 0.35, 3], herring: [0.5, 0.35, 3], tiles: [0.18, 0.7, 4], checker: [0.2, 0.5, 3], concrete: [0.75, 0.2, 2.5], carpet: [0.95, 0.05, 5], marble: [0.12, 0.3, 1] };
/** Color, normal and roughness maps for a floor finish. */
export function floorMaps(kind) {
  return cached('floorpbr:' + kind, () => {
    const map = floorTexture(kind);
    const [base, k, str] = FLOOR_PBR[kind] || [0.6, 0.3, 2];
    const L = lumOf(map.image);
    return { map, normalMap: normalFromCanvas(map.image, str, L), roughnessMap: roughFromCanvas(map.image, base, k, L) };
  });
}
const WALL_PBR = { paint: [3, 0.9], brick: [5, 0.95], panels: [3, 0.7], stripes: [0.5, 0.85], concrete: [3, 0.9] };
export function wallMaps(kind) {
  return cached('wallpbr:' + kind, () => {
    const map = wallTexture(kind);
    const [str, base] = WALL_PBR[kind] || [2, 0.9];
    const L = lumOf(map.image);
    return { map, normalMap: normalFromCanvas(map.image, str, L), roughnessMap: roughFromCanvas(map.image, base, 0.1, L) };
  });
}

/**
 * Surface detail for furniture materials, tinted by the material color.
 * Each texture covers 1 m x 1 m (geometry UVs are in meters).
 */
export function surfaceMaps(kind) {
  return cached('surf:' + kind, () => {
    const S = 1024;
    const [c, ctx] = canvas(S);
    const r = rng('surf' + kind);
    let str = 1.5, base = 0.6, k = 0.3;
    if (kind === 'wood') {
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, S, S);
      // long grain lines with slow waves, plus a few darker growth bands
      for (let i = 0; i < 260; i++) {
        const y0 = r() * S, amp = 2 + r() * 10, f = 0.002 + r() * 0.006, ph = r() * 7;
        const dark = r() < 0.18;
        ctx.strokeStyle = dark ? `rgba(70,40,15,${0.22 + r() * 0.2})` : `rgba(100,60,25,${0.08 + r() * 0.12})`;
        ctx.lineWidth = dark ? 1.5 + r() * 3 : 0.6 + r() * 1.2;
        ctx.beginPath();
        for (let x = -10; x <= S + 10; x += 16) {
          const y = y0 + Math.sin(x * f + ph) * amp + Math.sin(x * f * 3.1 + ph) * amp * 0.3;
          x < 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      // pores
      for (let i = 0; i < 9000; i++) { ctx.fillStyle = `rgba(80,50,20,${0.05 + r() * 0.08})`; ctx.fillRect(r() * S, r() * S, 2 + r() * 5, 1); }
      str = 1.2; base = 0.48; k = 0.35;
    } else if (kind === 'fabric') {
      ctx.fillStyle = '#f4f4f4'; ctx.fillRect(0, 0, S, S);
      const t = 4; // thread spacing in px (~4 mm)
      for (let y = 0; y < S; y += t) for (let x = 0; x < S; x += t) {
        const over = ((x / t) + (y / t)) % 2 === 0;
        const v = 215 + r() * 40;
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        if (over) ctx.fillRect(x, y + 1, t, t - 2); else ctx.fillRect(x + 1, y, t - 2, t);
      }
      for (let i = 0; i < 40; i++) { const g = ctx.createRadialGradient(r() * S, r() * S, 0, r() * S, r() * S, 60 + r() * 140); g.addColorStop(0, `rgba(0,0,0,${0.03 * r()})`); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, S, S); }
      str = 2.5; base = 0.85; k = 0.15;
    } else if (kind === 'metal') {
      ctx.fillStyle = '#e8e8e8'; ctx.fillRect(0, 0, S, S);
      for (let i = 0; i < 2600; i++) { const v = Math.floor(170 + r() * 85); ctx.fillStyle = `rgba(${v},${v},${v},0.5)`; ctx.fillRect(r() * S, r() * S, 60 + r() * 400, 1); }
      str = 0.4; base = 0.25; k = 0.35;
    } else {
      // plastic / painted surfaces: very fine, soft variation
      ctx.fillStyle = '#f6f6f6'; ctx.fillRect(0, 0, S, S);
      noise(ctx, S, S, 26000, r, 0.06);
      for (let i = 0; i < 30; i++) { const g = ctx.createRadialGradient(r() * S, r() * S, 0, r() * S, r() * S, 80 + r() * 200); g.addColorStop(0, `rgba(0,0,0,${0.025 * r()})`); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, S, S); }
      str = 0.6; base = 0.45; k = 0.4;
    }
    const L = lumOf(c);
    return { map: toTex(c, { repeat: true }), normalMap: normalFromCanvas(c, str, L), roughnessMap: roughFromCanvas(c, base, k, L) };
  });
}
