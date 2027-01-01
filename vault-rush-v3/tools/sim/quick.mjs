// 跑多局对照时让 Node 直接加载模拟页的模块，照原来的名单挂插件，略过样式和后台线程。
import { registerHooks } from 'node:module';
import { globSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
const root=new URL('../../',import.meta.url).href;
registerHooks({resolve(id,ctx,next) {
  return next(/^\/(src|tools)\//.test(id) ? root+id.slice(1) : id,ctx);
},load(url,ctx,next){
  if(!url.startsWith(root+'src/') && url!==root+'tools/sim/page.mjs') return next(url,ctx);
  const js=source=>({format:'module',source,shortCircuit:true});
  if(url.includes('.css') || url.includes('?worker')) return js('export default null');
  const file=fileURLToPath(url), path=dirname(file); let src=readFileSync(file,'utf8'), head='';
  if(url.endsWith('sim/page.mjs')) return js(src.replace('globalThis.__imp = (p) => server.ssrLoadModule(p);',`globalThis.__imp = p => import('${root}'+p.slice(1));`).replace("await server.ssrLoadModule('/src/main.js')","await __imp('/src/main.js')"));
  let n=0;
  src=src.replaceAll('import.meta.env.BASE_URL',"'/'").replace(/import\.meta\.glob\(([^,\[]+|\[[^\]]+\]), (\{[^}]*\})\)/g,(_,spec,opt)=>{
    const a=[].concat(JSON.parse(spec.replaceAll("'",'"'))), exclude=a.filter(x=>x[0]==='!').map(x=>x.slice(3));
    return '{'+globSync(a.filter(x=>x[0]!=='!'),{cwd:path,exclude}).sort().map(x=>{
      const id='__mod'+n++, k=JSON.stringify('./'+x); head+='import * as '+id+' from '+k+';\n'; return k+':'+id+(opt.includes("'default'")?'.default':'');
    }).join(',')+'}';
  });return js(head+src);
}});
