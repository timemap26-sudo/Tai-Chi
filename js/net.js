// WebRTC 點對點連線（PeerJS）。只傳骨架座標與分數，不傳影像。
import { NJ, clamp } from './rig.js';
const PREFIX = 'taiji-tuishou-v1-';
const FKEYS = ['eL','eR','e','vL','vR','v','yaw','yawV','sway','sink','speed','moved','drop','push','turn'];
const num = (v, a, b, d = 0) => typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : d;

function options() {                          // 測試用：?peer=埠號 → 本機信令伺服器
  const m = /[?&]peer=(\d+)/.exec(location.search);
  return m && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? { host: location.hostname, port: +m[1], path: '/', secure: false } : {};
}
let lib;
const loadLib = () => lib ??= new Promise((ok, no) => { if (window.Peer) return ok(); const s = document.createElement('script'); s.src = new URL('../vendor/peerjs.min.js', import.meta.url).href; s.onload = ok; s.onerror = () => { lib = null; no(new Error('lib')); }; document.head.append(s); });

export class Net {
  constructor(on) { this.on = on; this.host = false; this.dead = false; }
  async create(game) {
    await loadLib(); this.host = true; this.game = game;
    for (let i = 0; i < 4; i++) {
      this.code = String(10000 + crypto.getRandomValues(new Uint32Array(1))[0] % 90000);
      try { await this.open(PREFIX + this.code); break; } catch (e) { if (e.type !== 'unavailable-id' || i === 3) throw e; }
    }
    this.listen();
    this.peer.on('connection', c => {
      if (this.conn) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 500); }); return; }
      this.conn = c; this.wire(c, () => c.send({ t: 'hello', game: this.game }));
    });
    return this.code;
  }
  async join(code) {
    await loadLib(); this.code = code;
    await this.open(); this.listen();
    const c = this.conn = this.peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
    this.wire(c);
    this.timer = setTimeout(() => { if (!c.open) this.fail('連不上對方，請確認兩邊都有網路後再試一次。'); }, 20000);
  }
  open(id) {
    return new Promise((ok, no) => {
      const p = this.peer = id ? new Peer(id, options()) : new Peer(options()); let done = false;
      const to = setTimeout(() => { if (!done) { done = true; p.destroy(); no(new Error('timeout')); } }, 15000);
      p.on('open', () => { if (done) return; done = true; clearTimeout(to); ok(); });
      p.on('disconnected', () => { if (!this.dead && !p.destroyed && done) setTimeout(() => { try { if (!p.destroyed && p.disconnected) p.reconnect(); } catch {} }, 1500); });
      p.on('error', e => {
        if (!done) { done = true; clearTimeout(to); p.destroy(); no(e); }
        else if (e.type === 'peer-unavailable') this.fail('找不到這個房號，請和對方核對數字。');
        else if (!this.conn?.open && e.type !== 'network') this.fail('連線中斷了，請重新開房。');
      });
    });
  }
  wire(c, opened) {
    c.on('open', () => { clearTimeout(this.timer); this.last = performance.now(); this.hb = setInterval(() => this.send({ t: 'hb' }), 2000); opened?.(); if (this.host) this.on.start(this.game); });
    c.on('data', d => { this.last = performance.now(); if (!d || typeof d !== 'object') return;
      if (d.t === 'hello') this.on.start(d.game === 'spar' ? 'spar' : 'push');
      else if (d.t === 'full') this.fail('這個房間已經有兩個人了。');
      else this.on.data(d); });
    c.on('close', () => this.fail('對方離開了。'));
    c.on('error', () => this.fail('連線中斷了，請重新開房。'));
  }
  send(m) { if (this.conn?.open) this.conn.send(m); }
  // 語音：各自開關自己的麥克風，單向撥給對方
  async mic(on) {
    if (!on) { this.voice?.getTracks().forEach(t => t.stop()); this.call?.close(); this.voice = this.call = null; this.send({ t: 'mic', on: false }); return false; }
    const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
    if (this.dead || !this.conn?.open) { s.getTracks().forEach(t => t.stop()); return false; }
    this.voice = s; this.call = this.peer.call(this.conn.peer, s); this.send({ t: 'mic', on: true }); return true;
  }
  listen() {
    this.peer.on('call', c => {
      if (c.peer !== this.conn?.peer) return c.close();   // 只接目前對手的語音
      c.on('stream', s => { this.ear ??= new Audio(); this.ear.autoplay = true; this.ear.srcObject = s; this.ear.play().catch(() => {}); });
      c.answer();
    });
  }
  state(F, ready) {
    const f = {}; for (const k of FKEYS) f[k] = Math.round(F.f[k] * 1000) / 1000;
    this.send({ t: 's', p: Array.from(F.body.pose, v => Math.round(v * 500)), f, up: F.f.up, rd: ready,
      b: [F.bal, F.borrow, F.hp, F.qi, F.back, F.tip].map(v => Math.round(v * 1000) / 1000), hot: F.hot });
  }
  // 對方資料一律檢查型別與範圍
  apply(d, F) {
    if (Array.isArray(d.p) && d.p.length === NJ * 3) F.body.target = Float32Array.from(d.p, v => num(v, -1500, 1500) / 500);
    for (const k of FKEYS) F.body.f[k] = num(d.f?.[k], -20, 20);
    F.body.f.up = d.up === true; F.ready = d.rd === true;
    const b = Array.isArray(d.b) ? d.b : [];
    F.bal = num(b[0], 0, 1, 1); F.borrow = num(b[1], 0, 1); F.hp = num(b[2], 0, 100, 100); F.qi = num(b[3], 0, 1); F.back = num(b[4], 0, 1); F.tip = num(b[5], 0, 1);
    F.hot = ['L','R','B'].includes(d.hot) ? d.hot : null;
  }
  fail(msg) { if (this.dead) return; this.close(); this.on.end(msg); }
  close() { this.dead = true; clearTimeout(this.timer); clearInterval(this.hb); this.voice?.getTracks().forEach(t => t.stop()); if (this.ear) this.ear.srcObject = null; try { this.conn?.close(); } catch {} try { this.peer?.destroy(); } catch {} }
}
