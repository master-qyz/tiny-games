/** 变身那套动作的时间轴：姿势表连不连贯、落没落地、转没转满，灵甲与刃尾按不按先后合上，人站没站定，镜头转没转向 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PLAYER, RISE } from '../src/shared/constants';
import { ColliderSet } from '../src/shared/physics';
import { WEAPONS } from '../src/shared/data/weapons';
import type { WeaponType } from '../src/shared/types';
import { BEATS, FLY, armLit, beatOf, burst, coreLit, gate, pop, riseAt, riseY, riseYaw } from '../src/client/render/models/human/rise';
import { Animator, type AnimIn } from '../src/client/render/models/human/anim';
import { Skel } from '../src/client/render/models/human/rig';
import { Body } from '../src/client/input/body';
import { CameraRig } from '../src/client/input/camera';

const N = 29, at = (t: number) => { const o = new Float32Array(N); riseAt(t, o); return o; };
describe('时间轴', () => {
  it('各时刻先后不乱，总长不超过一秒二五', () => { const l = [RISE.coil, RISE.leap, RISE.open, RISE.drop, RISE.land, RISE.free, RISE.end]; expect([...l].sort((a, b) => a - b)).toEqual(l); expect(RISE.end).toBeLessThanOrEqual(1.25); });
  it('蓄力前不离地，最高约八成米，顶上停得住，越落越快，触地时正好踩实', () => {
    for (let t = 0; t <= RISE.leap; t += 0.02) expect(riseY(t)).toBeLessThan(0.03); let top = 0; for (let t = 0; t < 1.2; t += 0.005) top = Math.max(top, riseY(t)); expect(top).toBeGreaterThan(0.75); expect(top).toBeLessThan(0.88);
    for (let t = 0.56; t < 0.7; t += 0.02) expect(riseY(t), '亮相那一下悬着不动').toBeGreaterThan(top - 0.04); const v = (t: number) => (riseY(t + 0.004) - riseY(t - 0.004)) / 0.008; expect(v(RISE.land - 0.01)).toBeLessThan(v(RISE.drop) * 1.5); expect(v(RISE.land - 0.01)).toBeLessThan(-6); for (let t = RISE.land; t < 1.2; t += 0.02) expect(riseY(t)).toBeLessThan(1e-3);
  });
  it('腾起时拧转满一圈，展开之前转完，之后面朝原来的方向', () => { expect(Math.abs(riseYaw(RISE.leap))).toBeLessThan(0.3); expect(riseYaw(RISE.open + 0.1)).toBeGreaterThan(6.2); for (const t of [0.65, 0.8, 1, 1.15]) expect(riseYaw(t)).toBeCloseTo(Math.PI * 2, 2); });
  it('姿势一帧接一帧连得上，没有哪一路突然跳', () => { let p = at(0); for (let t = 1 / 240; t < RISE.end; t += 1 / 240) { const q = at(t); for (let i = 0; i < N; i++) { expect(Number.isFinite(q[i])).toBe(true); expect(Math.abs(q[i] - p[i]), `第 ${i} 路 ${t.toFixed(3)} 秒`).toBeLessThan(i === 4 ? 0.25 : i === 28 ? 0.2 : 0.13); } p = q; } });
  it('灵甲分四拍扣到身上：腿脚、裙腰、胸背连肩、小臂连头侧；九片刃尾从中间往两边依次弹开，过头再收回，下落之前全开；亮相时再弹一下', () => {
    const when = (f: (t: number) => number) => { for (let t = 0; t < 1.2; t += 0.002) if (f(t) > 0.5) return t; return 9; }, parts = [0, 1, 2, 3].map(b => when(t => gate(t, b))), tails = [0, 1, 2, 3, 4].map(r => when(t => pop(t, r))); for (const l of [parts, tails]) for (let i = 1; i < l.length; i++) expect(l[i]).toBeGreaterThan(l[i - 1] + 0.01);
    expect([0.2, 1, 1.25, 1.75].map(y => beatOf(y))).toEqual([0, 1, 2, 3]); expect(beatOf(0.97, true), '护臂跟头饰同一拍').toBe(3); expect(parts[0]).toBeGreaterThan(RISE.open - 0.03); expect(BEATS[3] + FLY, '悬停一开头就穿齐').toBeLessThan(0.69); expect(tails[0]).toBeGreaterThan(parts[1]); for (let r = 0; r < 5; r++) expect(pop(0.7, r), '下落之前全开').toBeGreaterThan(0.95); expect(pop(RISE.land + 0.27, 2), '甩剑到位再弹一下').toBeGreaterThan(1.08); for (let r = 0; r < 5; r++) expect(pop(RISE.end, r)).toBeCloseTo(1, 2); for (let r = 0; r < 5; r++) { let m = 0; for (let t = 0; t < 1.2; t += 0.005) m = Math.max(m, pop(t, r)); expect(m).toBeGreaterThan(1.05); expect(m).toBeLessThan(1.3); expect(pop(RISE.land + 0.05, r)).toBeCloseTo(1, 1); }
  });
  it('光跟着动作走：蓄力聚在胸口，转身那一圈兵器最亮，四肢张开那一瞬光晕最强、两三帧就退，触地后全落回常亮', () => {
    const best = (f: (t: number) => number) => { let m = -1, at = 0; for (let t = 0; t < 1.2; t += 0.005) if (f(t) > m) { m = f(t); at = t; } return at; }; expect(coreLit(0)).toBe(0); expect(coreLit(RISE.leap - 0.01)).toBeGreaterThan(0.95); expect(coreLit(RISE.open)).toBeLessThan(0.01); expect(burst(RISE.leap)).toBe(0);
    const a = best(armLit); expect(a).toBeGreaterThan(RISE.leap); expect(a).toBeLessThan(RISE.open + 0.01); expect(armLit(RISE.coil)).toBe(1); const b = best(burst); expect(Math.abs(b - 0.56)).toBeLessThan(0.025); expect(burst(0.63), '悬停时看得清甲').toBeLessThan(0.4); for (const t of [RISE.land + 0.12, RISE.end]) { expect(burst(t)).toBeCloseTo(0, 5); expect(armLit(t)).toBeCloseTo(1, 5); }
  });
});

describe('人身上', () => {
  const run = (kind: WeaponType | null, each: (t: number, s: Skel, an: Animator) => void, ground = true) => {
    const sk = new Skel('f'), an = new Animator(sk), root = new THREE.Group(); root.add(sk.root); const I: AnimIn = { kind, tip: 1, two: kind === 'spear' ? [0, 0.36, 0] : null, hold: null, tool: null, swing: 0, twoT: null, wing: null, wingKind: null, npc: false }, s: any = { anim: ground ? 'idle' : 'fall', airborne: !ground, speed: 0, t: 0 };
    for (let i = 0; i < 40; i++) an.update(1 / 60, s, I, root); for (let t = 0; t < RISE.end + 0.3; t += 1 / 60) { s.rise = t < RISE.end ? { t, at: 0 } : undefined; an.update(1 / 60, s, I, root); root.updateMatrixWorld(true); each(t, sk, an); }
  }, P = (s: Skel, n: string) => s.b(n).getWorldPosition(new THREE.Vector3());
  it('十六种兵器都做得完：没有坏值，站着的脚不进土，蹲低时脚不搓地', () => {
    for (const k of [null, ...Object.keys(WEAPONS)] as (WeaponType | null)[]) { let foot: THREE.Vector3 | null = null; run(k, (t, s) => { for (const b of s.bones) { const q = b.quaternion; if (![q.x, q.y, q.z, q.w].every(Number.isFinite)) throw new Error(`${k} ${t} ${b.name}`); } for (const n of ['footL', 'footR']) expect(P(s, n).y, `${k} ${n} ${t.toFixed(2)}`).toBeGreaterThan(0.03); if (t > 0.21 && t < 0.27) { const f = P(s, 'footL'); if (foot) expect(Math.hypot(f.x - foot.x, f.z - foot.z), `${k} 滑脚`).toBeLessThan(0.02); foot = f; } }); }
  });
  it('触地：单膝着地、左手按地；收势完站回持械姿势', () => { let hip = 9, knee = 9, hand = 9, end = 0; run('sword', (t, s) => { if (t > RISE.land && t < RISE.land + 0.08) { hip = Math.min(hip, P(s, 'hips').y); knee = Math.min(knee, P(s, 'shinL').y); hand = Math.min(hand, P(s, 'handL').y); } if (t > RISE.end + 0.2) end = P(s, 'hips').y; }); expect(hip).toBeLessThan(0.48); expect(knee).toBeLessThan(0.16); expect(hand).toBeLessThan(0.16); expect(end).toBeGreaterThan(0.82); });
  it('还悬在半空就不做砸地：下砸前让回下落的姿势', () => { run('sword', (t, _s, an) => { if (t > RISE.land + 0.05) expect((an as unknown as { rw1: number }).rw1).toBe(0); }, false); });
});

describe('操作与镜头', () => {
  const flat = { height: () => 0, half: 200, water: null, void: null } as never, cols = new ColliderSet(), idle = { mx: 0, mz: 0, run: false, jumpHeld: false, mul: 0, feather: false, breath: true };
  it('按下就站定：余速、没走完的闪避与击退一并收住；半空里照旧往下落', () => {
    const b = new Body(flat, cols); for (let i = 0; i < 60; i++) b.update(1 / 60, { ...idle, mz: 1, mul: 1, run: true }); b.impulse('dash', 5, 0, 0, 0.28); b.update(1 / 60, idle); b.halt(); const x = b.x, z = b.z; for (let i = 0; i < 50; i++) b.update(1 / 60, { ...idle, mz: 0 }); expect(Math.hypot(b.x - x, b.z - z)).toBeLessThan(1e-3);
    const a = new Body(flat, cols); a.set(0, 3, 0); a.grounded = false; a.vy = -1; a.halt(); for (let i = 0; i < 60; i++) a.update(1 / 60, idle); expect(a.grounded).toBe(true); expect(a.y).toBeCloseTo(0, 2); a.pressJump(); for (let i = 0; i < 6; i++) a.update(1 / 60, idle); expect(a.grounded, '动作里跳不起来').toBe(true); expect(PLAYER.jump).toBeGreaterThan(0);
  });
  it('蓄力推近、展开外扩，触地后三成秒内还原；水平朝向与俯仰设定分毫不动', () => {
    const cam = new THREE.PerspectiveCamera(62, 1.6, 0.1, 100), rig = new CameraRig(cam), w = { terrain: flat, cols } as never, o = { fov: 62, aim: false, build: false, speed: 0, lift: 0 }, go = (n: number) => { for (let i = 0; i < n; i++) rig.update(1 / 60, w, 0, 0, 0, o); }, d = () => Math.hypot(cam.position.x, cam.position.y - 1.6, cam.position.z); rig.yaw = 0.7; go(120); const d0 = d(), y0 = cam.rotation.y, p0 = rig.pitch;
    rig.rise(0); go(Math.round(RISE.leap * 60)); expect(d() / d0).toBeLessThan(0.87); expect(d() / d0).toBeGreaterThan(0.76); go(Math.round((RISE.open + 0.1 - RISE.leap) * 60)); expect(cam.fov).toBeGreaterThan(65); expect(cam.fov).toBeLessThan(71); go(Math.round((RISE.land + 0.3 - RISE.open - 0.1) * 60)); expect(Math.abs(cam.fov - 62)).toBeLessThan(0.8); expect(Math.abs(d() / d0 - 1)).toBeLessThan(0.03); expect(cam.rotation.y).toBe(y0); expect(rig.pitch).toBe(p0); expect(rig.yaw).toBe(0.7);
  });
});
