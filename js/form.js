// 八式套路：關鍵姿勢 + 比對評分。手的位置以肩膀中心為原點（左+、上+、前+，公尺）。
import { J, STANCE, mixPose, rig, ease, clamp } from './rig.js';

const wide = { lf: [0.24, 0.02, 0], rf: [-0.24, 0.02, 0] };
const bowL = { lf: [0.2, 0.26, 0], rf: [-0.17, -0.22, 0] }, bowR = { lf: [0.17, -0.22, 0], rf: [-0.2, 0.26, 0] };
const mir = p => { const q = { ...p }, x = v => v && [-v[0], v[1], v[2]];
  q.lh = x(p.rh); q.rh = x(p.lh); q.lf = x(p.rf); q.rf = x(p.lf); q.yaw = -(p.yaw || 0); q.side = -(p.side || 0); return q; };

const rest = { ...wide, h: 0.83, lh: [0.24, -0.5, 0.05], rh: [-0.24, -0.5, 0.05] };
const ballR = { ...wide, h: 0.76, yaw: -0.35, lh: [-0.04, -0.4, 0.27], rh: [-0.06, -0.06, 0.3] };   // 右抱球（右手在上）
const mane = { ...bowL, h: 0.72, yaw: 0.3, lh: [0.26, 0.05, 0.42], rh: [-0.26, -0.42, 0.12] };
const brush = { ...bowL, h: 0.72, yaw: 0.15, lh: [0.27, -0.42, 0.18], rh: [-0.08, 0.02, 0.48] };
const brushPrep = { ...wide, h: 0.76, yaw: -0.45, lh: [-0.06, -0.1, 0.28], rh: [-0.38, 0.1, 0.12] };
const repulse = { ...bowR, h: 0.75, yaw: 0.35, lh: [0.38, 0.06, 0.02], rh: [-0.12, 0.0, 0.47] };
const cloud = { ...wide, h: 0.74, yaw: 0.45, side: 0, lh: [0.08, 0.06, 0.38], rh: [0.02, -0.36, 0.3] };

export const MOVES = [
  { name: '起勢', cue: '兩臂慢慢浮起，再沉肩墜肘下按', keys: [[2.5, rest], [4, { ...wide, h: 0.83, lh: [0.18, 0, 0.48], rh: [-0.18, 0, 0.48] }], [4, { ...wide, h: 0.74, lh: [0.18, -0.34, 0.33], rh: [-0.18, -0.34, 0.33] }]] },
  { name: '野馬分鬃', cue: '先抱球，再上下分開', keys: [[3, ballR], [3.6, mane], [3, mir(ballR)], [3.6, mir(mane)]] },
  { name: '白鶴亮翅', cue: '右手上提，左手下按，身體中正', keys: [[3, { ...ballR, yaw: 0.2, lh: [0.04, -0.06, 0.3], rh: [0.02, -0.38, 0.28] }], [4, { h: 0.78, lf: [0.12, 0.24, 0.03], rf: [-0.14, -0.06, 0], lh: [0.25, -0.44, 0.14], rh: [-0.24, 0.27, 0.24] }]] },
  { name: '摟膝拗步', cue: '一手摟過膝前，一手向前推', keys: [[3, brushPrep], [3.6, brush], [3, mir(brushPrep)], [3.6, mir(brush)]] },
  { name: '倒卷肱', cue: '後手由耳旁推出，前手收回', keys: [[3.2, repulse], [3.2, mir(repulse)], [3.2, repulse], [3.2, mir(repulse)]] },
  { name: '雲手', cue: '以腰帶手，像雲一樣左右流動', keys: [[3, cloud], [3, mir(cloud)], [3, cloud], [3, mir(cloud)]] },
  { name: '單鞭', cue: '右手勾手展開，左掌向前推出', keys: [[3, mir(cloud)], [4, { ...bowL, h: 0.72, yaw: 0.35, lh: [0.24, 0.03, 0.44], rh: [-0.44, 0.06, 0.1] }]] },
  { name: '收勢', cue: '兩手合抱，緩緩下落，氣歸丹田', keys: [[3.5, { ...wide, h: 0.8, lh: [0.12, 0.04, 0.42], rh: [-0.12, 0.04, 0.42] }], [4, rest], [2, rest]] },
];

const PAIRS = [['shL','elL',0], ['elL','wrL',0], ['shR','elR',1], ['elR','wrR',1]], LEG = [['hipL','knL'], ['hipR','knR']];
const seg = (p, a, b) => { const i = J[a]*3, k = J[b]*3; const v = [p[k]-p[i], p[k+1]-p[i+1], (p[k+2]-p[i+2]) * 0.55]; const n = Math.hypot(...v) || 1; return v.map(x => x / n); };
const cos = (p, q, a, b) => { const u = seg(p, a, b), v = seg(q, a, b); return u[0]*v[0] + u[1]*v[1] + u[2]*v[2]; };
const map = c => clamp((c - 0.5) / 0.45);

export function compare(user, teacher, legs) {
  let sum = 0, w = 0; const arm = [0, 0];
  for (const [a, b, k] of PAIRS) { const s = map(cos(user, teacher, a, b)); arm[k] += s / 2; sum += s; w++; }
  if (legs) for (const [a, b] of LEG) { sum += map(cos(user, teacher, a, b)) * 0.5; w += 0.5; }
  return { score: sum / w, arm };
}

export class Form {
  constructor(speed = 1) {
    this.speed = speed; this.t = 0; this.keys = []; let at = 0;
    MOVES.forEach((m, i) => { for (const [d, p] of m.keys) { this.keys.push({ i, at, d, p }); at += d; } });
    this.total = at; this.hist = []; this.res = MOVES.map(() => ({ s: 0, n: 0, sm: 0 })); this.live = 0; this.arm = [1, 1]; this.move = 0;
    this.v0 = 0;
  }
  at(t) {
    let k = this.keys.findIndex(q => t < q.at + q.d); if (k < 0) k = this.keys.length - 1;
    const K = this.keys[k], prev = k ? this.keys[k-1].p : rest;
    return { i: K.i, params: mixPose(prev, K.p, ease(clamp((t - K.at) / (K.d * 0.92)))) };
  }
  step(dt, body) {
    this.t += dt * this.speed;
    const { i, params } = this.at(this.t); this.move = i;
    this.pose = rig(params);
    this.hist.push({ t: this.t, pose: this.pose }); while (this.t - this.hist[0].t > 1.3) this.hist.shift();
    if (body) {
      // 跟練必有延遲：和老師最近 1.2 秒內最像的一刻比
      let best = null;
      for (let q = this.hist.length - 1; q >= 0; q -= 6) { const c = compare(body.pose, this.hist[q].pose, body.legs); if (!best || c.score > best.score) best = c; }
      const k = clamp(dt * 4); this.live += (best.score - this.live) * k; best.arm.forEach((a, n) => this.arm[n] += (a - this.arm[n]) * k);
      const jerk = Math.abs(body.f.speed - this.v0) / Math.max(dt, 0.01); this.v0 = body.f.speed;
      const r = this.res[i]; r.s += best.score * dt; r.n += dt; r.sm += clamp(1.15 - jerk / 6 - Math.max(0, body.f.speed - 0.9)) * dt;
    }
    return this.t >= this.total;
  }
  scores() { return this.res.map(r => r.n > 0.5 ? { shape: Math.round(100 * r.s / r.n), smooth: Math.round(100 * r.sm / r.n) } : null); }
}
