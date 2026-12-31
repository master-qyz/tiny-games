// 街边小件都在进场时拼好。招牌沿用街上的文字材质，涂鸦用贴墙的小木片勾出猫脸。
import * as THREE from 'three';
import { box, cyl, ring, sphere, tube, quad, cachedGeo, taper } from '../art/kit.js';
import { textTex, texMat, fitText } from '../art/materials.js';
import { model } from '../art/gpt/index.js';
import { L } from '../i18n.js';
import { billboard } from '../art/city.js';
import { pegPerson, bin } from './setpieces.js';
import { build, models } from './wayModels.js';
import { MODEL } from './deco.js';
const cream='#fff0c9',red='#e23729',ink='#303342',teal='#1d6e72',gold='#ffb52d',mint='#85cec2',metal='#657a86',steel='#c6d4d3',oak='#935439',leaf='#599047',half=Math.PI/2;
const shops=[L('飞毛腿','FLEET FEET'),L('甜头蛋糕','SUGAR RUSH'),L('抱抱熊','BEAR HUG'),L('摸鱼水产','FRESH CATCH'),L('果然鲜','FRESH PICK'),L('衣冠楚楚','DRESS UP')];
function label(text,w,h,c,bg) {
  return new THREE.Mesh(cachedGeo('wayboard'+w,()=>quad(w,h)),texMat('wayboard'+text,()=>textTex(512,96,(g,a,b)=>{
    g.fillStyle=bg; g.fillRect(0,0,a,b); g.strokeStyle=c; g.lineWidth=4; g.strokeRect(6,6,a-12,b-12);
    fitText(g,text,a/2,b*.53,a-35,72,{color:c,stroke:c,sw:2,spacing:L(7,2)});
  }),{emissive:.42}));
}
function cat(B,C,O,k,x,y,z,r) {
  k.at({x,y,z,sx:r,sy:r,sz:r},()=>{
    O(0,0,0,.78,teal,1,.79,.05); O(0,-.02,.02,.66,gold,1,.79,.05);
    for(const d of [-1,1]) {
      k.add(cyl(.29,.025,.63,4,0),gold,'matte',{x:d*.43,y:.44,rz:-d*.31,sz:.09});
      B(d*.235,.085,.058,.108,.23,.026,ink,'satin',-d*.16); B(d*.152,-.226,.061,.33,.065,.027,ink,'satin',-d*.48);
      for(const q of [-1,1]) B(d*.694,-.106+q*.102,.059,.54,.053,.024,ink,'satin',d*q*.17);
    }
    O(0,-.083,.064,.087,red,1,.75,.22);
  });
}
function alley(i) {
  return build('alley'+i,(B,C,O,k)=>{
    // 两边门洞错开，空调、排烟管和梯子挂到车顶之上
    const paint=[teal,'#923b36','#31556a'][i];
    B(-2.4,1.47,.04,1.93,2.94,.14,ink); B(-2.4,1.44,.111,1.64,2.88,.072,paint);
    B(-2.4,2.13,.163,1.23,.89,.051,cream,'lit'); B(-2.4,2.13,.198,.076,.94,.07,oak);
    B(-1.83,1.06,.194,.078,.42,.11,gold); B(-2.4,3.03,.275,2.21,.18,.69,paint);
    C(-2.46,3.54,.36,.34,.22,ink,.172); O(-2.46,3.4,.369,.19,'#ffcd6c'); B(-2.46,3.35,.366,.268,.23,.26,cream,'glow');
    for(const y of [1.84,5.68,8.81]) for(const x of y<3?[1.88]:[-2.17,1.83]) {
      const on=((x>0)===(y>6))===!!i;
      B(x,y,.035,2.68,1.84,.19,cream); B(x,y,.151,2.41,1.61,.121,on?'#ffb468':'#25475d',on?'lit':'glassy');
      B(x,y,.226,.111,1.67,.082,oak); B(x,y+.32,.228,2.44,.073,.07,oak);
      B(x,y-.901,.21,2.86,.15,.421,cream); if(on) for(const d of [-1,1]) B(x+.975*d,y,.22,.32,1.6,.05,paint,'cloth');
    }
    for(const x of [-3.8,3.65]) { C(x,5.4,.119,.087,10.8,metal); for(const y of [1.36,4.68,7.25,9.86]) C(x,y,.119,.129,.15,ink); }
    if(!i) {
      for(const x of [-.69,.105]) B(x,6.6,.396,.089,7.34,.091,ink);
      for(let y=3.14;y<10;y+=.48) B(-.29,y,.4,.85,.059,.061,ink);
      for(const y of [4.26,7.43]) { B(-.9,y,.356,3.82,.127,.86,metal); B(-.9,y+.75,.743,3.78,.066,.069,ink);
        for(let x=-2.76;x<1.1;x+=.57) B(x,y+.385,.74,.057,.77,.062,ink); }
    } else {
      B(-.19,5.19,.326,1.36,.946,.658,steel);
      C(-.273,5.19,.659,.405,.065,ink,.405,half); C(-.273,5.19,.693,.338,.068,metal,.338,half);
      for(let j=0;j<4;j++) B(-.273,5.19,.738,.73,.041,.032,steel,'metal',j*.79);
      B(1.77,3.87,.42,.24,1.74,.96,i===1?'#dd324b':teal);
      for(const d of [-1,1]) for(let j=0;j<3;j++) k.add(ring(.156,.087,.054,9,0),j===1?gold:cream,'glow',{x:1.77+d*.123,y:3.41+j*.46,z:.565,rz:half});
      if(i===2) cat(B,C,O,k,-.33,1.54,.172,1.1);
      else for(let j=0;j<2;j++) { B(-.65+j*.56,1.8,.106,.52,1.13,.026,j?red:cream,'cloth',j?.08:-.13); B(-.65+j*.56,1.94,.129,.36,.35,.031,j?gold:red); }
    }
    if(i!==1) for(const [x,y] of [[2.88,.284],[2.29,.284],[2.748,.816]]) {
      B(x,y,.174,.56,.375,.548,'#c38b51','wood'); B(x,y,.369,.106,.548,.017,cream);
    }
  });
}
function line(i) {
  return build('wash'+i,(B,C,O,k)=>{
    k.add(tube([[-2.21,5.13,0],[0,4.81,0],[2.21,5.13,0]],.031,6,4),ink,'rubber');
    for(const d of i?[-1,0,1]:[-1,1]) {
      const c=[red,mint,'#f5965d','#7c83cb',gold][d+i*2+1],x=1.38*d,y=4.24+.126*Math.abs(d);
      B(x,y,0,.696,1.14,.064,c,'fabric',-.066*d); B(x,y+.33,0,1.18,.445,.07,c,'cloth',-.066*d);
      B(x,y-.275,.041,.664,.11,.024,cream,'cloth'); for(const j of [-1,1]) B(x+j*.25,y+.565,.049,.067,.196,.081,oak);
    }
  });
}
export const pieces={
  ...models, lane:()=>alley(0),kitchen:()=>alley(1),poster:()=>alley(2),line:()=>line(0),wash:()=>line(1),
  steam:()=>build('steam',(B,C,O)=>{O(0,.1,0,.146,steel);O(.072,.345,0,.202,cream);O(-.057,.559,0,.166,steel);}),
  shrub:MODEL.shrub,flowers:MODEL.planter,grass:MODEL.dry,pole:MODEL.pole,wire:MODEL.wire,guest:()=>pegPerson(0),watch:()=>pegPerson(2,true),
  pond:()=>build('pond',(B,C,O,k)=>{
    for(const [r,c,y] of [[8.2,'#bd965c',-.035],[7.9,'#5ab3aa',.028]]) k.add(cyl(r,r,.15,30,0),c,'glassy',{y,sx:1.69,sz:.8});
    for(let i=0;i<33;i++) B(Math.sin(i*2.47)*9,.12,Math.cos(i*.797)*3.43,.43+i%3*.42,.027,.097,i%3?mint:cream);
    for(const d of [-1,1]) k.at({x:d*4.61,y:.154,z:d*1.27,ry:d*.47},()=>{
      k.add(cyl(1.17,1.52,.57,12,.046),d>0?red:teal,'paint',{sx:1.57,y:.278,sz:.61});
      k.add(cyl(1.37,1.37,.132,12,0),cream,'satin',{sx:1.57,y:.549,sz:.59});
      C(0,2.13,0,.066,3.21,oak); k.add(taper(1.66,2.68,.109,.08,.044,0),cream,'cloth',{x:.826,y:2.13,rz:.5});
      k.add(taper(1.17,2.29,.1,.06,.042,0),d>0?gold:red,'cloth',{x:-.696,y:1.99,rz:-.436});
    });
  }),
  kite:()=>build('kite',(B,C,O,k)=>{
    k.add(tube([[0,1.22,.16],[1.51,4,0],[3.43,9.67,.1]],.021,6,4),ink,'cloth');
    B(3.43,9.62,0,1.737,1.737,.089,red,'cloth',.785); B(3.43,9.62,.063,1.18,1.18,.088,gold,'cloth',.785);
    for(let j=0;j<6;j++) B(3.43+.17*Math.sin(j),8.18-j*.342,0,.221,.42,.074,j%2?mint:red,'cloth',Math.cos(j)*.39);
  }),
  mountains:()=>build('hills',(B,C,O,k)=>{
    for(let j=-2;j<=2;j++) {
      const x=13*j; O(x,-4,-6,12,j%2?'#567852':'#7f9555',1.5,1.24+Math.sin(j*4)*.56,1.36);
      for(let i=-1;i<=1;i++) for(let h=0;h<2;h++) k.add(cyl(3.5,.07,7,7,0),h?'#407856':'#34694b','matte',{x:x+4*i,y:1.1+h*2+Math.cos(i+j),z:7+Math.sin(i*j)});
    }
  }),
  crop:()=>build('crop',(B,C,O,k)=>{
    for(let j=0;j<6;j++) {
      const x=-7.5+j*3;
      k.add(taper(1.6,.46,16,1.1,15,0),'#925733','wood',{x,y:.15});
      for(let i=0;i<7;i++) k.add(sphere(.62,5,3),j%2?'#86a646':leaf,'matte',{x,y:.586+.14*Math.sin(i+j),z:i*2.2-6.6,sz:1.81});
    }
  }),
  scare:()=>build('scare',(B,C,O)=>{
    C(0,1.42,0,.109,2.91,oak); B(0,1.97,0,2.97,.19,.17,oak);
    C(0,1.64,0,.584,1,red,.317); B(0,2.03,0,2.36,.34,.345,red,'cloth',-.07); O(0,2.55,0,.47,cream);
    C(0,2.93,0,.91,.097,gold); C(0,3.09,0,.52,.41,oak,.41); for(const d of [-1,1]) O(d*.16,2.612,.437,.068,ink);
  }),
  site:()=>build('steelwall',(B,C,O)=>{
    for(const x of [-5.94,-3,0,3,5.94]) B(x,1.37,.056,.12,2.74,.21,cream);
    for(const y of [.327,2.56]) B(0,y,.031,12,.215,.25,cream);
    B(0,.367,.198,11.86,.51,.182,ink);
    for(let x=-5.53;x<5.9;x+=.82) B(x,.376,.304,.42,.53,.061,gold,'satin',-.42);
    for(const x of [-4,4]) { B(x,2.81,.04,.417,.247,.37,ink); C(x,3.096,.04,.174,.34,'#ff5b20',.138); B(x,3.08,.04,.337,.18,.35,gold,'glow'); }
  }),
  works:()=>build('works',(B,C,O)=>{
    for(const x of [-5.9,5.9,0]) {
      for(const z of [-3,3]) B(x,6.53,z,.48,13.05,.51,steel);
      B(x,5.81,3.84,.146,11.64,.17,metal);
    }
    for(let j=0;j<3;j++) {
      const y=.24+j*3.74; B(0,y,0,12.81,.453,7.1,steel); B(0,y+2,3.71,12.44,3.24,.072,teal,'cloth');
      B(0,y+3.71,3.85,12.6,.193,.494,gold);
      for(const d of [-1,1]) for(const a of [-1,1]) B(d*3,y+2.01,3.86,6.99,.098,.088,mint,'metal',a*.52);
    }
    for(let x=-5.8;x<6;x+=1.15) B(x,5.73,3.762,.055,11.37,.04,mint);
    for(let y=.8;y<11.3;y+=.78) B(0,y,3.759,12.4,.057,.047,mint);
  }),
  shed:()=>build('shed',(B,C,O,k)=>{
    B(0,1.77,0,7.97,3.54,4.27,cream);B(0,3.6,0,8.39,.215,4.64,'#327aad');
    for(const x of [-2,0]) {B(x,1.79,2.156,1.52,1.26,.18,teal);B(x,1.79,2.25,.092,1.29,.076,cream);}
    B(2.08,1.32,2.15,1.48,2.65,.192,'#3586ae');
    for(let i=0;i<3;i++) k.add(ring(.63,.491,3.1,12,0),steel,'brushed',{x:i*.666-3,y:i%2?1.74:.63,z:4.07,rx:half});
  }),
  noodle:()=>new THREE.Mesh(cachedGeo('wayNoodle',()=>quad(.94,1.69)),texMat('wayNoodle',()=>textTex(96,160,g=>{
    g.fillStyle='#b5363c';g.fillRect(0,0,96,160);g.strokeStyle=gold;g.lineWidth=5;g.strokeRect(4,4,88,152);
    fitText(g,L('汤','HOT'),48,46,81,66,{color:cream});fitText(g,L('面','POT'),48,115,81,66,{color:cream});
  }),{emissive:.65})),
  ad:()=>billboard(L('吞金豪庭 · 即将开盘','GILT HEIGHTS · COMING SOON')),
  mural:()=>build('mural',(B,C,O,k)=>{
    cat(B,C,O,k,0,1.24,.082,1.49);
    for(const d of [-1,1]) for(let i=0;i<5;i++) B(d*(1.72+.59*i),1.18,.093,.45,.52+(i%3)*.515,.068,[teal,cream,red,gold,mint][i],'satin',d*.53);
  }),
  couch:()=>build('couch',(B,C,O,k)=>{
    k.add(box(2.76,.96,.45,.19),'#b05539','cloth',{y:.768,z:-.436});
    for(const d of [-1,1]) {
      k.add(box(1.17,.506,1,.161),'#d27544','cloth',{x:.57*d,y:.374});
      k.add(box(.32,.71,1.15,.14),'#a45132','cloth',{x:1.29*d,y:.568});
    }
  }),
  cart:()=>model('x_carts')?.root ?? bin(),
  foam:()=>build('foam',B=>{
    for(let i=0;i<9;i++) B(Math.sin(i*3.74)*.94,0,i-4,.18+.102*(i%4),.02,.08+i%2*.067,i%3?cream:mint,'warm');
  }),
  // 二楼有看客，顶棚中间镂空，扶梯正上方给腾空的车留出净高。
  balcony:()=>build('balcony',(B,C,O,k)=>{
    B(0,4.32,0,7.26,.41,2.84,cream); B(0,5.56,1.387,7.28,.136,.129,gold);
    B(0,4.27,1.42,7.28,.14,.091,gold,'warm');
    for(let i=-3;i<=3;i++) B(i,5.01,1.365,.072,1.01,.076,teal);
    for(const x of [-1.57,1.57]) {
      B(x,6.34,-.98,2.893,3.236,.224,'#42838d','glassy'); B(x,6.34,-.827,.1,3.31,.18,cream);
      B(x,7.32,-.834,2.99,.113,.145,cream); B(x,8.96,.946,2.36,.086,.75,cream,'glow');
    }
    B(0,9.37,0,7.36,.63,3.31,'#ffc17b'); B(-3.44,4.885,1.044,.41,9.78,.46,cream);
    k.add(cyl(.35,.438,.813,10,.04),teal,'satin',{x:-3.46,y:.414,z:1.16});
    for(let i=-1;i<=1;i++) O(-3.46+i*.317,1.124,1.16,.361,leaf,.764,1.35,.814);
  }),
  arch:()=>build('skylight',B=>{
    B(0,9.83,0,10.8,.336,.424,cream);
    for(const d of [-1,1]) {B(3.27*d,9.65,0,.232,.482,7.32,teal);B(3.261*d,9.41,0,.13,.093,7.32,cream,'glow');}
    for(const x of [-1.48,0,1.48]) B(x,9.91,0,.076,.147,7.32,steel);
  }),
  sale:()=>{
    const g=new THREE.Group();
    g.add(label(L('全场五折','50% OFF'),7.64,1.46,cream,'#cf2934'),build('sale',B=>{
      for(const d of [-1,1]) {
        B(0,.749*d,-.074,7.91,.096,.123,gold);
        B(3.44*d,1.56,-.082,.07,1.66,.093,teal);
      }
    }));
    return g;
  },
  plaza:()=>label(L('吞金百货','GILT PLAZA'),9.72,1.68,gold,'#343449'),
};
for(let i=0;i<shops.length;i++) pieces['label'+i]=()=>label(shops[i],3.4,.573,ink,cream);

