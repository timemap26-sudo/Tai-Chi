// node tests/noise.mjs — 模擬鏡頭深度雜訊：沒推不能得分，真的推要有效
import assert from 'node:assert';
import { Body } from '../js/body.js'; import { rig, STANCE, NJ } from '../js/rig.js';
import { Fighter, pushStep, detectAttack } from '../js/duel.js'; import { AI } from '../js/ai.js';
const MP = [0,7,8,11,12,13,14,15,16,19,20,23,24,25,26,27,28,31,32], DT = 1/30;
const gauss = () => Math.sqrt(-2*Math.log(1-Math.random()))*Math.cos(6.283*Math.random());
const wander = new Float32Array(NJ*3);
function camera(body, params, t) {
  const p = rig(params), w = Array.from({length:33}, () => ({x:0,y:0,z:0})), im = w.map(() => ({x:.5,y:.5,visibility:1}));
  for (let j=0;j<NJ;j++) { const n = a => { const i=j*3+a, s=a===2?1:.25; wander[i]+=-wander[i]*DT*1.5+gauss()*.055*s*Math.sqrt(DT); return p[i]+wander[i]+gauss()*.018*s; }; w[MP[j]]={x:n(0),y:-n(1),z:-n(2)}; }
  body.feedCamera(w, im, t);
}
const pose = (e, y=-.12) => ({...STANCE,h:.76,lh:[.14,y,.09+.39*e],rh:[-.14,y,.09+.39*e]});
const idle = { '雙手抬著不動': () => pose(.45), '手反覆放下再抬起': t => { const k=(1-Math.cos(t*2))/2; return pose(.1+.4*k, -.5+.38*k); }, '身體左右晃': t => ({...pose(.45),yaw:.18*Math.sin(t*2),side:.08*Math.sin(t*2)}), '手慢慢畫圈': t => pose(.45+.15*Math.sin(t*1.5), -.12+.08*Math.cos(t*1.5)) };
let bad = 0, tot = 0;
for (const lv of ['easy','normal']) for (const [n,fn] of Object.entries(idle)) {
  let score = 0, low = 1, atk = 0;
  for (let k=0;k<6;k++) { const A=new Fighter(new Body()),B=new Fighter(new Body()),ai=new AI(lv);
    for (let t=0;t<40;t+=DT) { camera(A.body,fn(t),t*1000); B.body.feedRig(ai.push(DT,B,A),DT,t*1000); if(t<1) continue; pushStep(A,B,t*1000,DT); pushStep(B,A,t*1000,DT); if(detectAttack(A,t*1000,DT)) atk++; low=Math.min(low,B.bal); if(B.bal<=0){score++;B.bal=1} if(A.bal<=0)A.bal=1; } }
  tot+=atk; console.log(score||atk>2?'FAIL':'ok  ',lv,n,`誤得分 ${score}、誤出招 ${atk}、對手最低 ${low.toFixed(2)}`); if(score||atk>2) bad++;
}
console.log(tot<=8?'ok  ':'FAIL', `誤出招共 ${tot} 次／32 分鐘`); if(tot>8)bad++;
{ let sum=0; for(let k=0;k<20;k++){ const A=new Fighter(new Body()),B=new Fighter(new Body()); for(let t=0;t<2.2;t+=DT){ const q=Math.min(1,Math.max(0,(t-1.2)/.45)); camera(A.body,pose(.2+.8*q),t*1000); B.body.feedRig(pose(.45),DT,t*1000); if(t>.6)pushStep(B,A,t*1000,DT); } sum+=1-B.bal; }
  console.log(sum/20>.15?'ok  ':'FAIL','真的推一次，平均推退',(sum/20*100).toFixed(0)+'%'); if(sum/20<=.15)bad++; }
{ let ok=0,N=40; const kinds={}; for(let k=0;k<N;k++){ const A=new Fighter(new Body()); let got=''; const both=k%2; for(let t=0;t<2.2;t+=DT){ const q=Math.min(1,Math.max(0,(t-1.4)/.28)), p=pose(.2), z=.09+.39*(.2+.8*q); p.rh=[-.14,-.05,z]; if(both)p.lh=[.14,-.05,z]; camera(A.body,p,t*1000); const a=detectAttack(A,t*1000,DT); if(a&&t>1.4)got=got||a.kind; } kinds[got]=(kinds[got]||0)+1; if(got)ok++; }
  console.log(ok/N>=.85?'ok  ':'FAIL','真的出掌抓到',(ok/N*100).toFixed(0)+'%',JSON.stringify(kinds)); if(ok/N<.85)bad++; }
assert.equal(bad,0);
