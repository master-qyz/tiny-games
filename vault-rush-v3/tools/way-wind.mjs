// 用 bot-wind 原来的司机、存档和量表。每跑一趟就写一行，排队限时到了可以接着跑。
import {appendFileSync,existsSync,readFileSync} from 'node:fs';
import {trip,CELLS} from './bot-wind.mjs';
import {launch} from './drive.mjs';
process.env.VR_OFFLINE='1';
const [file,group='normal',subset]=process.argv.slice(2), done=new Set(), node=process.argv.includes('--node');
const count=flag=>Number(process.argv.find(a=>a.startsWith('--'+flag+'='))?.split('=')[1]);
if(existsSync(file)) for(const line of readFileSync(file,'utf8').trim().split('\n')) if(line) done.add(JSON.parse(line).key);
const lab=node?await (await import('./bots/roadlab.mjs')).roadlab(process.cwd()):null;
const G=node?null:await launch({params:'debug&fresh&q=low&noloop&norender',w:320,h:200});
try {
  if(!node) for(const f of ['core','road','gauge']) await G.page.addScriptTag({type:'module',content:readFileSync(new URL('./bots/'+f+'.js',import.meta.url),'utf8').replace("import { register } from './core.js';",'const { register } = globalThis.__bots;')});
  if(!node) await G.page.waitForFunction(()=>globalThis.__bots?.drivers.has('road') && globalThis.__gauge);
  for(const mode of group.split(',')) for(const cell of subset && !subset.startsWith('--')?subset.split(','):Object.keys(CELLS)) {
    const skill=mode==='good'?'good':'normal',items=mode!=='off',n=count(mode) || count('seeds') || 16;
    for(let i=1;i<=n;i++) {
      const seed=i*7919+11,key=mode+'_'+cell+'_'+i;
      if(done.has(key)) continue;
      const o={...CELLS[cell],seed,skill,items,sec:0};
      const r=await (lab?lab.trip(o):G.page.evaluate(trip,o));
      if(lab) globalThis.__vr.cur.exit();
      if(!r.done || r.errors.length || G?.errors.length) throw Error([key,...(G?.errors || []),...r.errors].join(' '));
      appendFileSync(file,JSON.stringify({key,mode,cell,seed,...r})+'\n');
    }
    console.log(mode,cell);
  }
} finally {await G?.close();}
