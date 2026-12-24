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
    this.filt = Array.from({ length: NJ * 3 }, (_, i) => i % 3 === 2 ? new OneEuro(1.2, 1.0) : new OneEuro(2.2, 2.6));
    this.scale = null; this.seen = 0; this.t = 0; this.hist = [];
    this.lo = 0.18; this.hi = 0.88;
    this.f = { eL: 0.3, eR: 0.3, e: 0.3, vL: 0, vR: 0, v: 0, yaw: 0, yawV: 0, sway: 0, up: false, guard: false,
      sink: 0, speed: 0, liftL: 0, liftR: 0, moved: 0, drop: 0, push: 0, turn: 0, held: false };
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
    // 手腕、手掌、手肘一起看：真的伸手三者會同時往前，單點的深度雜訊會被平均掉
    const arm = (w, h, el, s) => raw(w, s) * 0.4 + (raw(h, s) - 0.06) * 0.25 + (raw(el, s) * 1.35 + 0.22) * 0.35;
    const rL = arm(J.wrL, J.haL, J.elL, J.shL), rR = arm(J.wrR, J.haR, J.elR, J.shR);
    if (adapt) {                                 // 依每個人實際能伸多遠自動校正
      const m = Math.max(rL, rR);
      this.hi = m > this.hi ? lerp(this.hi, Math.min(m, 1.05), 0.12) : lerp(this.hi, 0.7, 0.02 * dt);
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
    f.guard = near(J.wrL) && near(J.wrR) && f.e < 0.8;
    const lift = hy(J.anL) - hy(J.anR);
    f.liftL = this.legs ? Math.max(0, lift) : 0; f.liftR = this.legs ? Math.max(0, -lift) : 0;
    const low = Math.min(hy(J.anL), hy(J.anR));
    f.sink = this.legs ? clamp((0.79 + low) / 0.2) : 0.3;   // 髖到踝越短 = 坐得越低
    this.hist.push({ t, yaw, sway: f.sway, eL, eR, guard: f.guard, up: f.up, yL: hy(J.wrL), yR: hy(J.wrR) });
    while (this.hist.length > 2 && t - this.hist[0].t > 800) this.hist.shift();
    // 剛把手收回來的幅度：聽到提示就先收，也算化勁
    f.drop = Math.max(f.drop - dt * 0.5, Math.max(...this.hist.map(q => (q.eL + q.eR) / 2)) - f.e);
    if (f.v > 0.4) f.drop = 0;
    let y0 = 9, y1 = -9, s0 = 9, s1 = -9;
    for (const q of this.hist) { y0 = Math.min(y0, q.yaw); y1 = Math.max(y1, q.yaw); s0 = Math.min(s0, q.sway); s1 = Math.max(s1, q.sway); }
    f.moved = Math.max((y1 - y0) / 0.5, (s1 - s0) / 0.42);   // 近 0.8 秒的轉腰／側移量，≥1 視為有效閃化
    f.turn = y1 - y0;
    // 真的在推：雙手已抬穩 0.4 秒、兩手一起往前、而且推出一段距離。雜訊和抬手都不算。
    f.held = f.up && t - this.hist[0].t > 350 && this.hist.every(q => q.up || t - q.t > 600);
    const rise = Math.min(eL - this.minE('L', t, 800), eR - this.minE('R', t, 800));
    f.push = f.held && rise > 0.3 && f.vL > 0.3 && f.vR > 0.3 && f.v > 0.65 ? f.v - 0.45 : 0;
    this.prev = p;
  }

  minE(hand, t, ms) { let m = 1; for (const q of this.hist) if (t - q.t < ms) m = Math.min(m, hand === 'L' ? q.eL : q.eR); return m; }
  rose(hand, t) { let a = 9, b = -9; for (const q of this.hist) if (t - q.t < 650) { a = Math.min(a, q['y' + hand]); b = Math.max(b, q['y' + hand]); } return b - a; }
  guardSince(t) { let s = null; for (let i = this.hist.length - 1; i >= 0 && this.hist[i].guard; i--) s = this.hist[i].t; return s === null ? Infinity : t - s; }
}
