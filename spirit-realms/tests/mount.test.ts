/** 骑乘：五十二只都坐得上、坐得稳(不埋进肉里也不悬空)，踩地的步子跟得上骑速；衣装与兵器按代数换样 */
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SPECIES } from '../src/shared/data';
import { armOf, dress, garbOf, STYLES } from '../src/client/render/models/human/garb';
import { HATS } from '../src/client/render/models/human/hat-kinds';
import { WEAR_SH } from '../src/client/render/icons-wear';
import { defaultAvatar, presets, slotKeys } from '../src/shared/avatar';
import { PLAYER } from '../src/shared/constants';
import type { WeaponType } from '../src/shared/types';
import { rideOf } from '../src/shared/ride';

let M: typeof import('../src/client/render/ents/mount'), S: typeof import('../src/client/render/models/saddle');
beforeAll(async () => {
  // 画皮肤用的二维画布在 node 里没有，给个空壳：这里只验骨架与几何
  const ctx = new Proxy({} as Record<string | symbol, unknown>, { get: (t, k) => k in t ? t[k] : /Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'getImageData' || k === 'createImageData' ? (...a: number[]) => { const [w, h] = a.slice(-2); return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h }; } : () => {} });
  Object.assign(globalThis, { document: { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) }, Path2D: class { constructor() { return new Proxy(this, { get: () => () => {} }); } } });
  M = await import('../src/client/render/ents/mount'); S = await import('../src/client/render/models/saddle');
});
const DT = 1 / 120;
type Mt = InstanceType<typeof M.Mount>;
/** 驮着人以骑速跑一阵：每帧回调 */
function ride(sp: string, v: number, sec: number, f: (mt: Mt, i: number) => void, DT = 1 / 120) { const mt = new M.Mount(sp, false, 1), dt = DT; let z = 0; for (let i = 0; i < sec / DT; i++) { z += v * dt; mt.place(0, 0, z, 0, dt); mt.step(dt, { anim: v ? 'run' : 'idle', speed: v, t: i * dt, airborne: false }); mt.m.root.updateMatrixWorld(true); f(mt, i); } mt.dispose(); }

describe('坐骑', () => {
  it('五十二只都有鞍点，体型收在看得过来的范围里', () => {
    for (const s of SPECIES) { expect(S.hasSeat(s.id), s.id).toBe(true); const mt = new M.Mount(s.id, false, 1), T = (mt.m as unknown as { T: { box: THREE.Box3; height: number } }).T, k = S.mountScale(s.id, { h: T.height, l: T.box.max.z - T.box.min.z, w: T.box.max.x - T.box.min.x }); expect(mt.m.height, s.id).toBeLessThanOrEqual(rideOf(s.id).height * 1.15 + .4); expect((T.box.max.z - T.box.min.z) * k, s.id).toBeLessThan(9); mt.dispose(); }
  });
  it('跑起来鞍点不乱跳：起伏有限，人不甩出去', { timeout: 20000 }, () => {
    for (const s of SPECIES) { const y: number[] = [], xz: number[] = []; ride(s.id, rideOf(s.id).speed * PLAYER.sprint, 2.4, (mt, i) => { if (i < 40) return; y.push(mt.off.y); xz.push(Math.hypot(mt.off.x, mt.off.z)); }, 1 / 40); const h = Math.max(...y) - Math.min(...y); expect(Number.isFinite(h), s.id).toBe(true); expect(Math.min(...y), s.id).toBeGreaterThan(.2); expect(h, s.id + ' 起伏').toBeLessThan(.9); expect(Math.max(...xz), s.id).toBeLessThan(2.6); }
  });
  it('鞍点贴着身子：站着、跑着都不悬空，也不偏离正中太多', { timeout: 30000 }, () => {
    const V = new THREE.Vector3(), inv = new THREE.Matrix4();
    for (const s of SPECIES) for (const v of [0, rideOf(s.id).speed * PLAYER.sprint]) ride(s.id, v, 1, (mt, i) => {
      if (i < 20 || i % 10) return; const R = mt.m.root; inv.copy(R.matrixWorld).invert(); let near = 9;
      R.traverse(q => { const m = q as THREE.SkinnedMesh; if (!m.isSkinnedMesh) return; m.skeleton.update(); const p = m.geometry.attributes.position; for (let j = 0; j < p.count; j++) near = Math.min(near, m.applyBoneTransform(j, V.fromBufferAttribute(p, j)).applyMatrix4(m.matrixWorld).applyMatrix4(inv).distanceTo(mt.off)); });
      expect(near, `${s.id} 离身子`).toBeLessThan(.2); if (S.seatOf(s.id).kind !== 'perch') expect(Math.abs(mt.off.x), `${s.id} 偏离正中`).toBeLessThan(.4);
    }, 1 / 40);
  });
  it('踩地的脚不打滑：以真实骑速奔跑，落地那一下脚掌钉在原处', { timeout: 20000 }, () => {
    const out: Record<string, string> = {}, bad: string[] = [];
    for (const s of SPECIES) { const R = rideOf(s.id); if (R.hover || s.body.plan === 'serpent') continue; /* 蛇贴地游走，没有脚 */ const v = R.speed * PLAYER.sprint, tr = new Map<string, { y: number; v: number }[]>(), pv = new Map<string, THREE.Vector3>(); let tips: { b: THREE.Bone; at: THREE.Vector3; n: string }[] | null = null;
      ride(s.id, v, 4, (mt, i) => { const m = mt.m as unknown as { T: { geo: THREE.BufferGeometry; bones: { name: string; p: number[] }[]; height: number }; bones: Map<string, THREE.Bone> };
        // 脚＝没有下级骨头、最低处贴着地面的那几块；取它最低的一点
        if (!tips) { const g = m.T.geo, P = g.attributes.position, I = g.attributes.skinIndex, H = m.T.height, low = new Map<number, THREE.Vector3>(); for (let j = 0; j < P.count; j++) { const b = I.getX(j), y = P.getY(j), o = low.get(b); if (y < H * .06 && (!o || y < o.y)) low.set(b, new THREE.Vector3(P.getX(j), y, P.getZ(j))); } tips = [...low].filter(([b]) => b > 0).map(([b, p]) => ({ b: m.bones.get(m.T.bones[b].name)!, n: m.T.bones[b].name, at: p.sub(new THREE.Vector3(...m.T.bones[b].p as [number, number, number])) })); }
        if (i < 120) return; for (const t of tips) { const w = t.b.localToWorld(t.at.clone()), o = pv.get(t.n); if (o) { let l = tr.get(t.n); if (!l) tr.set(t.n, l = []); l.push({ y: (w.y + o.y) / 2, v: Math.abs(w.z - o.z) / DT / v }); } pv.set(t.n, w); } });
      const r = [...tr].map(([n, l]) => { const y = Math.min(...l.map(x => x.y)), on = l.filter(x => x.y < y + .05).map(x => x.v).sort((a, b) => a - b); return { n, y, d: on.length / l.length, m: on[Math.floor(on.length * .2)] }; }); out[s.id] = r.map(x => `${x.n}:${x.m.toFixed(2)}/${(x.d * 100).toFixed(0)}%@${x.y.toFixed(2)}`).join(' '); if (!r.length || r.filter(x => x.m < .35).length < Math.min(2, r.length / 2) || r.some(x => /^leg/.test(x.n) && x.m > .45)) bad.push(s.id); }
    if (process.env.SLIP) for (const [k, x] of Object.entries(out)) console.log(k, x); expect(bad).toEqual([]);
  });
  it('跑起来脚不铲进地里：每条腿最低也不低于地面五厘米', { timeout: 30000 }, () => {
    const V = new THREE.Vector3(), bad: string[] = [], out: string[] = [];
    for (const s of SPECIES) { const R = rideOf(s.id); if (R.hover || s.body.plan === 'serpent') continue; const low = new Map<string, number>(); let pick = [] as { m: THREE.SkinnedMesh; j: number[]; n: string }[];
      ride(s.id, R.speed * PLAYER.sprint, 2, (mt, i) => { if (i < 40 || i % 2) return; const B = (mt.m as unknown as { T: { bones: { name: string }[] } }).T.bones;
        if (!pick.length) { mt.m.root.traverse(q => { const m = q as THREE.SkinnedMesh; if (!m.isSkinnedMesh) return; const by = new Map<number, number[]>(), I = m.geometry.attributes.skinIndex; for (let j = 0; j < I.count; j++) { const b = I.getX(j); if (/^(leg|claw)/.test(B[b]?.name ?? '')) (by.get(b) ?? by.set(b, []).get(b)!).push(j); } for (const [b, j] of by) pick.push({ m, j, n: B[b].name }); }); }
        for (const { m, j, n } of pick) { m.skeleton.update(); const p = m.geometry.attributes.position; for (const x of j) low.set(n, Math.min(low.get(n) ?? 9, m.applyBoneTransform(x, V.fromBufferAttribute(p, x)).applyMatrix4(m.matrixWorld).y)); } }, 1 / 60);
      out.push(`${s.id} ${[...low].map(([n, y]) => `${n}:${y.toFixed(2)}`).join(' ')}`); for (const [n, y] of low) if (y < -.05) bad.push(`${s.id} ${n} ${y.toFixed(2)}`); }
    if (process.env.SLIP) console.log(out.join('\n')); expect(bad).toEqual([]);
  });
});

describe('衣装与兵器的样子', () => {
  const av = defaultAvatar, ids = new Set(presets.flatMap(p => slotKeys.map(k => p.av[k]))), TYPES = 'sword greatsword dagger spear hammer scythe bow gun staff fist whip fan ring umbrella lute cannon'.split(' ') as WeaponType[];
  it('九代衣鞋腕都落在现成的捏脸模块上，男女都有', () => {
    for (const { av: o } of presets.slice(0, 2)) for (let t = 0; t < 9; t++) { const b = o.b, a = dress(o, garbOf({ head: `hat_${t}`, body: `coat_${t}`, feet: `boot_${t}`, wrist: `cuff_${t}` })); for (const k of ['t', 'p', 'l', 's', 'g', 'c'] as const) { const v = a[k] as string | 0; if (v) expect(ids.has(v), `${b}${t} ${k}=${v}`).toBe(true); } expect(a.h).toBe(o.h); }
  });
  it('没穿、或选了照捏脸，就原样不动；只穿一件只换那一处', () => {
    expect(dress(av, garbOf(undefined))).toBe(av); expect(garbOf({ plain: true, body: 'coat_3' })).toBeNull(); const a = dress(av, garbOf({ feet: 'boot_5' })); expect(a.t).toBe(av.t); expect(a.s).not.toBeUndefined(); expect(Object.keys(a.d!)).toEqual(['s']);
  });
  it('相邻两代的配色一眼分得开；十六种兵器的图标都画了', () => {
    for (let t = 1; t < 9; t++) expect(STYLES[t].coat[0]).not.toBe(STYLES[t - 1].coat[0]); for (const w of TYPES) expect(WEAR_SH[`arm_${w}`], w).toBeTypeOf('function'); expect(HATS).toHaveLength(9);
  });
  it('兵器 id 认得出种类与代数，认不得的当空手', () => { expect(armOf('arm_greatsword_8')).toEqual({ type: 'greatsword', tier: 8 }); for (const x of [undefined, '', 'arm_sword', 'axe_iron', 'hat_3']) expect(armOf(x)).toBeNull(); });
});
