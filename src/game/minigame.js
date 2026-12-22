// Work session: click ideas, avoid distractions, earn credits. A better studio rating = more credits per idea.
import { sfx } from './audio.js';
import { ic } from '../ui/icons.js';

const DISTRACT = ['phone', 'bell', 'sleep', 'tv'];
const IDEAS = ['bulb', 'sparkles', 'zap'];

export function runCreateSession({ prof, vibe, host = document.body }) {
  return new Promise((resolve) => {
    const base = 3 + vibe / 12;
    const ov = document.createElement('div');
    ov.className = 'mg';
    ov.innerHTML = `
      <div class="mg-top">
        <div class="mg-stat"><span class="k">Ideas</span><b data-k="pops">0</b></div>
        <div class="mg-stat"><span class="k">Combo</span><b data-k="combo">x0</b></div>
        <div class="mg-timer"><div class="mg-bar"></div></div>
        <div class="mg-stat"><span class="k">Time</span><b data-k="time">20.0</b></div>
        <div class="mg-stat gold"><span class="k">Earned</span><b data-k="coins">0</b></div>
      </div>
      <div class="mg-field"></div>
      <div class="mg-card"><div class="step mono muted">WORK SESSION · ${prof.name.toUpperCase()}</div>
        <h2>20 seconds of focused work</h2>
        <p>Click ideas before they drift away. Your studio rating sets what each idea pays.</p>
        <div class="mg-legend">
          <div><span class="dot" style="border-color:var(--acc);color:var(--acc)">${ic('bulb', 14)}</span>Idea: credits, and builds your combo</div>
          <div><span class="dot" style="border-color:var(--gold);color:var(--gold)">${ic('star', 14)}</span>Breakthrough: 5x credits</div>
          <div><span class="dot" style="border-color:var(--bad);color:var(--bad)">${ic('phone', 14)}</span>Distraction: costs 2 seconds, resets combo</div>
        </div>
        <div class="mg-count">3</div></div>`;
    host.appendChild(ov);
    const $ = (k) => ov.querySelector(`[data-k="${k}"]`);
    const field = ov.querySelector('.mg-field');
    const bar = ov.querySelector('.mg-bar');
    const card = ov.querySelector('.mg-card');
    const DURATION = 20;
    let timeLeft = DURATION, pops = 0, coins = 0, combo = 0, best = 0, golden = 0, running = false, last = 0, spawnT = 0, raf;

    const pop = (el, kind, val) => {
      const r = el.getBoundingClientRect();
      const f = document.createElement('div');
      f.className = 'mg-float ' + kind;
      f.textContent = val;
      f.style.left = r.left + r.width / 2 + 'px';
      f.style.top = r.top + 'px';
      document.body.appendChild(f);
      setTimeout(() => f.remove(), 800);
    };

    const spawn = () => {
      const roll = Math.random();
      const kind = roll < 0.08 ? 'gold' : roll < 0.22 ? 'bad' : 'idea';
      const b = document.createElement('button');
      b.className = 'mg-bubble ' + kind;
      const name = kind === 'gold' ? 'star' : kind === 'bad' ? DISTRACT[Math.floor(Math.random() * DISTRACT.length)] : (Math.random() < 0.5 ? prof.icon : IDEAS[Math.floor(Math.random() * IDEAS.length)]);
      const size = kind === 'gold' ? 60 : 50 + Math.random() * 20;
      b.innerHTML = ic(name, Math.round(size * 0.4));
      b.style.width = b.style.height = size + 'px';
      b.style.left = 6 + Math.random() * 82 + '%';
      const dur = (kind === 'gold' ? 2.2 : 2.8 + Math.random() * 1.6) * Math.max(0.6, timeLeft / DURATION + 0.3);
      b.style.animationDuration = dur + 's';
      b.addEventListener('pointerdown', (ev) => {
        ev.stopPropagation();
        if (!running || b.dataset.done) return;
        b.dataset.done = 1;
        b.classList.add('popped');
        if (kind === 'bad') {
          combo = 0; timeLeft = Math.max(0, timeLeft - 2);
          sfx.play('bad'); pop(b, 'bad', '-2s');
        } else {
          combo++; best = Math.max(best, combo); pops++;
          const mult = 1 + Math.floor(combo / 5) * 0.5;
          const v = Math.round(base * mult * (kind === 'gold' ? 5 : 1));
          if (kind === 'gold') golden++;
          coins += v;
          sfx.play(kind === 'gold' ? 'coin' : 'pop');
          pop(b, kind, '+' + v);
        }
        upd();
        setTimeout(() => b.remove(), 250);
      });
      b.addEventListener('animationend', () => b.remove());
      field.appendChild(b);
    };

    const upd = () => {
      $('pops').textContent = pops;
      $('coins').textContent = coins;
      $('combo').textContent = 'x' + combo;
      $('combo').style.color = combo >= 10 ? 'var(--gold)' : '';
    };

    const loop = (t) => {
      const dt = last ? (t - last) / 1000 : 0;
      last = t;
      if (running) {
        timeLeft -= dt;
        spawnT -= dt;
        if (spawnT <= 0) { spawn(); spawnT = Math.max(0.28, 0.6 * (timeLeft / DURATION) + 0.22); }
        bar.style.width = Math.max(0, (timeLeft / DURATION) * 100) + '%';
        bar.classList.toggle('low', timeLeft < 5);
        $('time').textContent = Math.max(0, timeLeft).toFixed(1);
        if (timeLeft <= 0) return finish();
      }
      raf = requestAnimationFrame(loop);
    };

    const finish = () => {
      running = false;
      cancelAnimationFrame(raf);
      field.querySelectorAll('.mg-bubble').forEach((b) => b.remove());
      sfx.play('win');
      const grade = pops >= 40 ? 'Outstanding session' : pops >= 25 ? 'Great session' : pops >= 12 ? 'Solid session' : 'Warm-up session';
      card.innerHTML = `<div class="step mono muted">SESSION COMPLETE</div><h2>${grade}</h2>
        <div class="mg-results"><div><b>${pops}</b><span>Ideas</span></div><div><b>x${best}</b><span>Best combo</span></div><div><b>${golden}</b><span>Breakthroughs</span></div></div>
        <div class="kv"><span>Credits earned</span><b style="color:var(--gold)">+${coins}</b></div>
        <p class="muted">A higher studio rating makes every idea pay more.</p>
        <div class="btns end"><button class="btn primary lg" data-k="collect">Collect</button></div>`;
      card.style.display = '';
      card.querySelector('[data-k="collect"]').onclick = () => {
        ov.classList.add('out');
        setTimeout(() => ov.remove(), 250);
        resolve({ pops, coins, best, golden });
      };
    };

    let n = 3;
    const cd = card.querySelector('.mg-count');
    sfx.play('click');
    const iv = setInterval(() => {
      n--;
      if (n > 0) { cd.textContent = n; sfx.play('click'); return; }
      clearInterval(iv);
      cd.textContent = 'Go';
      sfx.play('whoosh');
      setTimeout(() => { card.style.display = 'none'; running = true; }, 350);
    }, 900);
    raf = requestAnimationFrame(loop);
  });
}
