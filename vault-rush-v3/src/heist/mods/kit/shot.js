// 口袋道具共用的几个动作（没有默认导出，不算插件）。sink 等：大手套的一整包、蹦床弹进来的都走这里，样子和 toss.js 里扛着钱袋投篮的一样；onRoof：记分牌、喇叭装上车顶。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { money } from '../../../core/util.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
let no = 0;
/** 一包货在空中、在车里怎么摆：第 i 件离中心多少 [右, 上, 前]（米） */
export const spotOf = (type, i) => (type === 'gold' ? [((i & 1) - 0.5) * 0.24, (i >> 1) * 0.13, 0] : type === 'cash' || type === 'brick' ? [((i % 2) - 0.5) * 0.34, (i >> 2) * 0.12, (((i >> 1) & 1) - 0.5) * 0.22] : [(i % 2 ? 0.16 : -0.16) * (i ? 1 : 0), (i >> 1) * 0.14, 0]);
/** 把一包里的其余几件摆在 L 旁边 */
export function follow(S, L, rest) { const c = Math.cos(L.yaw), s = Math.sin(L.yaw); rest.forEach((q, i) => { const [x, y, z] = spotOf(q.it.type, i + 1); S.items.place(q.h, L.x + x * c + z * s, L.y + y, L.z - x * s + z * c, L.yaw, L.pitch * 0.4, 0); }); }

/**
 * 飞到车厢口的一包装车，按一次投篮算。q = S.van.enter(L)；list = [{ it, h }]，第一件就是 L；bounce 蹦床弹进来的
 * 返回真 = 至少装上了一件（装不下的几件掉在车尾）；一件都装不下 = 弹回去，由叫的人接着处理
 */
export function sink(S, L_, list, q, { bounce = false } = {}) {
  const far = L_.from > 7.5, board = L_.wall && !bounce, pack = ++no; let net = 0, n = 0, first = null; const left = [];
  for (const e of list) {
    const it = S.take.lock(e.it), r = S.van.load(it, { hoop: it.type !== 'trophy', board, far, bounce, pack, by: L_.by || 'me', box: q.box, from: _a.set(L_.x, L_.y, L_.z), h: e.h, dur: 0.16 + n * 0.03, arc: 0.1, rest: list.slice(n + 1).map((o) => o.it) });
    if (!r) { if (!first) break; left.push(e); continue; } first ||= r.c; net += r.net; n++;
  }
  if (!first) return false; S.items.remove(L_, true); if (n > 1) S.run.hoops -= n - 1; // 整包只算投进一次
  for (const e of left) S.items.drop(e.it, L_.x, 1, S.van.at.rear + 0.8, (S.rng() - 0.5) * 2, 1.5, 1.6, { h: e.h, hold: 0.8 }); if (left.length) S.refuse();
  if (!board && Math.abs(L_.x - q.x) < q.r * 0.4) S.run.swish++; S.audio.play('hoop'); S.engine.shake(0.18); _b.set(q.x, q.y, q.rear); S.fx.emit('confetti', _b, 26, { speed: 4, up: 4 }); S.fx.emit('coin', _b, 10, { speed: 3, up: 3 });
  const say = bounce ? L('弹进去了！', 'Boing. In.') : board ? L('打板！', 'Off the wall!') : far ? L('超远投篮！', 'From downtown!') : L('投篮！', 'Nice shot!');
  S.ui.floatAt(_b.setY(2.6), S.camera, `${say} ${net > 0 ? '+' + money(net) : ''}`, 'gold', 1.3); S.hitStop(0.05); S.bus.emit('hoop', { c: first, far, board, bounce, n }); return true;
}
/** 装不下：从车厢口弹回来，只喊一次 */
export function bounceOff(S, L_) { L_.vz = Math.abs(L_.vz) * 0.5 + 0.6; L_.z = Math.max(L_.z, S.van.at.rear + 0.62); L_.aimed = false; S.refuse(); }

/** 把一件东西装上车顶，朝银行那边。x 往左右、z 从车尾往车头量（米）；换了车壳也贴着顶 */
export function onRoof(S, o, x, z) { const V = S.van.van, Q = V.plan, rack = Q.cs === 1 || Q.cs === 2 ? (Q.L.cargo >= 6 ? 0.5 : 0.36) : 0; o.position.set(x, Q.top + Q.lift + rack - 0.02, V.rear + z); o.rotation.y = Math.PI; V.root.add(o); }

const LOBS = [[1, -0.35], [1.25, -0.35], [1.55, 0.25], [1.9, 0.25], [2.4, 0.25]], G = 16; // 越往后抛得越高，和 toss.js 的那几种一样
/** 从 (x, y, z) 弹进车厢口：返回 { vx, vy, vz }；离车尾超过 far 米、怎么弹都会撞墙，返回 null */
export function lob(S, x, y, z, far) {
  const c = S.van.hoop(_a, x, z), hd = Math.hypot(c.x - x, c.z - z), r = S.van.van.hoop.r; if (hd > far || z < c.z + 0.6) return null; const top = c.y + r - 0.15, bot = c.y - r + 0.05, ty = c.y - 0.1;
  for (const [n, dz] of LOBS) {
    const T = (0.5 + hd * 0.066) * n, tz = c.z + dz, vx = (c.x - x) / T, vz = (tz - z) / T, vy = (ty - y) / T + 0.5 * G * T; let ok = false;
    for (let i = 1; i <= 48; i++) {
      const t = (i / 48) * T, px = x + vx * t, pz = z + vz * t, py = y + vy * t - 8 * t * t - 0.12 - 0.2 * t; // 留点余量：逐帧积分会比公式低一点
      if (pz < c.z + 0.6 && Math.abs(px - c.x) < r) { if (py < top) { ok = py > bot; break; } continue; }
      if (S.grid.near(px, pz).some((s) => s.on && py <= s.h && px > s.x0 - 0.32 && px < s.x1 + 0.32 && pz > s.z0 - 0.32 && pz < s.z1 + 0.32)) break;
    }
    if (ok) return { vx, vy, vz };
  }
  return null;
}
