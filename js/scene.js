// 晨霧水墨場景：黑衣與白衣兩位拳者，用 Canvas 2D 畫 3D 骨架。
import { J, clamp, lerp } from './rig.js';

export const INKS = {
  dark: { fill: '#1c2624', shade: '#0d1413', line: '#0a100f', sash: '#8fa79b', skin: '#d9b99a', hair: '#0d1211', trail: '20,30,28' },
  light: { fill: '#f6f6f0', shade: '#d5dad3', line: '#2c3835', sash: '#b5382a', skin: '#e0c1a3', hair: '#1b2220', trail: '255,255,252' },
};

export class Scene {
  constructor(canvas) {
    this.cv = canvas; this.g = canvas.getContext('2d');
    this.cam = { az: 0, el: 0.13, dist: 4.1, y: 0.92, x: 0 };
    this.trails = new Map(); this.fx = []; this.shake = 0;
    this.resize();
  }
  resize() {
    const r = Math.min(devicePixelRatio || 1, 2);
    const w = this.cv.clientWidth || innerWidth, h = this.cv.clientHeight || innerHeight;
    if (w === this.w && h === this.h && r === this.r) return;
    this.w = w; this.h = h; this.r = r;
    this.cv.width = w * r; this.cv.height = h * r;
    this.paintBack();
  }
  paintBack() {
    const c = this.back = document.createElement('canvas'); const { w, h } = this;
    c.width = w; c.height = h; const g = c.getContext('2d');
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#9fb3ab'); sky.addColorStop(0.45, '#cfd8d2'); sky.addColorStop(0.62, '#dfe4de'); sky.addColorStop(1, '#a9b9b0');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    const sr = Math.min(w, h) * 0.13, sx = w * 0.72, sy = h * 0.25;
    const sun = g.createRadialGradient(sx, sy, sr * 0.9, sx, sy, sr * 2.6);
    sun.addColorStop(0, 'rgba(255,250,236,.55)'); sun.addColorStop(1, 'rgba(255,250,236,0)');
    g.fillStyle = sun; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,252,242,.8)'; g.beginPath(); g.arc(sx, sy, sr, 0, 7); g.fill();
    const ridge = (base, amp, seed, col, fade) => {
      g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 3) {
        const u = x / Math.max(w, 700) * 6 + seed;
        const n = Math.sin(u) * 0.5 + Math.sin(u * 2.3 + seed) * 0.28 + Math.sin(u * 5.1 + seed * 2) * 0.1 + Math.sin(u * 17) * 0.025;
        g.lineTo(x, h * base - h * amp * (0.5 + n * 0.6));
      }
      g.lineTo(w, h); g.closePath();
      const gr = g.createLinearGradient(0, h * (base - amp), 0, h * fade);
      gr.addColorStop(0, `rgba(${col},.75)`); gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr; g.fill();
    };
    ridge(0.5, 0.27, 1.2, '118,143,134', 0.6);
    ridge(0.56, 0.18, 4.1, '84,112,103', 0.65);
    ridge(0.61, 0.09, 7.7, '52,80,72', 0.68);
    const m = g.createLinearGradient(0, h * 0.5, 0, h * 0.72);
    m.addColorStop(0, 'rgba(228,233,227,0)'); m.addColorStop(0.6, 'rgba(228,233,227,.8)'); m.addColorStop(1, 'rgba(228,233,227,0)');
    g.fillStyle = m; g.fillRect(0, h * 0.5, w, h * 0.22);
  }
  begin(t, dt) {
    this.resize();
    const { g, r, w, h } = this;
    g.setTransform(r, 0, 0, r, 0, 0);
    g.drawImage(this.back, 0, 0, w, h);
    const c = this.cam; c.ca = Math.cos(c.az); c.sa = Math.sin(c.az); c.ce = Math.cos(c.el); c.se = Math.sin(c.el);
    this.F = Math.min(h * 1.55, w * 1.32);
    this.shake *= Math.pow(0.002, dt);
    this.ox = w / 2 + Math.sin(t * 0.07) * this.shake; this.oy = h * 0.55 + Math.cos(t * 0.09) * this.shake * 0.6;
    this.floor(t);
  }
  proj(p) {
    const c = this.cam, X = p[0] - c.x, Y = p[1] - c.y, Z = p[2];
    const x = X * c.ca + Z * c.sa, f = X * c.sa - Z * c.ca;       // f：往畫面深處
    const y = Y * c.ce + f * c.se, d = c.dist + f * c.ce - Y * c.se;
    const s = this.F / Math.max(0.6, d);
    return { x: this.ox + x * s, y: this.oy - y * s, s, d };
  }
  floor(t) {
    const g = this.g, R = 1.75, rot = t * 0.00003;
    const path = (fn, a0, a1, n = 40) => { for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n), [x, z] = fn(a); const c = Math.cos(rot), s = Math.sin(rot); const q = this.proj([x*c - z*s, 0, x*s + z*c]); g.lineTo(q.x, q.y); } };
    const circ = (r, cx = 0) => a => [cx + Math.cos(a) * r, Math.sin(a) * r];
    g.beginPath(); path(circ(R), 0, Math.PI * 2, 60); g.closePath(); g.fillStyle = 'rgba(244,246,241,.5)'; g.fill();
    g.beginPath(); path(circ(R), 0, Math.PI); path(circ(R / 2, -R / 2), Math.PI, 0); path(circ(R / 2, R / 2), Math.PI, Math.PI * 2);
    g.closePath(); g.fillStyle = 'rgba(40,58,53,.24)'; g.fill();
    g.beginPath(); path(circ(R * 0.13, R / 2), 0, 7, 24); g.fillStyle = 'rgba(40,58,53,.26)'; g.fill();
    g.beginPath(); path(circ(R * 0.13, -R / 2), 0, 7, 24); g.fillStyle = 'rgba(244,246,241,.55)'; g.fill();
    g.beginPath(); path(circ(R * 1.04), 0, Math.PI * 2, 60); g.closePath(); g.strokeStyle = 'rgba(40,58,53,.35)'; g.lineWidth = 2; g.stroke();
  }
  // place: {x, face:'R'|'L'|'M'} — M 為鏡面視角
  world(pose, place) {
    let ground = Infinity;
    for (const j of [J.anL, J.anR]) ground = Math.min(ground, pose[j*3+1]);
    ground -= 0.07; const tip = place.tip || 0, y0 = place.y || 0;
    return i => {
      const x = pose[i*3], y = pose[i*3+1] - ground, z = pose[i*3+2] - tip * y;
      if (place.face === 'R') return [place.x + z, y + y0, -x + (place.z || 0)];
      if (place.face === 'L') return [place.x - z, y + y0, x + (place.z || 0)];
      return [place.x - x, y + y0, z + (place.z || 0)];
    };
  }
  figure(key, pose, place, ink, o = {}) {
    const g = this.g, I = INKS[ink], W = this.world(pose, place), P = [];
    for (let i = 0; i < 19; i++) P[i] = this.proj(W(i));
    const mid = (a, b, t = 0.5) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), s: lerp(a.s, b.s, t), d: lerp(a.d, b.d, t) });
    g.globalAlpha = o.alpha ?? 1; g.lineJoin = 'round';
    const hip = mid(P[J.hipL], P[J.hipR]), sh = mid(P[J.shL], P[J.shR]);
    // 影子
    const c = this.proj([W(J.hipL)[0], 0, W(J.hipL)[2]]);
    g.fillStyle = 'rgba(20,32,29,.22)'; g.beginPath(); g.ellipse(c.x, c.y, 0.42 * c.s, 0.11 * c.s, 0, 0, 7); g.fill();
    if (o.trail !== false) this.trail(key, [P[J.haL], P[J.haR]], I, o.heat || 0);

    const lw = Math.max(1.2, 0.011 * sh.s);
    const dot = (p, r) => { g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fill(); };
    const cap = (a, b, ra, rb, grow) => {        // 兩端圓頭的錐形；分開填色，避免路徑重疊互相抵消
      const A = ra * a.s + grow, B = rb * b.s + grow, an = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2, cx = Math.cos(an), sy = Math.sin(an);
      g.beginPath(); g.moveTo(a.x + cx*A, a.y + sy*A); g.lineTo(b.x + cx*B, b.y + sy*B); g.lineTo(b.x - cx*B, b.y - sy*B); g.lineTo(a.x - cx*A, a.y - sy*A); g.closePath(); g.fill();
      dot(a, A); dot(b, B);
    };
    const limb = (segs, fill) => {
      for (const [col, grow] of [[I.line, lw], [fill, 0]]) { g.fillStyle = col; for (const s of segs) cap(...s, grow); }
    };
    const parts = [];
    for (const k of [0, 1]) {
      const h = P[J.hipL+k], kn = P[J.knL+k], an = P[J.anL+k], ft = P[J.ftL+k];
      parts.push({ d: kn.y < hip.y + 0.12 * hip.s ? kn.d - 0.1 : Math.max((h.d + kn.d + an.d) / 3, (hip.d + sh.d) / 2 + 0.01), f: () => {
        limb([[an, ft, 0.04, 0.032]], I.line);
        const cuff = mid(kn, an, 0.86);
        limb([[h, kn, 0.1, 0.092], [kn, cuff, 0.092, 0.082]], far(h) ? I.shade : I.fill);
      }});
      const s = P[J.shL+k], el = P[J.elL+k], wr = P[J.wrL+k], ha = P[J.haL+k];
      const hot = o.hot && (o.hot === 'B' || o.hot === (k ? 'R' : 'L'));
      parts.push({ d: Math.min(s.d - 0.02, (s.d + el.d + wr.d) / 3), f: () => {
        if (hot) { const q = g.createRadialGradient(ha.x, ha.y, 0, ha.x, ha.y, 0.26 * ha.s); q.addColorStop(0, 'rgba(202,66,46,.75)'); q.addColorStop(1, 'rgba(202,66,46,0)'); g.fillStyle = q; g.beginPath(); g.arc(ha.x, ha.y, 0.26 * ha.s, 0, 7); g.fill(); }
        const front = ha.d < el.d - 0.03, palm = () => limb([[wr, ha, 0.03, 0.042]], o.bad?.[k] ? '#d9745f' : I.skin);
        if (!front) palm();
        const cuff = mid(el, wr, 0.88);
        limb([[s, el, 0.062, 0.07], [el, cuff, 0.07, 0.096]], o.bad?.[k] ? '#b5382a' : far(s) ? I.shade : I.fill);
        if (front) palm();
      }});
    }
    function far(p) { return p.d > sh.d + 0.05; }
    parts.push({ d: (hip.d + sh.d) / 2, f: () => {
      const sL = P[J.shL], sR = P[J.shR], hL = P[J.hipL], hR = P[J.hipR];
      const kn = mid(P[J.knL], P[J.knR]), hem = mid(hip, kn, 0.5), S = sh.s;
      // 上衣：肩 → 腰 → 下襬，側身時也保有厚度
      const half = (l, r, min) => Math.max(min * S, Math.abs(l.x - r.x) / 2), dir = sL.x < sR.x ? -1 : 1;
      const ws = half(sL, sR, 0.075), wh = half(hL, hR, 0.085) + 0.012 * S, wm = Math.max(wh * 1.32, 0.15 * S);
      const wa = mid(hip, sh, 0.14), sl = (sL.y - sR.y) / 2 * dir;
      g.beginPath();
      g.moveTo(sh.x - ws, sh.y - sl); g.lineTo(sh.x + ws, sh.y + sl);
      g.quadraticCurveTo(lerp(sh.x, wa.x, 0.6) + (ws + wh) / 2 * 1.08, lerp(sh.y, wa.y, 0.6), wa.x + wh, wa.y);
      g.quadraticCurveTo(hip.x + wm, hip.y + 0.05*S, hem.x + wm, hem.y); g.quadraticCurveTo(hem.x, hem.y + 0.07*S, hem.x - wm, hem.y);
      g.quadraticCurveTo(hip.x - wm, hip.y + 0.05*S, wa.x - wh, wa.y);
      g.quadraticCurveTo(lerp(sh.x, wa.x, 0.6) - (ws + wh) / 2 * 1.08, lerp(sh.y, wa.y, 0.6), sh.x - ws, sh.y - sl); g.closePath();
      g.strokeStyle = I.line; g.lineWidth = 0.09 * S + lw * 2; g.stroke();
      g.strokeStyle = g.fillStyle = I.fill; g.lineWidth = 0.09 * S; g.stroke(); g.fill();
      const fw = clamp((P[J.nose].x - (P[J.earL].x + P[J.earR].x) / 2) / (0.12 * S), -1, 1);
      if (P[J.nose].d < P[J.earL].d + 0.04) {    // 對襟與盤扣
        g.strokeStyle = ink === 'dark' ? '#5a6b65' : '#9aa79f'; g.lineWidth = lw * 0.9; g.lineCap = 'round';
        const top = { x: sh.x + fw * ws * 0.8, y: sh.y + 0.02*S }, bot = { x: wa.x + fw * wh * 0.8, y: wa.y - 0.03*S };
        g.beginPath(); g.moveTo(top.x, top.y); g.lineTo(bot.x, bot.y); g.stroke();
        for (const q of [0.2, 0.45, 0.7]) { const x = lerp(top.x, bot.x, q), y = lerp(top.y, bot.y, q); g.beginPath(); g.moveTo(x - 0.028*S, y); g.lineTo(x + 0.028*S, y); g.stroke(); }
      }
      g.strokeStyle = I.sash; g.lineCap = 'butt'; g.lineWidth = 0.052 * S; g.beginPath(); g.moveTo(wa.x - wh - 0.045*S, wa.y); g.quadraticCurveTo(wa.x, wa.y + 0.03*S, wa.x + wh + 0.045*S, wa.y); g.stroke();
      g.lineWidth = 0.028 * S; g.lineCap = 'round'; const kx = wa.x + fw * wh * 0.6 + 0.03*S;
      g.beginPath(); g.moveTo(kx, wa.y + 0.02*S); g.quadraticCurveTo(kx + 0.05*S, wa.y + 0.12*S, kx + 0.01*S, wa.y + 0.25*S); g.moveTo(kx, wa.y + 0.02*S); g.quadraticCurveTo(kx - 0.01*S, wa.y + 0.1*S, kx - 0.045*S, wa.y + 0.2*S); g.stroke(); g.lineCap = 'butt';
    }});
    const ear = mid(P[J.earL], P[J.earR]), nose = P[J.nose], hd = mid(ear, nose, 0.3);
    parts.push({ d: Math.min(hd.d, sh.d + 0.01), f: () => {
      limb([[mid(sh, hd, 0.15), hd, 0.052, 0.05]], I.skin);
      const r = 0.092 * hd.s;
      g.save(); g.translate(hd.x, hd.y); g.rotate(-Math.atan2(sh.x - hd.x, sh.y - hd.y) * 0.8);
      g.fillStyle = I.line; g.beginPath(); g.ellipse(0, 0, r + lw, r * 1.18 + lw, 0, 0, 7); g.fill();
      g.fillStyle = I.skin; g.beginPath(); g.ellipse(0, 0, r, r * 1.18, 0, 0, 7); g.fill();
      const dx = clamp((nose.x - ear.x) / (0.12 * hd.s), -1, 1), toward = nose.d < ear.d + 0.085;
      g.save(); g.beginPath(); g.ellipse(0, 0, r + lw, r * 1.18 + lw, 0, 0, 7); g.clip(); g.fillStyle = I.hair;
      if (toward || Math.abs(dx) > 0.8) { g.beginPath(); g.ellipse(-dx * r * 0.75, -r * 0.82, r * 1.25, r * 0.8, 0, 0, 7); g.fill(); }
      else g.fillRect(-2*r, -2*r, 4*r, 3.4*r);
      g.restore();
      if (toward) {                              // 眉眼：兩筆
        g.strokeStyle = I.hair; g.lineWidth = Math.max(1, r * 0.1); g.lineCap = 'round';
        for (const e of [-1, 1]) { const ex = dx * r * 0.55 + e * r * 0.36; if (Math.abs(ex) > r * 0.92) continue; g.beginPath(); g.moveTo(ex - r*0.14, r*0.2); g.lineTo(ex + r*0.14, r*0.22); g.stroke(); }
        g.lineCap = 'butt';
      }
      g.fillStyle = I.hair; g.beginPath(); g.arc(-dx * r * 0.45, -r * 1.35, r * 0.42, 0, 7); g.fill();
      g.fillStyle = I.sash; g.fillRect(-dx * r * 0.45 - r*0.3, -r * 1.1, r * 0.6, r * 0.14);
      g.restore();
    }});
    parts.sort((a, b) => b.d - a.d).forEach(p => p.f());
    g.globalAlpha = 1;
    return { hands: mid(P[J.haL], P[J.haR]), chest: mid(sh, hip, 0.3), head: hd, P };
  }
  // 手的行跡：墨帶
  trail(key, pts, I, heat) {
    let T = this.trails.get(key); if (!T) this.trails.set(key, T = [[], []]);
    const g = this.g; g.lineCap = 'round';
    pts.forEach((p, k) => {
      const a = T[k]; a.push({ x: p.x, y: p.y, s: p.s }); if (a.length > 34) a.shift();
      for (let i = 2; i < a.length; i++) {
        const q = i / a.length, v = Math.hypot(a[i].x - a[i-1].x, a[i].y - a[i-1].y) / p.s;
        if (v < 0.002 || v > 0.4) continue;
        g.strokeStyle = heat > 0.6 ? `rgba(181,56,42,${q * 0.5})` : `rgba(${I.trail},${q * 0.42})`;
        g.lineWidth = p.s * 0.075 * q * clamp(1.25 - v * 5, 0.25, 1);
        g.beginPath(); g.moveTo(a[i-1].x, a[i-1].y); g.lineTo(a[i].x, a[i].y); g.stroke();
      }
    });
    g.lineCap = 'butt';
  }
  burst(x, y, s, col = '20,30,28', n = 16) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = (0.4 + Math.random()) * s; this.fx.push({ x, y, vx: Math.cos(a)*v, vy: Math.sin(a)*v - s*0.2, r: s * (0.012 + Math.random()*0.04), life: 1, col }); }
    this.fx.push({ ring: 1, x, y, r: s * 0.1, s, life: 1, col });
  }
  word(text, x, y, col = '#1c2624', size = 1) { this.fx.push({ text, x, y, life: 1, col, size }); }
  bubble(text, x, y, left, k) {                  // 嗆聲對話框，k = 0..1 出現進度
    const g = this.g, fs = Math.max(17, Math.min(this.w, this.h) * 0.034); g.font = `600 ${fs}px -apple-system, "PingFang TC", "Noto Sans TC", sans-serif`;
    const tw = g.measureText(text).width, pw = tw + fs * 1.5, ph = fs * 2.1, m = 12;
    const bx = Math.max(m, Math.min(this.w - pw - m, left ? x - pw * 0.82 : x - pw * 0.18)), by = Math.max(110, y - ph) + (1 - Math.min(1, k)) * 12;
    g.globalAlpha = Math.min(1, k); g.fillStyle = '#1c2624'; g.beginPath(); g.rect(bx, by, pw, ph);
    const tx = Math.max(bx + fs, Math.min(bx + pw - fs, x)); g.moveTo(tx - fs * 0.45, by + ph - 1); g.lineTo(tx + fs * 0.45, by + ph - 1); g.lineTo(x, by + ph + fs * 0.75); g.closePath(); g.fill();
    g.fillStyle = '#f4f6f1'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(text, bx + fs * 0.75, by + ph / 2 + 1); g.globalAlpha = 1;
  }
  // 對打的「勁」：飛向對手的墨環
  bolt(a, b, q, kind) {
    const g = this.g, x = lerp(a.x, b.x, q), y = lerp(a.y, b.y, q) - Math.sin(q * Math.PI) * 0.06 * a.s, r = (kind === 'double' ? 0.19 : 0.13) * a.s;
    for (let i = 0; i < 4; i++) { const o = i * 0.05; g.strokeStyle = `rgba(181,56,42,${0.85 - i*0.2})`; g.lineWidth = r * (0.34 - i*0.06); g.beginPath(); g.arc(lerp(a.x, b.x, Math.max(0, q-o)), y, r * (1 - i*0.13), q * 9 - i * 0.4, q * 9 + 4.6 - i * 0.4); g.stroke(); }
  }
  end(dt) {
    const g = this.g;
    this.fx = this.fx.filter(f => (f.life -= dt * (f.text ? 0.75 : 1.5)) > 0);
    for (const f of this.fx) {
      if (f.text) {
        const k = 1 - f.life, z = Math.min(this.w, this.h) * 0.13 * f.size * (k < 0.1 ? 1.5 - k * 5 : 1);
        g.globalAlpha = clamp(f.life * 2.2); g.font = `700 ${z}px TaijiKai, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.lineWidth = z * 0.14; g.strokeStyle = 'rgba(240,243,238,.85)'; g.lineJoin = 'round'; g.strokeText(f.text, f.x, f.y - k * z * 0.5);
        g.fillStyle = f.col; g.fillText(f.text, f.x, f.y - k * z * 0.5); g.globalAlpha = 1;
      } else if (f.ring) { g.strokeStyle = `rgba(${f.col},${f.life * 0.6})`; g.lineWidth = f.s * 0.05 * f.life; g.beginPath(); g.arc(f.x, f.y, f.r + f.s * 0.6 * (1 - f.life * f.life), 0, 7); g.stroke(); }
      else { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.95; f.vy *= 0.95; g.fillStyle = `rgba(${f.col},${f.life * 0.8})`; g.beginPath(); g.arc(f.x, f.y, f.r * f.life, 0, 7); g.fill(); }
    }
  }
}
