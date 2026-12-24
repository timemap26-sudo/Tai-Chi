// 把 MediaPipe 的 33 點（或虛擬骨架）整理成遊戲用的身體狀態。
import { J, NJ, TORSO, STANCE, rig, clamp, lerp } from './rig.js';

const MP = [0, 7, 8, 11, 12, 13, 14, 15, 16, 19, 20, 23, 24, 25, 26, 27, 28, 31, 32];
const REST = rig(STANCE);

class OneEuro {
  constructor(min, beta) { this.min = min; this.beta = beta; this.x = null; this.dx = 0; }
  f(x, dt) {
    if (this.x === null) { this.x = x; return x; }
    const al = c => { const t = 1 / (2 * Math.PI * c); return 1 / (1 + t / dt); };
    const d = (x - this.x) / dt;
    this.dx += (d - this.dx) * al(1);
    this.x += (x - this.x) * al(this.min + this.beta * Math.abs(this.dx));
    return this.x;
  }
}

const g = (p, j, a) => p[j * 3 + a];

export class Body {
  constructor() { this.reset(); }
  reset() {
    this.pose = REST.slice();
    this.filt = Array.from({ length: NJ * 3 }, (_, i) => i % 3 === 2 ? new OneEuro(1.4, 1.6) : new OneEuro(2.2, 2.6));
    this.scale = null; this.seen = 0; this.t = 0; this.hist = [];
    this.lo = 0.18; this.hi = 0.78;
    this.f = { eL: 0.3, eR: 0.3, e: 0.3, vL: 0, vR: 0, v: 0, yaw: 0, yawV: 0, sway: 0, up: false, guard: false,
      sink: 0, speed: 0, liftL: 0, liftR: 0, moved: 0 };
    this.prev = null; this.legs = false; this.image = null;
  }

  // 真人：worldLandmarks（x 右、y 下、z 遠離鏡頭為正）
  feedCamera(world, image, t) {
    const dt = clamp((t - this.seen) / 1000, 0.008, 0.2);
    const gap = t - this.seen;
    this.seen = t; this.image = image;
    const vis = i => (image[i].visibility ?? 1);
    const mid = (a, b, k) => (world[a][k] + world[b][k]) / 2;
    const h = ['x', 'y', 'z'].map(k => mid(23, 24, k));
    const s = ['x', 'y', 'z'].map(k => mid(11, 12, k));
    const torso = Math.hypot(s[0]-h[0], s[1]-h[1], s[2]-h[2]);
    if (!(torso > 0.1)) return;
    const k = clamp(TORSO / torso, 0.5, 2);
    this.scale = this.scale === null ? k : lerp(this.scale, k, 0.05);
    this.legs = vis(25) > 0.5 && vis(26) > 0.5 && vis(27) > 0.4 && vis(28) > 0.4;
    if (gap > 700) this.filt.forEach(f => { f.x = null; f.dx = 0; });
    const p = new Float32Array(NJ * 3);
    for (let j = 0; j < NJ; j++) {
      const w = world[MP[j]];
      if (j >= J.knL && !this.legs) {           // 腳沒入鏡：用站樁姿勢補上
        for (let a = 0; a < 3; a++) p[j*3+a] = lerp(this.pose[j*3+a], g(REST, j, a), 0.1);
        this.filt[j*3].x = null; this.filt[j*3+1].x = null; this.filt[j*3+2].x = null;
        continue;
      }
      const v = [w.x - h[0], -(w.y - h[1]), -(w.z - h[2])];
      for (let a = 0; a < 3; a++) p[j*3+a] = this.filt[j*3+a].f(v[a] * this.scale, dt);
    }
    this.pose = p;
    this.features(dt, t, true);
  }

  feedRig(params, dt, t) { this.pose = rig(params); this.seen = t; this.legs = true; this.features(dt, t, false); }

  features(dt, t, adapt) {
    const p = this.pose, f = this.f;
    const sy = (g(p, J.shL, 1) + g(p, J.shR, 1)) / 2, sx = (g(p, J.shL, 0) + g(p, J.shR, 0)) / 2;
    const raw = (w, s) => (g(p, w, 2) - g(p, s, 2)) / 0.5;
    const rL = raw(J.wrL, J.shL), rR = raw(J.wrR, J.shR);
    if (adapt) {                                 // 依每個人實際能伸多遠自動校正
      const m = Math.max(rL, rR);
      this.hi = m > this.hi ? lerp(this.hi, Math.min(m, 1.05), 0.12) : lerp(this.hi, 0.62, 0.02 * dt);
    }
    const n = r => clamp((r - this.lo) / (this.hi - this.lo));
    const eL = n(rL), eR = n(rR);
    const yaw = Math.atan2(-(g(p, J.shL, 2) - g(p, J.shR, 2)), g(p, J.shL, 0) - g(p, J.shR, 0));
    const vel = (nv, ov, c, tau) => c + ((nv - ov) / dt - c) * clamp(dt / tau);
    const P = this.prev;
    if (P) {
      f.vL = vel(eL, f.eL, f.vL, 0.07); f.vR = vel(eR, f.eR, f.vR, 0.07);
      f.v = (f.vL + f.vR) / 2;
      f.yawV = vel(yaw, f.yaw, f.yawV, 0.1);
      let sp = 0;
      for (const j of [J.wrL, J.wrR]) sp += Math.hypot(...[0,1,2].map(a => (g(p,j,a) - g(P,j,a)) / dt)) / 2;
      f.speed += (sp - f.speed) * clamp(dt / 0.25);
    }
    f.eL = eL; f.eR = eR; f.e = (eL + eR) / 2; f.yaw = yaw; f.sway = sx / TORSO;
    const hy = j => g(p, j, 1);
    f.up = hy(J.wrL) > 0.08 && hy(J.wrR) > 0.08;
    f.overhead = hy(J.wrL) > sy + 0.25 && hy(J.wrR) > sy + 0.25;
    const near = j => Math.abs(g(p, j, 0) - sx) < 0.17 && hy(j) > sy - 0.08 && hy(j) < sy + 0.32;
    f.guard = near(J.wrL) && near(J.wrR) && f.e < 0.72;
    const lift = hy(J.anL) - hy(J.anR);
    f.liftL = this.legs ? Math.max(0, lift) : 0; f.liftR = this.legs ? Math.max(0, -lift) : 0;
    const low = Math.min(hy(J.anL), hy(J.anR));
    f.sink = this.legs ? clamp((0.79 + low) / 0.2) : 0.3;   // 髖到踝越短 = 坐得越低
    this.hist.push({ t, yaw, sway: f.sway, eL, eR, guard: f.guard });
    while (this.hist.length > 2 && t - this.hist[0].t > 800) this.hist.shift();
    let y0 = 9, y1 = -9, s0 = 9, s1 = -9;
    for (const q of this.hist) { y0 = Math.min(y0, q.yaw); y1 = Math.max(y1, q.yaw); s0 = Math.min(s0, q.sway); s1 = Math.max(s1, q.sway); }
    f.moved = Math.max((y1 - y0) / 0.5, (s1 - s0) / 0.42);   // 近 0.8 秒的轉腰／側移量，≥1 視為有效閃化
    this.prev = p;
  }

  minE(hand, t, ms) { let m = 1; for (const q of this.hist) if (t - q.t < ms) m = Math.min(m, hand === 'L' ? q.eL : q.eR); return m; }
  guardSince(t) { let s = null; for (let i = this.hist.length - 1; i >= 0 && this.hist[i].guard; i--) s = this.hist[i].t; return s === null ? Infinity : t - s; }
}
