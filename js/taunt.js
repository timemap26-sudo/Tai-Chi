// 嗆聲：拳者依戰況互相喊話。連線時只傳「情境＋編號」，不傳文字。
export const LINES = {
  start: ['來，讓你三招', '今天公園這塊地是我的', '先說好，輸的請喝豆漿', '你暖身了沒？別閃到腰', '我阿嬤都比你會蹲馬步'],
  score: ['站穩一點嘛', '這叫四兩撥千斤，學著點', '地板涼不涼？', '承讓承讓，你也太好推', '風大喔，你自己倒的'],
  dodge: ['打不到，打不到', '你在搧風嗎？', '太慢了，我茶都泡好了', '化掉囉，謝謝你的力氣'],
  hit: ['有感覺了吧', '這一下算你便宜', '呼，手有點癢', '別發呆啊'],
  hurt: ['哎唷，蚊子咬我？', '只有這樣？', '剛剛那下不算', '我是在讓你'],
  lose: ['等等，我鞋帶鬆了', '剛剛是鏡頭沒對好', '再來，我還沒認真', '你偷吃菠菜喔'],
  win: ['回去再練三年', '豆漿記得加蛋', '明天早上六點，公園見'],
};
export class Taunts {
  constructor() { this.last = [-9e9, -9e9]; this.any = -9e9; this.prev = {}; this.show = [null, null]; }
  // 避免一直講：同一人隔 5 秒、任何人隔 2.6 秒；勝負的話一定講
  pick(i, kind, now) {
    const must = kind === 'win' || kind === 'score' || kind === 'start';
    if (!must && (now - this.last[i] < 5000 || now - this.any < 2600)) return null;
    let n; const L = LINES[kind]; do n = Math.random() * L.length | 0; while (L.length > 1 && n === this.prev[kind]);
    this.prev[kind] = n; return n;
  }
  put(i, kind, n, now) { this.last[i] = this.any = now; const text = LINES[kind][n]; this.show[i] = { text, at: now }; return text; }
}
