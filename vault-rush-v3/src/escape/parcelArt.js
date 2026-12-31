// 临时零件。正式模型到了直接顶上，鹅把收翅、展翅两种姿势分别烘进实例池。
import { Mesh } from 'three';
import { cashGeo, goldGeo, cashMat, goldMat } from '../art/loot.js';
import { carBumper } from './setpieces.js';
import { box, cyl, sphere, tube, torus, cachedMesh, quad } from '../art/kit.js';
import { model } from '../art/gpt/index.js';
import { PARCEL as K } from '../data/tune.js';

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
  flock(k) { // 后视镜里的一整队，脖子、扁嘴、领巾要看得见
    k.add(sphere(.31,6,4),white,'satin',{ y:.44,sz:1.5 });
    k.add(cyl(.11,.12,.6,5,0),white,'satin',{ y:.8,z:.23 });
    k.add(box(.34,.3,.35,0),white,'satin',{ y:1.11,z:.32 });
    k.add(box(.22,.1,.29,0),'#ff8e15','gloss',{ y:1.04,z:.59 });
    k.add(box(.28,.1,.26,0),red,'paint',{ y:.7,z:.24 });
  },
  cap(k) {
    k.add(cyl(.26,.26,.065,10,0),silver,'metal',{rx:PI/2}); k.add(cyl(.12,.12,.085,8,0), '#5c749a','paint',{rx:PI/2});
  },
};

function bird(up) {
  const m = model('r_goose');
  if (m) {
    const n = m.nodes;
    if (up) { if (n.wingL) n.wingL.rotation.z = 1.25; if (n.wingR) n.wingR.rotation.z = -1.25; if (n.legL) n.legL.rotation.x = .6; if (n.legR) n.legR.rotation.x = -.5; }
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

export function parcelArt(E) {
  const def = (id, n, make = () => model('r_' + id)?.root ?? cachedMesh('r_' + id, draft[id])) => E.dyn.def('r_' + id, make, n, { cast:false });
  return { box:def('box', K.boxes[1]), scrap:def('scrap', K.pop.scraps), banana:def('banana', K.peel.n * K.hold), pepper:def('pepper', 1), goose:def('goose', K.goose.n, () => bird(false)), flap:def('flap', K.goose.n, () => bird(true)), spring:def('spring', 1), magnet:def('magnet', 1), flock:def('flock', K.goose.n),
    // 借原来的钞票、金条、保险杠，只画在主镜头，不投影，不把回收的钱挡在后视镜前。
    cap:def('cap', K.magnet.parts / 2), bumper:def('bumper', K.magnet.parts / 2, carBumper), cash:def('cash', K.magnet.coins, () => new Mesh(cashGeo, cashMat)), gold:def('gold', K.magnet.coins, () => new Mesh(goldGeo, goldMat)) };
}
