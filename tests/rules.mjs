// node tests/rules.mjs — 推手、對打、評分規則
import assert from 'node:assert';
import { Body } from '../js/body.js';
import { rig, STANCE, NJ } from '../js/rig.js';
import { Fighter, pushStep, detectAttack, resolveHit } from '../js/duel.js';
import { AI } from '../js/ai.js';
import { Form, MOVES, compare } from '../js/form.js';
const DT = 1 / 30, pose = (e, o = {}) => ({ ...STANCE, h: 0.76, lh: [0.14, -0.12, 0.09 + 0.39 * e], rh: [-0.14, -0.12, 0.09 + 0.39 * e], ...o });
const ok = (n, c, x = '') => { console.log(c ? 'ok  ' : 'FAIL', n, x); assert(c, n); };
function push(fa, fb, T = 1.2) {                 // 兩人按腳本動作，回傳剩餘重心
  const A = new Fighter(new Body()), B = new Fighter(new Body()); const ev = new Set();
  for (let t = 0; t < T; t += DT) { A.body.feedRig(fa(t), DT, t * 1000); B.body.feedRig(fb(t), DT, t * 1000); if (t < 0.4) continue; const a = pushStep(A, B, t*1000, DT), b = pushStep(B, A, t*1000, DT); a && ev.add('A' + a); b && ev.add('B' + b); }
  return { a: A.bal, b: B.bal, ev: [...ev], borrow: B.borrow };
}
const ramp = (t, a, b, s = 0.5, d = 0.45) => a + (b - a) * Math.min(1, Math.max(0, (t - s) / d));
const still = push(() => pose(0.4), () => pose(0.4)); ok('不動不扣', still.a === 1 && still.b === 1);
const hit = push(t => pose(ramp(t, 0.15, 1)), () => pose(0.4)); ok('推中不動的人', hit.b < 0.85 && hit.b > 0.4 && hit.a > 0.98, JSON.stringify(hit));
const yld = push(t => pose(ramp(t, 0.15, 1)), t => pose(ramp(t, 0.8, 0.1), { yaw: ramp(t, 0, 0.7) })); ok('化勁幾乎不失重心，推的人反而失勢', yld.b > 0.95 && yld.a < 0.95 && yld.ev.includes('Bhua'), JSON.stringify(yld));
const top = push(t => pose(ramp(t, 0.15, 1)), t => pose(ramp(t, 0.15, 1))); ok('頂：兩人都扣', top.a < 0.97 && top.b < 0.97, JSON.stringify(top));
const down = push(t => pose(ramp(t, 0.15, 1)), () => pose(0.1, { lh: [0.24, -0.5, 0.05], rh: [-0.24, -0.5, 0.05] })); ok('手放下受力更重', down.b < hit.b);

function attack(fn, T = 1.4) { const A = new Fighter(new Body()), out = []; for (let t = 0; t < T; t += DT) { A.body.feedRig(fn(t), DT, t * 1000); const a = detectAttack(A, t * 1000, DT); if (a) out.push(a.kind + a.side); } return out.join(); }
const one = (e, s) => ({ ...pose(0.2), [s]: [s === 'lh' ? 0.14 : -0.14, -0.05, 0.09 + 0.39 * e] });
ok('左掌', attack(t => one(ramp(t, 0.1, 1, 0.6, 0.25), 'lh')) === 'palmL', attack(t => one(ramp(t, 0.1, 1, 0.6, 0.25), 'lh')));
ok('右掌', attack(t => one(ramp(t, 0.1, 1, 0.6, 0.25), 'rh')) === 'palmR');
ok('雙按', attack(t => pose(ramp(t, 0.1, 1, 0.6, 0.25))) === 'doubleB', attack(t => pose(ramp(t, 0.1, 1, 0.6, 0.25))));
ok('蹬腳', attack(t => pose(0.3, { rf: [-0.12, ramp(t, 0, 0.5), ramp(t, 0, 0.6)] })) === 'kickR');
ok('慢推不算出招', attack(t => pose(ramp(t, 0.1, 1, 0.2, 1.2))) === '');
function defend(fn) { const B = new Fighter(new Body()); for (let t = 0; t < 1; t += DT) B.body.feedRig(fn(t), DT, t * 1000); return resolveHit(B, { kind: 'palm', side: 'L', power: 1 }, 1000).r; }
const G = { lh: [0.06, 0.05, 0.26], rh: [-0.06, 0.05, 0.26] };
ok('沒防守會中', defend(() => pose(0.4)) === 'hit'); ok('轉腰閃化', defend(t => pose(0.4, { yaw: ramp(t, 0, 0.8, 0.6, 0.3) })) === 'hua');
ok('一直架著＝掤', defend(() => pose(0.4, G)) === 'peng'); ok('及時抬手＝借力', defend(t => t < 0.7 ? pose(0.4, { lh: [0.3, -0.4, 0.2], rh: [-0.3, -0.4, 0.2] }) : pose(0.4, G)) === 'jie');
// 電腦對電腦能分出勝負
for (const [a, b] of [['easy', 'hard'], ['normal', 'normal']]) {
  let w = [0, 0], T = 0;
  for (let n = 0; n < 12; n++) { const F = [new Fighter(new Body()), new Fighter(new Body())], I = [new AI(a), new AI(b)]; let t = 0; for (; t < 240 && F.every(f => f.bal > 0); t += DT) { F.forEach((f, i) => f.body.feedRig(I[i].push(DT, f, F[1-i]), DT, t*1000)); F.forEach((f, i) => pushStep(f, F[1-i], t*1000, DT)); } T += t / 12; w[F[0].bal > F[1].bal ? 0 : 1]++; }
  console.log(`     推手 ${a}:${b} = ${w}，平均一分 ${T.toFixed(0)} 秒`); if (a !== b) ok('高手勝率較高', w[1] > w[0]); ok('不會拖太久', T < 90);
}
{ // 跟練評分：照做高分、站著不動低分、延遲 0.6 秒仍可
  const play = fn => { const f = new Form(1), b = new Body(); let t = 0; while (true) { b.feedRig(fn(f, t), DT, t * 1000); t += DT; if (f.step(DT, b)) break; } const s = f.scores(); return s.reduce((a, x) => a + x.shape, 0) / s.length; };
  const good = play((f, t) => f.at(Math.max(0, t - 0.6)).params), idle = play(() => ({ ...STANCE, lh: [0.24, -0.5, 0.05], rh: [-0.24, -0.5, 0.05] }));
  ok('跟練評分', good > 90 && idle < 60, `照做 ${good.toFixed(0)}、不動 ${idle.toFixed(0)}`);
  const f = new Form(); for (let t = 0; t < f.total; t += 0.1) assert(rig(f.at(t).params).every(Number.isFinite)); ok('套路姿勢皆有效', true, `${f.total.toFixed(0)} 秒`);
}
