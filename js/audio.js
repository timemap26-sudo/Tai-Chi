// 全部即時合成，不需音檔。
let ac, out, on = true;
export function unlock() {
  if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A(); out = ac.createGain(); out.gain.value = 0.7; out.connect(ac.destination); }
  if (ac.state !== 'running') ac.resume();
}
export const setSound = v => { on = v; if (!v) speechSynthesis?.cancel(); };
function tone(f, d, v = 0.3, type = 'sine', to = f, delay = 0) {
  if (!ac || !on) return; const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.05);
}
function noise(d, v, f0, f1, q = 1) {
  if (!ac || !on) return; const t = ac.currentTime, n = ac.sampleRate * d | 0, b = ac.createBuffer(1, n, ac.sampleRate), a = b.getChannelData(0);
  for (let i = 0; i < n; i++) a[i] = Math.random() * 2 - 1;
  const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; fl.type = 'bandpass'; fl.Q.value = q;
  fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + d * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(fl).connect(g).connect(out); s.start();
}
export const sfx = {
  wood: () => { tone(820, 0.09, 0.4, 'triangle', 560); },
  gong: () => { [98, 147, 233, 311, 415].forEach((f, i) => tone(f, 2.8 - i * 0.35, 0.22 / (i + 1), 'sine', f * 0.985)); noise(0.5, 0.05, 900, 300); },
  whoosh: () => noise(0.32, 0.35, 380, 1500, 0.8),
  hit: () => { tone(150, 0.28, 0.7, 'sine', 48); noise(0.12, 0.5, 700, 180); },
  soft: () => { noise(0.45, 0.22, 1300, 320, 0.7); tone(523, 0.7, 0.08, 'sine', 520); },
  guard: () => { tone(320, 0.12, 0.35, 'triangle', 170); noise(0.07, 0.25, 1500, 600); },
  bell: () => { [660, 990, 1320].forEach((f, i) => tone(f, 1.4, 0.12 / (i + 1), 'sine', f, i * 0.02)); },
};
export function say(text, pitch = 1, rate = 0.9, queue = false) {
  if (!on || !('speechSynthesis' in window)) return;
  if (!queue) speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'zh-TW'; u.rate = rate; u.pitch = pitch; speechSynthesis.speak(u);
}
