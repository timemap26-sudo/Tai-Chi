import { Scene } from './scene.js';
import { Tracker } from './tracker.js';
import { Body } from './body.js';
import { rig, STANCE, clamp, lerp, J } from './rig.js';
import { Fighter, pushStep, detectAttack, resolveHit, WORD, ATK, FLIGHT } from './duel.js';
import { AI } from './ai.js';
import { Form, MOVES } from './form.js';
import { Net } from './net.js';
import { Referee } from './referee.js';
import { unlock, setSound, sfx, say } from './audio.js';

const $ = s => document.querySelector(s);
const scene = new Scene($('#stage')), tracker = new Tracker($('#cam'));
let mode = 'push', cfg = null, G = null, net = null, demo = null, snd = true, raise = 0, wake = null;

/* ---------- 畫面 ---------- */
function show(s) {
  document.body.dataset.screen = s;
  if (s === 'home') { document.body.classList.remove('isform', 'scored'); newDemo(); }
}
function fail(title, text) { $('#errT').textContent = title; $('#err p').textContent = text; $('#err').hidden = false; $('#err button').focus(); }
$('#err button').onclick = () => { $('#err').hidden = true; };
function big(a = '', b = '') { const e = $('#big'); e.classList.toggle('on', !!(a || b)); if (e.firstElementChild.textContent !== a) e.firstElementChild.textContent = a; if (e.lastElementChild.textContent !== b) e.lastElementChild.textContent = b; }

const HOW = {
  form: { title: '練拳', dl: [['跟', '老師面對你，像照鏡子一樣跟著做。'], ['慢', '動作要連綿不斷，忽快忽慢會扣分。'], ['看', '哪隻手變成紅色，就是那隻手還不夠像。']], p: '全套八式，一分半到兩分鐘。動作為了讓鏡頭看清楚，改成正面簡化版。' },
  push: { title: '推手', dl: [['推', '雙手往前推，對方就會往圈外退。'], ['收', '對方推來時，雙手縮回胸前，力就落空。'], ['再推', '對方落空會站不穩，馬上推回去最有效。']], p: '把對方推出圈子得一分，先得三分獲勝。雙手一直抬在胸前。兩個人同時硬推，兩邊都會站不穩。' },
  spar: { title: '對打', dl: [['掌', '單手快速往前推。雙手一起推是「按」，力道更大。'], ['蹬', '抬高一隻腳。'], ['化', '勁飛過來時轉腰或側身，完全閃掉。'], ['掤', '雙手抬高，合在臉前擋住。抓準時機才抬手，還能借力。'], ['蓄', '出招之間慢慢移動雙手，蓄滿內勁再打更重。']], p: '每回合 60 秒，三回合兩勝。只打螢幕裡的對手，千萬不要碰到旁邊的人。' },
};
const OPTS = {
  form: [['跟老師練', '站到鏡頭前，邊打邊評分。', [['慢', { speed: 0.8 }], ['正常', { speed: 1 }]]], ['先看一遍', '不開鏡頭，看老師示範。', [['看示範', { speed: 1, watch: true }]]]],
  duel: lv => [...(lv === 'push' ? [['第一次玩', '一步一步帶你做，約一分鐘。', [['教我玩', { vs: 'ai', level: 'easy', tut: true }]]]] : []), ['跟電腦', '一個人就能玩。', [['初學', { vs: 'ai', level: 'easy' }], ['普通', { vs: 'ai', level: 'normal' }], ['高手', { vs: 'ai', level: 'hard' }]]],
    ['兩人同一台', '左右並排站，中間留一隻手臂的距離，隔空過招。', [['開始', { vs: 'same' }]]],
    ...(lv === 'push' ? [['真人搭手', '兩人側身對鏡頭，真的搭手。App 當裁判，誰的腳先移動就失分。', [['開始', { vs: 'touch' }]]]] : []),
    ['連線', '兩台 iPad，各在各的地方，可以開麥克風聊天。', [['開房或加入', { vs: 'net' }]]]],
};
function pick(m) {
  mode = m; const h = HOW[m]; $('#pickTitle').textContent = h.title;
  const dl = document.createElement('dl');
  for (const [a, b] of h.dl) { const x = document.createElement('dt'), y = document.createElement('dd'); x.textContent = a; y.textContent = b; dl.append(x, y); }
  const p = document.createElement('p'); p.textContent = h.p; $('#howto').replaceChildren(dl, p);
  $('#choices').replaceChildren(...(m === 'form' ? OPTS.form : OPTS.duel(m)).map(([t, d, bs]) => {
    const o = document.createElement('div'); o.className = 'opt'; const l = document.createElement('div'), h3 = document.createElement('h3'), q = document.createElement('p'); h3.textContent = t; q.textContent = d; l.append(h3, q);
    const b = document.createElement('div'); b.className = 'btns';
    for (const [n, c] of bs) { const e = document.createElement('button'); e.className = 'act'; e.textContent = n; e.setAttribute('aria-label', `${t}：${n}`); e.onclick = () => { unlock(); c.vs === 'net' ? lobby() : launch({ mode: m, ...c }); }; b.append(e); }
    o.append(l, b); return o;
  }));
  show('pick'); $('#pick').scrollTop = 0;
}
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { unlock(); pick(b.dataset.mode); });
document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { dropNet(); show(b.dataset.go); });

/* ---------- 鏡頭 ---------- */
// 載入期間留記號：若頁面被系統關掉重開，記號還在，下次就改用省資源模式
function mark(on) { try { on ? localStorage.setItem('taiji-loading', '1') : localStorage.removeItem('taiji-loading'); } catch {} }
addEventListener('pagehide', () => mark(false));
try { if (localStorage.getItem('taiji-loading')) { localStorage.setItem('taiji-safe', '1'); mark(false); } tracker.safe = localStorage.getItem('taiji-safe') === '1'; if (tracker.safe) scene.maxRatio = 1; } catch {}
async function camera(people) {
  const L = $('#loading'); L.hidden = false; const msg = t => { L.querySelector('p').textContent = t; };
  try {
    mark(true); await tracker.start(people, msg); clearTimeout(camera.t); camera.t = setTimeout(() => mark(false), 12000); return true;
  } catch (e) {
    console.warn(e); tracker.stop(); mark(false);
    const m = { NotAllowedError: ['需要鏡頭才能玩', '請允許使用鏡頭。若剛才按了不允許：到「設定」→「App」→「Safari」→「相機」改成「允許」，再重新整理。'], NotFoundError: ['找不到鏡頭', '這台裝置沒有可用的鏡頭。'], NotReadableError: ['鏡頭正在使用中', '請先關掉其他用到鏡頭的 App，再試一次。'] }[e.name]
      || (e.message === 'nocam' ? ['這個瀏覽器打不開鏡頭', '請用 Safari 開啟這個網頁。'] : e.message === 'two' ? ['這台裝置沒辦法同時看兩個人', '可以改用「連線」，兩個人各用一台。'] : ['載入失敗', '姿勢辨識沒有載入成功，請檢查網路後再試一次。']);
    fail(...m); return false;
  } finally { L.hidden = true; }
}
const mirrorPip = () => $('#pip').classList.toggle('mir', tracker.facing === 'user');
$('#flip').onclick = async () => { try { await tracker.flip(); } catch { try { await tracker.flip(); } catch {} } mirrorPip(); G?.ref?.rebase(); };
$('#snd').onclick = () => { snd = !snd; setSound(snd); $('#snd').textContent = snd ? '聲音開' : '聲音關'; $('#snd').setAttribute('aria-pressed', snd); };
let micOn = false;
function micUi(on) { micOn = on; for (const b of [$('#mic'), $('#mic2')]) { b.textContent = on ? '關麥克風' : '開麥克風'; b.setAttribute('aria-pressed', on); } }
$('#mic').onclick = $('#mic2').onclick = async e => {
  const n = net; if (!n) return; const b = e.currentTarget; b.disabled = true;
  try { const on = await n.mic(!micOn); if (n === net) micUi(on); if (tracker.stream) tracker.video.play().catch(() => {}); }
  catch (e) { console.warn(e); fail('麥克風打不開', '請允許使用麥克風後再按一次。沒有麥克風也能繼續打。'); }
  finally { b.disabled = false; }
};
async function lock() { try { wake = await navigator.wakeLock?.request('screen'); } catch {} }
document.addEventListener('visibilitychange', () => { if (!document.hidden && G) { lock(); if (tracker.stream) tracker.video.play().catch(() => {}); } });

/* ---------- 開局 ---------- */
async function launch(c) {
  cfg = c;
  if (!c.watch && !(await camera(c.vs === 'same' || c.vs === 'touch' ? 2 : 1))) { if (c.vs === 'net') dropNet(); return false; }
  if (c.vs === 'net' && (!net || net.dead)) return false;
  demo = null; scene.trails.clear(); scene.fx = []; lock();
  G = c.mode === 'form' ? newForm(c) : newDuel(c);
  document.body.classList.toggle('isform', c.mode === 'form'); document.body.classList.toggle('scored', c.mode === 'form' && !c.watch);
  $('#pip').classList.toggle('on', !c.watch && c.vs !== 'touch'); $('#flip').hidden = !!c.watch; mirrorPip();
  document.body.classList.toggle('video', c.vs === 'touch'); big(); show('play'); return true;
}
function newForm(c) {
  $('#mvBar').replaceChildren(...MOVES.map(() => document.createElement('i')));
  $('#mic').hidden = $('#peerMic').hidden = $('#skip').hidden = true; cues();
  return { kind: 'form', form: new Form(c.speed), phase: 'wait', t: 0, ok: 0, watch: c.watch, last: -1 };
}
const NAMES = { ai: ['你', '電腦'], same: ['左方', '右方'], touch: ['左方', '右方'], net: ['你', '對方'] };
function newDuel(c) {
  const A = new Fighter(tracker.bodies[0]), B = new Fighter(c.vs === 'same' || c.vs === 'touch' ? tracker.bodies[1] : new Body(), c.vs !== 'net');
  const g = { kind: 'duel', game: c.mode, vs: c.vs, F: [A, B], phase: 'wait', t: 0, ok: 0, round: 1, need: c.mode === 'push' ? 3 : 2, clock: 60, sep: 1.2, lost: 0, tick: 0, flights: [] };
  g.peerMic = !!net?.peerMic; $('#mic').hidden = c.vs !== 'net'; $('#peerMic').hidden = !g.peerMic;
  if (c.vs === 'ai') g.ai = new AI(c.level);
  if (c.vs === 'touch') g.ref = new Referee(tracker);
  [0, 1].forEach(i => { const s = $('#s' + i); s.querySelector('.who span').textContent = NAMES[c.vs][i]; s.querySelector('.pips').replaceChildren(...Array.from({ length: g.need }, () => document.createElement('i'))); s.querySelector('.sub').hidden = c.mode === 'push'; });
  $('#midNote').textContent = c.vs === 'touch' ? '定步推手' : c.mode === 'push' ? '推出圈得分' : '體力';
  if (c.tut) { g.tut = { step: 0, n: 0, t: 0 }; g.ai.script = 'still'; }
  $('#skip').hidden = !c.tut;
  return g;
}

/* ---------- 流程 ---------- */
const COUNT = ['三', '二', '一'];
function phase(p) { cues(); G.phase = p; G.t = 0; G.said = null; }
function isIn(b, now) { const m = b.image; return now - b.seen < 500 && (!m || [11, 12, 15, 16, 23, 24].every(i => (m[i].visibility ?? 1) > 0.4 && m[i].y > -0.05 && m[i].y < 1.08)); }
function waitText(g, now) {
  if (g.vs === 'touch') return ['搭手', '兩人側身面對面，從頭到腳都要入鏡，站定不動'];
  if (g.vs === 'same') { const a = isIn(tracker.bodies[0], now), b = isIn(tracker.bodies[1], now); return ['就位', a && b ? '很好，站定' : a || b ? '還差一位，兩人左右分開站' : '兩人並排站，退後約三公尺']; }
  if (g.vs === 'net') return ['就位', g.ok > 0.8 ? '等對方站好' : '退後約兩公尺，雙手抬到胸前'];
  return ['就位', isIn(tracker.bodies[0], now) ? '很好，雙手抬到胸前' : '退後約兩公尺，讓上半身和雙手都入鏡'];
}
function counting() {
  const n = Math.floor(G.t / 0.8); if (n < 3) { if (G.said !== n) { G.said = n; sfx.wood(); } big(COUNT[n]); return false; }
  big(); sfx.gong(); return true;
}

function stepForm(g, now, dt) {
  const b = tracker.bodies[0];
  if (g.phase === 'wait') {
    if (g.watch) phase('live'); else { const ok = isIn(b, now); g.ok = ok ? g.ok + dt : 0; big('就位', ok ? '很好，站定' : '退後約兩公尺，全身入鏡最準'); if (g.ok > 1.2) phase('count'); }
    g.form.pose = rig(g.form.at(0).params);
  } else if (g.phase === 'count') { if (counting()) phase('live'); }
  else if (g.phase === 'live') {
    if (!g.watch && now - b.seen > 1200) { big('', '看不到你了，請回到鏡頭前'); return; }
    big();
    const done = g.form.step(dt, g.watch ? null : b), m = MOVES[g.form.move];
    if (g.last !== g.form.move) { g.last = g.form.move; $('#mvName').textContent = m.name; $('#mvCue').textContent = m.cue; sfx.bell(); say(`${m.name}。${m.cue}`); }
    const ks = g.form.keys.filter(k => k.i === g.form.move), s = ks[0].at, e = ks.at(-1).at + ks.at(-1).d;
    [...$('#mvBar').children].forEach((x, i) => x.style.setProperty('--p', i < g.form.move ? '100%' : i > g.form.move ? '0%' : `${clamp((g.form.t - s) / (e - s)) * 100}%`));
    if (!g.watch) $('#live b').textContent = Math.round(g.form.live * 100);
    if (done) { sfx.gong(); g.watch ? quit('pick') : formResult(g.form.scores()); }
  }
}
function drawForm(g, now) {
  scene.cam.x = 0; scene.cam.az = lerp(scene.cam.az, 0, 0.08); scene.cam.dist = lerp(scene.cam.dist, 4.1, 0.05); scene.cam.y = 0.92;
  const wide = scene.w > scene.h, x = g.watch ? 0 : wide ? 0.82 : 0.6;
  scene.figure('T', g.form.pose, { x: -x, face: 'M' }, 'light');
  if (!g.watch) { const a = g.form.arm; scene.figure('U', tracker.bodies[0].pose, { x, face: 'M' }, 'dark', { bad: g.phase === 'live' ? [a[0] < 0.4, a[1] < 0.4] : null, alpha: now - tracker.bodies[0].seen < 1000 ? 1 : 0.35 }); }
}

function award(i, now) {                         // i 得分
  const g = G; if (g.phase !== 'live' && g.phase !== 'count') return;
  g.F[i].wins++; const who = NAMES[g.vs][i]; const over = g.F[i].wins >= g.need;
  g.winner = i; phase(over ? 'over' : 'point'); g.F[1 - i].down = true; g.flights = [];
  big(over ? '勝' : '得分', over ? `${who}獲勝` : `${who}得一分`); sfx.gong(); say(over ? `${who}獲勝` : `${who}得分`);
  if (g.vs === 'net' && net?.host) net.send({ t: 'pt', w: i, over });
}
function nextRound() { G.F.forEach(f => f.resetRound()); G.ai?.reset(); G.ref?.rebase(); G.clock = 60; G.round++; G.flights = []; G.ok = 0; G.F[1].ready = false; }
function pushWord(k, i) {
  const c = G.pts?.[i]; if (!c) return; const col = k === 'hua' || k === 'jie' ? '#2c5d50' : k === 'peng' ? '#1c2624' : '#b5382a';
  scene.word(WORD[k], c.head.x + (i ? 0.3 : -0.1) * c.head.s, c.head.y - 0.3 * c.head.s, col, 0.55);
}
function launchAtk(i, atk) {                     // i 出招
  const g = G; g.flights.push({ from: i, atk, age: 0 }); sfx.whoosh();
  if (g.F[1 - i].local) g.F[1 - i].incoming.push({ atk, age: 0 });
  if (i === 0 && g.vs === 'net') net.send({ t: 'atk', kind: atk.kind, side: atk.side, power: atk.power });
}
function showHit(i, res, kind) {                 // i 被打
  const c = G.pts?.[i]; if (!c) return;
  if (res.r === 'hit') { scene.burst(c.chest.x, c.chest.y, c.chest.s, '181,56,42', 22); scene.shake = kind === 'palm' ? 9 : 16; scene.word(ATK[kind].name, c.head.x + (i ? -0.4 : 0.4) * c.head.s, c.head.y - 0.12 * c.head.s, '#b5382a', 0.85); sfx.hit(); }
  else { pushWord(res.r, i); if (res.r === 'peng') { sfx.guard(); scene.burst(c.hands.x, c.hands.y, c.hands.s * 0.6, '20,30,28', 8); } else { sfx.soft(); scene.burst(c.hands.x, c.hands.y, c.hands.s * 0.7, '44,93,80', 10); } }
}

function stepDuel(g, now, dt) {
  const [A, B] = g.F, touch = g.vs === 'touch', isNet = g.vs === 'net', host = !isNet || net?.host;
  if (g.ai) { const p = g.phase === 'live' ? (g.game === 'push' ? g.ai.push(dt, B, A) : g.ai.spar(dt, B, A, B.incoming, a => launchAtk(1, a))) : { ...STANCE, h: 0.76, lh: [0.15, -0.12 + 0.02 * Math.sin(now / 700), 0.33], rh: [-0.15, -0.14 + 0.02 * Math.sin(now / 700), 0.33] }; B.body.feedRig(p, dt, now); if (g.phase !== 'live') B.hot = null; }
  if (isNet && B.body.target) { const p = B.body.pose, q = B.body.target, k = clamp(dt * 16); for (let i = 0; i < p.length; i++) p[i] += (q[i] - p[i]) * k; }

  if (g.phase === 'wait') {
    let ok;
    if (touch) ok = g.ref.steady(dt, now); else ok = isIn(tracker.bodies[0], now) && A.f.up && (g.vs !== 'same' || (isIn(tracker.bodies[1], now) && B.f.up));
    g.ok = ok ? g.ok + dt : 0; big(...waitText(g, now));
    const ready = touch ? ok : g.ok > 1;
    if (isNet) { g.ready = ready; if (host && ready && B.ready) { net.send({ t: 'go' }); phase('count'); } } else if (ready) phase('count');
  } else if (g.phase === 'count') { if (counting()) phase('live'); }
  else if (g.phase === 'live') {
    if (touch) { const l = g.ref.step(dt, now); A.bal = g.ref.p[0].bal; B.bal = g.ref.p[1].bal; g.lost = tracker.bodies.some(b => now - b.seen > 1500) ? 1 : 0; big('', g.lost ? '看不到兩個人，請回到鏡頭前' : ''); if (l >= 0) { big(); award(1 - l, now); } }
    else {
      const gone = (g.vs === 'same' ? tracker.bodies : [tracker.bodies[0]]).some(b => now - b.seen > 1200);
      if (gone) { big('', '看不到你了，請回到鏡頭前'); cues(); } else big();
      if (!gone || isNet) g.game === 'push' ? livePush(g, now, dt, host) : liveSpar(g, now, dt, host);
    }
  } else if (g.phase === 'point') {
    if (g.t > 2.4) { if (host) { nextRound(); phase('wait'); } else if (!g.reset) { g.reset = true; nextRound(); phase('wait'); g.reset = false; } }
  } else if (g.phase === 'over' && g.t > 2.6) duelResult(g);

  for (const f of g.F) { f.hurt = Math.max(0, f.hurt - dt * 2.5); if (f.local && f.hotT) { f.hotT -= dt; if (f.hotT <= 0) { f.hot = null; f.hotT = 0; } } }
  if (isNet && (g.tick += dt) > 0.045) { g.tick = 0; net.send && net.state(A, g.phase === 'wait' && !!g.ready); if (performance.now() - net.last > 9000) net.fail('對方斷線了。'); }
}
/* ---------- 推手提示與教學 ---------- */
function cues(a = null, b = null) { [a, b].forEach((q, i) => { const e = $('#cue' + i); e.className = `cue${i ? ' r' : ''}${q ? ' on ' + (q[0] || '') : ''}`; const [w, t] = q ? [q[1], q[2]] : ['', '']; if (e.firstElementChild.textContent !== w) e.firstElementChild.textContent = w; if (e.lastElementChild.textContent !== t) e.lastElementChild.textContent = t; e.lastElementChild.hidden = !t; }); }
const PULL = ['pull', '收！', '雙手縮回胸前'], GO = ['go', '推！', '雙手往前推'];
function coach(g, i, now) {                      // 現在該做什麼：一次只說一件事
  const S = g.F[i], O = g.F[1 - i], ai = i === 0 && g.ai;
  if (!S.f.up) return ['', '', '雙手抬到胸前'];
  const threat = ai ? ai.st === 'wind' || ai.st === 'push' : O.f.up && O.f.v > 0.5 && S.f.v < 0.5;
  if (threat) S.cueT = { q: PULL, t: now }; else if (S.borrow > 0.25) S.cueT = { q: GO, t: now };
  if (S.cueT && now - S.cueT.t < 450) return S.cueT.q;
  return ['', '', '往前推，或等對方推過來'];
}
const TUT = [
  { say: '第一步，雙手往前推，把白衣推退', cue: GO, script: 'still', need: 2 },
  { say: '第二步，白衣推過來時，雙手縮回胸前', script: 'attack', need: 2 },
  { say: '第三步，先收，等他落空，馬上推回去', script: 'attack', need: 2 },
];
function stepTut(g, ev, dt, now) {
  const T = g.tut, s = TUT[T.step], [A, B] = g.F; T.t += dt;
  if (T.done) { cues(); big('學會了', '接下來是正式比賽'); if ((T.done += dt) > 2.6) endTut(); return; }
  if (!T.said) { T.said = true; g.ai.script = s.script; g.ai.go('circle'); g.ai.next = 1.6; say(s.say); }
  A.bal = Math.max(A.bal, 0.45); B.bal = Math.max(B.bal, 0.3); A.down = B.down = false;
  const pushed = ev.B === 'fa' || ev.B === 'diu' || ev.B === 'ding';
  if (T.step === 0) { if (ev.B === 'fa' || ev.B === 'diu') T.n++; }
  else if (ev.A === 'hua') { if (T.step === 1) T.n++; else T.hua = now; }
  if (T.step === 2 && pushed && now - (T.hua ?? -9e9) < 3500) { T.n++; T.hua = null; }
  const c = coach(g, 0, now); let q = !A.f.up ? c : T.step === 0 ? GO : T.step === 2 && T.hua && now - T.hua < 3500 && g.ai.st !== 'push' ? GO : c[1] ? c : ['', '', '等白衣推過來…'];
  cues(q, ['', `${T.step + 1}／3`, `${s.say.split('，').slice(1).join('，')}（${Math.min(T.n, s.need)}/${s.need}）`]);
  if (T.n >= s.need) { sfx.bell(); T.n = 0; T.said = false; T.hua = null; A.bal = B.bal = 1; if (++T.step >= TUT.length) { T.done = 0.01; g.ai.script = 'still'; say('學會了，接下來是正式比賽'); } }
}
function endTut() { const g = G; if (!g?.tut) return; g.tut = null; cfg = { ...cfg, tut: false }; $('#skip').hidden = true; g.F.forEach(f => { f.resetRound(); f.wins = 0; }); g.ai.script = null; g.ai.reset(); g.ok = 0; big(); cues(); phase('count'); }
$('#skip').onclick = endTut;
function livePush(g, now, dt, host) {
  const got = {};
  const [A, B] = g.F;
  g.F.forEach((S, i) => {
    if (!S.local) return; const ev = pushStep(S, g.F[1 - i], now, dt);
    if (ev) { got[i ? 'B' : 'A'] = ev; pushWord(ev, i); if (ev === 'hua') sfx.soft(); else if (ev === 'ding') sfx.guard(); else { sfx.hit(); scene.shake = Math.max(scene.shake, 6); } if (g.vs === 'net') net.send({ t: 'ev', k: ev }); }
  });
  if (g.tut) { stepTut(g, got, dt, now); return; }
  cues(coach(g, 0, now), g.vs === 'same' ? coach(g, 1, now) : null);
  if (!host) return;
  const a = A.bal <= 0, b = B.bal <= 0; if (a || b) { const w = a && b ? (Math.random() < 0.5 ? 0 : 1) : a ? 1 : 0; fallFx(1 - w); award(w, now); }
}
function fallFx(i) { const c = G.pts?.[i]; if (c) { scene.burst(c.chest.x, c.chest.y, c.chest.s * 1.4, '20,30,28', 34); scene.shake = 20; } sfx.hit(); }
function liveSpar(g, now, dt, host) {
  const [A, B] = g.F; g.clock = Math.max(0, g.clock - dt);
  g.F.forEach((S, i) => {
    if (!S.local) return;
    if (!(g.ai && i === 1)) { const a = detectAttack(S, now, dt); if (a) launchAtk(i, a); } else { S.cool = Math.max(0, S.cool - dt); S.qi = clamp(S.qi + dt * 0.1); }
    S.incoming = S.incoming.filter(q => { q.age += dt; if (q.age * 1000 < FLIGHT) return true; const r = resolveHit(S, q.atk, now); showHit(i, r, q.atk.kind); if (g.vs === 'net') net.send({ t: 'res', r: r.r, kind: q.atk.kind }); return false; });
  });
  g.flights = g.flights.filter(f => (f.age += dt) * 1000 < FLIGHT);
  if (!host) return;
  const a = A.hp <= 0, b = B.hp <= 0;
  if (a || b || g.clock <= 0) { const w = a && !b ? 1 : b && !a ? 0 : A.hp >= B.hp ? 0 : 1; if (a || b) fallFx(1 - w); award(w, now); }
}
function drawDuel(g, now, dt) {
  if (g.ref) { g.ref.draw(scene, now); return; }
  const [A, B] = g.F, solo = g.vs !== 'same', wide = scene.w > scene.h;
  const reach = b => { const p = b.pose; return clamp((p[J.haL*3+2] + p[J.haR*3+2]) / 2, 0.18, 0.62); };
  const want = g.game === 'push' ? clamp(reach(A.body) + reach(B.body), 0.62, 1.15) : 1.75;
  g.sep += (want - g.sep) * clamp(dt * 12);
  // 推手：站得越不穩，兩人就越往那一側的圈外移動
  const goal = g.game === 'push' && g.vs !== 'demo' ? (g.phase === 'point' || g.phase === 'over' ? (g.winner ? -1.25 : 1.25) : (A.bal - B.bal) * 1.1) : 0;
  g.shift = lerp(g.shift || 0, goal, clamp(dt * 5));
  const c = scene.cam; c.x = lerp(c.x, g.shift * 0.55, 0.12); const az = solo ? (g.game === 'push' ? 0.55 : 0.62) : 0; c.az = lerp(c.az, az, 0.05); c.y = 0.9; c.dist = lerp(c.dist, g.game === 'push' ? (wide ? 4.1 : 5) : (wide ? 4.3 : 5.2), 0.05);
  const pl = (f, i) => { const s = i ? 1 : -1, fall = f.down ? clamp(g.t / 0.5) : 0; return { x: g.shift + s * (g.sep / 2 + f.back * 0.12 + f.hurt * 0.1 + fall * (i || !solo ? 0.55 : 0.15)), face: i ? 'L' : 'R', tip: f.back * 0.16 - f.tip * 0.18 + fall * 0.65, y: 0 }; };
  const pts = [];
  const order = [0, 1].map(i => ({ i, d: scene.proj([pl(g.F[i], i).x, 1, 0]).d })).sort((a, b) => b.d - a.d);
  for (const { i } of order) { const f = g.F[i]; pts[i] = scene.figure('F' + i, f.body.pose, pl(f, i), i ? 'light' : 'dark', { hot: f.hot, heat: f.borrow }); }
  g.pts = pts;
  for (const f of g.flights) scene.bolt(pts[f.from].hands, pts[1 - f.from].chest, clamp(f.age * 1000 / FLIGHT), f.atk.kind);
}
function hud(g) {
  g.F.forEach((f, i) => {
    const s = $('#s' + i), main = g.game === 'push' ? f.bal : f.hp / 100, sub = g.game === 'push' ? f.borrow : f.qi;
    const m = s.querySelector('.main'), u = s.querySelector('.sub');
    m.firstElementChild.style.transform = `scaleX(${main})`; m.classList.toggle('low', main < 0.3); u.firstElementChild.style.transform = `scaleX(${sub})`; u.classList.toggle('full', sub > 0.8);
    [...s.querySelector('.pips').children].forEach((p, k) => p.classList.toggle('on', k < f.wins));
  });
  $('#clock').textContent = g.game === 'spar' ? Math.ceil(g.clock) : `${g.F[0].wins}:${g.F[1].wins}`;
}

/* ---------- 結果 ---------- */
function finish(title, sub, body = []) { G = null; raise = 0; $('#resTitle').textContent = title; $('#resSub').textContent = sub; $('#resBody').replaceChildren(...body); $('#handHint').hidden = cfg.vs === 'net' || !tracker.stream; $('#again').hidden = false; $('#mic2').hidden = cfg.vs !== 'net' || !net; show('result'); }
function formResult(sc) {
  const ok = sc.filter(Boolean), avg = k => ok.length ? Math.round(ok.reduce((a, s) => a + s[k], 0) / ok.length) : 0, a = avg('shape'), b = avg('smooth'), total = Math.round(a * 0.75 + b * 0.25);
  let best = 0; try { best = +localStorage.getItem('taiji-best') || 0; if (total > best) localStorage.setItem('taiji-best', total); } catch {}
  const T = document.createElement('table'); const row = (cells, tag) => { const r = T.insertRow(); cells.forEach(c => { const e = document.createElement(tag); e.textContent = c; r.append(e); }); };
  row(['招式', '像', '勻'], 'th'); MOVES.forEach((m, i) => row([m.name, sc[i]?.shape ?? '–', sc[i]?.smooth ?? '–'], 'td'));
  finish(`${total} 分`, total > best && best ? `破了自己的紀錄，原本 ${best} 分` : best ? `個人最佳 ${Math.max(best, total)} 分` : '第一套打完了', [T]); say(`${total}分`);
}
function duelResult(g) { const [a, b] = g.F, me = g.vs === 'ai' || g.vs === 'net', w = a.wins > b.wins; finish(me ? (w ? '你贏了' : '再練練') : `${NAMES[g.vs][w ? 0 : 1]}獲勝`, `${a.wins} 比 ${b.wins}`); }
$('#again').onclick = () => { unlock(); again(); };
function again() { if (cfg.vs === 'net') { if (!net || net.dead) return lobby(); net.send({ t: 'again' }); } launch(cfg); }
$('#toHome').onclick = () => { quit('home'); };
$('#quit').onclick = () => quit('home');
function quit(to) { G = null; cues(); document.body.classList.remove('video'); dropNet(); tracker.stop(); try { wake?.release(); } catch {} speechSynthesis?.cancel(); big(); if (to === 'pick') { document.body.classList.remove('isform'); newDemo(); } show(to); }

/* ---------- 連線 ---------- */
function dropNet() { net?.close(); net = null; micUi(false); }
function lobby(msg) { dropNet(); $('#lobby').hidden = false; $('#room').hidden = true; note(msg); show('online'); }
function note(m) { $('#netMsg').hidden = !m; $('#netMsg').textContent = m || ''; }
function makeNet() {
  return new Net({
    start: game => { mode = game; $('#roomMsg').textContent = '對方到了，開始準備'; launch({ mode: game, vs: 'net' }).then(ok => { if (!ok && net) { dropNet(); lobby(); } }); },
    data: d => { const g = G;
      if (d.t === 'again') { if (!g) launch(cfg); return; }
      if (d.t === 'mic') { if (net) net.peerMic = d.on === true; if (g) g.peerMic = d.on === true; $('#peerMic').hidden = d.on !== true; return; }
      if (!g || g.vs !== 'net') return; const B = g.F[1];
      if (d.t === 's') net.apply(d, B);
      else if (d.t === 'go' && !net.host && g.phase === 'wait') phase('count');
      else if (d.t === 'pt' && !net.host) { const w = d.w === 0 ? 1 : 0; if (g.phase === 'count') g.phase = 'live'; if (g.phase === 'live') { fallFx(1 - w); award(w); } }
      else if (d.t === 'atk' && g.phase === 'live' && Object.hasOwn(ATK, d.kind)) launchAtk(1, { kind: d.kind, side: ['L','R','B'].includes(d.side) ? d.side : 'B', power: clamp(+d.power || 1, 0.3, 1.6) });
      else if (d.t === 'res' && Object.hasOwn(ATK, d.kind) && ['hit','hua','jie','peng'].includes(d.r)) showHit(1, d, d.kind);
      else if (d.t === 'ev' && Object.hasOwn(WORD, d.k)) { pushWord(d.k, 1); d.k === 'hua' ? sfx.soft() : sfx.hit(); } },
    end: msg => { net = null; micUi(false); if (document.body.dataset.screen === 'result') { cfg = { ...cfg }; $('#resSub').textContent += `。${msg}`; $('#again').hidden = $('#mic2').hidden = true; return; } G = null; big(); lobby(msg); },
  });
}
$('#mk').onclick = async () => {
  unlock(); note(); const b = $('#mk'); b.disabled = true; b.textContent = '開房中…';
  dropNet(); const n = net = makeNet();
  try { const code = await n.create(mode); if (n.dead || net !== n) return; $('#roomCode').textContent = code; $('#roomMsg').textContent = '等對方加入…'; $('#lobby').hidden = true; $('#room').hidden = false; }
  catch (e) { console.warn(e); if (net === n) { dropNet(); note('開房失敗，連線服務沒有回應。請檢查網路後再試一次。'); } }
  finally { b.disabled = false; b.textContent = '開房間'; }
};
$('#joinForm').onsubmit = async e => {
  e.preventDefault(); unlock(); const code = $('#code').value.trim(); if (!/^\d{5}$/.test(code)) return note('房號是五個數字。');
  dropNet(); const n = net = makeNet(); note('連線中…');
  try { await n.join(code); } catch (x) { console.warn(x); if (net === n) { dropNet(); note('連線服務沒有回應。請檢查網路後再試一次。'); } }
};
$('#share').onclick = async () => {
  const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('room', net.code);
  const text = `來跟我${HOW[mode].title}！房號 ${net.code}`;
  try { if (navigator.share) await navigator.share({ title: '太極推手', text, url: u.href }); else { await navigator.clipboard.writeText(`${text} ${u.href}`); $('#roomMsg').textContent = '邀請連結已複製。等對方加入…'; } } catch {}
};

/* ---------- 首頁背景：兩位拳者自己推手 ---------- */
function newDemo() {
  const F = [new Fighter(new Body()), new Fighter(new Body())]; demo = { kind: 'demo', game: 'push', vs: 'demo', F, ai: [new AI('hard'), new AI('normal')], phase: 'live', t: 0, sep: 1.1, flights: [] };
}
function stepDemo(d, now, dt) {
  d.F.forEach((f, i) => f.body.feedRig(d.ai[i].push(dt, f, d.F[1 - i]), dt, now)); d.F.forEach(f => { f.hot = null; });
  drawDuel(d, now, dt); scene.cam.az = Math.sin(now / 9000) * 0.45; scene.cam.dist = scene.w > scene.h ? 4.5 : 5.6; scene.cam.x = 0; scene.cam.y = scene.w > scene.h ? 0.52 : 0.6;
}

function dots() {
  const c = $('#dots'), v = tracker.video; if (!$('#pip').classList.contains('on') || !v.videoWidth) return;
  if (c.width !== 320) c.width = 320; const h = Math.round(320 * v.videoHeight / v.videoWidth); if (c.height !== h) c.height = h;
  const g = c.getContext('2d'); g.clearRect(0, 0, 320, h); const now = performance.now();
  tracker.bodies.slice(0, tracker.people).forEach((b, i) => { if (!b.image || now - b.seen > 400) return; g.fillStyle = i ? '#f6f6f0' : '#e0513a'; for (const k of [0,11,12,13,14,15,16,23,24,25,26,27,28]) { const q = b.image[k]; if ((q.visibility ?? 1) < 0.4) continue; g.beginPath(); g.arc(q.x * 320, q.y * h, 5, 0, 7); g.fill(); } });
}

/* ---------- 主迴圈 ---------- */
let prev = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  now = performance.now(); const dt = clamp((now - prev) / 1000, 0.001, 0.1); prev = now;
  const scr = document.body.dataset.screen;
  if (scr === 'play' || scr === 'result') tracker.update(now);
  scene.begin(now, dt);
  if (G && scr === 'play') {
    const g = G; g.t += dt;
    if (g.kind === 'form') { stepForm(g, now, dt); if (G === g) drawForm(g, now); }
    else { stepDuel(g, now, dt); if (G === g) { drawDuel(g, now, dt); hud(g); } }
    dots();
  } else { if (!demo) newDemo(); stepDemo(demo, now, dt); }
  if (scr === 'result' && cfg?.vs !== 'net' && tracker.stream) { const b = tracker.bodies[0]; raise = now - b.seen < 300 && b.f.overhead ? raise + dt : 0; if (raise > 2) { raise = 0; again(); } }
  scene.end(dt);
}
window.__taiji = { tracker, scene, launch, get G() { return G; }, get net() { return net; } };
newDemo(); requestAnimationFrame(frame);

if (/FBAN|FBAV|Instagram|Line\//.test(navigator.userAgent)) $('#inapp').hidden = false;
const room = new URLSearchParams(location.search).get('room');
if (/^\d{5}$/.test(room || '')) { lobby('按「加入」就能進入朋友的房間。'); $('#code').value = room; }
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
