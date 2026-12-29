import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { followFade, mkCx, opacity } from '../src/client/render/fx/clarity';
import { U } from '../src/client/render/fx/gl';
import { FollowBatch } from '../src/client/render/fx/follow-batch';
import type { HumanExt } from '../src/client/render/models/human';

describe('接招特效', () => {
  it('只压自己的旧效果，保留拥挤度与敌方警示，末段平滑复原', () => {
    const own = { ...mkCx(0, 2), a: .8, local: true }, warn = { ...mkCx(1), local: true };
    const original = U.uFollow.value;
    try {
      U.uFollow.value = followFade(.62);
      expect(opacity(own)).toBeCloseTo(.24);
      expect(opacity(warn)).toBe(1);
      expect(opacity(mkCx(0, 1))).toBe(1);
      expect(opacity(mkCx(0, 2))).toBe(1);
      expect(followFade(.13)).toBeCloseTo(.3);
      expect(followFade(.06)).toBeCloseTo(.65);
      U.uFollow.value = followFade(-.01);
      expect(opacity(own)).toBe(.8);
    } finally { U.uFollow.value = original; }
  });
  it('光带和三重残影共四次绘制，下一帧没有续画就收起', () => {
    const root = new THREE.Group(), b = new FollowBatch(root, new THREE.Vector3(0, 2, -5));
    const main = new THREE.SkinnedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()); main.bind(new THREE.Skeleton(), new THREE.Matrix4());
    const m = { root, avatar: { main, lite: main.geometry } } as unknown as HumanExt;
    for (let i = 0; i < 3; i++) {
      b.line([0, i, 0], [0, i, 4], .3);
      b.image(m, [0, 0, i], 0, 1, .3, true);
    }
    b.flush();
    expect(root.children.filter(o => o.visible)).toHaveLength(4);
    expect((root.children[0] as THREE.Mesh).geometry.drawRange.count).toBe(18);
    expect(root.children.every(o => o.renderOrder < 42)).toBe(true);
    b.flush(); expect(root.children.some(o => o.visible)).toBe(false);
    b.dispose(); expect(root.children).toHaveLength(0);
    main.geometry.dispose(); main.material.dispose(); main.skeleton.dispose();
  });
});

describe('接招绘制边界', () => {
  it('三个兵器分支和跳闪只写有限坐标，留在预警下层', async () => {
    const { follow } = await import('../src/client/render/fx/follow');
    const root = new THREE.Group(), cam = new THREE.Vector3(0, 2, -6);
    const g = new THREE.BoxGeometry(), main = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial());
    main.bind(new THREE.Skeleton(), new THREE.Matrix4());
    const hand = new THREE.Object3D(), m = { root, avatar: { main, lite: g }, anchors: { handL: hand, handR: hand }, gear: () => ({ pieces: [{ inst: { bp: { ghost: g } } }] }) };
    const batch = new FollowBatch(root, cam), frames: ((dt: number, q: number) => void)[] = [];
    const k = { root, cam, follow: batch, time: 0, ctx: { store: { you: 1 }, ents: { model: () => m } },
      ent: () => ({ x: 3, y: 0, z: 1, v: {} }), floor: () => 0, add: (_: number, cb: typeof frames[number]) => frames.push(cb) };
    for (const slot of ['weapon', 'wing', 'armor', 'relic'] as const) for (const action of ['attack', 'jump', 'dodge'] as const) {
      for (const hand of (action === 'attack' ? ['sword', 'bow', 'hammer'] : ['sword']) as ('sword' | 'bow' | 'hammer')[]) {
        frames.length = 0;
        const stage = slot === 'wing' && action !== 'attack' ? 'start' : 'strike';
        follow(k as unknown as Parameters<typeof follow>[0], { f: 'follow', slot, action, hand, stage, src: 1, el: 'wood', x: 0, y: 0, z: 0, rot: .6, dy: 0, dur: .4, reach: 6 });
        expect(frames).toHaveLength(1);
        frames[0](.03, .45); batch.flush();
        const visible = root.children.filter(o => o.visible);
        expect(visible.length).toBeGreaterThan(0); expect(visible.length).toBeLessThanOrEqual(6);
        expect(visible.every(o => o.renderOrder < 42)).toBe(true);
        const geo = (root.children[0] as THREE.Mesh).geometry;
        expect(geo.drawRange.count).toBeGreaterThan(0);
        expect(geo.attributes.position.array.every(Number.isFinite)).toBe(true);
      }
    }
    batch.dispose(); g.dispose(); main.material.dispose(); main.skeleton.dispose();
  });
});
