// 前鏡頭 + MediaPipe Pose。影像只在裝置上處理，不會上傳。
import { Body } from './body.js';

export class Tracker {
  constructor(video) {
    this.video = video; this.people = 1; this.bodies = [new Body(), new Body()];
    this.facing = 'user'; this.ready = false; this.lastTime = -1; this.cost = 0; this.model = null; this.count = 0;
  }
  async start(onStep = () => {}) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('nocam');
    onStep('開啟鏡頭');
    await this.openCamera();
    if (!this.lm) {
      onStep('載入姿勢辨識（第一次約 30 MB）');
      const V = await import('../vendor/mediapipe/vision_bundle.mjs');
      this.V = V;
      this.files = await V.FilesetResolver.forVisionTasks(new URL('../vendor/mediapipe', import.meta.url).href);
      await this.load('full');
    }
    this.ready = true;
  }
  async openCamera() {
    this.stop();
    const s = await navigator.mediaDevices.getUserMedia({ audio: false,
      video: { facingMode: this.facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
    this.stream = s; this.video.srcObject = s;
    await this.video.play();
  }
  stop() { this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; }
  async flip() { this.facing = this.facing === 'user' ? 'environment' : 'user'; await this.openCamera(); }
  async load(name) {
    const make = d => this.V.PoseLandmarker.createFromOptions(this.files, {
      baseOptions: { modelAssetPath: new URL(`../models/pose_landmarker_${name}.task`, import.meta.url).href, delegate: d },
      runningMode: 'VIDEO', numPoses: this.people, minPoseDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    let lm;
    try { lm = await make('GPU'); } catch { lm = await make('CPU'); }
    this.lm?.close(); this.lm = lm; this.model = name; this.cost = 0; this.count = 0;
  }
  async setPeople(n) {
    this.bodies.forEach(b => b.reset());
    if (n !== this.people) { this.people = n; if (this.lm) await this.lm.setOptions({ numPoses: n }); }
  }
  update(now) {
    const v = this.video;
    if (!this.ready || v.readyState < 2 || v.currentTime === this.lastTime || !this.stream) return;
    this.lastTime = v.currentTime;
    const t0 = performance.now();
    let r;
    try { r = this.lm.detectForVideo(v, now); } catch (e) { console.warn(e); return; }
    this.cost += (performance.now() - t0 - this.cost) * 0.1;
    // 舊機型跑不動就自動換成輕量模型
    if (++this.count > 60 && this.model === 'full' && this.cost > 60 && !this.swapping) {
      this.swapping = true; this.load('lite').catch(console.warn);
    }
    const mirror = this.facing === 'user';
    const cx = l => { const x = (l[23].x + l[24].x) / 2; return mirror ? 1 - x : x; };
    const found = r.landmarks.map((l, i) => ({ l, w: r.worldLandmarks[i], x: cx(l) })).filter(o => o.w);
    if (this.people === 1) {
      if (found[0]) this.bodies[0].feedCamera(found[0].w, found[0].l, now);
      return;
    }
    found.sort((a, b) => a.x - b.x);             // 畫面左邊的人 = 1P
    if (found.length >= 2 && found[1].x - found[0].x > 0.05) {
      found.slice(0, 2).forEach((o, i) => { this.bodies[i].feedCamera(o.w, o.l, now); this.bodies[i].cx = o.x; });
    } else if (found.length) {
      const o = found[0], [a, b] = this.bodies;
      const i = Math.abs(o.x - (a.cx ?? 0.25)) <= Math.abs(o.x - (b.cx ?? 0.75)) ? 0 : 1;
      this.bodies[i].feedCamera(o.w, o.l, now); this.bodies[i].cx = o.x;
    }
  }
}
