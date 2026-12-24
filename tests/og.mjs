// 產生 share/og.jpg（FB 預覽圖）。先在專案根目錄開靜態伺服器，再執行：node tests/og.mjs http://localhost:8123
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 });
p.on('pageerror', e => console.log(e.message));
await p.goto(process.argv[2] + '/'); await p.waitForTimeout(800);
await p.evaluate(async () => {
  const { Scene } = await import('./js/scene.js'), { rig, STANCE } = await import('./js/rig.js');
  document.body.innerHTML = '<canvas id="c" style="position:fixed;inset:0;width:100%;height:100%"></canvas><h1 style="position:fixed;left:52px;top:34px;font-size:128px;letter-spacing:.02em">太極<br>推手</h1><p style="position:fixed;left:58px;top:342px;font-size:31px;line-height:1.45;font-weight:600">站到 iPad 前面<br>用鏡頭過招</p><p style="position:fixed;left:58px;bottom:42px;font-size:25px;font-weight:600;background:#1c2624;color:#f4f6f1;padding:9px 18px">練拳・推手・對打・連線</p>';
  await document.fonts.ready; const s = new Scene(document.querySelector('#c'));
  Object.assign(s.cam, { az: 0.1, dist: 3.75, y: 0.93, x: -0.42 });
  const A = t => rig({ ...STANCE, h: 0.68, yaw: 0.12, lean: 0.24, lh: [0.13, 0.04 , 0.2 + 0.3 * t], rh: [-0.13, -0.04, 0.2 + 0.3 * t], lf: [0.12, 0.36, 0], rf: [-0.14, -0.4, 0] });
  const B = rig({ ...STANCE, h: 0.72, yaw: -0.3, lean: 0.1, lh: [0.42, -0.02, 0.34], rh: [-0.42, 0.2, -0.3], lf: [0.2, 0.52, 0.42], rf: [-0.16, 0.1, 0.1] });
  s.shake = 0; Math.random = (() => { let x = 7; return () => (x = x * 16807 % 2147483647) / 2147483647; })();
  let a, w;
  for (let i = 0; i <= 14; i++) { s.begin(1000, 0.016); const t = i / 14; a = s.figure('A', A(t), { x: -0.62 + 0.14 * t, face: 'R' }, 'dark', { heat: 1, hot: 'B' }); w = s.figure('B', B, { x: 0.52 + 0.4 * t, face: 'L', tip: 0.3 * t, y: 0.1 * t }, 'light'); }
  const m = { x: (a.hands.x + w.chest.x) / 2, y: a.hands.y };
  s.burst(m.x, m.y, 330, '181,56,42', 46); s.burst(m.x, m.y, 250, '20,30,28', 30); const cv = s.g; s.g = document.createElement('canvas').getContext('2d'); for (let i = 0; i < 22; i++) { s.fx.forEach(f => { f.life = f.ring ? 0.62 : 0.85; }); s.end(0.03); } s.g = cv; s.end(0.001);
  s.word('發', m.x + 6, m.y - 150, '#b5382a', 1.75); s.fx = s.fx.filter(f => f.text); s.fx[0].life = 0.88; s.end(0.001);
  s.bubble('風大喔，你自己倒的', a.head.x - 10, a.head.y - 62, true, 1); s.bubble('我是在讓你！', w.head.x + 14, w.head.y - 62, false, 1);
});
await p.waitForTimeout(300); await p.screenshot({ path: 'share/og.jpg', type: 'jpeg', quality: 88 }); await b.close();
