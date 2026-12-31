import { warmView } from '../core/warm.js';
import { breathe, sliceWork } from '../core/engine.js';
import { BOX_DROPS } from '../data/loot.js';
import { SAFE_DROPS } from '../data/rooms.js';
import { starGeo } from '../art/characters.js';
import { lootMesh } from '../art/loot.js';
import { small, Roof } from './stack.js';
import { prepareBits } from './breakin/gags.js';

import Prep from './prep.worker.js?worker&inline';
import { handRequest } from '../game/run.js';

// 预取只算副本，出发或翻房绝不等线程。后台限速、禁用 Worker 或手快时沿用同步结果。
function ahead(owner, input, accept) {
  owner._prep?.terminate(); let w;
  const stop = () => { w?.terminate(); if (owner._prep === w) owner._prep = null; };
  try {
    w = owner._prep = new Prep();
    w.onerror = e => { e.preventDefault(); stop(); };
    w.onmessage = ({data}) => { if (owner._prep === w) accept(data); stop(); };
    w.postMessage(input);
  } catch { stop(); }
}

export function dealAhead(game, card) {
  if (!game.engine.mobile || game.name !== 'street') return;
  const request = handRequest(game.state.d, card), key = JSON.stringify(request);
  if (key === game._hand?.key) return;
  const job = game._hand = { key }; ahead(game, { request }, ({hand}) => { job.hand = hand; });
}

export function plotAhead(S) {
  const G = S.grid, { ver, W, H, ox, oz, rows, van } = G;
  const solids = G.solids.map(({ x0, x1, z0, z1, h, on }) => ({ x0, x1, z0, z1, h, on }));
  const circles = G.circles.map(({ x, z, r, moving, on }) => ({ x, z, r, moving, on }));
  ahead(S.game, { map: { W, H, ox, oz, rows, van, solids, circles } }, ({ field, nav }) => {
    if (G !== S.grid || ver !== G.ver || S.vanField) return;
    if (!G.navs.has(nav.r)) G.navs.set(nav.r, nav); field.nav = G.navs.get(nav.r); S.vanField = field;
  });
}

// 车厢、车顶和地上各有自己的实例表。只准备这张图可能拿到的货，包括锁着的柜子和零碎。
function cargoTypes(S) {
  const { items, level: L } = S, types = new Set(Object.keys(items.pools).map(k => k.replace(/^nk_/, '')));
  for (const t of L.nooks.list) for (const it of t.items) types.add(it.type);
  for (const b of L.boxes) for (const [id] of b.safe ? SAFE_DROPS : BOX_DROPS) types.add(id);
  for (const q of L.bulk) types.add(q.type);
  if (L.trophy) types.add('trophy'); if (L.arts.length) types.add('painting');
  return types;
}
async function cargo(S, pause) {
  const { items, van: V } = S, types = cargoTypes(S);
  const roof = V.roof && (V.roof.stack ||= new Roof(V.van, V.roof.cap));
  for (const id of types) {
    if (small(id)) { items.pool(id); V.stack._pool(id); }
    else if (id !== 'painting') { // 大件进厢时可能按降过的档重新取模型
      const o = lootMesh(id, { skin: S.run.skin }); o.visible = false; S.scene.add(o);
    }
    roof?.pool(id);
    const wait = pause(); if (wait) await wait;
  }
}

export async function warmBank(S) {
  if (!S.engine.mobile) {
    // 桌面不试画，眩晕星星和盒里掉出来的整件货可能很多趟都没露脸。只传共享几何，不建实例池。
    const access = S.engine.renderer.padAccess; if (!access) return;
    const ready = geometry => { if (!access.attributes.get(geometry.attributes.position)) access.objects.update({geometry}); };
    ready(starGeo());
    for (const id of cargoTypes(S)) if (small(id)) ready(lootMesh(id, { skin: S.run.skin }).geometry);
    return;
  }
  const pause = sliceWork(S.engine);
  await cargo(S, pause); await S.guards.prepare(pause); await prepareBits(S, pause); await breathe();
  S.grid.nav(); await breathe(); S.crew.field(); await breathe();
  await warmView(S);
}
