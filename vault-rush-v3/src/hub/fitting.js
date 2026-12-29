// 试装在展台自己演，菜单照常用。借走人物的变换只活到下一帧，切页也要先还。
import * as THREE from 'three';
import { B } from '../art/characterKit.js';
import { GAG as K } from '../data/tune/gags.js';
import { pickGag } from '../game/gags.js';
import { clamp, smooth } from '../core/util.js';

const { sin, PI }=Math, p=new THREE.Vector3(), mask={ color:'#3e3535',up:.4,size:.56,speed:.68,life:.56,spread:.28 };
export function fit(g,id) {
  endFit(g);
  if (!g.ctx.engine.shakeScale || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches || !pickGag(g.d.seen,id,g.d.seed)) return;
  const W=g.player, V=g.vanShow, G=g.gearShow;
  g.fit={ id,t:0,at:W.root.position.clone(),rot:W.root.rotation.clone(),on:false,spoke:false };
  if (id==='smog') {
    // 地面本来就不映烟，别让烟底下露出一张干净的脸。收场把人还给倒影。
    const hide=g.set.room.rf.hide; if(!hide.includes(W.root)) { hide.push(W.root); g.fit.mirror=hide; }
    V.shot=[K.fit.angle,K.fit.x,1.16,g.van.rear+K.fit.z,K.fit.w,K.fit.h,.15]; V.want=V.shot[0]; V.hold=K.secs.smog; V.aim(false,6);
  } else { G.want=K.fit.side; G.hold=K.secs.bag; G.zoom=null; G.aim(false,6); }
}
export function endFit(g,done=true) {
  const q=g.fit; if(!q) return;
  if(q.on) { const W=g.player; W.root.position.copy(q.at); W.root.rotation.copy(q.rot); q.on=false; }
  if(done) {
    const hide=q.mirror, i=hide?.indexOf(g.player.root); if(i>=0) hide.splice(i,1);
    g.player.st.face=null; g.fit=null;
  }
}
export function fitting(g,dt) {
  const q=g.fit, W=g.player, r=W.root, b=W.c.mesh.skeleton.bones, K0=K.fit;
  const bag=q.id==='bag', u=clamp((q.t+=dt)/K.secs[q.id],0,1); if(u>=1) return endFit(g);
  q.at.copy(r.position); q.rot.copy(r.rotation); q.on=true;
  const hit=sin(PI*clamp((u-.14)/.57,0,1)), back=sin(PI*clamp((u-.61)/.37,0,1));
  if(bag) {
    r.position.x+=Math.sin(r.rotation.y)*K0.shift*hit; r.position.z+=Math.cos(r.rotation.y)*K0.shift*hit;
    r.rotation.order='YXZ'; r.rotation.x-=K0.fall*hit*hit-.19*back;
    b[B.armR].rotation.x-=hit*1.9; b[B.armL].rotation.x-=hit*2.2; b[B.head].rotation.x+=hit*.6;
    if(!q.spoke&&u>.37) { q.spoke=true; g.audio.play('rl_creak'); }
  } else {
    const V=g.vanShow; V.world(p.set(-.82,0,g.van.rear-1.06)); r.position.copy(p);
    r.rotation.set(-.42*hit,V.van.root.rotation.y+.5+2.23*smooth(clamp((u-.2)/.44,0,1)),.25*hit,'YXZ');
    if(!q.spoke&&u>.24) { q.spoke=true; g.fx.emit('smoke',p.set(r.position.x,1.41,r.position.z),K0.puffs,mask); g.audio.play('rl_huh'); }
    b[B.armR].rotation.x-=hit*1.64+back*(1.56+.64*sin(u*51)); b[B.armL].rotation.x-=hit*1.68;
    b[B.head].rotation.z+=back*.25*sin(u*34);
  }
  W.st.face=bag ? u<.12?null:u<.66?'scream':'dizzy' : u<.14?null:u<.6?'splat':'pant'; // 下一帧由脸自己做
}
