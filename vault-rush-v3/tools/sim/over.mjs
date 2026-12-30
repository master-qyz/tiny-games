// 按同一手货、同一套底子只改车厢，做组内对数回归。车厢和车顶分别算路损，不改 ECO.base。
import { banks } from '../../src/data/places.js';
import { GEAR } from '../../src/data/gear.js';
import { makeRng } from '../../src/game/deal.js';
import { fairGear } from '../../src/game/eco.js';
import { haul, units } from './haul.mjs';
const rng = makeRng(20260), avg = a => a.reduce((x,y) => x+y,0)/a.length, log = Math.log;
let den = 0, old = 0, now = 0;
for (const p of banks()) {
  const U = await units(p.id,24);
  for (let j = 0; j < 160; j++) {
    const u = U[j%U.length], g = Object.fromEntries(Object.entries(GEAR).map(([k,v]) => [k, Math.floor(rng()*(v.max+1))]));
    const a = Array.from({length:GEAR.cargo.max+1},(_,cargo)=>haul(p.id,u,{...g,cargo},true));
    const mid = avg(a.map(q=>log(q.cap)));
    for (const q of a) { const x = log(q.cap)-mid; den += x*x; old += x*log(q.value); now += x*log(q.more); }
  }
  const ratios = [];
  for (let ch = 2; ch <= 6; ch++) {
    const a = U.map(u=>haul(p.id,u,fairGear(ch),true));
    ratios.push(+(avg(a.map(q=>q.more))/avg(a.map(q=>q.value))).toFixed(3));
  }
  console.log(p.id,ratios);
}
console.log('车位指数',old/den,now/den);
