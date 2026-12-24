// 骨架定義與反向運動學。座標系(身體座標)：以骨盆為原點，x+ = 自己的左手邊，y+ = 上，z+ = 正前方，單位公尺。
export const J = { nose:0, earL:1, earR:2, shL:3, shR:4, elL:5, elR:6, wrL:7, wrR:8, haL:9, haR:10,
  hipL:11, hipR:12, knL:13, knR:14, anL:15, anR:16, ftL:17, ftR:18 };
export const NJ = 19;
export const TORSO = 0.5;
const UA = 0.28, FA = 0.25, TH = 0.42, SH = 0.42;

export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = t => t * t * (3 - 2 * t);
const add = (a, b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const mul = (a, k) => [a[0]*k, a[1]*k, a[2]*k];
const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const len = a => Math.hypot(a[0], a[1], a[2]);
const rotY = ([x, y, z], a) => { const c = Math.cos(a), s = Math.sin(a); return [x*c + z*s, y, -x*s + z*c]; };
const rotX = ([x, y, z], a) => { const c = Math.cos(a), s = Math.sin(a); return [x, y*c - z*s, y*s + z*c]; };

// 兩節骨頭的 IK：回傳 [中間關節, 末端]
function ik(root, target, l1, l2, hint) {
  let d = sub(target, root), D = len(d) || 1e-5;
  const max = (l1 + l2) * 0.995;
  if (D > max) { d = mul(d, max / D); D = max; target = add(root, d); }
  const u = mul(d, 1 / D);
  const a = clamp((l1*l1 - l2*l2 + D*D) / (2*D), -l1, l1);
  const h = Math.sqrt(Math.max(0, l1*l1 - a*a));
  let n = sub(hint, mul(u, dot(hint, u)));
  n = mul(n, 1 / (len(n) || 1));
  return [add(root, add(mul(u, a), mul(n, h))), target];
}

// 預設站樁姿勢。lh/rh 以肩膀中心為原點、隨腰轉動；lf/rf = [左右, 前後, 離地高]
export const STANCE = { h: 0.8, yaw: 0, lean: 0, side: 0, lh: [0.16, -0.12, 0.36], rh: [-0.16, -0.12, 0.36],
  lf: [0.17, 0.06, 0], rf: [-0.17, -0.06, 0] };

export function rig(p) {
  const o = new Float32Array(NJ * 3);
  const q = { ...STANCE, ...p };
  const put = (j, v) => { o[j*3] = v[0]; o[j*3+1] = v[1]; o[j*3+2] = v[2]; };
  const tilt = v => { const w = rotX(v, q.lean); const c = Math.cos(q.side), s = Math.sin(q.side); return [w[0]*c + w[1]*s, w[1]*c - w[0]*s, w[2]]; };
  const up = v => rotY(tilt(v), q.yaw);
  put(J.nose, up([0, TORSO + 0.2, 0.11]));
  put(J.earL, up([0.075, TORSO + 0.21, 0])); put(J.earR, up([-0.075, TORSO + 0.21, 0]));
  for (const s of [1, -1]) {
    const L = s === 1, k = L ? 0 : 1;
    const sh = up([0.18 * s, TORSO, 0]);
    const tgt = up(add([0, TORSO, 0], L ? q.lh : q.rh));
    const [el, wr] = ik(sh, tgt, UA, FA, rotY([0.55 * s, -1, -0.25], q.yaw));
    const dir = sub(wr, el), dn = len(dir) || 1;
    put(J.shL + k, sh); put(J.elL + k, el); put(J.wrL + k, wr);
    put(J.haL + k, add(wr, add(mul(dir, 0.05 / dn), [0, 0.055, 0])));
    const hip = rotY([0.095 * s, 0, 0], q.yaw * 0.4);
    const f = L ? q.lf : q.rf;
    const [kn, an] = ik(hip, [f[0], -q.h + 0.07 + (f[2] || 0), f[1]], TH, SH, [0.35 * s, 0, 1]);
    put(J.hipL + k, hip); put(J.knL + k, kn); put(J.anL + k, an);
    const up1 = (f[2] || 0) > 0.15 ? 0.1 : -0.05;
    put(J.ftL + k, add(an, [0.05 * s, up1, 0.15]));
  }
  return o;
}

export function mixPose(a, b, t) {
  const r = {};
  for (const k in STANCE) {
    const x = a[k] ?? STANCE[k], y = b[k] ?? STANCE[k];
    r[k] = Array.isArray(x) ? x.map((v, i) => lerp(v, y[i], t)) : lerp(x, y, t);
  }
  return r;
}
