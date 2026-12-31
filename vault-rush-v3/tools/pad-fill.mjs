// 诊断包外插桩。按着色器实际经过的纹理调用计数（一次硬件 PCF 算一次），不把所有条件分支都加上。
// 单采样 RGBA16F：不透明写取样数和材质号，透明逐层加上取样数和覆盖数。只量深度测试后可见像素，不能代表硬件指令数。
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {host,cli} from './drive.mjs';
import {setup} from './pad-scene.mjs';
const arg=cli(),H=await host({dist:arg.dist||'dist'}),rows=[];
const driver=readFileSync('tools/bots/bank.js','utf8').replace(/^import .*$/m,'const register=()=>{};').replace('export class Bot','globalThis.PadBot=class Bot');
// 以插桩前的 GLSL 估算算术量。展开宏，去掉未启用的分支，再从 main 沿调用逐次计数。
// 两侧运行时分支都计，循环只计一次，向量也算一个运算符。只用于比较数量级，不等同于 Metal 指令。
function estimate(src){
  const text=execFileSync('cpp',['-P','-undef','-nostdinc','-DGL_ES=1'],{input:src.replace(/^\s*#(?:version|extension|pragma|line).*$/gm,''),encoding:'utf8'});
  const funcs=new Map();
  for(const m of text.matchAll(/\b(?:void|float|int|vec[234]|mat[234]|bool)\s+(\w+)\s*\([^{};]*?\)\s*\{/g)){
    let i=m.index+m[0].length,j=i,d=1;
    while(d && j<text.length){if(text[j]==='{')d++;if(text[j]==='}')d--;j++;}
    const body=text.slice(i,j);
    if(!funcs.has(m[1])||funcs.get(m[1]).length<body.length)funcs.set(m[1],body);
  }
  function cost(name,path){
    if(!funcs.has(name)||path.includes(name))return 0;
    const body=funcs.get(name);
    let ops=(body.match(/[+*/-]|\b(?:dot|cross|mix|clamp|normalize|exp2?|smoothstep|max|min|pow|abs|fract|floor|ceil|sin|cos|length|sqrt|inversesqrt|reflect|step)\b/g)||[]).length;
    for(const m of body.matchAll(/\b(\w+)\s*\(/g))ops+=cost(m[1],[...path,name]);
    return ops;
  }
  return cost('main',[]);
}
function init(){
  let seed=17;Math.random=()=>((seed=seed*16807%2147483647)/2147483647);window.glMode=()=>{};
  const gl=WebGL2RenderingContext.prototype,source=gl.shaderSource,frag=new WeakMap(),make=gl.createShader;
  // three 链接后就标记删除着色器。诊断页留到按程序取回原始源码，随页面一起释放。
  gl.deleteShader=()=>{};
  gl.createShader=function(t){const s=make.call(this,t);if(t===this.FRAGMENT_SHADER)frag.set(s,"");return s;};
  gl.shaderSource=function(s,f){
    if(frag.has(s))frag.set(s,f);
    if(frag.has(s)&&f.includes('uniform PlayFrame')){
      const start=f.indexOf('uniform PlayFrame'),line=f.lastIndexOf('\n',start);
      let body=f.slice(line).replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g,'').replace(/void\s+main\s*\(/,'void playCount(');
      const calls=[...body.matchAll(/\b(?:texture(?:2D|Cube|Lod|Grad|2DGradEXT|2DLodEXT|Offset)?|texelFetch)\s*\(/g)];
      for(const m of calls.reverse()){
        let i=m.index+m[0].length,d=1;while(d&&i<body.length){if(body[i]==='(')d++;if(body[i]===')')d--;i++;}
        body=body.slice(0,m.index)+'(reads+=1.,'+body.slice(m.index,i)+')'+body.slice(i);
      }
      f=f.slice(0,line)+'\nfloat reads=0.; uniform float tagId;\n'+body+'\nvoid main(){playCount();gl_FragColor=vec4(reads,max(0.,tagId),float(tagId==-1.),float(tagId==-2.));}';
    }
    source.call(this,s,f);
  };
  window.coverage=async()=>{
    const E=__vr.engine,R=E.renderer,S=__vr.cur,G=R.getContext(),rt=E.post.rt,orig=R.renderBufferDirect,prog=R.state.useProgram;
    const w=417,h=597,n=w*h,buf=new Float32Array(4*n),table=[{name:'背景'}],mat=new Map(),tags=new WeakMap(),shaders=[];
    rt.samples=0;rt.texture.format=1023;rt.texture.type=1016;rt.setSize(w,h);E.shadowAge=Infinity;
    let entry,tag,old=0,oldSum=0,total=0,adds=0,alpha=0,opaque;
    const read=()=>{
      G.readPixels(0,0,w,h,G.RGBA,G.FLOAT,buf);
      let sum=0,a=0,b=0;
      for(let i=0;i<buf.length;i+=4){sum+=buf[i];a+=buf[i+2];b+=buf[i+3];}
      adds=a/n;alpha=b/n;total=sum/n;
    };
    function solids(){
      read();opaque=total;old=adds+alpha;oldSum=total;
      for(let i=0;i<buf.length;i+=4){const row=table[buf[i+1]];if(row){row.cover=(row.cover||0)+1/n;row.fetch=(row.fetch||0)+buf[i]/n;}}
    }
    R.state.useProgram=function(p){
      const changed=prog(p);
      if(entry){
        if(!tags.has(p)){
          const sh=G.getAttachedShaders(p)?.find(s=>frag.has(s));
          tags.set(p,{addr:G.getUniformLocation(p,'tagId'),key:shaders.push(frag.get(sh)||'')-1});
        }
        const {addr,key}=tags.get(p);entry.key=key;if(addr)G.uniform1f(addr,tag);
      }
      return changed;
    };
    R.renderBufferDirect=function(c,s,g,m,o,b){
      if(c!==S.camera||!m.colorWrite)return orig.call(this,c,s,g,m,o,b);
      const t=m.transparent||m.blending===2,add=m.blending===2||m.blendDst===201&&m.blending===5;
      const name=(o.name||o.parent?.name||o.type)+'/'+(m.name||m.type)+'/'+m.id;
      if(!mat.has(name)){mat.set(name,table.length);table.push({name,cover:0,fetch:0,mode:t?add?'加色':'透明':'实心'});}
      tag=t?add?-1:-2:mat.get(name);entry=table[mat.get(name)];
      if(t&&opaque===undefined)solids();
      const blend=m.blending,pre=m.premultipliedAlpha;
      if(t){m.blending=2;m.premultipliedAlpha=true;}
      orig.call(this,c,s,g,m,o,b);m.blending=blend;m.premultipliedAlpha=pre;
      if(t){read();entry.cover+=adds+alpha-old;entry.fetch+=total-oldSum;old=adds+alpha;oldSum=total;}
      entry=null;
    };
    // 背景清成零，保留原深度测试和 discard。后视镜只统计贴回主镜头的那一层。
    const clear=R.clear;
    R.clear=function(...a){clear.apply(this,a);if(R.getRenderTarget()===rt)G.clearBufferfv(G.COLOR,0,new Float32Array(4));};
    E.render(S.scene,S.camera,1/60);
    R.renderBufferDirect=orig;R.state.useProgram=prog;R.clear=clear;
    const err=G.getError();if(!E.fastPath||err||!total)throw Error('片元统计失败 '+E.safety.reason+' '+err+' '+total);
    return {shaders,opaque,total,adds,alpha,avg:total/(1+adds+alpha),table:table.filter(e=>e.cover).sort((a,b)=>b.cover-a.cover).map(e=>({...e,avg:e.fetch/e.cover}))};
  };
}
try{
  const g=await H.open({params:'debug&fresh&noloop&norender&mode=free&q=ultra',w:834,h:1194,touch:true,scale:2,init}),p=g.page;
  await p.evaluate('(()=>{'+driver+'\n})()');
  p.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log(m.text().slice(0,1600));});
  for(const id of (arg.list||'street,corner,central,alarm,road').split(',')){
    // 快进与 pad-frame 相同。量数时不摆拍，从第一帧就用诊断目标。
    await p.evaluate(setup,{id,l:'ultra',shot:true,fill:true});
    const q=await p.evaluate(()=>coverage()),cost=new Map();
    for(const e of q.table)if(e.key!=null){
      if(!cost.has(e.key))cost.set(e.key,estimate(q.shaders[e.key]));
      e.ops=cost.get(e.key);delete e.key;
    }
    delete q.shaders;rows.push({id,...q});
    console.log(id,q.opaque,q.avg,q.adds,q.alpha,q.table.slice(0,8),g.errors.slice(0,2));
    if(g.errors.length)process.exitCode=1;
    writeFileSync('../shots/'+(arg.out||'fill')+'.json',JSON.stringify(rows));
  }
  await g.close();
}finally{await H.close();}
