// 用同一批司机、同样的货单算特殊地点收入。只量搬运，按平安到家结算，路上的损失不混进来。
import { launch } from './page.mjs';
import { loadBots } from '../drive.mjs';
const g = await launch({ params: 'debug&fresh&q=low&noloop&norender' }), places = ['casino','mansion','mint','port'];
try {
  await loadBots(g.page,['bank',...places]);
  for (const place of places) {
    if(process.argv.some(k=>k.startsWith('--place='))&&!process.argv.includes('--place='+place)) continue;
    let total = 0, drops = 0;
    for (let k = 0; k < +(process.argv[2] || 6); k++) {
      const q = await g.page.evaluate(async ({ place, seed, hit }) => {
        const { settle } = await import('/src/game/settle.js');
        await __vr.debug.start({ place, ch:6, tier:1, gear:'fair', first:false, seed });
        const S=__vr.cur;
        // 加压组每局第一次有货且脚边有空地时补一次正面重撞。之后不帮忙捡，让原司机自己走。
        if(hit) {
          const {spill}=await import('/src/heist/spill.js'), C=S.carry, P=S.player, update=C.update;
          C.update=function(dt) {
            update.call(this,dt);
            if(!this.spilled && (P.bag.length>=3 || P.held?.bars?.length || P.held?.kind==='sack')) spill(this,-Math.sin(P.yaw),-Math.cos(P.yaw),1);
          };
        }
        const r = __bots.run({ seed, skill:'normal', leave:'auto', max:260 });
        if (!r.ended || r.errors.length) throw new Error(JSON.stringify(r));
        S.run.escaped = !r.busted;
        return [settle(structuredClone(__vr.state.d), S.run).total, S.carry.spilled || 0, r.cargo, r.busted];
      }, { place, seed:5 + 17*k, hit:process.argv.includes('--hit') });
      console.log(place,k,...q); total += q[0]; drops += q[1];
    }
    console.log('合计',place,total,drops);
  }
  if (g.errors.length) throw new Error(g.errors.join('\n'));
} finally { await g.close(); }
