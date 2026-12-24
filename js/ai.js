// 電腦拳者：用參數化姿勢驅動，和真人走同一套特徵判定。
import { STANCE, clamp, lerp, ease } from './rig.js';
import { makeAttack } from './duel.js';

export const LEVELS = {
  easy:   { react: 0.42, yield: 0.38, push: 0.75, ready: 1.0, gap: [1.9, 3.4], wind: 0.95, dodge: 0.2, guard: 0.3 },
  normal: { react: 0.26, yield: 0.62, push: 0.52, ready: 0.75, gap: [1.2, 2.6], wind: 0.7, dodge: 0.32, guard: 0.38 },
  hard:   { react: 0.15, yield: 0.84, push: 0.4, ready: 0.55, gap: [0.8, 1.9], wind: 0.5, dodge: 0.45, guard: 0.42 },
};
const rnd = ([a, b]) => a + Math.random() * (b - a);

export class AI {
  constructor(level) { this.L = LEVELS[level] || LEVELS.normal; this.reset(); }
  reset() { this.st = 'circle'; this.t = 0; this.next = rnd(this.L.gap) + 0.8; this.e = 0.4; this.yaw = 0; this.ph = 0; this.seen = 0; this.def = null; this.eL = this.eR = 0.35; this.kick = 0; this.plan = null; this.g = 0; }
  go(s) { this.st = s; this.t = 0; this.e0 = this.e; this.yaw0 = this.yaw; }

  push(dt, me, foe) {
    this.t += dt; this.ph += dt * 1.7;
    const L = this.L, f = foe.f; let hs = 0.13;
    this.seen = f.push > 0 ? this.seen + dt : 0;
    if (!this.script && this.seen > L.react && (this.st === 'circle' || this.st === 'wind') && !this.chose) {
      this.chose = true; if (Math.random() < L.yield) { this.side = Math.random() < 0.5 ? 1 : -1; this.go('yield'); } 
    }
    if (this.seen === 0) this.chose = false;
    let e = this.e, yaw = this.yaw;
    if (this.st === 'circle') {                   // 搭手畫圈，隨對方進退
      e = lerp(e, clamp(0.45 + 0.13 * Math.sin(this.ph) + (0.5 - f.e) * 0.3, 0.2, 0.75), dt * 2.2);
      yaw = lerp(yaw, 0.16 * Math.cos(this.ph), dt * 2);
      if (this.script !== 'still' && this.t > this.next) this.go('wind');
    } else if (this.st === 'wind') {
      const q = ease(clamp(this.t / (L.ready * 0.9))); e = lerp(this.e0, 0.15, q); yaw = lerp(this.yaw0, 0.05, q); me.hot = 'B';
      if (this.t > L.ready) this.go('push');
    } else if (this.st === 'push') {
      const q = ease(clamp(this.t / L.push)); e = lerp(this.e0, 1, q); yaw = lerp(this.yaw0, 0, q); me.hot = 'B';
      if (this.t > L.push + 0.15) { me.hot = null; this.next = rnd(L.gap); this.go('circle'); }
    } else if (this.st === 'yield') {
      const q = ease(clamp(this.t / 0.5)); e = lerp(this.e0, 0.1, q); yaw = lerp(this.yaw0, 0.75 * this.side, q); me.hot = null;
      if (this.t > 0.6) this.go(Math.random() < L.yield * 0.7 ? 'push' : 'circle');
    }
    this.e = e; this.yaw = yaw;
    const z = 0.09 + 0.39 * e, x = 0.13 + 0.03 * Math.sin(this.ph), y = -0.14 + 0.08 * Math.cos(this.ph) * (this.st === 'circle' ? 1 : 0.2);
    return { ...STANCE, h: 0.76 - 0.05 * (1 - e), yaw, lean: 0.12 * (e - 0.35), lh: [x, y, z], rh: [-x, y - 0.03, z] };
  }

  spar(dt, me, foe, incoming, fire) {
    this.t += dt; this.ph += dt * 1.6;
    const L = this.L, k = clamp(dt * 9);
    let tL = 0.32 + 0.1 * Math.sin(this.ph), tR = 0.32 - 0.1 * Math.sin(this.ph), ty = 0.12 * Math.sin(this.ph * 0.7), tg = 0, tk = 0, sway = 0;
    const inc = incoming[0];
    if (inc && !inc.chosen && inc.age > L.react * 0.6) {
      inc.chosen = true; const r = Math.random();
      this.def = r < L.dodge ? { m: 'dodge', t: 0.6, s: Math.random() < 0.5 ? 1 : -1 } : r < L.dodge + L.guard ? { m: 'guard', t: 0.7 } : null;
      if (this.def) { this.st = 'circle'; this.t = 0; this.next = rnd(L.gap) * 0.6; }
    }
    if (this.def && (this.def.t -= dt) > 0) { if (this.def.m === 'dodge') { ty = this.def.s * 0.95; sway = this.def.s * 0.2; } else tg = 1; } else this.def = null;
    if (this.st === 'circle' && !this.def && this.t > this.next) {
      const r = Math.random(); this.plan = r < 0.62 ? { kind: 'palm', side: Math.random() < 0.5 ? 'L' : 'R' } : r < 0.85 ? { kind: 'double', side: 'B' } : { kind: 'kick', side: Math.random() < 0.5 ? 'L' : 'R' };
      this.go('wind');
    }
    if (this.st === 'wind' || this.st === 'strike') {
      const p = this.plan, w = this.st === 'wind', hit = s => p.side === s || p.side === 'B';
      if (p.kind === 'kick') tk = w ? 0.25 : 0.62; else { if (hit('L')) tL = w ? 0 : 1; if (hit('R')) tR = w ? 0 : 1; ty = p.side === 'B' ? 0 : (p.side === 'L' ? 1 : -1) * (w ? 0.35 : -0.3); }
      if (w) me.hot = p.side;
      if (w && this.t > L.wind) { this.go('strike'); fire(makeAttack(me, p.kind, p.side)); }
      else if (!w && this.t > 0.38) { this.next = rnd(L.gap); this.go('circle'); }
    }
    this.eL += (tL - this.eL) * k; this.eR += (tR - this.eR) * k; this.yaw += (ty - this.yaw) * k; this.g += (tg - this.g) * k;
    this.kick += (tk - this.kick) * k; this.sw = (this.sw || 0) + (sway - (this.sw || 0)) * k;
    const hand = (e, s) => [lerp(s * lerp(0.17, 0.06, e), s * 0.07, this.g), lerp(-0.18 + 0.16 * e + 0.05 * Math.sin(this.ph + s), 0.06, this.g), lerp(0.09 + 0.4 * e, 0.27, this.g)];
    const lk = this.plan?.side === 'L';
    const foot = on => on ? [0.12, 0.1 + this.kick * 0.9, this.kick * 1.05] : null;
    return { ...STANCE, h: 0.77, yaw: this.yaw, side: this.sw, lean: 0.05, lh: hand(this.eL, 1), rh: hand(this.eR, -1),
      lf: (lk && this.kick > 0.02 && foot(1)) || STANCE.lf, rf: (!lk && this.kick > 0.02 && foot(1).map((v, i) => i ? v : -v)) || STANCE.rf };
  }
}
