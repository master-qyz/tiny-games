// 盘面跟手，货用各自原来的句柄。地上的影子、倾倒的塔共用一个方向，出手后人能接着跑。
import * as THREE from 'three';
import { KIT } from '../../../data/tune.js';
import { towerTray } from '../../../art/kitWorld.js';
import { onBody } from '../../../art/kitHero.js';
import { B } from '../../../art/characterKit.js';
import { L } from '../../../i18n.js';
import { damp, lerp, h, clamp, smooth } from '../../../core/util.js';

const K = KIT.tray, _a = new THREE.Vector3(), point = {}, PI = Math.PI;
const stamps = [null,L('稳','Steady!'),L('好家伙','Whoa!'),L('还敢拿？','More?!')];

// 货的碰撞、落地和可捡时间照旧。开头向上弹，第二拍才向两侧扇开。
export function scatter(I,l) {
  const u = l.rest ? 1 : Math.min(1,l.t/K.scatterT), wave = Math.sin(PI*u), rise = Math.sin(PI*Math.min(1,u/K.draw)), d = u*wave*l.side*K.scatterX;
  I.place(l.h,l.x+d,l.y+rise*(K.scatterY+l.j*K.shock),l.z+d*l.j,l.yaw,l.pitch+l.j*wave*PI,l.roll+wave*l.side,lerp(l.size,1,u));
  if (u===1) l.draw = null;
}
// 先水平抽离塔底再进车，仍然由原来的车厢口对准货位。
export function pluck(I,f,k,x,y,z,s) {
  const wave = Math.sin(PI*k), pull = Math.sin(PI*Math.min(1,k/K.slide)), size = s+wave*K.draw;
  I.place(f.h,x+pull*Math.sign(f.spin)*K.pull,y+wave*K.slide,z+pull*K.slide,k*f.spin*PI,pull*K.slide,wave*f.spin,size);
}
export class TrayView {
  constructor(t) {
    const S = t.S; this.t = t; this.tx = this.tz = this.step = this.press = this.wordT = 0;
    const d = this.disk = onBody(S.player.ch, towerTray(t.lv > 1)); d.visible = d.castShadow = false;
    const g = new THREE.Shape(); g.moveTo(-.19, 0); g.lineTo(-.3, .79); g.lineTo(-.49, .79); g.lineTo(0, 1); g.lineTo(.49, .79); g.lineTo(.3, .79); g.lineTo(.19, 0);
    const line = this.line = new THREE.Mesh(new THREE.ShapeGeometry(g), new THREE.MeshBasicMaterial({ color: '#6f231b', transparent: true, opacity: .21, depthWrite: false }));
    line.rotation.order = 'YXZ'; line.rotation.x = -Math.PI / 2; line.visible = false; line.renderOrder = 1;
    S.scene.add(d, line); S.warm.push(d, line); S.rf?.hide.push(d, line);
  }
  hud(root) { this.word = h('strong.tray-cheer',{hidden:true}); root.append(this.word); }
  hide() { this.disk.visible = this.line.visible = false; if (this.word) this.word.hidden = true; }
  say(text) { this.wordT = K.word; this.word.textContent = text; this.word.hidden = false; }
  _word(dt) {
    if (!this.wordT) return;
    const S = this.t.S, e = S.engine, el = this.word;
    this.wordT = Math.max(0,this.wordT-dt); el.hidden = !this.wordT;
    e.project(_a.copy(S.player.pos).setY(K.base),S.camera,point);
    const u = 1-this.wordT/K.word, wide = Math.min(K.wordX,e.w/4), x = point.x+(point.x<e.w/2 ? wide : -wide);
    // 金色大字从脚边蹦起，把货架的按键票和塔顶留出来。
    const y = point.y+K.wordY*(2-u);
    el.style.transform = 'translate('+clamp(x,wide,e.w-wide)+'px,'+clamp(y,K.wordY,e.h-K.wordY*2)+'px) translate(-50%,-50%) rotate(-9deg) scale('+(1+Math.sin(2*PI*u)*K.wordScale)+')';
    el.style.opacity = String(Math.min(1,(1-u)/K.wordScale));
  }
  _act(P,dt) {
    const t = this.t, n = t.list.length, level = clamp(Math.ceil((n-K.stepAt)/K.every),Math.floor(t.load*(K.face.length-1)),K.face.length-1);
    const b = P.ch.mesh.skeleton.bones, w = Math.min(1,P.speed/K.save), sw = Math.sin(t.S.t*K.grab);
    t.hand.face = n ? t.warn ? 'scream' : K.face[level] : null;
    if (!n || P.grab || t.fall) return;
    this.step += dt*P.speed*PI*K.feet[level];
    if (level) {
      const lift = K.toes[level], stride = Math.sin(this.step)*w*K.stride[level], hop = lift*(1+w*Math.abs(Math.cos(this.step)));
      b[B.hips].position.y += hop; b[B.thighL].rotation.x = stride; b[B.thighR].rotation.x = -stride;
      b[B.shinL].rotation.x = Math.max(0,-stride); b[B.shinR].rotation.x = Math.max(0,stride);
      b[B.footL].rotation.x = b[B.footR].rotation.x = lift*PI;
      b[B.head].rotation.x -= K.tiltHead; b[B.head].rotation.z += sw*K.effort*level/K.face.length;
      t.at.y += hop;
    }
    if (t.warn) {
      // 倒向从地面换到肩膀的坐标，两臂朝另一头够，托盘的锚点不跟着甩。
      const sn = Math.sin(P.yaw), cs = Math.cos(P.yaw), side = t.tx*cs-t.tz*sn, front = t.tx*sn+t.tz*cs;
      b[B.chest].rotation.z += side*K.effort; b[B.chest].rotation.x -= front*K.effort;
      b[B.armL].rotation.set(front*K.strain-sw*K.fan,0,K.strain-side+sw*K.fan);
      b[B.armR].rotation.set(front*K.strain+sw*K.fan,0,-K.strain-side+sw*K.fan);
      b[B.foreL].rotation.x -= sw*K.strain; b[B.foreR].rotation.x += sw*K.strain;
    }
  }
  draw(dt) {
    const t = this.t, S = t.S, P = S.player, p = t.at, f = t.fall, disk = this.disk, line = this.line;
    this._word(dt);
    if (!f && !t.held && !t.rider && this.rest) return;
    this.rest = !f && !t.held && !t.rider && !t.visible.some(q=>q.t<1);
    if (t.held) {
      P.hands(p); p.x += Math.sin(P.yaw) * .16; p.z += Math.cos(P.yaw) * .16; p.y += .095;
      this._act(P,dt);
      S.mult.set('cam', 'tray', 1 + K.cam * Math.min(1, t.height / K.tall));
    }
    t.pulse = t.held ? Math.max(0, t.pulse - 7 * dt) : 0;
    this.press = Math.max(0,this.press-dt);
    // 抽走一件后保留它占过的高度，余下的塔再落回盘面。连抽也不重置正在下落的位移。
    const squashTop = Math.sin(PI*this.press/K.settle), sink = t.sink;
    t.sink = t.held && sink>Number.EPSILON ? sink*Math.exp(-dt/K.pluck) : 0;
    const k = f ? Math.min(1,f.t/K.tip) : 0, turn = k*k*PI/2, sin = Math.sin(turn), cos = Math.cos(turn);
    const b = f ? f.ax : p.x, c = f ? f.az : p.z, y = f ? f.y : p.y-Math.min(sink,K.sag);
    disk.position.copy(p); if (!f) disk.position.y = y; disk.rotation.set(0, P.yaw, 0); disk.scale.set(1 + t.pulse * .04, 1 - t.pulse * .18, 1 + t.pulse * .04);
    if (f && t.held) { disk.position.set(lerp(b,f.x,sin),lerp(y,K.ground,sin),lerp(c,f.z,sin)); disk.rotation.y = Math.atan2(f.dx, f.dz); disk.rotation.x = sin * .96; }
    if (!f) { this.tx = t.held ? damp(this.tx, t.tx, K.lag, dt) : 0; this.tz = t.held ? damp(this.tz, t.tz, K.lag, dt) : 0; }
    const h = t.drawH, squash = Math.min(1, K.tall / (h || 1)) * (1-t.pulse*.05-squashTop*K.squash*K.spring) * (1 - t.duck * .48), sway = t.held ? .045 * Math.sin(S.t * 4) : 0;
    const ax = this.tx * K.lean + sway, az = this.tz * K.lean, m = Math.hypot(ax, az), vert = 1 / Math.sqrt(1 + m * m);
    const footX = f ? lerp(b, f.x, sin) : b, footZ = f ? lerp(c, f.z, sin) : c;
    const ux = ax*vert*h*squash*cos+(f ? f.dx*sin*f.len : 0), uz = az*vert*h*squash*cos+(f ? f.dz*sin*f.len : 0), uy = h*vert*cos*squash;
    t.counter.top = y + uy + (t.rider ? 1 : 0);
    line.visible = !!h && (t.held || !!f);
    if (line.visible) {
      const aim = t.charge && t._mouth(), pos = f || P.pos, lean = Math.hypot(t.tx, t.tz) > K.pinch;
      const yaw = f ? Math.atan2(f.dx, f.dz) : aim ? Math.atan2(aim.x - pos.x, aim.rear - pos.z) : lean ? Math.atan2(t.tx, t.tz) : P.yaw;
      line.position.set(pos.x, .044, pos.z); line.rotation.y = yaw + Math.PI; line.scale.set(K.width * 2, f ? f.len : aim ? Math.hypot(aim.x - pos.x, aim.rear - pos.z) : Math.min(K.range, t.height), 1);
      line.material.color.setHex(t.warn ? 0xff1808 : aim ? 0x158159 : 0x651e15); line.material.opacity = t.warn ? K.strain+K.effort*Math.sin(S.t*K.flare) : .22;
    }
    for (const q of t.visible) {
      const u = q.base/h, v = f ? u : u*(.45+.55*u), a = q.angle, wob = Math.sin(S.t*8+a)*K.ripple;
      const art = q.it.type==='painting', side = q.side, out = side*(q.bright?K.reachOut:K.stagger)+Math.sin(a)*K.spread;
      const yaw = (art ? K.turn : K.twist)*side+q.j*K.fan+wob, sa = Math.sin(yaw), ca = Math.cos(yaw);
      let x = footX+ux*v+out, z = footZ+uz*v+Math.cos(a)*K.spread, yy = y+uy*u+sink;
      // 从根部转下去，末端按真实高度落在判定线。长塔抽样、墙根截断都沿用各件自己的落点。
      if (f) {
        x = lerp(b+out+ax*vert*h*squash*u,f.x+f.dx*f.len*q.end/t.height,sin);
        z = lerp(c+Math.cos(a)*K.spread+az*vert*h*squash*u,f.z+f.dz*f.len*q.end/t.height,sin);
        yy = K.ground+(y-K.ground)*cos+uy*u;
      }
      const old = q.t, w = q.t = !f ? Math.min(1,q.t+dt/K.jumpTime) : 1;
      const arch = Math.sin(PI*Math.min(1,w/K.arch)), sail = Math.max(0,(w-K.arch)/(1-K.arch)), hop = Math.sin(PI*sail);
      if (w<1) {
        const e = smooth(sail);
        x = lerp(q.from.x,x,e)+hop*K.fan*side; yy = lerp(q.from.y,yy,e)+hop*K.hopY+arch*K.archY; z = lerp(q.from.z,z,e);
      } else if (old<1 && !f) {
        this.press = K.settle; t.pulse = 1;
        const word = stamps[q.order/K.cheer]; if (word) { this.say(word); S.audio.play('total',{rate:K.pitch+q.order*K.rise,vol:K.louder}); }
      }
      const tx = f ? f.dx*turn : ax*u, tz = f ? f.dz*turn : az*u, tilt = tx*sa+tz*ca+wob, roll = tz*sa-tx*ca+q.j*K.turn;
      const scale = q.size*(q.bright ? K.accent : 1)*(1+hop*K.swell+arch*K.spring);
      q.x = x; q.y = yy; q.z = z;
      S.items.place(q.h,x,yy,z,yaw+hop*K.twist,tilt,roll+arch*K.fan*side,scale,q.dy*squash*(1+hop*K.swell-squashTop*K.squash*u)/(K.raw[q.it.type]||q.dy));
    }
    if (t.rider) {
      const g = t.rider, w = Math.min(1, t.seated += dt / K.hop), a = Math.sin(S.t * 9);
      t.pose.seat.set(footX + ux + a * .07, lerp(y, K.ground, sin) + uy - .48, footZ + uz);
      if (w < 1) { t.pose.seat.lerp(_a.copy(g.ch.root.position), 1 - w); t.pose.seat.y += Math.sin(w * Math.PI) * .24; }
      g.yaw = .78 + a * .38; t.pose.lean = -.22 + .16 * a;
    }
  }
}
