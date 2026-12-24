// 真人搭手（定步推手）裁判：兩人側身站在鏡頭前真的搭手，誰的腳先移動誰失一分。
import { clamp, lerp } from './rig.js';
const ANK = [27, 28];

export class Referee {
  constructor(tracker) { this.tk = tracker; this.p = [this.blank(), this.blank()]; }
  blank() { return { base: null, acc: null, n: 0, out: 0, bal: 1, off: 0 }; }
  rebase() { this.p.forEach(p => Object.assign(p, this.blank())); }
  steady(dt, now) {                                // 兩人站定 1.2 秒 → 記下腳的位置
    let ok = true; const asp = this.asp();
    this.tk.bodies.forEach((b, i) => {
      const p = this.p[i];
      if (now - b.seen > 400 || !b.legs || !b.image) { p.n = 0; p.acc = null; ok = false; return; }
      const q = ANK.map(k => [b.image[k].x * asp, b.image[k].y]), size = this.size(b.image, asp);
      if (!p.acc || q.some((v, k) => Math.hypot(v[0] - p.acc[k][0], v[1] - p.acc[k][1]) > size * 0.07)) { p.acc = q; p.n = 0; ok = false; return; }
      p.acc = p.acc.map((v, k) => v.map((x, a) => lerp(x, q[k][a], 0.15))); p.n += dt; p.size = size;
      if (p.n < 1.2) ok = false;
    });
    if (ok) this.p.forEach(p => { p.base = p.acc; });
    return ok;
  }
  asp() { const v = this.tk.video; return (v.videoWidth || 16) / (v.videoHeight || 9); }
  size(im, asp) { const m = (a, b) => [(im[a].x + im[b].x) / 2 * asp, (im[a].y + im[b].y) / 2]; const s = m(11, 12), a = m(27, 28); return Math.max(0.1, Math.hypot(s[0]-a[0], s[1]-a[1])); }
  // 回傳失分者索引，或 -1
  step(dt, now) {
    const asp = this.asp(); let lose = -1, worst = 0;
    this.tk.bodies.forEach((b, i) => {
      const p = this.p[i]; if (!p.base || now - b.seen > 300 || !b.image) return;
      const im = b.image; let mv = 0;
      ANK.forEach((k, n) => { if ((im[k].visibility ?? 1) < 0.5) return; mv = Math.max(mv, Math.hypot(im[k].x * asp - p.base[n][0], im[k].y - p.base[n][1]) / p.size); });
      p.out = mv > 0.15 ? p.out + dt : 0;
      const c = (p.base[0][0] + p.base[1][0]) / 2, half = Math.abs(p.base[0][0] - p.base[1][0]) / 2 + p.size * 0.07;
      const off = ((im[23].x + im[24].x) / 2 * asp - c) / half;
      p.bal = lerp(p.bal, 1 - clamp((Math.abs(off) - 0.25) / 0.9), clamp(dt * 6));
      if (p.out > 0.3 && mv > worst) { worst = mv; lose = i; }
    });
    return lose;
  }
  draw(sc, now) {
    const g = sc.g, v = this.tk.video, W = sc.w, H = sc.h, mir = this.tk.facing === 'user';
    const vw = v.videoWidth || 16, vh = v.videoHeight || 9, k = Math.max(W / vw, H / vh), w = vw * k, h = vh * k, x0 = (W - w) / 2, y0 = (H - h) / 2;
    if (v.readyState >= 2) { g.save(); if (mir) { g.translate(W, 0); g.scale(-1, 1); } g.filter = 'none'; g.drawImage(v, x0, y0, w, h); g.restore(); }
    g.fillStyle = 'rgba(28,38,36,.28)'; g.fillRect(0, 0, W, H);
    const at = q => ({ x: mir ? W - (x0 + q.x * w) : x0 + q.x * w, y: y0 + q.y * h });
    const L = [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28]];
    this.tk.bodies.forEach((b, i) => {
      if (!b.image || now - b.seen > 500) return; const p = this.p[i];
      g.lineCap = 'round';
      for (const [col, lw] of [[i ? '#1c2624' : '#f6f6f0', 11], [i ? '#f6f6f0' : '#1c2624', 6]]) { g.strokeStyle = col; g.lineWidth = lw; for (const [a, c] of L) { const A = at(b.image[a]), C = at(b.image[c]); g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(C.x, C.y); g.stroke(); } }
      g.lineCap = 'butt';
      if (p.base) p.base.forEach(q => { const c = at({ x: q[0] / this.asp(), y: q[1] }); const r = p.size * h * 0.15; g.strokeStyle = p.out > 0 ? '#e0513a' : '#f6f6f0'; g.lineWidth = 4; g.beginPath(); g.ellipse(c.x, c.y, r, r * 0.45, 0, 0, 7); g.stroke(); });
    });
  }
}
