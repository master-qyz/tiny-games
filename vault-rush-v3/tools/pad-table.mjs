// node tools/pad-table.mjs [改前文件名 改后文件名]，读取同目录的逐帧记录，导出对照表和采样明细。
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
const dir='../shots/'+(process.argv[4]||''),read=s=>JSON.parse(readFileSync(dir+s+'.json','utf8')),sum=a=>a.reduce((a,b)=>a+b,0),avg=a=>sum(a)/a.length;
const n=(v,p=2)=>Number(v.toFixed(p)),pct=(a,b)=>n(100*(a-b)/a,1),stat=(a,p)=>n(a.slice().sort((a,b)=>a-b)[Math.ceil(p*a.length)-1]);
const dim=s=>s.split('x').map(Number),px=([w,h])=>w*h;
function passes(c,r){
  // 后视镜嵌在场景绘制中途，回来接着往同一张图画。画布边界按实际尺寸裁掉 viewport 四舍五入多出来的像素。
  const list=c.passes.slice(),screen=r.size.join('x');list[list.length-1]=screen;
  if(r.id==='road'){
    const i=list.findIndex((s,i)=>i>0&&dim(s)[1]<dim(s)[0]/3&&list[i-1]===screen&&list[i+1]===screen);
    if(i>=0)list.splice(i+1,1);
  }
  return list;
}
const scene={street:'老街',corner:'信用社',central:'中央行',alarm:'八保安',road:'公路'};
function csv(name,lines){
  const cell=x=>typeof x==='string'?'"'+x.replaceAll('"','""')+'"':x;
  writeFileSync(dir+name+'.csv','\uFEFF'+lines.map(l=>l.map(cell).join(',')).join('\n')+'\n');
}
const rows=[['版本','场景','档','画布','更新p50','更新p95','渲染p50','渲染p95','合计p50','合计p95','GL总数','draw含multiDraw','uniform','bind不含帧缓冲','useProgram','enable/disable','bufferSubData','bindFramebuffer','clear','blit','texSubImage2D','其它调用','总像素','三角峰值','绘制峰值','全屏层','样式写平均','样式写峰值','改样式元素平均','改样式元素峰值','同步布局读总数','排版总次数','目标尺寸与出现帧数','全屏层样式','布局读取详情']],
  draws=[['版本','场景','档','物件/材质/编号','每帧平均绘制次数','单帧最多']],passesByFrame=[['版本','场景','档','帧','趟数','目标像素','解析次数','三角','绘制','GL','目标尺寸']],
  prof=[['版本','场景','档','排名','自耗时函数','打包文件行号','源码文件','自耗时采样数','占更新渲染采样%']],
  times=[['版本','场景','档','更新平均ms','渲染平均ms','总平均ms','总采样数','纯更新ms','遍历排序剔除ms','uniform与程序设置ms','骨骼ms','DOM脚本ms','其它渲染ms']],
  diff=[['场景','档','JS改前p50','JS改前p95','JS改后p50','JS改后p95','GL改前','GL改后','调用下降%','像素改前','像素改后','像素下降%','层数改前','层数改后','样式写峰值改前','样式写峰值改后','同步布局读改前','同步布局读改后']];
function sections(dist){
  let path='';return readFileSync(dist+'/index.html','utf8').split('\n').map(s=>{
    if(s.startsWith('// src/')||s.startsWith('// node_modules/'))path=s.slice(3);
    return path;
  });
}
const files=[sections('dist-before'),sections('dist')],before=new Map();
function record(r,v){
  const C=r.count,phase=r.times?.length && r.top,ss=phase?r.times[0].flatMap((_,i)=>[stat(r.times.map(t=>t[i]),.5),stat(r.times.map(t=>t[i]),.95)]):Array(6).fill(''),
    title=[v?'改后':'改前',scene[r.id],r.l],mean=f=>avg(C.map(f)),max=k=>Math.max(...C.map(q=>q[k])),gl=re=>mean(q=>sum(Object.entries(q.gl).map(([k,c])=>re.test(k)?c:0))),
    g=gl(/./),types=[/^(multiDraw|draw(Arrays|Elements|Range))/,/^uniform/,/^bind(?!Framebuffer)/,/^useProgram$/,/^(enable|disable)$/, /^bufferSubData$/,/^bindFramebuffer$/,/^clear$/,/^blitFramebuffer$/,/^texSubImage2D$/].map(gl),
    count={},pixels=mean(q=>{const a=passes(q,r),k=a.join(' + ');count[k]=(count[k]||0)+1;return sum(a.map(s=>px(dim(s))));}),reads=sum(Object.values(r.reads));
  rows.push([...title,r.size.join('x'),...ss,...[g,...types,g-sum(types)].map(x=>n(x)),Math.round(pixels),max('tri'),max('calls'),r.layers.length,n(mean(q=>q.styles)),max('styles'),n(mean(q=>q.elements)),max('elements'),reads,r.layouts,Object.entries(count).map(([k,v])=>v+' × ('+k+')').join(' / '),JSON.stringify(r.layers),JSON.stringify(r.reads)]);
  const names=new Set(C.flatMap(c=>Object.keys(c.draws)));
  for(const name of names)draws.push([...title,name,n(mean(q=>q.draws[name]||0),3),Math.max(...C.map(q=>q.draws[name]||0))]);
  C.forEach((c,i)=>{const a=passes(c,r);passesByFrame.push([...title,i+1,a.length,sum(a.map(s=>px(dim(s)))),c.resolve?.length||0,c.tri,c.calls,sum(Object.values(c.gl)),a.join(' + ')]);});
  if(phase){
    const s=sum(Object.values(r.cat)),meanJS=avg(r.times.map(a=>a[2]));
    times.push([...title,...[0,1,2].map(i=>n(avg(r.times.map(a=>a[i])))),s,...['update','tree','uniform','bones','dom','render'].map(k=>s?n(meanJS*(r.cat[k]||0)/s,3):'')]);
    r.top.forEach(([key,c],i)=>{const at=key.lastIndexOf('@'),line=+key.slice(at+1);prof.push([...title,i+1,key.slice(0,at),line,files[v][line-1]||'浏览器',c,n(c*100/s)]);});
  }
  const id=r.id+r.l;
  if(!v){before.set(id,{g,pixels,ss,l:r.layers.length,m:max('styles'),reads});return;}
  const a=before.get(id),dG=pct(a.g,g),dP=pct(a.pixels,pixels);
  diff.push([...title.slice(1),...a.ss.slice(-2),...ss.slice(-2),n(a.g),n(g),dG,Math.round(a.pixels),Math.round(pixels),dP,a.l,r.layers.length,a.m,max('styles'),a.reads,reads]);
  console.log(diff.at(-1).join(' '));
}
for(const [v,k] of [process.argv[2]||'base',process.argv[3]||'final'].entries()){
  const more=v?'extra-new':'extra-old',all=read(k);
  if(existsSync(dir+more+'.json'))all.push(...read(more));
  for(const r of all.sort((a,b)=>a.l-b.l))record(r,v);
}
csv('frames',rows);csv('profiles',prof);csv('phases',times);csv('comparison',diff);
csv('draws',draws);csv('passes',passesByFrame);
