// 两种选择用同一批种子。只给司机一个去向，照常打方向。每帧检查整车外接盒和分隔带的距离。
import {appendFileSync,existsSync,readFileSync} from 'node:fs';
import {roadlab} from './bots/roadlab.mjs';
import {CELLS} from './bot-wind.mjs';
const lab=await roadlab(process.cwd()), n=+(process.argv[2] || 20);
const file=process.argv[3], prev=new Set();
if(file && existsSync(file)) for(const line of readFileSync(file,'utf8').split('\n')) if(line) { const {cell,seed,short}=JSON.parse(line); prev.add([cell,seed,short].join()); }
const cells=['1-2','1-4','1-8','2-1','2-4','3-2','4-2','5-2','6-2'];
for(let i=1;i<=n;i++) for(let bank=0;bank<6;bank++) for(const short of [true,false]) {
  const cell=cells[bank>1 ? bank+3 : bank ? 3+i%2 : i%3], seed=i*7919+11;
  if(prev.has([cell,seed,short].join())) continue;
  let road=0,split=0,stuck=0,wall=0,slow=0,last=0,side,kind,merge=0,choice=0;
  const r=await lab.trip({...CELLS[cell],seed,skill:'normal',wrap(V) {
    const w=V.cur.ways; if(!w.active) throw Error('没岔路 '+cell);
    side=w.prefer=short?w.fast:-w.fast;
  },each(g){
    const v=g.van,s=v.s,w=g.ways,dt=g.t-last; last=g.t;
    if(g.over) return;
    if(w.has(s)) {
      road+=dt;
      if(w.fork(s)) {
        split+=dt; choice ||= w.chosen; kind ||= w.own(s).kind;
        if(v.x*choice<0) wall++;
      }
      if(w.warned) merge=1;
      const h=v.hull,q=w.bounds(s,w.chosen);
      if(h.x-h.ex<q.lo-.01 || h.x+h.ex>q.hi+.01) wall++;
      slow=v.v<2 ? slow+dt : 0; stuck=Math.max(stuck,slow);
    }
  }});
  // 正好与 bot-wind 默认的种子选边一致时，这一趟同时留给十格对照。
  if(process.argv[4] && short===!!(seed&1) && i<=16) {
    if(!r.done || r.errors.length) throw Error('没开完 '+cell);
    appendFileSync(process.argv[4],JSON.stringify({key:'normal_'+cell+'_'+i,mode:'normal',cell,seed,...r})+'\n');
  }
  console.log(JSON.stringify({cell,seed,short,side,choice,kind,merge,T:r.T,ok:r.ok,why:r.why,done:r.done,hurt:r.hurt,road,split,stuck,wall}));
  globalThis.__vr.cur.exit();
}
