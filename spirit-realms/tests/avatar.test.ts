import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtempSync, rmSync, readFileSync, statSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { avatarOf, cleanAvatar, cleanLook, defaultAvatar, legacyAvatar, presets, randomAvatar, type Avatar } from '../src/shared/avatar';
import type WebSocket from 'ws';
import type { SMsg } from '../src/shared/protocol';
import { Rooms } from '../src/server/rooms';
import { Rng } from '../src/shared/math';
import { Animator, type AnimIn } from '../src/client/render/models/human/anim';
import { apose, avatarIndex } from '../src/client/render/models/human/avatar-index';
import { avatarIds, avatarUse, changeBody, npcAvatar, unpackAvatar, useAvatar, waitAvatar } from '../src/client/render/models/human/avatar-load';
import { avatarSkeleton, takeAvatar } from '../src/client/render/models/human/avatar';
import { FIG, HUMAN_BONES, Skel } from '../src/client/render/models/human/rig';
import { repairSave } from '../src/sim/repair';
import { viewOf } from '../src/sim/views';
import { Game, newSave } from '../src/sim/game';
import { boot, FakeConn } from './helpers';

const dir = 'src/client/assets/avatar/', rows = Object.values(avatarIndex).flat();
const assets = new Map(rows.map(p => [p.id, unpackAvatar(readFileSync(dir + p.id + '.bin'), p)]));
const parts = (a: Avatar) => avatarIds(a).map(id => assets.get(id)!);
const bare: AnimIn = { kind: null, tip: 1, two: null, hold: null, tool: null, swing: 0, twoT: null, wing: null, wingKind: null, npc: false };
const old = { hue: 160, hair: 1, skin: 1, robe: 2 };
describe('人物模块', () => {
  for (const info of rows) it(info.id + ' 解码、索引、蒙皮', () => {
    const p = assets.get(info.id)!, n = p.zone.length;
    expect(info.bytes).toBeLessThanOrEqual((info.slot === 'npc' ? 76 : 60) * 1024);
    expect(p.idx.length).toBe(info.tris * 3); expect(p.low.length).toBeGreaterThan(0); expect(p.low.length).toBeLessThanOrEqual(p.idx.length);
    for (const idx of [p.idx, p.low]) expect(idx.every(i => i < n)).toBe(true);
    expect(p.pos.length).toBe(n * 3); expect(p.pos.every(Number.isFinite)).toBe(true);
    expect(p.joints.every(i => i < HUMAN_BONES.length)).toBe(true);
    let ok = true;
    for (let i = 0; i < n; i++) { const v = 4 * i; if (p.weights[v] + p.weights[v + 1] + p.weights[v + 2] + p.weights[v + 3] !== 255) ok = false; }
    expect(ok).toBe(true);
    if (info.body !== 'any' && !['body', 'head', 'hair', 'npc'].includes(info.slot)) expect(p.alt?.length).toBe(n * 3);
    if (info.slot === 'head') expect(p.delta).toHaveLength(5);
  });
  it('包含贴花图集，损坏的包不能进入缓存', () => {
    expect(statSync(dir + 'atlas.webp').size).toBeLessThanOrEqual(60 * 1024);
    const sum = (npc: boolean) => rows.reduce((n, p) => (p.slot === 'npc') === npc ? n + p.bytes : n, 0);
    expect(sum(false) + statSync(dir + 'atlas.webp').size).toBeLessThanOrEqual(1600000); expect(sum(true)).toBeLessThanOrEqual(900000);
    const b = readFileSync(dir + rows[0].id + '.bin'); b[24] ^= 1; expect(() => unpackAvatar(b, rows[0])).toThrow();
  });
  it('清洗只保留有限的款式、滑杆和颜色', () => {
    const cyclic: Record<string, unknown> = {}; cyclic.k = cyclic.f = cyclic;
    for (const x of [undefined, null, [], 1n, cyclic, true, NaN, 'm', { t: [], p: 0, s: '__proto__', k: 'red', f: { mark: Infinity } }, { b: {}, t: 'x'.repeat(1e6), h: 'top-f1', k: { main: '#fff' } }]) {
      const a = cleanAvatar(x); expect(a).toEqual(defaultAvatar); expect(JSON.stringify(a).length).toBeLessThan(512);
    }
    const a = cleanAvatar({ b: 'm', p: 'bottom-f1', h: 0, t: 0, k: { tip: '#aBcDef', hair: 'red' }, f: { eyes: 17, jaw: -2, cheek: .386, ear: Infinity } });
    expect(a).toMatchObject({ p: 'bottom-f1', h: 0, t: 'top-m3', k: { tip: '#abcdef', hair: '' }, f: { eyes: 3, jaw: -1, cheek: .39, ear: 0 } });
    expect(cleanAvatar(a)).toEqual(a); expect(cleanLook({ ...old, unused: cyclic })).toEqual(old);
  });
  it('默认启用新人物，只有 avatar=0 回退旧人物', () => {
    try {
      expect(avatarUse.on).toBe(true);
      for (const s of [null, '', 'typo']) { useAvatar(s); expect(avatarUse.on).toBe(true); expect(avatarOf(old)).toEqual(legacyAvatar(old)); }
      useAvatar('0'); expect(avatarUse).toEqual({ on: false, preset: null });
      useAvatar('1'); expect(avatarUse).toEqual({ on: true, preset: null });
      useAvatar('m3'); expect(avatarUse).toEqual({ on: true, preset: presets[5].av });
    } finally { useAvatar(null); }
  });
  it('旧外观稳定，六套与混搭可反复清洗', () => {
    expect(avatarOf(old)).toEqual(legacyAvatar({ ...old })); expect(avatarOf(old)).toMatchObject({ b: 'f', h: 'hair-f3', k: { skin: '#fcd9c0', hair: '#5a3830' } });
    const rng = new Rng(7); expect(presets).toHaveLength(6);
    for (const a of [...presets.map(p => p.av), ...Array.from({ length: 20 }, () => randomAvatar(rng))]) {
      expect(cleanAvatar(a)).toEqual(a); expect(avatarIds(a).every(id => assets.has(id))).toBe(true); expect(JSON.stringify(a).length).toBeLessThan(512);
    }
  });
  it('换体型保留套装编号、混搭款式、自定脸型和染色', () => {
    for (const { id, av } of presets) {
      const b = av.b === 'f' ? 'm' : 'f';
      expect(changeBody(av, b)).toEqual(presets.find(p => p.id === b + id.slice(1))!.av);
    }
    const mix = cleanAvatar({ ...defaultAvatar, t: 'top-f2', p: 'bottom-m1', h: 0, f: { nose: .8 }, k: { hair: '#443322' } });
    expect(changeBody(mix, 'm')).toMatchObject({ b: 'm', t: 'top-m2', p: 'bottom-m1', h: 0, f: mix.f, k: mix.k });
    const rng = new Rng(819);
    for (let i = 0; i < 64; i++) {
      const a = changeBody(randomAvatar(rng), i % 2 ? 'f' : 'm');
      expect(a).toEqual(cleanAvatar(a)); expect(a.t && a.p && a.s).toBeTruthy();
      expect(avatarIds(a).every(id => assets.has(id))).toBe(true);
    }
  });
  it('setLook 清洗、限频，同步本人、可见实体与队友并存盘', () => {
    const { game, p, cmd, conns, run } = boot(2);
    run(.2); conns.forEach(c => c.clear());
    const look = { ...old, av: { ...defaultAvatar, f: { ...defaultAvatar.f, jaw: 18 }, p: 'invalid' } };
    const clean = cleanLook(look);
    cmd(JSON.parse(JSON.stringify({ c: 'setLook', look }))); run(.1);
    expect(conns[0].of('self').some(m => m.s.profile?.look?.av)).toBe(true);
    expect(conns[0].of('self').find(m => m.s.profile)?.s.profile?.look).toEqual(clean);
    expect(conns[1].of('ents').flatMap(m => m.upd ?? []).find(e => e.id === p.id)?.look).toEqual(clean);
    expect(conns[1].of('party')[0].p.find(v => v.id === p.id)?.look).toEqual(clean);
    cmd({ c: 'setLook', look: old }); expect(p.save.look).toEqual(clean);
    run(1); const next = { ...old, av: randomAvatar(new Rng(11)) };
    cmd({ c: 'setLook', look: next }); run(.1); game.saveNow();
    expect(repairSave(JSON.parse(JSON.stringify(game.save))).players[p.pid].look).toEqual(next);
  });
  it('单机换装不限频', () => {
    const { p, cmd } = boot(1);
    for (const hair of [1, 2, 3]) { cmd({ c: 'setLook', look: { ...old, hair } }); expect(p.save.look.hair).toBe(hair); }
  });
  it('旧人物五组动作的全部世界矩阵与存档的基准逐位相同(有意改动作时才更新)', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(.42);
    try {
      const sk = new Skel(), an = new Animator(sk), root = new THREE.Group();
      root.add(sk.root);
      const snapshots = [];
      for (const anim of ['idle', 'walk', 'run', 'swim', 'attack'] as const) {
        const speed = anim === 'walk' || anim === 'swim' ? 2 : anim === 'run' ? 7 : 0;
        const cast = anim === 'attack' ? { anim: 'slash' as const, t: 0, dur: 1, combo: 0 } : undefined;
        for (let i = 0; i < 21; i++) {
          root.position.z += speed / 60;
          an.update(1 / 60, { anim, speed, t: i / 60, airborne: false, cast }, bare, root);
        }
        root.updateMatrixWorld();
        snapshots.push(createHash('sha256').update(new Float64Array(sk.bones.flatMap(b => b.matrixWorld.elements))).digest('hex'));
      }
      expect(snapshots).toEqual([
        '1f35aced48885fd24d948b007e1f8ecbc69aeb79c2c0ab9a976c3fc97eb4db56',
        'bc2d8133ef941a512af1d295215ce5a1b02ac9ab403f8b31ee0378feb1047166',
        '77986690e7680f35de809882af022e0777d2335cb4c67c1b1ce2a3caa8a53541',
        'f908657c7ea8d7807c9562d2947249d9b5d0ba140da00d1b928dd20822635315',
        'd8bc84de1b4cad2ada02bb64ca9348d875b606d3f25823edadec3e9c54c37777'
      ]);
    } finally { random.mockRestore(); }
  });
  it('v2 尺寸和静止关节与导出的 rig 一致', () => {
    const sk = new Skel('v2');
    expect(sk.dims).toMatchObject({
      SHOULDER: [.116, 1.303, -.014], UPPER: .225, FORE: .209, HIP: [.077, .89, 0], THIGH: .4, SHIN: .41,
      HIPS_Y: .915, SPINE_Y: 1.04, CHEST_Y: 1.145, NECK_Y: 1.366, HEAD_Y: 1.448, SKIRT_Y: [1, .7, .38],
    });
    expect(sk.bones.map(b => b.name)).toEqual(Object.keys(apose));
    const limbs: Record<string, number[]> = { fore: [.116, 1.078, -.014], hand: [.116, .869, -.014], fing: [.116, .799, -.01], sleeve: [.116, .983, -.044], shin: [.077, .49, 0], foot: [.077, .08, -.01] };
    for (const { name, m } of sk.defs) {
      const a = apose[name], limb = limbs[name.slice(0, -1)];
      const pos = limb ? [name.endsWith('L') ? limb[0] : -limb[0], limb[1], limb[2]] : [a[3], a[7], a[11]];
      expect(m.elements.slice(12, 15), name).toEqual(pos);
    }
  });
  it('上场比例对齐设计图：下巴、头顶、肩线与头宽', () => {
    // 设计图六张立绘上量得的平均值(米)，脚底为 0；眼看的“脖子长、肩窄”就看这几项
    for (const [b, chin, crown, half] of [['f', 1.415, 1.67, .158], ['m', 1.452, 1.7, .182]] as const) {
      const sk = new Skel(b), rig = avatarSkeleton(sk); sk.root.updateMatrixWorld(true); rig.update();
      const p = parts({ ...defaultAvatar, b }), g = takeAvatar([p[0]], { ...defaultAvatar, b }), at = (bone: string, v: THREE.Vector3) => v.applyMatrix4(new THREE.Matrix4().fromArray(rig.boneMatrices!, HUMAN_BONES.findIndex(x => x.name === bone) * 16));
      expect(at('head', new THREE.Vector3(0, 1.437, .06)).y).toBeCloseTo(chin, 2); expect(at('head', new THREE.Vector3(0, 1.72, 0)).y).toBeCloseTo(crown, 2);
      const m = new THREE.SkinnedMesh(g.main); m.bind(rig, new THREE.Matrix4()); let wide = 0; const v = new THREE.Vector3();
      for (let i = 0; i < g.main.attributes.position.count; i++) { m.getVertexPosition(i, v); if (v.y > 1.24 && v.y < 1.32) wide = Math.max(wide, v.x); }
      expect(wide).toBeGreaterThan(half - .006); expect(wide).toBeLessThan(half + .006);
      g.free(); rig.dispose(); sk.suit.dispose(); sk.skeleton.dispose();
    }
  });
  it('手掌贴腿、拇指朝前：手的宽面与前后方向一致，弯指才不会横着散开', () => {
    for (const b of ['f', 'm'] as const) {
      const sk = new Skel(b), rig = avatarSkeleton(sk), g = takeAvatar([assets.get('body-' + b)!], { ...defaultAvatar, b }), m = new THREE.SkinnedMesh(g.main), v = new THREE.Vector3(); sk.root.updateMatrixWorld(true); rig.update(); m.bind(rig, new THREE.Matrix4());
      for (const n of ['L', 'R']) {
        const hand = HUMAN_BONES.findIndex(x => x.name === 'hand' + n), ps: number[][] = [], J = g.main.attributes.skinIndex.array, K = g.main.attributes.skinWeight.array;
        for (let i = 0; i < g.main.attributes.position.count; i++) for (let j = 0; j < 4; j++) if (J[i * 4 + j] === hand && K[i * 4 + j] > 150) { m.getVertexPosition(i, v); ps.push([v.x, v.z]); }
        const mx = ps.reduce((a, q) => a + q[0], 0) / ps.length, mz = ps.reduce((a, q) => a + q[1], 0) / ps.length, xx = ps.reduce((a, q) => a + (q[0] - mx) ** 2, 0), zz = ps.reduce((a, q) => a + (q[1] - mz) ** 2, 0), xz = ps.reduce((a, q) => a + (q[0] - mx) * (q[1] - mz), 0);
        expect(Math.abs(Math.abs(.5 * Math.atan2(2 * xz, xx - zz)) - Math.PI / 2)).toBeLessThan(.12);
      }
      g.free(); rig.dispose(); sk.suit.dispose(); sk.skeleton.dispose();
    }
  });
  it('撤销 A 姿势后双腕、双踝落在静止关节', () => {
    const sk = new Skel('v2'), rig = avatarSkeleton(sk); sk.root.updateMatrixWorld(true); rig.update();
    for (const s of [1, -1]) for (const hand of [true, false]) {
      const i = HUMAN_BONES.findIndex(b => b.name === (hand ? 'hand' : 'foot') + (s === 1 ? 'L' : 'R'));
      const v = hand ? new THREE.Vector3(s * .306253, .912923, -.014) : new THREE.Vector3(s * .10103, .080357, -.01);
      const rest = hand ? new THREE.Vector3(s * .116, .869, -.014) : new THREE.Vector3(s * .077, .08, -.01);
      v.applyMatrix4(new THREE.Matrix4().fromArray(rig.boneMatrices!, i * 16));
      expect(v.distanceTo(rest)).toBeLessThan(1e-5);
      expect(rig.bones[i]).toBe(sk.bones[i]);
    }
    rig.dispose(); sk.suit.dispose(); sk.skeleton.dispose();
  });
  it('v2 走跑异侧摆臂，支撑脚不滑动，鞋跟和前掌不陷地', () => {
    for (const [speed, fig] of [[2, 'f'], [7, 'f'], [2, 'm'], [7, 'm']] as const) {
      const sk = new Skel(fig), an = new Animator(sk), root = new THREE.Group(); root.add(sk.root);
      const at = (b: string, y = 0, z = 0) => sk.b(b).localToWorld(new THREE.Vector3(0, y, z));
      let last = 0, contacts = 0; // 起步相位是随机的，跑步时脚掌放平只有一两帧：按 240 帧取样，才不会偶尔一帧都碰不上
      for (let i = 0; i < 480; i++) {
        root.position.z += speed / 240;
        an.update(1 / 240, { anim: speed === 2 ? 'walk' : 'run', speed, t: i / 240 }, bare, root);
        const dz = at('footL').z - at('footR').z;
        if (Math.abs(dz) > .1) expect(dz * (at('handR').z - at('handL').z)).toBeGreaterThan(0);
        expect(Math.min(at('footL', -.08, .15).y, at('footL', -.08, -.075).y)).toBeGreaterThan(-.0001);
        const foot = at('footL');
        if (Math.abs(foot.y - .08) > .0001) { last = 0; continue; }
        if (last) { contacts++; expect(Math.abs(foot.z - last)).toBeLessThan(.001); }
        last = foot.z;
      }
      expect(contacts).toBeGreaterThan(0);
    }
  });
  it('v2 长枪副手跟随主手握点，坐姿双脚落地', () => {
    const sk = new Skel('v2'), an = new Animator(sk), root = new THREE.Group(); root.add(sk.root);
    an.combat = 2;
    const [x, y, z] = sk.dims.GRIP;
    const thrust = { anim: 'thrust' as const, combo: 0, t: 0, dur: 1 };
    for (let i = 0; i < 105; i++) {
      an.update(1 / 60, { anim: i < 30 ? 'idle' : 'attack', speed: 0, t: i / 60, cast: i < 30 ? undefined : thrust }, { ...bare, kind: 'spear', two: [0, .36, 0] }, root);
      const target = sk.b('handR').localToWorld(new THREE.Vector3(x, y, z + .36));
      expect(sk.b('handL').localToWorld(new THREE.Vector3(-x, y, z)).distanceTo(target)).toBeLessThan(.001);
    }
    for (let i = 0; i < 30; i++) an.update(1 / 60, { anim: 'idle', sitting: true, speed: 0, t: i / 60 }, bare, root);
    for (const b of ['footL', 'footR']) expect(sk.b(b).getWorldPosition(new THREE.Vector3()).y).toBeCloseTo(.08, 4);
  });
  it('六套不超过各槽预算之和，远近共用顶点，捏脸应用到头模', () => {
    for (const { av } of presets) {
      const p = parts(av), g = takeAvatar(p, av), near = g.main.index!.count;
      expect(near / 3).toBeLessThanOrEqual(25200); expect(g.low.index!.count / near).toBeLessThan(.7);
      expect(g.main.attributes.position).toBe(g.low.attributes.position);
      const changed = takeAvatar(p, { ...av, f: { ...av.f, jaw: 1 } });
      expect(changed.main.attributes.position.array.some((v, i) => v !== g.main.attributes.position.array[i])).toBe(true);
      changed.free(); g.free();
    }
  });
  it('头和身体共用肤色暗部，衣料可独立指定暗部', () => {
    const [body, head] = parts(defaultAvatar), shirt = assets.get('demo-top')!;
    const patch = { ...shirt, info: { ...shirt.info, zones: shirt.info.zones.map(z => ({ ...z, hex: '#ffffff', shadeHex: '#80a0c0' })) } };
    const g = takeAvatar([body, head, patch], defaultAvatar);
    const t = g.main.attributes.aTone, c = new THREE.Color('#80a0c0');
    const i = body.zone.findIndex(n => body.info.zones[n].name === 'skin'), j = body.zone.length + head.zone.length;
    expect(t.getY(i)).toBe(t.getY(body.zone.length));
    expect(t.getY(j) * 4).toBeCloseTo(c.g, 4); expect(t.getZ(j) * 4).toBeCloseTo(c.b, 4);
    g.free();
  });
  it('关闭角色舞台时释放立绘几何，主画面同款仍可用', () => {
    const a = defaultAvatar, p = parts(a), world = takeAvatar(p, a), stage = takeAvatar(p, a, [], true);
    let freed = 0, lost = 0;
    stage.main.addEventListener('dispose', () => freed++); world.main.addEventListener('dispose', () => lost++);
    stage.free(); expect(freed).toBe(1); expect(lost).toBe(0); expect(world.main.index!.count).toBeGreaterThan(0);
    world.free(); expect(lost).toBe(1);
  });
  it('同款共享、独占只更新颜色，异色也能复用位置', () => {
    const a = defaultAvatar, p = parts(a), g = takeAvatar(p, a), other = takeAvatar(p, a);
    expect(g.main).toBe(other.main); other.free();
    const geo = g.main, col = geo.attributes.aCol as THREE.BufferAttribute, v = col.version, before = col.array.slice();
    g.dye({ ...a.k, skin: '#345678' }); expect(g.main).toBe(geo); expect(geo.attributes.aCol).toBe(col); expect(col.version).toBeGreaterThan(v);
    expect(col.array.some((x, i) => before[i] !== x)).toBe(true);
    const twin = takeAvatar(p, a); expect(twin.main.attributes.position).toBe(geo.attributes.position); expect(twin.main.attributes.aCol).not.toBe(col);
    twin.free(); g.free();
  });
  it('共用时改色不串色，再次同色只保留一份几何', () => {
    const a = defaultAvatar, p = parts(a), g = takeAvatar(p, a), twin = takeAvatar(p, a);
    const dyed = g.dye({ ...a.k, skin: '#4400ff' });
    expect(dyed.main.attributes.position).toBe(twin.main.attributes.position);
    expect(dyed.main.attributes.aCol).not.toBe(twin.main.attributes.aCol);
    const back = dyed.dye(a.k); expect(back).toBe(twin); expect(back.refs).toBe(2);
    back.free(); twin.free();
  });
  it('跨体型只换位置，沿用同一组法线', () => {
    const shirt = assets.get('demo-top')!, g = takeAvatar([shirt], { ...defaultAvatar, b: 'm' });
    expect(shirt.alt!.some((x, i) => x !== shirt.pos[i])).toBe(true);
    // 少年的肩领另有校准：只往上抬，胸口以下不动
    const at = g.main.attributes.position.array, up = shirt.alt!.map((v, i) => at[i] - v);
    expect(up.every((d, i) => i % 3 === 1 ? d >= -1e-6 && d <= FIG.m.LIFT + FIG.m.NAPE + 1e-6 : d === 0)).toBe(true);
    expect(up.some(d => d > .01)).toBe(true); expect(up.every((d, i) => i % 3 !== 1 || shirt.alt![i] > 1.135 || d === 0)).toBe(true);
    expect(g.main.attributes.normal.array).toEqual(shirt.nor); g.free();
  });
  it('护甲剔除子件，打底留鞋、恢复隐藏的身体并沿四肢染色', () => {
    const a = defaultAvatar, p = parts(a), top = p.find(x => x.info.slot === 'top')!;
    const hidden = { ...top, info: { ...top.info, subs: top.info.subs.map(s => ({ ...s, hideWith: ['sleeve'] })), hides: [] } };
    const both = [p[0], hidden], g = takeAvatar(both, a, ['sleeve']); expect(g.main.index!.count).toBe(p[0].idx.length); g.free();
    const suit = takeAvatar(p, a, ['under:#ff0000']);
    const bare = takeAvatar(p.filter(q => ['body', 'head', 'hair', 'shoes'].includes(q.info.slot)), a);   // 只剩身体、头、发和鞋，脚由鞋盖住
    expect(suit.main.index!.count).toBe(bare.main.index!.count); bare.free();
    expect(suit.main.index!.count).toBeGreaterThan(p.filter(q => ['head', 'hair', 'shoes'].includes(q.info.slot)).reduce((n, q) => n + q.idx.length, 0) + p[0].idx.length / 2);
    const i = p[0].region!.findIndex(v => p[0].info.regions![v] === 'farmL'); expect(i).toBeGreaterThanOrEqual(0);
    expect(suit.main.attributes.aCol.getY(i)).toBe(0); suit.free();
    const cover = takeAvatar([p[0], { ...hidden, info: { ...hidden.info, hides: ['chest'] } }], a);
    expect(cover.main.index!.count).toBeLessThan(p[0].idx.length + top.idx.length); cover.free();
  });
  it('联机命令、实体视图和存档往返保留 av，旧客户端重连不覆盖', () => {
    const game = new Game(newSave('a', '角色', 42), { solo: false, cheats: false }), c = new FakeConn('c'), look = { ...old, av: randomAvatar(new Rng(77)) };
    const join = { c: 'join', pid: 'p', name: '旅人', look } as const;
    game.handle(c, JSON.parse(JSON.stringify({ ...join, look: { ...look, extra: 2 } })));
    expect(JSON.parse(JSON.stringify(viewOf(game.players.get('p')!))).look).toEqual(look);
    const save = repairSave(JSON.parse(JSON.stringify(game.save))); expect(save.players.p.look).toEqual(look);
    const re = new Game(save, { solo: false, cheats: false }); re.handle(new FakeConn('d'), { ...join, look: old });
    expect(re.players.get('p')!.save.look).toEqual(look);
  });
  it('房间入口、下发的 profile 和房间落盘一致', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'avatar-')), rooms = new Rooms(dir, false), bus = new EventEmitter();
    const look = { ...old, av: cleanAvatar({ ...defaultAvatar, k: { tip: '#fab345' }, f: { jaw: -.32, mark: 2 } }) }, ms: SMsg[] = [];
    const ws = Object.assign(bus, { readyState: 1, bufferedAmount: 0, send: (s: string) => ms.push(...JSON.parse(s)), close() {}, ping() {} });
    try {
      const room = await rooms.create({ seed: 42 }); if (!('code' in room)) throw new Error(room.error);
      rooms.connect(ws as unknown as WebSocket);
      bus.emit('message', JSON.stringify({ c: 'join', name: '阿云', pid: 'new', room: room.code, look: old, av: { ...look.av, junk: 'x'.repeat(100) } }));   // 部件外观单列一栏，旧服务器才不会整条丢弃
      for (let i = 0; i < 250 && !ms.some(m => m.m === 'self' && m.s.profile); i++) await new Promise(r => setTimeout(r, 20));
      const msg = ms.find(m => m.m === 'self' && m.s.profile);
      expect(msg?.m === 'self' && msg.s.profile?.look).toEqual(look); bus.emit('close'); await rooms.shutdown();
      const save = repairSave(JSON.parse(readFileSync(join(dir, room.code + '.json'), 'utf8')).save);
      expect(Object.values(save.players)[0].look).toEqual(look);
    } finally { bus.emit('close'); await rooms.shutdown(); rmSync(dir, { recursive: true, force: true }); }
  }, 10000);
  it('缺件立刻作罢，不等满十秒', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {}), t = performance.now();
    try { expect(await waitAvatar({ ...defaultAvatar, n: 'npc-nobody' })).toBeNull(); expect(performance.now() - t).toBeLessThan(4000); } finally { warn.mockRestore(); }
  });
  it('十四位 NPC 都有新扮相，没做的沿用旧人物', () => {
    for (const id of ['qingxuan', 'wantong', 'ouye', 'jiangsou', 'saya', 'wuxiang', 'xuelan', 'haitang', 'yunya', 'mengqi', 'dushu', 'yanqi', 'xiaochi', 'taixu']) {
      const a = npcAvatar('npc_' + id); expect(a?.n, id).toBe('npc-' + id); expect(avatarIds(a!).every(x => assets.has(x)), id).toBe(true);
    }
    expect(npcAvatar('npc_nobody')).toBeNull();
  });
});
