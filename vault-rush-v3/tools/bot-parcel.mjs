// 只跑逻辑。每一回按键各重跑一趟，只拿掉这次的效果，继续照同一套开法跑完。不同次的救回不能相加。
import assert from 'node:assert/strict';
import { roadlab } from './bots/roadlab.mjs';
import { CELLS } from './bot-wind.mjs';
import { fileURLToPath } from 'node:url';
const lab = await roadlab(fileURLToPath(new URL('..', import.meta.url))), N = +process.argv[2] || 8;
const sum = {}, rows = [], cells = ['1-1','1-4','1-8','2-4','3-2','4-2','5-2','6-2'];
async function run(o, skip = -1) {
  let n = 0, boxes = 0, at = 0, taken = 0;
  const uses = [], latest = {}, wrap = ({cur:E}) => {
    const A=E.api.parcel, use=A.use.bind(A), take=A.take.bind(A);
    boxes=A.boxes.length; assert.ok(boxes>=3 && boxes<=5);
    A.take=k=>{taken++; take(k);};
    A.use=k=>{
      if (n++ === skip) return;
      use(k); if (skip >= 0) return;
      const q = latest[k] = { k, t:E.t, cops:new Set(), out:new Set() }; uses.push(q);
    };
  };
  const each = skip >= 0 ? null : E => {
    if (E.over) return;
    const A=E.api.parcel;
    if (!at && E.van.s >= A.boxes[0].s) at = E.t;
    for (const p of E.police.list) {
      if (p.peel>0) latest.banana?.cops.add(p);
      if (p.sneeze>0) latest.pepper?.cops.add(p);
      if (A.flock && p.gooseStop) latest.goose?.cops.add(p);
      if (p.hopAt || A.flying && !p.wreck && p.mode !== 'parked' && Math.abs(p.s-E.van.s) < p.hl+E.van.hl && Math.abs(p.x-E.van.x)<p.hw+E.van.hw) latest.spring?.cops.add(p);
      if (A.magnet && p.metal === A.charge) latest.magnet?.cops.add(p);
    }
    for (const q of uses) if (E.t-q.t < 8) for (const p of q.cops) if (p.gone || p.wreck) q.out.add(p);
  };
  const r = await lab.trip({...o,wrap,each}); assert.ok(r.done); globalThis.__vr.cur.exit(); return {ok:r.ok,uses,boxes,at,taken};
}
for (const c of cells) {
  for (let i=1;i<=N;i++) {
    const o={...CELLS[c],skill:'normal',seed:i*7919+11}, {uses,ok,boxes,at,taken}=await run(o);
    rows.push({c,i,ok,boxes,at,taken,used:uses.length});
    for (const [j,q] of uses.entries()) {
      const a=sum[q.k] ||= {n:0,hit:0,out:0,save:0,reverse:0}; a.n++; a.hit+=q.cops.size; a.out+=q.out.size;
      const other = await run(o,j); if (ok && !other.ok) a.save++; if (!ok && other.ok) a.reverse++;
    }
  }
  console.log(c, JSON.stringify(sum));
}
console.log('趟、箱、捡、用、首箱最晚秒数',rows.length,...['boxes','taken','used'].map(k=>rows.reduce((n,r)=>n+r[k],0)), Math.max(...rows.map(r=>r.at)));
console.table(Object.fromEntries(Object.entries(sum).map(([k,a])=>[k,{...a,每件影响:+(a.hit/a.n).toFixed(2),每件甩掉:+(a.out/a.n).toFixed(2)}])));
