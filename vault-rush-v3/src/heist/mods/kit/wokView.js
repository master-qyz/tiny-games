// 只借原来的车尾指针和跟随镜头。货在屏幕外那一段，指针旁边用同一批的剪影接力。
import * as THREE from 'three';
import { h, clamp, lerp, smooth, money } from '../../../core/util.js';
import { icon } from '../../../ui/icons.js';
import { L } from '../../../i18n.js';
import { KIT } from '../../../data/tune.js';
import { wokShadows, wokTrail } from '../../../art/wok.js';
import { arc, flight, rear, sample, seconds } from './wokCargo.js';

const K = KIT.wok, v = new THREE.Vector3(), air = new THREE.Vector3(), P = {};
const names = { gold:'gold', cash:'cash', coin:'bag', painting:'fragile' };
const ease = u => smooth(clamp(u,0,1));

export class WokView {
  constructor(S) {
    this.S = S; this.dots = wokShadows(S); this.trail = wokTrail(arc,S.van.mouth);
    S.scene.add(this.trail); S.warm.push(this.trail); S.rf?.hide.push(this.trail);
    this.compose = (cam,pitch) => {
      const q = this.q, p = S.player.pos, m = S.van.mouth, t = cam.t, dx = m.x-p.x, dz = m.rear-p.z;
      const w = ease(q.t/K.push)*ease((q.end+K.back-q.t)/K.back);
      if (!w) return;
      // 用脚底算近边，用车厢口算远边。两边都能放下时尽量少挪，放不下时优先给脚下留路。
      const sin = Math.sin(pitch), cos = Math.cos(pitch), tan = 1/cam.cam.projectionMatrix.elements[5], max = cam.d*(1+K.cam);
      const bottom = tan*K.roomZ, top = tan*K.frameTop, y = m.y-.6;
      // 即使拉到最远也看不到车时，留给红标接货，少拉一点让锅和金条看得清。
      const span = (bottom*(max+.6*sin)-.6*cos)/(sin+bottom*cos)+(top*(max-y*sin)-y*cos)/(sin-top*cos);
      const d = cam.d *= 1+lerp(K.cam,K.farCam,ease((-dz-span)/K.fadeZ))*w;
      const close = (bottom*(d+.6*sin)-.6*cos)/(sin+bottom*cos), far = (top*(d-y*sin)-y*cos)/(sin-top*cos);
      const z = clamp(Math.max(-dz*K.pan,-dz-far),0,close);
      const side = tan*cam.cam.aspect, edge = (d+.6*sin-z*cos)*side*K.roomX;
      const x = clamp(dx/2,-edge,edge);
      t.x = lerp(t.x,p.x+x,w); t.z = lerp(t.z,p.z-z,w);
    };
  }
  hud() {
    const a = this.S.hud.e.arrow;
    this.tally = h('strong.cargo-tally.num',{hidden:true}); this.S.hud.root.append(this.tally);
    this.bill = h('strong.cargo-bill.num',{ hidden:true }); this.echoes = [];
    for (let i=0; i<K.show; i++) { const e = h('span.cargo-fly',{hidden:true}); this.echoes.push(e); a.append(e); }
    a.append(this.bill);
  }
  pile(w,i) {
    const el = this.tally;
    if (!i) { if (!el.hidden) el.hidden = true; return; }
    const n = w.cook?.list.length;
    if (n) {
      const amount = sample(i,n,Math.min(n,K.show));
      if (amount!==this.amount) { this.amount = amount; el.textContent = L('×'+amount,'×'+amount); }
    }
    this.S.engine.project(v.set(w.x,K.lip,w.z),this.S.camera,P);
    el.hidden = false; el.style.transform = 'translate('+P.x+'px,'+P.y+'px) translate(-50%,-150%)';
  }
  start(x,z,list,follow) {
    const S = this.S, n = Math.min(list.length,K.show), delay = (n-1)*K.gap, dur = seconds(x,z,S.van.mouth);
    this.q = {x,y:K.lip,z,t:0,dur,delay,n,end:dur+(n-1)*K.landGap,net:0,count:0,last:-Infinity};
    for (let i=0; i<n; i++) {
      const e = this.echoes[i], name = names[list[sample(i,list.length,n)].it.type] || 'star';
      if (e.kind !== name) { e.kind = name; e.replaceChildren(icon(name)); }
    }
    // 镜头只在头一回倒锅时拉远跟一程，看明白货飞进了车里就够了。以前的单子用过锅的也算看过
    const seen = S.state.d.seen, no = S.run.no || 1;
    if (follow && !seen['kit.wokcam']) { seen['kit.wokcam'] = no; if (!(seen['kit.wok'] < no)) S.cam.compose = this.compose; }
    S.hud.delivery = this; S.hud.e.arrow.classList.add('receiving'); return this.q;
  }
  receive(i,n,net,last) {
    const q = this.q, S = this.S; if (!q) return; q.net += net; q.count += n; q.last = q.t; q.done = last;
    this.bill.textContent = L('+'+q.count+' 件 ','+'+q.count+(q.count===1?' item ':' items '))+money(q.net);
    this.bill.hidden = false;
    if (n) {
      if (q.count>n) S.van.dip *= K.release; S.van.dipV += K.dip; S.audio.play('land',{rate:K.ping+i*K.chime});
      if (q.count===n || last) S.audio.play('rl_creak',{vol:K.rattle});
    }
    if (last && q.count) { this.rebound = K.bounce; S.fx.emit('star',S.van.hoop(v),12,{speed:2,up:3}); }
  }
  draw(sx,sy,width) {
    const q = this.q, S = this.S, a = S.hud.e.arrow, b = this.bill, wave = Math.sin(Math.PI*Math.min(1,(q.t-q.last)/K.stamp));
    const sign = sx < width/2 ? 1 : -1;
    // 先定位再缩放。单独写 scale 会把离屏幕原点的距离也乘大。
    const pop = wave*(q.done?K.bigPop:K.pop);
    if (pop) a.style.transform += ' scale('+(1+pop)+')';
    if (!b.hidden) {
      b.style.right = sign<0?'100%':''; b.style.left = sign>0?'100%':'';
      b.style.transformOrigin = sign<0?'right':'left'; b.style.transform = 'scale('+(1+wave*K.pop)/(1+pop)+')'; a.classList.add('received');
    }
    // 弧线从锅所在一侧飞入。用游戏时钟，同一帧接两组也只刷新一次数字。
    S.engine.project(v.set(q.x,q.y,q.z),S.camera,P);
    const dx = P.x-sx, dy = P.y-sy, d = Math.max(1,Math.hypot(dx,dy));
    for (let i=0; i<q.n; i++) {
      const e = this.echoes[i], u = (q.dur+i*K.landGap-q.t)/K.echo;
      e.hidden = u<=0 || u>=1; if (e.hidden) continue;
      const s = Math.sin(Math.PI*u), x = (dx*K.echoX*u-dy*K.echoBow*s)/d, y = (dy*K.echoY*u+dx*K.echoBow*s)/d;
      e.style.transform = 'translate('+x+'px,'+y+'px) rotate('+u+'turn) scale('+(1+s*K.pop)+')';
      e.style.opacity = String(ease((1-u)/K.pop));
    }
  }
  update(dt,cat) {
    const q = this.q, S = this.S, m = S.van.mouth;
    if (this.rebound>0 && (this.rebound-=dt)<=0) S.van.dipV -= K.settle;
    if (q) {
      q.t += dt; const end = (q.t-q.delay)/flight(q.dur,q.n-1)-K.trail;
      this.trail.userData.draw(q.x,q.z,m.x-q.x,rear(S.van)-q.z,q.t/q.dur,end);
      if (q.t>=q.end+K.back && S.cam.compose===this.compose) S.cam.compose = null;
      if (q.t>=q.end+K.receipt) this.clear();
    }
    if (!q && !cat && !this.shadow) return;
    this.shadow = !!cat;
    for (let i=0; i<K.show; i++) {
      const o = this.dots[i], k = q && i<q.n ? (q.t-i*K.gap)/flight(q.dur,i) : -1;
      o.visible = cat && !i || k>0 && k<1;
      if (!o.visible) continue;
      const p = cat ? S.player.ch.root.position : arc(air.set(m.x,m.y,rear(S.van)),q,k);
      o.position.set(p.x,K.floor,p.z); o.scale.setScalar(cat ? K.r : K.shade);
    }
  }
  clear() {
    const S = this.S, a = S.hud.e.arrow;
    if (S.cam.compose===this.compose) S.cam.compose = null;
    this.q = S.hud.delivery = null; this.trail.visible = false; for (const o of this.dots) o.visible = false; this.bill.hidden = true; a.classList.remove('receiving','received'); 
    for (const e of this.echoes) e.hidden = true;
  }
}
