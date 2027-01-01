// 银行里的四件原物。铜锅只取锅身，锤子的握把、茶盘的盘心和蹦床的脚底都是原来的转轴。
import { Mesh, Matrix4, Vector3 } from 'three';
import { hammerProp, towerTray, trampoline } from '../../../art/kitWorld.js';
import { relicGeo } from '../../../art/relics.js';
import { toyMat } from '../../../art/materials.js';
import { Kit, box, cyl } from '../../../art/kit.js';
import { catPart } from '../../../art/characterCast.js';
import { B, REST } from '../../../art/characterKit.js';
import { PALS } from '../../../art/characterOutfit.js';
import { ROADKIT as K } from '../../../data/tune.js';

const PI = Math.PI, _m = new Matrix4(), _v = new Vector3(), _r = new Matrix4();
const props = { wok:() => new Mesh(relicGeo('pot'),toyMat), tray:() => towerTray(), hammer:hammerProp, tramp:trampoline };
// 老板探出半身。沿用街上的低模和骨位，进场时把两只手摆到握柄上，烘在一起。
function boss() {
  const k = new Kit();
  for (const part of ['head','vest','gloves']) catPart(k,{ part, P:PALS[0], street:true },0);
  for (let i=0,j=0;i<k.pos.length;i+=3,j+=4) {
    const b = k.si[j]; if (b < B.armL || b > B.handR) continue;
    const l = b < B.armR, pivot = REST[l ? B.armL : B.armR];
    _r.makeRotationY(l ? -.5 : .5).multiply(_m.makeRotationX(-1.52));
    _v.fromArray(k.pos,i); _v.y -= pivot[1]; _v.x -= pivot[0]; _v.applyMatrix4(_r); _v.y += pivot[1]; _v.x += pivot[0]; _v.toArray(k.pos,i);
    _v.fromArray(k.nor,i).applyMatrix4(_r).toArray(k.nor,i);
  }
  k.si = k.sw = null; return k.mesh();
}
function hatch() {
  const k = new Kit();
  k.add(cyl(.67,.69,.08,16,0),'#ffba25','paint'); k.add(cyl(.61,.61,.1,16,0),'#302332','rubber');
  k.add(box(1.12,.08,.44,.03),'#ffba25','paint',{y:.19,z:-.56,rx:1.22}); return k.mesh();
}
export function kitArt(E,id) {
  const def = (key,make) => E.dyn.def('rk_'+key,make,key==='boss' ? 2 : 1,{cast:false});
  const art = { prop:def(id,props[id]) };
  if (id === 'hammer' || id === 'wok') art.cat = def('boss',boss);
  if (id === 'hammer') art.hatch = def('hatch',hatch);
  return art;
}
export function driver(A, u, yaw) {
  const E = A.E, v = E.van, rear = A.kind === 'wok', top = A.roof, k = K.cat*u;
  const z = rear ? -v.hl : v.hl - 1.84, s = v.s + z*Math.cos(v.yaw), x = v.x + z*Math.sin(v.yaw), y = v.h + (rear ? top*.68 : top);
  if (!rear) E.dyn.put(A.art.hatch,s,x,y,v.yaw,0,0,u);
  E.dyn.put(A.art.cat,s,x,y-.69*k,yaw,0,0,k);
  if (!rear) {
    const t = K.hammer, pitch = (PI/2+t.pitch)*u;
    E.dyn.put(A.art.prop,s+.42*k*Math.cos(yaw),x+.42*k*Math.sin(yaw),y+.28*k,yaw,-pitch,0,t.size*u);
  }
}
export function cover(A,p) {
  const E = A.E, g = p.hull, w = K.wok, f = p.kind === 'truck' ? 1.35 : .35;
  const s = p.s+f*g.c, x = p.x+f*g.n, y = p.y+p.K.h;
  E.dyn.put(A.art.prop,s,x,y+w.lid,p.yaw,PI,.1*Math.sin(A.t*w.sway),w.size);
  const pool = E.storm.wip;
  for (let i=-1;i<=1;i+=2) {
    const r = i*.51, roll = Math.sin(A.t*w.wiper+i*.42)*1.25;
    E.dyn.put(pool,s+1.04*g.c-r*g.n,x+1.04*g.n+r*g.c,y-.47,p.yaw,-.25,roll,1.85);
  }
}
export function bed(A,s,x,y,u,sy,pitch) {
  const k = K.tramp.size*u;
  A.art.prop.push(A.E.track.matrix(_m,s,x,y,A.yaw,pitch,0,k,sy*u,k));
}
