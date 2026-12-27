// 行头一览：Headliner 与 Legends 挂在半空，镜头按身长贴上去。页内换鱼：await __goto({ id, a 绕着看的角度（弧度，0 正侧面，正数偏头）, up 俯仰, d 几倍身长 })。
// 参数同 harness；?id= 起始那条。不跑模拟，行头用 update(f, null, fish) 只管穿戴。
import { bench, num, P, region } from './harness';
import { createSky } from '../src/render/sky/index';
import { createOcean } from '../src/render/ocean/index';
import { createFx } from '../src/render/fx/index';
import { createFish } from '../src/render/fish/index';
import { createHeadliner, type HeadlinerView } from '../src/render/giants/headliner';
import { SPECIES_MAP } from '../src/data/species';
import type { FishView } from '../src/render/api';
import { NAMED_MAP } from '../src/data/named/index';

const b = bench(), { engine, env, THREE } = b, sky = createSky(engine), ocean = createOcean(engine), fx = createFx(engine), cam = engine.camera; sky.setLook(region.sky); ocean.setLook(region.sea, region.seabed.depth); fx.setSea(ocean, region.sea); fx.setBed(region.seabed.depth);
interface Go { id: string; a?: number; up?: number; d?: number; hr?: number }
let fish: FishView | null = null, kit: HeadlinerView | null = null, S: Go = { id: P.get('id') ?? 'gulliver', a: num('a', 0.35), up: num('up', 0.18), d: num('d', 1.05) }; const tag = document.getElementById('tag')!;
const go = (o: Go) => { S = { a: 0.35, up: 0.18, d: 1.05, ...o }; kit?.dispose(); if (fish) { fish.object.removeFromParent(); fish.dispose(); } const sp = SPECIES_MAP.get(S.id)!, L = (sp.len[0] + sp.len[1]) / 2; fish = createFish(sp, L, { seed: 3, detail: 2 }); engine.scene.add(fish.object); kit = createHeadliner(S.id, { engine, ocean, fx }); tag.textContent = `${S.id}  ${NAMED_MAP.get(S.id)?.name ?? sp.name}  ${L.toFixed(1)} m`; };
b.onFrame((f) => {
  sky.update(env, f); ocean.update(env, f); if (!fish) return; const L = fish.length, o = fish.object; o.position.set(0, L * 0.9 + 6, 0); o.rotation.set(0.06, Math.PI / 2, -0.12 * (S.hr ?? 1), 'YXZ'); fish.update(f, { speed: 1.5, turn: 0.1 }); kit?.update(f, null, fish);
  const a = S.a!, d = L * S.d!; cam.position.set(o.position.x - Math.sin(a) * d, o.position.y + Math.sin(S.up!) * d, o.position.z + Math.cos(a) * d); cam.lookAt(o.position); cam.near = Math.min(0.3, L * 0.05); cam.far = 60000; cam.fov = 50; cam.updateProjectionMatrix(); fx.update(f);
});
go(S); const W = globalThis as unknown as Record<string, unknown>; W.__goto = async (o: Go) => { go(o); }; void THREE; sky.settle(); b.ready();
