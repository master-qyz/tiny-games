// 复访和大活借原来的开场，离场借原来的上车和被抓。进场只走这一只秒表，连巡逻和物件的钟也不拨。
// 主角和看客借同一套骨架另站一次，收场整组拆掉，不把踮脚、眨眼和跑步的相位带进操作。
import * as THREE from 'three';
import { disposeTree } from '../../core/engine.js';
import { STD } from '../../core/pad.js';
import { clamp, smooth } from '../../core/util.js';
import { createCharacter } from '../../art/characters.js';
import { LOOT } from '../../data/loot.js';
import { gearLevels } from '../../data/stages.js';
import { OVER } from '../../data/tune/kit.js';
import { GAG as K } from '../../data/tune/gags.js';
import { pickGag } from '../../game/gags.js';
import { still } from './props.js';
import { props } from './odds.js';
import { playBit, packed } from './bits.js';

const from = new THREE.Vector3(), aim = new THREE.Vector3();
// 只看这次可能抽到的离场戏，用存档副本预览，不提前记成看过。
export async function prepareBits(S, pause) {
  if (S.engine.shakeScale === 0 || still()) return;
  const seen = S.state.d.seen, stock = S.bitStock = new Map();
  for (const [key, prefer] of [['packed', 0], ['packed', 1], ['caught', -1]]) {
    const id = pickGag({ ...seen }, key, S.run.seed, prefer); if (!id || stock.has(id)) continue;
    const q = { id, root: new THREE.Group() }; props(q);
    if (key === 'caught') {
      q.a = createCharacter({ kind:'player', gear:gearLevels(S.state) }); q.b = createCharacter({ kind:'guard', seed:3 });
      q.root.add(q.a.root, q.b.root);
    }
    q.root.visible = false; S.scene.add(q.root); stock.set(id,q); const wait = pause(); if (wait) await wait;
  }
}

export function beginBit(S) {
  if (S.engine.shakeScale === 0 || still()) return;
  const r=S.run, place=r.place, intro=S.phase==='intro', out=S.phase==='leaving', V=S.van;
  let key, prefer=-1;
  if (intro) {
    if (!S.show.mode) return;
    if (r.plan.big) key='big'; else if (place.kind==='special' && S.show.mode==='short') key=place.id; else return;
  } else if (out) {
    const big=r.cargo.some(c=>c.trophy || LOOT[c.type]?.carry==='push' || LOOT[c.type]?.carry==='winch' || LOOT[c.type]?.carry==='art') || r.bigHome;
    if (V.ratio < (big?K.large:K.loaded)) return;
    key='packed'; prefer=big?0:1;
  } else key='caught';
  const id=pickGag(S.state.d.seen,key,r.seed,prefer);
  if (id) S.bit=new Bit(S,id);
}
export class Bit {
  constructor(S,id) {
    this.S=S; this.id=id; this.secs=K.secs[id]; this.t=this.cue=0; this.out=S.phase==='leaving'; this.intro=S.phase==='intro'; this.kept=[];
    const saved=S.bitStock?.get(id); if(saved) { Object.assign(this,saved); S.bitStock.delete(id); }
    const R=this.root ||= new THREE.Group(), V=S.van; R.visible=true; const v=V.at, f=S.grid.front;
    if(this.out) this.startZ=V.root.position.z;
    R.name='bit:'+id; R.position.set(v.x,0,this.out?v.rear:f.z+.48); S.scene.add(R);
    this.st={speed:0,look:0,action:'none',pose:null,rate:K.rate}; if(!saved) props(this);
    this.hud=S.hud.root.hidden; if(!this.intro && S.show.root) S.show.root.hidden=true; S.hud.root.hidden=true; S.ui.bannerEl.hidden=true;
    if (!this.out) {
      this.a ||= createCharacter({kind:'player',gear:gearLevels(S.state)});
      this.b ||= createCharacter({kind:this.intro ? (id==='map'||id==='watch'?'muscle':'runner') : 'guard',seed:3});
      R.add(this.a.root,this.b.root);
      if (this.intro) {
        S.show.root.hidden=true; S.door.open(1); V.root.visible=true; V.root.position.set(v.x,0,v.rear+V.van.rear); V.root.rotation.y=Math.PI; V.van.doors.open(1);
        this.hide(S.show.P?.root); this.hide(S.show.rich?.root); this.hide(S.show.rig?.root);
      }
      this.hide(S.player.ch.root); for(const w of S.crew.list) this.hide(w.ch.root);
    }
    for(const g of S.guards.list) { this.hide(g.fan?.mesh); this.hide(g.ch?.root); }
    for(const c of S.haz.cams) this.hide(c.fan.mesh);
    for(const p of S.people.list) this.hide(p.ch.root);
    for(const o of S.scene.children) if(o.name==='shutter') this.hide(o);
    this.tap=false; this.skip=e=>{ if(S.game.switching||S.game.paused||e.repeat) return; this.tap=true; e.stopImmediatePropagation(); e.preventDefault(); };
    addEventListener('keydown',this.skip,true); addEventListener('pointerdown',this.skip,true); this.frame(0,.016);
  }
  hide(o) { if(o?.visible) { this.kept.push(o); o.visible=false; } }
  tick(dt) {
    const S=this.S, I=S.input;
    this.t+=dt;
    if(this.tap || I.pad.hit(STD.A) || I.btn('action').pressed || this.t>=this.secs) {
      if (this.out) {
        // 上车借用角色的根节点，它也是逻辑坐标。无论在哪一拍跳走，交还时都摆在同一个位置。
        const V=S.van; S.leaveT=this.secs; V.depart(this.secs,0);
        for (const {r,start,size} of V.riders) { r.position.copy(start); r.scale.copy(size); r.rotation.set(0,Math.PI,0,'YXZ'); }
        V.speed=V.dip=V.dipV=V.pitch=0; V.root.position.z=this.startZ-K.van.away;
      }
      this.dispose(); I.releaseAll(); if(this.intro) { S.show.finish(true); S.player.ch.root.position.copy(S.player.pos); } else S._end(); return;
    }
    if(this.out) {
      S.leaveT=this.t; S.van.depart(this.t,dt); S.items.update(dt);
      if(this.t>K.van.tight && !this.skid) { this.skid=true; S.audio.play('whoosh'); S.audio.loop('skid',.7); }
    }
    this.frame(this.t,dt); S.light.update(dt);
  }
  frame(t,dt) {
    this.dt=dt; const S=this.S, u=clamp(t/this.secs,0,1), cues=K.cues[this.id];
    while(this.cue<cues.length && u>=cues[this.cue][0]) S.audio.play(cues[this.cue++][1],{vol:K.vol});
    if(this.out) { packed(this,t); if(t>0) S.van.update(dt); } else { S.player.ch.root.visible=false; playBit(this,u); }
    const wide=this.id==='round'||this.id==='box'||this.id==='belt'||this.id==='stamp'||this.id==='ring', away=this.out?smooth(clamp((t-K.van.tight)/(this.secs-K.van.tight),0,1)):0;
    const C=K.shot, shot=this.out?C.van:wide?C.wide:C.pair, r=S.engine.w/S.engine.h, p=this.root.position;
    const load=this.out ? S.van.roof?.stack?.height || 0 : 0;
    const d=(1+load*OVER.outZoom)*Math.max(shot[0]/r,shot[1])*.5/Math.tan(K.lens*Math.PI/360)*(1-K.push*smooth(u)*Math.min(S.engine.shakeScale,1));
    aim.set(p.x,shot[2]+load*OVER.outAim,p.z);
    from.set(p.x+(this.out?C.truck:C.side)*d,aim.y+(this.out?C.lift:K.pitch)*d,p.z+d+away*C.zoom);
    S.cam.shot(from,aim,K.lens);
  }
  dispose() {
    if(!this.root) return; const S=this.S; removeEventListener('keydown',this.skip,true); removeEventListener('pointerdown',this.skip,true);
    this.root.removeFromParent(); disposeTree(this.root); this.root=null; for(const o of this.kept) o.visible=true;
    S.hud.root.hidden=this.hud; if(this.intro) S.show.root.hidden=false; S.bit=null;
  }
}
