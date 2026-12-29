// 忙着赶路只借上半身。animate 每帧先还原旋转，脖子的平移在下一帧之前另行还原，取货锚点、脚底和朝向都不碰。
import { B } from '../../art/characterKit.js';
import { clamp, makeRng } from '../../core/util.js';
import { GAG } from '../../data/tune/gags.js';
import { still } from './props.js';
const K=GAG.carry, {sin,PI}=Math;
export class Flinch {
  constructor(P) {
    this.P=P; this.ok=!still(); this.rng=makeRng(P.S.run.seed ^ 0xbed15);
    this.b=P.ch.mesh.skeleton.bones; this.neck=this.b[B.head].position.clone(); this.when=this.wet=this.seen=this.last=0; this.side=1;
  }
  start(n) {
    const S=this.P.S;
    if (!this.ok || !S.engine.shakeScale || this.when>S.t || S.phase!=='play') return;
    this.when=S.t+K.rest;
    if(this.last===n || this.seen&n && this.rng()<GAG.chance) { this.last=0; return; }
    this.last=n; this.seen|=n; this.side=-this.side; this.t=S.t; this.kind=n;
    S.audio.play(n===1?'rl_slip':n===2?'gold':n===4?'rl_huh':'rl_creak',{vol:GAG.vol*.5});
  }
  pose() {
    const P=this.P, S=P.S, b=this.b, h=b[B.head], held=P.held;
    h.position.copy(this.neck); this.face=null;
    if (!this.ok || S.phase!=='play' || !S.engine.shakeScale || P.grab || P.busy || P.hidden || P.charge) { this.kind=0; return; }
    const wet=P.speed>K.slip && (S.run.place.id==='port' && P.glide || S.puddles?.at(P.pos.x,P.pos.z)==='water');
    if(wet&&!this.wet) this.start(1); this.wet=!!wet;
    const load=held?.kind==='stack' && held.bars.length>=K.gold?2:held?.kind==='art'||held?.kind==='relic'||held?.kind==='big'||held?.pose==='two'?4:0;
    if(!load) this.item=null;
    if(load && P.speed>K.speed && held!==this.item && S.t>=this.when) { this.item=held; this.start(load); }
    const n=this.kind; if(!n) return;
    const u=clamp((S.t-this.t)/K.time,0,1);
    if(u>=1 || (n===2||n===4) && n!==load) { this.kind=0; return; }
    const f=sin(u*PI)*Math.min(1,S.engine.shakeScale), k=this.side*f, chest=b[B.chest];
    if(n===1) {
      const l=k*sin(u*PI*3);
      chest.rotation.z+=K.lean*l; h.rotation.z-=K.turn*l;
      if(!held) { b[B.armR].rotation.z-=f; b[B.armL].rotation.z+=f; }
      this.face=u<.63 ? 'scream' : 'grin'; if(u>.63) h.rotation.y+=k*K.turn;
    } else if(n===2) {
      h.position.z-=K.back*f; h.position.y+=K.lift*f; h.rotation.x+=K.chin*f; h.rotation.z-=K.neck*f; this.face='heave';
    } else if(n===4) {
      const q=k*sin(u*2*PI); h.position.x+=K.neck*q; h.rotation.y+=K.turn*q; h.rotation.z-=K.lean*q;
    } else { // 零号没有货可撒。两只眼一闭，再偷偷瞄一眼装作没撞过。
      h.rotation.y+=k*K.turn; h.rotation.z-=k*K.lean; this.face=u<.45 ? 'sleep' : 'grin';
    }
  }
}
