// 推手與對打的規則。每位拳者只結算「自己」的狀態，因此單機、雙人、連線共用同一套邏輯。
import { clamp } from './rig.js';

export class Fighter {
  constructor(body, local = true) { this.body = body; this.local = local; this.wins = 0; this.resetRound(); }
  resetRound() {
    this.bal = 1; this.borrow = 0; this.hp = 100; this.qi = 0.3; this.cool = 0; this.tip = 0; this.back = 0;
    this.incoming = []; this.hurt = 0; this.state = ''; this.stateT = 0; this.hot = null; this.down = false;
  }
  get f() { return this.body.f; }
  mark(s, t) { this.state = s; this.stateT = t; }
}

export const WORD = { hua: '化', ding: '頂', fa: '發', diu: '丟', peng: '掤', jie: '借' };

// 推手：S 自己、O 對手。回傳要顯示的事件。
export function pushStep(S, O, t, dt) {
  const s = S.f, o = O.f, ev = [];
  const oPush = o.up ? Math.max(0, o.v - 0.45) : 0;
  const sPush = s.up ? Math.max(0, s.v - 0.45) : 0;
  const soft = Math.max(clamp((-s.v - 0.15) / 0.7), clamp((Math.abs(s.yawV) - 0.25) / 0.8));
  const root = 1 - 0.35 * s.sink;
  if (oPush > 0) {
    let k;
    if (!s.up) { k = 0.75; ev.push('diu'); }                           // 手掉了，中門大開
    else if (sPush > 0.1) { k = 0.32 * o.v / (o.v + s.v) * 2; ev.push('ding'); }  // 力碰力，兩人都失重心
    else if (soft > 0.35) { k = 0.03; S.borrow = Math.min(1, S.borrow + dt * 3.2); if (S.borrow > 0.25) ev.push('hua'); }
    else { k = 0.55; }
    const hit = Math.min(oPush, 2.4) * k * root * (1 + 1.4 * O.borrow) * dt;
    S.bal -= hit; S.back = Math.min(1, S.back + hit * 2.5);
    if (hit / dt > 0.55 && ev.length === 0) ev.push('fa');
  } else {
    S.bal += dt * (s.up ? 0.035 + 0.05 * s.sink : 0) * (S.bal < 1 ? 1 : 0);
  }
  if (sPush > 0) {                                                     // 自己推出去卻被化掉：前傾失勢
    const oSoft = Math.max(clamp((-o.v - 0.15) / 0.7), clamp((Math.abs(o.yawV) - 0.25) / 0.8));
    if (oSoft > 0.35) { S.bal -= Math.min(sPush, 2) * 0.24 * (0.4 + s.e) * dt; S.tip = Math.min(1, S.tip + dt * 3); }
    S.borrow = Math.max(0, S.borrow - dt * 1.4);
  } else S.borrow = Math.max(0, S.borrow - dt * 0.28);
  S.back = Math.max(0, S.back - dt * 1.1); S.tip = Math.max(0, S.tip - dt * 1.5);
  S.bal = clamp(S.bal);
  if (S.bal <= 0) S.down = true;
  if (ev[0] && (S.state !== ev[0] || t - S.stateT > 900)) { S.mark(ev[0], t); return ev[0]; }
  return null;
}

export const ATK = { palm: { dmg: 9, name: '掌' }, double: { dmg: 15, name: '按' }, kick: { dmg: 13, name: '蹬' } };
export const FLIGHT = 460;

// 對打：偵測出招。單手的招會等 110ms，看是否為雙按。
export function detectAttack(S, t, dt) {
  const b = S.body, f = b.f;
  S.cool = Math.max(0, S.cool - dt);
  const flow = f.speed > 0.12 && f.speed < 1.1;
  S.qi = clamp(S.qi + dt * (flow ? 0.2 : f.speed > 2.2 ? -0.15 : 0.05));  // 慢而不停 → 蓄勁
  const out = h => { const e = f['e' + h], v = f['v' + h]; return v > 1.5 && e > 0.66 && b.minE(h, t, 550) < 0.45; };
  const L = f.up && out('L'), R = f.up && out('R');
  if (S.cool > 0) { S.pend = null; return null; }
  let kind = null, side = null;
  if (L && R) { kind = 'double'; side = 'B'; }
  else if (L || R) { S.pend ??= { t, side: L ? 'L' : 'R' }; }
  if (!kind && S.pend && t - S.pend.t > 110) { kind = 'palm'; side = S.pend.side; }
  if (!kind) {
    const k = Math.max(f.liftL, f.liftR);
    if (k > 0.34 && !S.legUp) { S.legUp = true; kind = 'kick'; side = f.liftL > f.liftR ? 'L' : 'R'; }
    if (k < 0.16) S.legUp = false;
  }
  if (!kind) return null;
  S.pend = null;
  return makeAttack(S, kind, side);
}
export function makeAttack(S, kind, side) {
  const power = 0.6 + 0.9 * S.qi;
  S.qi = Math.max(0, S.qi - 0.35); S.cool = kind === 'palm' ? 0.55 : 0.85; S.hot = side; S.hotT = 0.4;
  return { kind, side, power };
}

// 招到身前那一刻，由防守方依自己的姿勢判定
export function resolveHit(S, atk, t) {
  const f = S.f, base = (ATK[atk.kind] || ATK.palm).dmg * clamp(atk.power, 0.3, 1.6);
  const g = S.body.guardSince(t);
  if (f.moved >= 1) { S.qi = clamp(S.qi + 0.25); return { r: 'hua', dmg: 0 }; }
  if (g < 520) { S.qi = clamp(S.qi + 0.4); return { r: 'jie', dmg: 0 }; }
  if (g < Infinity) { const d = base * 0.3; S.hp = Math.max(0, S.hp - d); return { r: 'peng', dmg: d }; }
  S.hp = Math.max(0, S.hp - base); S.hurt = 1; S.back = Math.min(1, S.back + 0.6);
  return { r: 'hit', dmg: base };
}
