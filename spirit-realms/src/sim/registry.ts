/** 分发注册表：各系统在模块顶层注册自己负责的实体交互 / 生活作用 / 物品使用，避免互相修改文件。 */
import type { ItemDef, WorldFx } from '../shared/types';
import type { Aim, EntKind } from '../shared/protocol';
import type { CastCtx, Ent, PlayerEnt, Unit } from './ents';
import type { World } from './world';
import { svc } from './services';

type Interact = (w: World, p: PlayerEnt, e: any, act: string | undefined, arg: string | number | undefined) => void;
/** 键：实体 kind，或 `bld:<func.t>` */
export const interacts = new Map<string, Interact>();
export const onInteract = (k: string, fn: Interact) => { interacts.set(k, fn); };

type WorldHit = (w: World, src: Unit | null, e: any, fx: WorldFx, ctx?: CastCtx) => boolean;
/** 同一 kind 可注册多个（例如建筑既可修复也可加热） */
export const worldHits = new Map<EntKind, WorldHit[]>();
export const onWorldHit = (k: EntKind, fn: WorldHit) => { const l = worldHits.get(k); if (l) l.push(fn); else worldHits.set(k, [fn]); };

type GroundFx = (w: World, src: Unit | null, x: number, z: number, r: number, fx: WorldFx, ctx?: CastCtx) => void;
export const groundFxs: GroundFx[] = [];
export const onGroundFx = (fn: GroundFx) => { groundFxs.push(fn); };

/** 物品使用：返回 true 表示消耗 1 个 */
type ItemUse = (w: World, p: PlayerEnt, item: ItemDef, slot: number, aim: Aim) => boolean;
export const itemUses = new Map<string, ItemUse>();
export const onItemUse = (use: NonNullable<ItemDef['use']>, fn: ItemUse) => { itemUses.set(use, fn); };

Object.assign(svc, {
  worldHit(w: World, src: Unit | null, e: Ent, fx: WorldFx, ctx?: CastCtx) { let ok = false; for (const f of worldHits.get(e.kind) ?? []) if (f(w, src, e, fx, ctx)) ok = true; return ok; },
  groundFx(w: World, src: Unit | null, x: number, z: number, r: number, fx: WorldFx, ctx?: CastCtx) { for (const f of groundFxs) f(w, src, x, z, r, fx, ctx); },
});
