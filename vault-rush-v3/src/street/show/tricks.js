// 老街的两件小道具。空口袋借原本端面的时间，剪彩和落布同时走。
import * as THREE from 'three';
import { STAND as POST } from '../../data/tune/neighbours.js';
import { box, cachedMesh, sphere, torus } from '../../art/kit.js';
import { GAG } from '../../data/tune/gags.js';
import { pickGag } from '../../game/gags.js';
import { clamp, smooth } from '../../core/util.js';
import { SHOP_AT, shopPoint } from '../../data/town.js';

const {sin, cos, abs, PI}=Math, K=GAG.street;
export function chosen(x,id) {
  const d=x.save(); if(!x.quick || !d.seen || !pickGag(d.seen,id,d.street.snap?.seed??d.seed)) return false;
  x.quick(x); return true;
}
/** 演出那块地和镜头之间别有人晃过去：挡着的、正要走进来的先躲一会儿 */
export function clear(x, S, [cx, cz], yaw = .75, side = 3) { const a = cos(yaw), b = sin(yaw); for (const p of x.folk.people) { if (S.has(p.id) || p.gone || p.spec.ghost) continue; const dx = p.x - cx, dz = p.z - cz, u = dx * a - dz * b, v = dx * b + dz * a; if ((v > .7 && v < 10 && abs(u) < side) || (p.loop && v > -1.3 && v < 9 && abs(u) < 7)) { S.use([p]); x.folk.duck(p.id, 7); } } }
function moth() {
  const r=new THREE.Group();
  for(const s of [-1,1]) r.add(cachedMesh('moth'+s,k=>{
    const w=sphere(.16,10,7); w.scale(1,.64,.2); k.add(w,'#fff5bd','satin',{x:.128*s,rz:.53*s}); k.add(sphere(.045,8,5),'#9b4b2b','satin',{x:.16*s,y:.02,z:.013}); k.add(box(.017,.146,.01),'#3e2326','wood',{x:.035*s,y:.105,rz:-.45*s});
  }));
  return r;
}
export async function emptyPockets(x,S,c,me,p,q,yaw) {
  const r=S.add(moth(),c), eye=new THREE.Vector3(), a=Math.cos(yaw), b=Math.sin(yaw);
  r.visible=false; x.cam?.to({yaw,pitch:.19,fov:K.lens,look:[c[0],1.13,c[1]],w:K.mothW,h:K.mothH},.42);
  x.folk.place(me,...c,yaw); x.folk.place(p,c[0]-.97*a,c[1]+.97*b,yaw+1.04); if(q) x.folk.place(q,c[0]+1.36*a,c[1]-1.36*b,yaw-1.1);
  for(const r of [p,q]) if(r) { x.folk.warm(r.id,null); x.folk.wield(r.id,null); } // 大勺、毛线先搁下，不然穿肚子
  me.act('pick'); p.act('look'); q?.act('look'); let beat=0;
  await x.tween(GAG.secs.moth,u=>{
    if(x.skipped) return;
    if(!beat&&u>.19) { beat++; me.act('shrug'); x.audio?.play('paperflip'); }
    if(beat===1&&u>.28) { beat++; r.visible=true; x.audio?.play('popup'); me.look(eye); }
    if(beat===2&&u>.45) { beat++; p.look(eye); q?.look(eye); }
    if(beat===3&&u>.69) { beat++; p.look(q||me); q?.look(p); me.act('bow'); }
    if(beat===4&&u>.81) { beat++; p.look(me); p.act('give'); x.audio?.play('bump',{vol:.3}); }
    const k=clamp((u-.28)/.53,0,1);
    r.position.set(.29+.67*sin(k*PI*2)+k*.84, .72+k*2.26+.17*sin(k*PI*5),.53);
    r.children[0].rotation.y=sin(k*52); r.children[1].rotation.y=-sin(k*52); r.rotation.z=.48*sin(k*11);
    eye.set(c[0]+r.position.x*a+.53*b,r.position.y,c[1]-r.position.x*b+.53*a);
  },null);
}
function blade(s) {
  return cachedMesh('snip'+s,k=>{
    k.add(box(.87,.087,.058,.025),s>0?'#e7f4fe':'#97b5c9','metal',{x:-.13}); k.add(torus(.136,.044,6,18),'#ffbd2e','gloss',{x:.39}); k.add(sphere(.07,9,6),'#402a20','gloss');
  });
}
export function snip(x,root,id,p) {
  const R=new THREE.Group(), a=blade(1), b=blade(-1), w=SHOP_AT[id].w, z=K.z-(id==='grocer' && p.spec.frame ? POST.chess : 0), [px,pz]=shopPoint(id,1.01,z), yaw=SHOP_AT[id].at[2];
  x.cam?.to({yaw,pitch:.18,fov:K.lens,look:[px,1.26,pz],w:K.width,h:K.height},.46); x.folk.place(p,px,pz,yaw-.84); p.act('give'); x.folk.wield(p.id,null);
  const eye=new Set([p.id]); clear(x,{has:n=>eye.has(n),use:l=>l.forEach(n=>eye.add(n.id))},[px,pz],yaw,2.6);
  const [rx,rz]=shopPoint(id,.48,z+.3), hL=new THREE.Vector3(), hR=new THREE.Vector3(); R.position.set(rx,.96,rz); R.rotation.y=yaw; root.worldToLocal(R.position); R.rotation.y=0; root.add(R);
  R.add(a,b); a.position.z=.14; b.position.z=.06;
  const l=cachedMesh('snipR',k=>{ k.add(box(1,.164,.036),'#f03229','satin'); for(const s of [-1,1]) k.add(box(1,.022,.04),'#ffba2d','gloss',{y:s*.06}); }), r=l.clone(); R.add(l,r);
  let beat=0; x.tween(GAG.secs.snip,u=>{
    if(x.skipped) return;
    const bite=sin(PI*clamp((u-.05)/.31,0,1))+sin(PI*clamp((u-.36)/.31,0,1)), yank=smooth(clamp((u-.64)/.21,0,1)), fall=smooth(clamp((u-.81)/.19,0,1));
    if(beat<2&&u>.2+beat*.31) { beat++; x.audio?.play('clank',{rate:1.43}); }
    if(beat===2&&u>.66) { beat++; p.act('yank'); x.audio?.play('rl_creak'); }
    if(beat===3&&u>.82) { beat++; x.audio?.play('whoosh'); p.act('jump',.36); }
    a.rotation.z=.62-bite*.54; b.rotation.z=-a.rotation.z; a.position.x=b.position.x=.4*yank; a.position.y=b.position.y=.26*yank-.67*fall;
    const width=.38*w*(1-fall), y=bite*.09+yank*.5+1.4*fall; l.position.set(-width*.5-.24,y,0); r.position.set(width*.5-.24,y,0); l.scale.x=r.scale.x=width; l.rotation.z=.19*yank; r.rotation.z=-l.rotation.z;
    if(u<.8) { R.updateWorldMatrix(true,false); for(const [h,m] of [[hL,a],[hR,b]]) { m.updateMatrix(); h.set(.39,0,0).applyMatrix4(m.matrix).applyMatrix4(R.matrixWorld); } if(!p.hands) p.hold(hR,hL); } else if(p.hands) p.hold(); // 一手攥一只圈
    R.visible=u<1;
  },null);
}
