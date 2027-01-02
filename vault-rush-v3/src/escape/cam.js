// 追车镜头：沿着路的曲线跟随，速度越快越低越广；开场环绕、飞跃侧拍、终点环绕。
// 切换机位时以"相对车的位置"做插值，车再快也不会拖镜。
import * as THREE from 'three';
import { clamp, damp, lerp, easeInOut } from '../core/util.js';
import { BYWAY, LOOK, OVER, PARCEL, LIFE } from '../data/tune.js';

const _p = new THREE.Vector3(), _t = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class Cam {
  constructor(g) {
    this.g = g; this.c = g.camera; this.mode = 'intro'; this.t = 0; this.o = {};
    this.x = g.van.x; this.y = 3.9; this.d = 9; this.fov = 58; this.roll = 0; this.lift=0; this.h = 0; this.kick = 0;
    this.look = new THREE.Vector3(); this.bp = new THREE.Vector3(); this.bl = new THREE.Vector3(); this.blend = 0; this.blendT = 1;
    this.yaw = 0; this.back = 0; this.room = 1; this.up = 2.5; // 右摇杆：左右转看两边（弧度）、往回扳看车后（0–1）
  }
  /** 切机位；secs 为过渡时间 */
  set(mode, o = {}, secs = 0.45) {
    const v = this.g.van; this.g.track.pos(v.s, v.x, v.h, _v);
    this.bp.copy(this.c.position).sub(_v); this.bl.copy(this.look).sub(_v); this.blend = this.blendT = secs;
    this.mode = mode; this.t = 0; this.o = o;
    if (mode === 'chase') { this.x = v.x * 0.86; this.h = v.h; }
  }
  /** 短促的视野冲击（擦车、落地、氮气点火） */
  punch(a) { this.kick = clamp(this.kick + a, -8, 9); }

  _chase(dt, pk) {
    const g = this.g, van = g.van, T = g.track, sp = clamp(van.v / (van.top0 * 1.35), 0, 1.15), boost = van.boosting ? 1 : 0, tall = (van.model.tall || 0) + (van.roof?.height || 0) * OVER.cam; // 车改高改长了，镜头跟着抬高退远，车尾和路面都看得见
    this.d = damp(this.d, (8.1 + tall * 1.4 + ((van.model.length || 5) - 5) * 0.4 + van.tail * 0.55 + g.pressure * 1.5 + boost * 1.2 + (van.air ? 1.6 : 0)) * (1 + pk * 0.42), 2.6, dt);
    this.x = damp(this.x, van.x * 0.86 + van.vx * 0.05, 7, dt);
    this.h = damp(this.h, van.h, van.air ? 5 : 9, dt);
    this.y = damp(this.y, (3.95 + tall * 0.9 + van.tail * 0.19 - sp * 0.6 + g.pressure * 0.45) * (1 + pk * 0.5), 3, dt);
    const w = this._wow(dt, van), rear = Math.max(g.api?.parcel?.wide || 0, g.api?.roadkit?.wide || 0, g.api?.life?.wide || 0) * this.room, D = this.d + w * 6.4 + rear * PARCEL.pullback, Y = this.y + w * this.up; T.pos(van.s - D, this.x, Y + Math.max(0, this.h) * 0.8, _p); // w：撒钱时往后上方拉开
    // 撞飞的车横在镜头前时顺势抬高，别让整条街和演员突然消失。洞顶以下留一点余量。
    const B=LIFE.camera;let lift=0;
    for(const c of g.solid.A) if(!c.gone && (c.wreck || c!==van && !c.def && c.hull.s<van.s && c.hull.y1>BYWAY.sight.tail)) {
      const h=c.hull,r=h.s-van.s+D;
      if(r< -h.es||r>B.front||Math.abs(h.x-this.x)>h.ex+B.room)continue;
      lift=Math.max(lift,Math.min(B.height,h.y1+B.room-Y));
    }
    this.lift=damp(this.lift,lift,lift>this.lift?B.rise:B.settle,dt);
    const jump=T.elev(van.s)+van.h*B.air+B.floor-_p.y;
    _p.y+=Math.min(Math.max(this.lift,jump),g.zoneAt(van.s-D)==='tunnel'?Math.max(0,B.ceiling-Y):Infinity);
    const ts = 13 + sp * 7 - w * 5, tx = lerp(this.x, van.x, 0.6) * 0.9, ty = 1.0 + pk * 2.7 + this.h * 0.75 - w * 0.5 - rear * PARCEL.aim; T.pos(van.s + ts, tx, ty, _t); // 竖屏把地平线压低，让出上方给仪表
    // 岔路限高也要保留刚算出的避让高度，否则合流的大车又会挡住镜头。
    if(g.ways && (g.ways.has(van.s-D,BYWAY.apron) || g.route.key==='market')) T.pos(van.s-D,g.ways.eye(van.s-D,this.x),g.ways.height(van.s-D,_p.y-T.elev(van.s-D)),_p);
    const gy = T.elev(van.s - D) + 1.2 + Math.max(0, g.ground(van.s - D, this.x)); if (_p.y < gy) _p.y = gy; // 别钻进坡里
    this._glance(dt, van, T, ts, tx, ty);
    this.roll = damp(this.roll, van.vx * -0.0042 - van.drift * 0.03 + T.at(van.s).k * -2.2, 5, dt);
    this.fov = damp(this.fov, 59 + sp * 14 + boost * 9 + pk * 13 + w * 3, boost ? 7 : 4, dt);
  }
  /** 撒钱那几秒镜头拉开几成：身后那堆人、那堆车都装得进来。隧道、窄巷、集装箱缝里少拉，别钻进顶棚和墙里；峡谷头顶是天，照常拉开 */
  _wow(dt, van) {
    const g = this.g, z = g.zoneAt(van.s - 8), low = z === 'byway' || z === 'tunnel' || z === 'alley' || z === 'containers' || this.back > 0.1;
    this.room = damp(this.room, low ? 0.25 : 1, 3, dt); this.up = g.route.key === 'market' ? 1 : 2.5; return Math.max(g.storm?.wow || 0, g.api?.parcel?.wide || 0, g.api?.roadkit?.wide || 0, g.api?.life?.wide || 0) * this.room;
  }
  /** 右摇杆左右扳：绕着车转过去看两边，松手自己回正；往回扳到底：镜头跑到车头前面往后看。触屏没有右摇杆，恒为 0 */
  _glance(dt, van, T, ts, tx, ty) {
    const l = this.g.input.look, on = this.mode === 'chase' && !this.g.over, back = on && l.y < -LOOK.back;
    this.back = damp(this.back, back ? 1 : 0, 9, dt); this.yaw = damp(this.yaw, on && !back ? clamp(l.x, -1, 1) * LOOK.yaw * Math.PI / 180 : 0, 9, dt);
    const a = this.yaw + this.back * Math.PI; if (Math.abs(a) < 0.004) return;
    const ox = van.x * 0.9, c = Math.cos(a), n = Math.sin(a), lim = T.half(van.s) + 0.8, turn = (v, s, x, y) => { const a=van.s+s*c-x*n, w=this.g.ways, u=clamp(ox+s*n+x*c,-lim,lim); return T.pos(a,w?.eye(a,u) ?? u,w?.height(a,y) ?? y,v); }; // 在路面坐标里转，弯道上也不会钻出去
    const up=this.g.ways?.own(van.s) ? Math.max(this.lift,n*n*LIFE.camera.height) : 0;
    turn(_p, -this.d, this.x - ox, this.y + Math.max(0, this.h) * 0.8 + up); turn(_t, ts, tx - ox, ty);
    const gy = T.elev(van.s - this.d * c) + 1.2; if (_p.y < gy) _p.y = gy;
  }
  update(dt, raw) {
    const g = this.g, van = g.van, T = g.track, pk = g.engine.portrait - 1; // 竖屏 0~0.7
    this.t += raw; this.kick = damp(this.kick, 0, 6, raw);
    T.pos(van.s, van.x, van.h, _v);
    // 高速飞桥到落地时已经越过塔楼。在对岸桥板上空收回侧机位，仍按原来的时机结束慢镜。
    if (this.mode==='side' && g.fin.jumped && van.s>=g.fin.far && !this.o.landing) {
      this.set('side',{landing:true}); this.h=van.h;
    }
    if (this.mode === 'chase' || this.mode === 'intro' || this.o.landing) {
      this._chase(dt, pk);
      if (this.mode === 'intro') { // 从车头侧前方低机位，贴着右侧绕到车尾
        const k = clamp(this.t / g.introT, 0, 1), e = easeInOut(k), a = lerp(0.42, Math.PI, e), r = lerp(7.4, this.d, e) * (1 + pk * 0.35 * (1 - e));
        T.pos(van.s + Math.cos(a) * r, lerp(van.x, this.x, e) + Math.sin(a) * r, lerp(1.05, this.y, e), _p);
        T.pos(van.s, van.x, 1.15, _w); _t.lerpVectors(_w, _t, clamp((k - 0.45) / 0.55, 0, 1) ** 1.5);
        if (k >= 1) this.mode = 'chase';
      }
    } else if (this.mode === 'side') { // 飞跃慢镜：侧前方跟拍
      const o = this.o, sd = o.side || 1;
      T.pos(van.s + (o.ds ?? 5) - this.t * 3, van.x + sd * (o.dx ?? 9) * (1 + pk * 0.55), Math.max((o.y ?? 2) + van.h, o.low ?? -99), _p); T.pos(van.s + 0.5, van.x, van.h + 1.1, _t);
      this.fov = damp(this.fov, 56 + pk * 14, 5, raw); this.roll = damp(this.roll, sd * -0.05, 4, raw);
    } else { // win / lose：绕着车缓慢环绕
      const q = this.o, a = (q.a0 ?? 2.5) + this.t * (q.w ?? 0.5), r = (q.r ?? 7.5) * (1 + pk * 0.55), o = T.at(van.s), yy = o.y + Math.max(0, van.h);
      const lim = g.R.edge === 'street' && !(g.fin.sd && van.s > g.fin.sd) ? g.R.half + 0.8 : 99; // 街上环绕时别钻进店铺里
      T.pos(van.s + Math.cos(a) * r, g.ways?.has(van.s) ? g.ways.eye(van.s+Math.cos(a)*r,van.x-Math.sin(a)*r) : clamp(van.x - Math.sin(a) * r, -lim, lim), Math.max(0, van.h) + (q.y ?? 2.4), _p); _t.set(_v.x, yy + (q.ty ?? 2.5) + pk * 0.7, _v.z); // 看向车顶上方，给结局大字让出中间
      this.fov = damp(this.fov, 52 + pk * 14, 3, raw); this.roll = damp(this.roll, 0, 4, raw);
    }
    if (this.blend > 0) { this.blend -= raw; const k = 1 - easeInOut(clamp(this.blend / this.blendT, 0, 1)); _w.copy(_v).add(this.bp); _p.lerpVectors(_w, _p, k); _w.copy(_v).add(this.bl); _t.lerpVectors(_w, _t, k); }
    this.look.copy(_t);
    this.c.position.copy(_p); this.c.lookAt(_t); this.c.rotateZ(this.roll);
    const f = this.fov + this.kick;
    if (Math.abs(this.c.fov - f) > 0.02) { this.c.fov = f; this.c.updateProjectionMatrix(); }
  }
}
