// 镜头晕不晕的量具：不开画面，拿规则和镜头空跑，量它转多快、来回甩几次、鱼和船在不在画面里、鱼看着多大。
import * as THREE from 'three';
import { clamp, smooth } from '../src/core/math';
import type { RideInput, RideState, World } from './api';
import type { RideCam, Subject } from './cam';
import type { Ride } from './sim';

export interface Comfort {
  /** 看了多少秒 */ secs: number; /** 镜头朝向每秒转多少度：九成五的时候不超过、最快 */ yaw95: number; yawMax: number; /** 每分钟一共转了多少度 */ yawSum: number; /** 每分钟来回甩几次（转过去八度以上又转回来） */ swings: number;
  /** 俯仰每秒多少度、画面歪了多少度、视角每秒变多少度 */ pitch95: number; roll: number; fov95: number; /** 远近一秒变几成 */ zoom95: number;
  /** 鱼、人整个在画面里的时间占比 */ fishIn: number; manIn: number; /** 鱼身占屏宽的中位（只算拉扯） */ fishBig: number; /** 船占屏宽的中位 */ boatBig: number; /** 镜头离船多远的中位、最近一成与最远一成、离水最低 */ dist: number; near: number; far: number; low: number; /** 每分钟忽远忽近几次：远近变过两成半又变回来算一次 */ pumps: number; /** 拉扯里鱼身正中不在画面里的时间占比 */ gone: number; /** 天上那段，鱼有一截藏在顶上那条指令后面的时间占比；该准备松手、该松手时，鱼没有整条在画面里的时间占比 */ hid: number; cut: number; /** 哪一招里鱼最常出画 */ lost: string[]; /** 最快转的那几下发生在什么时候 */ worst: string[];
}
const v = () => new THREE.Vector3(), at = (a: number[], q: number) => { const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(b.length * q))] ?? 0; };
/** 照规则里的位置摆出镜头要看的那几个点：和 main.ts 的 subject 一个意思，只是不靠模型 */
export function stand(s: RideState, p: Subject) {
  const b = s.boat, f = s.fish, a = s.air, c = s.cast, y = b.yaw + b.spin, hx = -Math.sin(y), hz = -Math.cos(y), rx = Math.cos(y), rz = -Math.sin(y), put = (q: THREE.Vector3, u: number, w: number, h: number) => q.set(b.x + hx * u + rx * w, h + b.hop, b.z + hz * u + rz * w);
  p.boat.set(b.x, 0, b.z); put(p.bow, 2.3, 0, 0.7); put(p.stern, -2.2, 0, 0.6); put(p.port, 0, -0.8, 0.5); put(p.star, 0, 0.8, 0.5); put(p.head, 0.9, 0, 2.1); p.tight = s.line.mode === 'tight'; p.fish = !!f; p.extraN = 0; p.auxR = p.auxK = p.ring = 0;
  if (f) { p.body.set(f.x, f.y, f.z); const L = (f.draw / 2) * (f.id === 'sardine' ? clamp(5.4 / f.draw, 1, 2.4) : clamp(4.6 / f.draw, 1, 1.6)), cp = Math.cos(f.pitch), q = p.nose.set(-Math.sin(f.yaw) * cp * L, Math.sin(f.pitch) * L, -Math.cos(f.yaw) * cp * L); p.tail.copy(p.body).sub(q); q.add(p.body); p.tip.copy(p.head).lerp(p.body, 0.25); p.tip.y += 1.2; } else p.tip.set(p.head.x + hx * 2, p.head.y + 1.6, p.head.z + hz * 2);
  if (s.phase === 'air' && a?.steal?.go) { const q = a.steal; p.aux.set(q.x, q.y, q.z); p.auxR = q.draw / 2; p.auxK = 1; } else if (s.phase === 'air' && a && !a.over) { p.aux.set(a.lx, 0, a.lz); p.auxK = smooth(0.25, 0.55, a.t / a.dur); p.ring = a.r; } else if (s.phase === 'cast') { p.aux.set(c.x, 0.5, c.z); p.auxK = 1; } else if (s.phase === 'cruise' && c.lock >= 0) { const q = s.shades[c.lock]!; p.aux.set(q.x, 0.8, q.z); p.auxK = 1; }
}
export function comfort(g: Ride, cam: RideCam, w: World, play: (s: RideState, dt: number, now: number) => RideInput, secs: number, aspect: number, from = 0): Comfort {
  const c = new THREE.PerspectiveCamera(56, aspect, 0.1, 900), p: Subject = { boat: v(), head: v(), tip: v(), bow: v(), stern: v(), port: v(), star: v(), fish: false, body: v(), nose: v(), tail: v(), tight: false, aux: v(), auxR: 0, auxK: 0, ring: 0, extra: [], extraN: 0 }, s = g.s, F = 1 / 60, E = new THREE.Euler(), Q = v(), eye = { sea: (x: number, z: number) => 0.35 * Math.sin(x * 0.21 + s.t * 1.3) * Math.cos(z * 0.17), ground: (x: number, z: number) => -w.depth(x, z), rock: (x: number, z: number, r: number) => w.collide(x, z, r) };
  const yv: number[] = [], pv: number[] = [], fv: number[] = [], zv: number[] = [], big: number[] = [], boat: number[] = [], far: number[] = [], worst: [number, string][] = []; let sum = 0, roll = 0, inF = 0, nF = 0, inM = 0, n = 0, low = 9, was: { y: number; p: number; f: number; d: number } | null = null, acc = 0, lastTurn = 0, peak = 0, swings = 0, sy = 0, zoom = 0, zpk = 0, pumps = 0, sky = 0, hid = 0, due = 0, cut = 0; const miss: Record<string, [number, number]> = {};
  const span = (a: THREE.Vector3, b: THREE.Vector3) => { const q = Q.copy(a).project(c), x0 = q.x, y0 = q.y, r = Q.copy(b).project(c); return Math.hypot(r.x - x0, (r.y - y0) / aspect) / 2; }, seen = (q: THREE.Vector3, m = 1) => { const r = Q.copy(q).project(c); return r.z < 1 && Math.abs(r.x) <= m && Math.abs(r.y) <= m; };
  for (let now = 0; now < secs; now += F) {
    g.tick(F, play(s, F, now)); for (const e of g.ev) cam.event(e, s); stand(s, p); cam.apply(c, s, p, eye, F); if (now < from) continue; n++;
    E.setFromQuaternion(c.quaternion, 'YXZ'); const d = c.position.distanceTo(p.boat), o = { y: E.y, p: E.x, f: c.fov, d }; roll = Math.max(roll, Math.abs(E.z)); low = Math.min(low, c.position.y); far.push(d); if (was) { const dy = Math.atan2(Math.sin(o.y - was.y), Math.cos(o.y - was.y)), r = Math.abs(dy) / F; yv.push(r); sum += Math.abs(dy); sy += dy; worst.push([r, `${s.phase}/${s.fish?.act ?? '-'}/${s.fish?.phase ?? '-'}`]); pv.push(Math.abs(o.p - was.p) / F); fv.push(Math.abs(o.f - was.f) / F); zv.push(Math.abs(Math.log(o.d / was.d)) / F);
      // 来回：朝一个方向累计转过八度，再往回转八度，算甩了一次
      if (!acc) { if (Math.abs(sy - lastTurn) > 0.14) { acc = Math.sign(sy - lastTurn); peak = sy; } } else if ((sy - peak) * acc > 0) peak = sy; else if ((peak - sy) * acc > 0.14) { swings++; acc = -acc; lastTurn = peak; peak = sy; } } was = o;
    { const l = Math.log(d); if (!zoom) { if (!zpk) zpk = l; else if (Math.abs(l - zpk) > 0.223) { zoom = Math.sign(l - zpk); zpk = l; } } else if ((l - zpk) * zoom > 0) zpk = l; else if ((zpk - l) * zoom > 0.223) { pumps++; zoom = -zoom; zpk = l; } }
    if (s.phase === 'air' && !s.air!.over && s.air!.t < s.air!.dur * 0.85) { sky++; if ([p.nose, p.tail].some((q) => Q.copy(q).project(c).y > 0.64)) hid++; }
    if (s.phase === 'fight' && ((s.fish!.phase === 'win' && !s.fish!.more) || (s.fish!.act === 'leap' && s.fish!.phase === 'go')) && !s.swing) { due++; if (!seen(p.nose) || !seen(p.tail)) cut++; }
    if (s.phase === 'fight') { const m = (miss[`${s.fish!.act}/${s.fish!.phase}`] ??= [0, 0]); m[1]++; if (!seen(p.body)) m[0]++; }
    inM += seen(p.head) ? 1 : 0; boat.push(span(p.bow, p.stern)); if (p.fish && s.phase !== 'caught') { nF++; inF += seen(p.nose) && seen(p.tail) ? 1 : 0; if (s.phase === 'fight') big.push(span(p.nose, p.tail)); }
  }
  const D = 180 / Math.PI, m = secs - from, top: Record<string, number> = {}; for (const [r, k] of worst) top[k] = Math.max(top[k] ?? 0, r * D);
  return { secs: m, yaw95: at(yv, 0.95) * D, yawMax: at(yv, 1) * D, yawSum: (sum * D * 60) / m, swings: (swings * 60) / m, pitch95: at(pv, 0.95) * D, roll: roll * D, fov95: at(fv, 0.95), zoom95: at(zv, 0.95), fishIn: nF ? inF / nF : 1, manIn: inM / n, fishBig: at(big, 0.5), boatBig: at(boat, 0.5), dist: at(far, 0.5), near: at(far, 0.1), far: at(far, 0.9), low, pumps: (pumps * 60) / m, gone: Object.values(miss).reduce((a, b) => a + b[0], 0) / Math.max(1, Object.values(miss).reduce((a, b) => a + b[1], 0)), hid: sky ? hid / sky : 0, cut: due ? cut / due : 0, lost: Object.entries(miss).filter(([, q]) => q[1] > 20).sort((a, b) => b[1][0] / b[1][1] - a[1][0] / a[1][1]).slice(0, 4).map(([k, q]) => `${k} ${((100 * q[0]) / q[1]).toFixed(0)}%`), worst: Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, r]) => `${k} ${r.toFixed(0)}`) };
}
export const mean = (rs: Comfort[]): Record<string, number> => { const o: Record<string, number> = {}; for (const k of Object.keys(rs[0]!) as (keyof Comfort)[]) if (typeof rs[0]![k] === 'number') o[k] = rs.reduce((a, r) => a + (r[k] as number), 0) / rs.length; return o; };
