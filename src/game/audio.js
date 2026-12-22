// Tiny synthesized sound effects + optional chill background music (Web Audio, no files).
let ctx, master, musicGain, musicTimer;
let soundOn = true;

function ac() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur = 0.12, type = 'sine', vol = 0.25, when = 0, slide = 0, dest) {
  const c = ac();
  const t = c.currentTime + when;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(dest || master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export const sfx = {
  setEnabled(v) { soundOn = v; },
  play(name) {
    if (!soundOn) return;
    try {
      switch (name) {
        case 'click': tone(660, 0.05, 'triangle', 0.12); break;
        case 'pick': tone(520, 0.08, 'sine', 0.18, 0, 200); break;
        case 'place': tone(300, 0.1, 'sine', 0.3, 0, -120); tone(600, 0.08, 'triangle', 0.1, 0.03); break;
        case 'pop': tone(800 + Math.random() * 400, 0.09, 'sine', 0.25, 0, 500); break;
        case 'coin': tone(988, 0.08, 'square', 0.08); tone(1319, 0.2, 'square', 0.08, 0.07); break;
        case 'error': tone(200, 0.15, 'sawtooth', 0.1, 0, -60); break;
        case 'sell': tone(1319, 0.08, 'triangle', 0.15); tone(988, 0.12, 'triangle', 0.15, 0.06); break;
        case 'bad': tone(160, 0.2, 'square', 0.1, 0, -60); break;
        case 'whoosh': tone(300, 0.25, 'sine', 0.12, 0, 600); break;
        case 'level': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.2, i * 0.09)); break;
        case 'win': [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.18, 'square', 0.07, i * 0.07)); break;
      }
    } catch { /* audio not available */ }
  },
};

// Lo-fi chord loop
const CHORDS = [[261.6, 329.6, 392, 493.9], [220, 261.6, 329.6, 392], [174.6, 220, 261.6, 329.6], [196, 246.9, 293.7, 349.2]];
export const music = {
  playing: false,
  start() {
    if (this.playing) return;
    const c = ac();
    this.playing = true;
    musicGain = c.createGain();
    musicGain.gain.value = 0.0001;
    musicGain.gain.exponentialRampToValueAtTime(0.16, c.currentTime + 2);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 1400;
    musicGain.connect(lp).connect(master);
    let bar = 0;
    const playBar = () => {
      const ch = CHORDS[bar % CHORDS.length];
      ch.forEach((f, i) => tone(f, 2.6, 'triangle', 0.09, i * 0.03, 0, musicGain));
      tone(ch[0] / 2, 2.4, 'sine', 0.22, 0, 0, musicGain);
      for (let k = 0; k < 4; k++) tone(ch[(k * 2 + bar) % 4] * 2, 0.3, 'sine', 0.05, 0.6 * k + 0.3, 0, musicGain);
      bar++;
    };
    playBar();
    musicTimer = setInterval(playBar, 2400);
  },
  stop() {
    if (!this.playing) return;
    this.playing = false;
    clearInterval(musicTimer);
    const g = musicGain;
    if (g) { g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1); setTimeout(() => g.disconnect(), 1200); }
  },
};
