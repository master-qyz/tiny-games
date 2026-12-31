// 道旁小景。沿用玩具材料和街上的木偶，长墙和路面在 waySurface 里。底面居中，正面朝 +Z。
import { cachedMesh, box, cyl, ring, sphere, taper, tube } from '../art/kit.js';
import { model } from '../art/gpt/index.js';
import { bin, pegPerson } from './setpieces.js';
const cream='#fff2c7', ink='#332f3b', red='#ed4432', sea='#238781', sun='#ffbc25', mint='#87e4cf', steel='#71818c', oak='#975036';
// 只缓存初稿的几何体。实例池按场景建，交给美术的模型仍从模型库取。
export const build=(key,fn)=>cachedMesh('road_way_'+key,k=>{
  const cube=(x,y,z,w,h,d,c,m='satin',rz=0,rx=0)=>k.add(box(w,h,d,0),c,m,{x,y,z,rz,rx});
  const tube=(x,y,z,r,h,c,b=r,rx=0)=>k.add(cyl(r,b,h,9,0),c,'satin',{x,y,z,rx});
  const ball=(x,y,z,r,c,sx=1,sy=1,sz=1)=>k.add(sphere(r,8,5),c,'satin',{x,y,z,sx,sy,sz});
  fn(cube,tube,ball,k);
},{cast:false});
const animal=kind=>build(kind,(B,C,O,k)=>{
  const cat=kind==='cat', duck=kind==='duck', c=cat?'#e78334':duck?'#ffd434':cream;
  O(0,.38,0,.42,c,.88,.87,1.4); O(0,.72,.33,.33,c,1.16,1,1);
  B(0,.65,.65,cat?.15:.34,.14,.22,cat?'#ff9390':'#ef7619');
  for(const d of [-1,1]) {
    B(d*.14,.79,.61,.08,.1,.07,ink);
    B(d*.15,.09,.03,.16,.18,.32,cat?cream:'#eb7d24');
    if(cat) k.add(taper(.22,.32,.2,.025,.025,0),oak,'satin',{x:d*.22,y:1,z:.31});
    else O(d*.3,.42,0,.21,cream,.7,1,1.7);
  }
  if(cat) B(0,.57,-.55,.11,.82,.13,oak,'fur',0,-.47);
  else if(!duck) { O(0,1.04,.3,.17,red); O(0,.57,.56,.13,red); }
});
export const models={
  bin, cat:()=>model('w_cat')?.root ?? animal('cat'), duck:()=>model('w_duck')?.root ?? animal('duck'), chicken:()=>model('w_hen')?.root ?? animal('chicken'),
  person:()=>pegPerson(1,true),
  // 岔口不能只露出一条薄墙，给街角包上店面，隔离带做成向两边指的岗亭。
  block:()=>build('block',B=>{
    B(0,5.38,0,7.9,10.84,7.92,'#c36d44'); B(0,10.77,0,8.14,.48,8.08,cream);
    B(0,11.42,.4,7.12,.94,5.4,oak); B(2.1,12,.4,1.24,.88,2,steel);
    for(const x of [-2.19,1.85]) {
      B(x,1.6,-4,3.26,3.2,.24,ink); B(x,1.84,-4.16,2.91,2.36,.12,mint,'lit'); B(x,1.8,-4.27,.17,2.74,.12,cream);
      for(const y of [5.55,8.75]) {
        B(x,y,-4.06,2.63,1.98,.26,cream); B(x,y,-4.23,2.28,1.69,.11,'#30566a'); B(x,y,-4.31,.13,1.85,.07,cream);
        B(x,y-.99,-4.35,2.92,.24,.55,oak);
      }
    }
    for(let i=0;i<10;i++) B(-3.51+i*.78,3.5,-4.39,.78,.52,1.35,i%2?cream:red,'satin',0,-.29);
  }),
  tip:()=>build('tip',(B,C,O)=>{
    B(0,3,0,1.44,6,1.55,ink); B(0,5.7,0,1.59,.26,1.8,sun);
    for(const d of [-1,1]) {
      B(0,3.1,d*.78,1.51,4.9,.12,red);
      for(let k=0;k<4;k++) for(const side of [-1,1]) B(side*.36,1.25+k*1.08,d*.86,.89,.34,.09,cream,'lit',side*.54);
    }
    C(0,6.37,0,.094,.88,steel); O(0,6.96,0,.48,sun);
  }),
  sheet:()=>build('sheet',B=>{ B(0,0,0,2.15,3,.06,cream,'fabric'); for(const y of [-1.38,1.38]) B(0,y,-.04,2.16,.14,.03,red); }),
  step:()=>build('step',B=>{ B(0,.07,0,4.26,.14,1.32,steel); B(0,.15,-.55,4.24,.03,.2,sun); }),
  dirt:()=>build('dirt',(B,C,O)=>{
    for(const x of [-3,0,3]) B(x,.84,0,.24,1.8,.24,oak,'wood');
    for(const y of [.52,1.35]) B(0,y,0,8,.23,.22,'#edc987','wood');
    B(2.66,1.74,0,.42,.14,.36,cream); B(-3,1.74,0,.42,.14,.36,cream);
  }),
  gate:()=>build('gate',B=>{
    B(0,.8,0,.1,1.6,.09,oak); B(1,.8,0,2.35,.16,.1,sun,'wood',.51);
    for(const y of [.33,1.38]) B(1,y,0,2,.26,.15,cream,'wood');
    B(1.88,.85,0,.17,1.65,.17,red);
  }),
  mud:()=>build('mud',(B,C,O,k)=>{ k.add(cyl(1.5,1.4,.04,12,0),'#704533','glassy',{sz:1.45}); B(-.4,.03,.5,1,.022,.14,'#f5ba72'); }),
  hay:()=>model('w_bale')?.root ?? build('hay',B=>{ B(0,.64,0,1.65,1.3,1.1,sun,'wood'); for(const x of [-.53,.53]) B(x,.65,0,.13,1.36,1.16,oak); }),
  bench:()=>build('bench',B=>{
    for(const d of [-1,1]) { B(d*.8,.44,-.32,.12,.96,.14,ink); B(d*.8,.24,.28,.12,.48,.14,ink); }
    B(0,.51,0,2.14,.17,.84,'#da7236','wood'); B(0,.96,-.32,2.16,.5,.14,'#ffab32','wood');
  }),
  picnic:()=>build('picnic',(B,C,O)=>{
    for(let i=0;i<4;i++) for(let j=0;j<4;j++) B(i*.6-.9,.04,j*.6-.9,.6,.04,.6,(i+j)&1?red:cream);
    B(.65,.29,0,.64,.5,.57,oak,'wood'); O(.5,.64,0,.22,sun); O(.74,.6,0,.2,red);
  }),
  fountain:()=>build('fountain',(B,C,O,k)=>{
    for(const [y,r,h,c] of [[.22,2.51,.44,cream],[.47,2.61,.18,sun],[.61,2.38,.18,'#52b8c3'],[1.25,.39,1.2,cream],[1.94,1.24,.19,sun],[2.2,.234,.56,cream]]) k.add(cyl(r,r,h,20,.045),c,'satin',{y});
    k.add(ring(2.6,2.35,.33,24,.05),cream,'satin',{y:.68}); k.add(cyl(.46,1.25,.62,20,.046),cream,'satin',{y:1.62});
    for(let i=0;i<8;i++) {
      const a=i*Math.PI/4;
      k.add(tube([[.61,1.98,0],[1.36,2.06,0],[1.71,1.68,0],[1.84,.66,0]],.067,7,5),'#88edfa','lit',{ry:a});
      k.add(sphere(.208,7,4),'#ade9f5','lit',{x:Math.cos(a)*1.84,z:-Math.sin(a)*1.84,y:.711,sy:.56});
    }
    O(0,2.61,0,.45,sun);
    for(const d of [-1,1]) k.add(cyl(.168,.02,.373,6,0),sun,'satin',{x:d*.249,y:3.024,rz:-d*.33});
    for(const d of [-1,1]) k.add(sphere(.048,6,4),ink,'satin',{x:d*.163,y:2.631,z:-.406});
  }),
  carousel:()=>model('w_round')?.root ?? build('carousel',(B,C,O,k)=>{
    C(0,.31,0,3.75,.62,red); C(0,.66,0,3.7,.14,sun); C(0,2.6,0,.67,4,sea);
    C(0,4.7,0,4.1,1.88,red,.43); C(0,3.8,0,4.14,.24,sun); O(0,5.96,0,.45,sun);
    for(let i=0;i<8;i++) {
      const a=i*Math.PI/4, x=2.84*Math.cos(a), z=2.84*Math.sin(a);
      C(x,2.2,z,.055,3.25,cream); O(x,1.72,z,.53,i%2?mint:cream,1.4,1,.75); O(x+.48,2.2,z,.37,sun);
      for(const d of [-1,1]) B(x+d*.36,1.26,z,.16,.58,.16,cream);
      k.add(box(.55,4.36,.16,0),cream,'lit',{x:2.25*Math.cos(a),z:2.25*Math.sin(a),y:4.86,ry:-a,rz:1.11});
    }
  }),
  rail:()=>build('rail',B=>{ for(const x of [-2.8,0,2.8]) B(x,.65,0,.2,1.38,.2,oak,'wood'); B(0,1.14,0,6,.27,.28,'#ffcd7e','wood'); }),
  pipe:()=>build('pipe',(B,C,O,k)=>{
    for(const z of [-3,0,3]) k.add(ring(3.39,3.08,3,16,0),z?steel:'#a4aeaa','satin',{rx:Math.PI/2,y:1.8,z});
    for(const z of [-4.5,4.5]) k.add(ring(3.44,3.08,.25,16,0),sun,'satin',{rx:Math.PI/2,y:1.8,z});
  }),
  load:()=>model('w_bundle')?.root ?? build('load',(B,C,O,k)=>{
    for(const x of [-.56,0,.56]) for(const y of [0,.56]) k.add(ring(.31,.21,5.8,8,0),'#64758c','brushed',{x,y:y+.36,rx:Math.PI/2});
    for(const d of [-1,1]) B(0,.61,d*1.83,1.85,1.32,.26,red);
  }),
  rope:()=>build('rope',B=>{ for(const d of [-1,1]) B(0,-.5,d*1.8,.073,1,.073,ink); }),
  river:()=>build('river',(B,C,O,k)=>{
    k.add(ring(1.4,1.11,1.24,14,0),steel,'satin',{rx:Math.PI/2,y:2.6}); C(0,2.6,.36,1.14,.16,ink,1.14,Math.PI/2);
    for(let x=-.72;x<1;x+=.36) B(x,2.6,.54,.1,1.9,.1,steel);
    B(0,4.2,0,8,.26,.42,cream);
  }),
  pier:()=>build('pier',(B,C)=>{
    for(const x of [-1,1]) { B(x,4,0,.32,8,2,steel); B(x,1,0,.34,.46,2.07,sun); B(x,2,0,.34,.46,2.07,red); }
    B(0,8,0,5.66,.9,5,steel); B(0,8.65,0,5.7,.46,5,cream);
    for(const d of [-1,1]) {
      for(const z of [-2.29,2.29]) {
        B(0,9.72,z,5.69,.16,.13,sea);
        for(let x=-2.8;x<2.81;x+=.27) B(x,9.24,z,.027,1,.12,sea);
      }
      B(2.55*d,5.7,0,.42,4.4,4.7,steel); B(d*1.01,7.1,0,.59,.8,2.65,cream);
    }
  }),
  mall:()=>model('w_shop')?.root ?? build('mall',(B,C,O,k)=>{
    B(0,2,0,6.8,3.6,.23,'#195169'); B(0,5.7,.1,6.6,2.8,.15,'#47afbc');
    for(const x of [-3.46,3.46]) B(x,4.6,.28,.33,9.2,.65,cream);
    for(let i=0;i<9;i++) B(-2.96+i*.74,3.61,.54,.74,.48,1.14,i&1?red:cream,'satin',0,.17);
    for(const x of [-1.6,1.6]) {
      B(x,.28,.5,1.5,.46,.85,cream); B(x,1.12,.59,.24,1.34,.31,cream);
      k.add(taper(1.12,1.21,.54,.52,.44,0),x<0?red:sun,'fabric',{x,y:1.66,z:.55});
      O(x,2.59,.56,.34,cream);
    }
    B(0,6.2,.65,2.3,3.54,.14,red,'lit');
    for(const d of [-1,1]) k.add(ring(.37,.16,.08,9,0),cream,'warm',{x:d*.49,y:6.3+d*.63,z:.77,rx:Math.PI/2});
    B(0,6.3,.75,.2,2.22,.1,cream,'warm',.63);
  }),
  glass:()=>build('glass',B=>{
    for(const d of [-1,1]) {
      B(d*.25,2.4,0,.495,4.8,.08,'#80d6e2','glassy');
      B(d*.225,2.35,-.08,.021,5,.04,cream,'lit',-.051);
      B(d*.02,1.85,-.18,.012,.94,.26,sun);
    }
    B(0,1.52,-.11,1,.23,.08,red);
  }),
  portal:()=>build('portal',B=>{
    B(0,7.78,0,15.13,4.48,.86,cream); B(0,6.57,-.559,10.02,1.98,.57,ink);
    for(const d of [-1,1]) {
      B(d*6.36,2.89,0,2.31,5.78,.915,sea); B(d*6.36,2.616,-.485,1.45,3.682,.13,mint,'lit');
      B(d*6.36,2.61,-.579,.116,3.681,.058,sun);
    }
    for(let i=-4;i<=4;i++) B(i*1.55,8.81,-.486,1.33,1.496,.136,i%2?mint:sea,'glassy');
    B(0,5.2,0,11.2,.94,1.4,red); B(0,4.78,0,10.6,.14,1.6,cream,'glow');
    for(const d of [-1,1]) B(d*5.23,2.55,0,.35,5.1,.85,mint);
  }),
  stairs:()=>model('w_stairs')?.root ?? build('stairs',B=>{
    for(const d of [-1,1]) { B(d*2.23,1.35,0,.17,1,7.76,mint,'satin',0,-.2); B(d*2.23,1.94,0,.26,.16,7.76,ink,'satin',0,-.2); }
    for(let i=0;i<13;i++) B(0,.08+i*.118,-3.55+i*.59,4.34,.14,.12,cream);
  }),
};
