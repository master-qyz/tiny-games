// 同一个打包版在正常和四倍 CPU 减速下各跑一次。用 --sourcemap hidden 构建可读回原函数位置。
// node tools/soak-compare.mjs --dist=dist --label=new [--q=high]
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { SourceMap } from 'node:module';
import { host, registry, openScene, cli } from './drive.mjs';
const a = cli(), dir = a.dist || 'dist', label = a.label || 'new', out = '../shots/', files = readdirSync(dir), map = files.find(f => /^index-.*\.js.map$/.test(f));
mkdirSync(out, { recursive: true });
const src = map && new SourceMap(JSON.parse(readFileSync(dir + '/' + map))), html = readFileSync(dir + '/index.html','utf8').split('<script type="module" crossorigin>')[0], line = html.split('\n').length - 1;
const top = {}, rows = [], hook = readFileSync('tools/gl-hook.js','utf8');
function collect(p) {
  for (const {callFrame:f, hitCount:n} of p.nodes) {
    if (!n || !f.url.includes('index.html')) continue;
    const u = src?.findEntry(f.lineNumber - line, f.columnNumber - (f.lineNumber === line ? html.split('\n').at(-1).length + 34 : 0));
    const k = (u?.originalSource?.split('/src/').pop()?.split('node_modules/').pop() || '') + ':' + (u?.originalLine + 1) + ' ' + (u?.name || f.functionName);
    top[k] = (top[k] || 0) + n;
  }
}
const H = await host({dist:dir});
try {
  for (const desk of (a.only ? [false] : [false,true])) {
    const g = await H.open({w:1180,h:820,touch:!desk,scale:desk?1:2,params:'debug&fresh&mode=free&noloop&norender&q=' + (desk?'high':a.q || 'auto'),init:hook}), p = g.page, c = await g.ctx.newCDPSession(p);
    await c.send('Profiler.enable'); await c.send('Performance.enable'); await p.evaluate(()=>{__vr.engine.frozen=true;__vr.engine.renderer.debug.checkShaderErrors=false;__vr.audio.unlock();});
    for (const s of await registry('scenes',desk?'bank.central.calm':a.only||'street.town,bank.central.calm,road.central,special.casino.hall')) {
      await openScene(p,s);
      if(s.id==='street.town'){ await p.evaluate(()=>{const v=__vr;v.cur.close(true);v.cur.cam.home();v.fast(2);});await p.waitForTimeout(750); }
      await g.shot(out+label+'-'+(desk?'pc':s.id)+'.jpg'); if(desk) break;
      console.log('截图完成',s.id);
      for (const rate of [1,4]) {
        await c.send('Emulation.setCPUThrottlingRate',{rate});
        const read = async()=>Object.fromEntries((await c.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
        const b = await read();
        const r = await p.evaluate(async()=>{
          const v=__vr,e=v.engine,R=e.renderer,i=R.info,gl=R.getContext(),px=new Uint8Array(4), stats=[];
          i.autoReset=false;
          for(let j=0;j<2;j++) {
            const t=performance.now(); for(let n=0;n<60;n++)v.step(1/60);
            const u=performance.now(); i.reset(); e.render(v.cur.scene,v.cur.camera,1/60); const d=performance.now();
            gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
            stats.push({update:(u-t)/60,render:d-u,full:performance.now()-u,calls:i.render.calls,tri:i.render.triangles});
            await new Promise(ok=>setTimeout(ok,0));
          }
          i.autoReset=true;
          return {level:e.level,coarse:e.coarse,pixels:e.pw*e.ph,stats,...__memo()};
        });
        const d = await read(); for(const k of ['TaskDuration','ScriptDuration','LayoutDuration','RecalcStyleDuration'])r[k]=(d[k]-b[k])*1000;
        rows.push({id:s.id,rate,...r}); console.log(s.id,rate,JSON.stringify(r)); writeFileSync(out+label+'.json',JSON.stringify(rows,null,2));
        await c.send('Emulation.setCPUThrottlingRate',{rate:1});
        if(rate===1){
          await c.send('Profiler.start');
          await p.evaluate(()=>{const v=__vr;for(let i=0;i<360;i++){v.step(1/60);if(i%180===0)v.engine.render(v.cur.scene,v.cur.camera,1/60);}});
          collect((await c.send('Profiler.stop')).profile);
          writeFileSync(out+label+'-cpu.txt',Object.entries(top).sort((a,b)=>b[1]-a[1]).slice(0,80).map(([k,n])=>n+' '+k).join('\n'));
        }
      }
    }
    if(g.errors.length)throw Error(g.errors[0]); await g.close();
  }
} finally {await H.close();}
