// 真模型优先，没装模型的模拟器沿用积木。鹅的不同姿势在进场时一次烘好。
import { Mesh, Group } from 'three';
import { fillLight } from './crossArt.js';
import { cashGeo, goldGeo, cashMat, goldMat } from '../art/loot.js';
import { carBumper } from './setpieces.js';
import { box, cyl, sphere, tube, torus, cachedMesh, quad } from '../art/kit.js';
import { model } from '../art/gpt/index.js';
import { PARCEL as K } from '../data/tune.js';
import { finish } from './goods.js';

const PI = Math.PI, paper = '#d88b40', tape = '#ffd489', ink = '#452115', red = '#ff273c', silver = '#e2f5ff', white = '#fff8e2';
const draft = {
  box(k) {
    k.add(box(1.5, 1.5, 1.5, .055), paper, 'matte', { y: .75 });
    k.add(box(.35, 1.51, 1.51, 0), tape, 'gloss', { y: .75 });
    for (let i = 0; i < 4; i++) k.at({ ry: PI * i / 2 }, () => {
      k.add(quad(1.17, 1.17), '#642370', 'paint', { y: .76, z: .76, rz: -.07 });
      k.add(tube([[-.27,.94,0],[-.22,1.09,0],[0,1.15,0],[.22,1.08,0],[.23,.9,0],[0,.73,0],[0,.61,0]], .09, 8, 4), white, 'glow', { z: .786 });
      k.add(cyl(.11,.11,.04,7,0), '#ffe422', 'hot', { y: .37, z: .79, rx: PI / 2 });
    });
    k.add(cyl(.15,.15,.02,8,0), ink, 'matte', { y: 1.51 });
    for (let i = -1; i <= 1; i++) k.add(cyl(.065,.065,.02,6,0), ink, 'matte', { x: i * .17, y: 1.51, z: .25 - Math.abs(i) * .07 });
  },
  scrap(k) { k.add(box(.56,.045,.65,0), paper, 'matte'); k.add(box(.15,.05,.66,0), tape); },
  banana(k) {
    for (let i = 0; i < 4; i++) k.at({ ry: i * PI / 2 }, () => {
      k.add(tube([[0,.24,0],[0,.095,.2],[0,.08,.36],[.015,.15,.5]], .092, 4, 5), '#ffca00','warm', { sx: 1.38, sy: .8 });
      k.add(box(.09,.045,.05,0), ink, 'matte', { y: .13, z: .5 });
    });
    k.add(cyl(.086,.16,.24,7,0), '#ffed34','warm',{ y: .25, rz: -.2 }); k.add(cyl(.082,.08,.05,7,0),ink,'matte',{ x:.03, y:.39 });
  },
  pepper(k) {
    k.add(cyl(.26,.34,.86,12), '#942827','gloss',{ y:.43 }); k.add(cyl(.32,.32,.42,12,0),white,'matte',{ y:.46 });
    k.add(cyl(.36,.34,.24,12), silver,'metal',{ y:.94 });
    for (let i = 0; i < 6; i++) k.add(cyl(.053,.053,.04,6,0),ink,'matte',{ y:1.06,x:.2*Math.cos(i*PI/3),z:.2*Math.sin(i*PI/3) });
    k.add(cyl(.145,.145,.04,9,0), ink,'satin',{ y:.46,z:-.32,rx:PI/2 });
  },
  spring(k) {
    k.add(cyl(.68,.68,.13,12,0), '#ef3425','paint',{ y:.065 });
    k.add(tube(Array.from({length:41},(_,i)=>[.51*Math.cos(i*.62),.12+i*.021,.51*Math.sin(i*.62)]),.085,48,6), '#ffbf23','lit');
    k.add(cyl(.62,.62,.1,12,0), silver,'metal',{ y:.95 });
  },
  magnet(k) {
    k.add(torus(.58,.225,7,14,PI),red,'paint',{ y:.61 });
    for (const x of [-.58,.58]) { k.add(cyl(.225,.225,.42,8,0),red,'paint',{ x,y:.42 }); k.add(cyl(.235,.235,.25,8,0),silver,'gloss',{ x,y:.125 }); }
  },
  cap(k) {
    k.add(cyl(.26,.26,.065,10,0),silver,'metal',{rx:PI/2}); k.add(cyl(.12,.12,.085,8,0), '#5c749a','paint',{rx:PI/2});
  },
};

function bird(up,peck=false,far=false) {
  const m = model(far ? 'r_goose_far' : 'r_goose',{cast:false});
  if (m) {
    // 脖子从胸前探出去，翅尖先向外再抬起。脚不参与投影，脚下用一片接触影。
    const n = m.nodes, a = K.art;
    n.neck.rotation.x = peck ? a.peck : up ? -a.neck : a.neck;
    if(up) {
      n.wingL.rotation.set(0,-a.flap/2,a.flap/2,'ZYX'); n.wingR.rotation.set(0,a.flap/2,-a.flap/2,'ZYX');
      n.legL.rotation.x = a.kick; n.legR.rotation.x = -a.kick;
    }
    return m.root;
  }
  return cachedMesh('r_goose' + +up, k => {
    const orange = '#ff8e15';
    k.add(sphere(.28,8,5),white,'satin',{ y:.44,sz:1.58 });
    k.add(tube([[0,.38,.14],[0,.68,.31],[0,.92,.24],[0,1.08,.34]],.104,5,6),white);
    k.add(sphere(.186,8,5),white,'satin',{y:1.08,z:.36});
    k.add(box(.23,.095,.3,.025),orange,'gloss',{y:1.05,z:.596});
    k.add(cyl(.14,.15,.096,8,0),red,'paint',{y:.69,z:.295});
    for (const d of [-1,1]) {
      k.add(sphere(.04,5,3),ink,'gloss',{x:d*.129,y:1.11,z:.485});
      k.add(box(.106,.029,.04,0),ink,'matte',{x:d*.124,y:1.168,z:.472,rz:d*.32});
      k.add(sphere(.16,6,4),'#f6e6cd','satin',{x:d*(up?.45:.243),y:up?.68:.476,z:-.08,sx:.44,sy:up?2:1,sz:up?1:1.9,rz:-d*(up?.92:.24)});
      k.add(box(.062,.19,.062,0),orange,'satin',{x:d*.12,y:.114}); k.add(box(.17,.045,.22,0),orange,'satin',{x:d*.12,y:.025,z:.058+d*.045});
    }
  });
}

// 后视镜总共才 88 像素高。保留鹅头、长脖子和橙脚，收起来的翅膀并进身体。
function flock() {
  const m = model('r_goose_far'); if(!m) return bird(false);
  const root = new Group(), neck = m.nodes.neck; neck.rotation.x = K.art.neck;
  root.add(neck,cachedMesh('r_mirrorBody',k=>{
    k.add(sphere(.25,6,4),'#fff1d6','fur',{y:.414,z:-.07,sz:1.91});
    for(const d of [-1,1]) {
      k.add(box(.074,.19,.07,0),'#ee7729','paint',{x:d*.103,y:.134});
      k.add(box(.166,.058,.32,0),'#ee7729','paint',{x:d*.125,y:.03,z:.097});
    }
  },{cast:false}));
  return root;
}

export function parcelArt(E) {
  const def = (id, n, make = () => model('r_' + id)?.root ?? cachedMesh('r_' + id, draft[id])) => E.dyn.def('r_' + id, make, n, { cast:false });
  // 箱子跟氮气瓶、修车包用同一套会发亮、扫光的材质，远近都一眼认得出。几何另拷一份，原模型下一趟还要用
  const shiny = root => { root.traverse(o=>{ if(o.isMesh) { o.geometry = o.geometry.clone(); finish(o,'box',E.obs.goods.time); } }); return root; };
  const box = def('box',K.boxes[1],()=>shiny(model('r_box')?.root ?? cachedMesh('r_box',draft.box))), banana = fillLight(def('banana',K.peel.n*K.hold),K.art.fill);
  const far = id => model('r_'+id+'_far')?.root, lowBox = far('box'), lowPeel = far('banana');
  if(lowBox) box.far = def('box_far',box.cap,()=>shiny(lowBox));
  if(lowPeel) banana.far = fillLight(def('banana_far',banana.cap,()=>lowPeel),K.art.fill);
  // 磁铁的宽边沿 Z，挂在车顶前先转到横向。不能转整个根节点，实例池取的是根的局部坐标。
  const magnet = def('magnet',1,()=>{
    const m = model('r_magnet'); if(!m) return cachedMesh('r_magnet',draft.magnet);
    m.nodes.body.rotation.y = PI/2; return m.root;
  });
  return {box,banana,magnet,scrap:def('scrap',K.pop.scraps), pepper:fillLight(def('pepper',1),K.art.fill), spring:def('spring',1),
    goose:def('goose',1,()=>bird(false)), flap:def('flap',1,()=>bird(true)), peck:def('peck',1,()=>bird(false,true)),
    row:def('row',K.goose.n,()=>bird(false,false,true)), wings:def('wings',K.goose.n,()=>bird(true,false,true)), flock:def('flock',K.goose.n,flock),
    // 借原来的钞票、金条、保险杠，只画在主镜头，不投影，不把回收的钱挡在后视镜前。
    bumper:def('bumper',K.magnet.parts/2,()=>{
      // 轮毂盖歪扣在保险杠上，两个零件一起飞，三辆警车合用一次绘制。
      const pair = new Group(), cap = cachedMesh('r_cap',draft.cap);
      cap.position.set(.6,.3,-.22); pair.add(carBumper(),cap); return pair;
    }), cash:def('cash', K.magnet.coins, () => new Mesh(cashGeo, cashMat)), gold:def('gold', K.magnet.coins, () => new Mesh(goldGeo, goldMat)) };
}
