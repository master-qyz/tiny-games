/**
 * 物件入口。createProp(v) 返回的 root 是代理空对象：由实体层设置 position / rotation.y / visible 并加入场景即可，
 * 真正的网格在 props/batch.ts 里按外形批渲染，动画自动推进（update 可不调用）。视图变化时调用 refresh(v)，受击时调用 hit(el)。
 */
import * as THREE from 'three';
import type { CreateProp } from '../../contract';
import type { EntView } from '../../../shared/protocol';
import type { Element } from '../../../shared/types';
import { nodeProp } from './props/node';
import { bldProp } from './props/bld';
import { plotProp } from './props/farm';
import { chestProp, dropProp, extractProp, graveProp, platProp, portalProp, wallProp, wayProp } from './props/misc';

export { bindProps, view, groundY } from './props/batch';
export { env } from './props/core';
export { createGhost, type Ghost } from './props/bld';
export interface PropApi { root: THREE.Object3D; height: number; update?(dt: number, v: EntView): void; refresh?(v: EntView): void; hit?(el?: Element): void; mark?(on: boolean): void; dispose(): void }
export const createProp: CreateProp = v => { const p = make(v); p.root.position.set(v.x, v.y, v.z); p.root.rotation.y = v.rot; return p; };
function make(v: EntView): PropApi {
  switch (v.k) {
    case 'node': return nodeProp(v); case 'bld': return bldProp(v); case 'plot': return plotProp(v); case 'chest': return chestProp(v); case 'drop': return dropProp(v);
    case 'portal': return portalProp(v); case 'platform': return platProp(v); case 'wall': return wallProp(v); case 'extract': return v.def === 'way' ? wayProp(v) : extractProp(v); case 'grave': return graveProp(v);
    default: return { root: new THREE.Object3D(), height: 1, dispose() {} };
  }
}
