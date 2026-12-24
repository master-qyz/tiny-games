/** 灵枢设施：驻守命令、工坊与供电、灵枢柱作业、幻技对设施的作用、离线推进 */
import type { BeastInst } from '../../shared/types';
import type { BldEnt, PlayerEnt } from '../ents';
import type { System, World } from '../world';
import { getSpecies } from '../../shared/data';
import { svc } from '../services';
import { onWorldHit } from '../registry';
import { alive } from './progress/priv';
import { home, instOf, isBld, magic, ofType, ownerOf, pulse, reach, SLICES } from './home/common';
import { eject, refreshFields, settle, tickPillar } from './home/pillar';
import { canHeat, settleOwed, solvePower, speedOf, tickBoost, tickStation } from './home/stations';
import { ranchAdd, ranchTake, tickNest, tickRanch } from './ranch';
import { advanceFarm } from './farm';

function station(w: World, p: PlayerEnt, id: number, uid: string | null) {
  const e = w.get(id), no = (t: string) => svc.toast(p, t, 'bad'); if (!isBld(e) || !alive(p) || !reach(p, e, 7)) return; const t = e.def.func.t; if (t !== 'pillar' && t !== 'runepillar' && t !== 'ranch') return;
  const b: BeastInst | undefined = uid ? p.save.beasts.find(k => k.uid === uid) : undefined; if (uid && !b) return; const here = b?.at === 'bld:' + e.data.uid;
  if (t === 'ranch') { if (!uid) { if (!ranchTake(w, e, p.pid)) no('这里没有你的灵兽'); return; } if (here) { ranchTake(w, e, p.pid, uid); return; } }
  else {
    // 他人的灵兽：主人在线时只有本人与设施建造者能请走
    if (e.core && e.core.owner !== p.pid && e.owner !== p.pid && ownerOf(w.game, e.core.owner)) return no('这里驻守着别人的灵兽'); if (!uid) { eject(w, e); return; } if (here) return;
  }
  const sp = getSpecies(b!.sp); if (!sp) return; if ((b!.wound ?? 0) > 0) return no('灵伤未愈，无法驻守'); if (b!.at.startsWith('bld:')) return no('它正在别处驻守，先将它召回');
  if (Object.values(p.save.presets[p.save.preset] ?? {}).includes(b!.uid)) return no('它正在灵阵之中，先卸下再驻守');
  if (t === 'ranch') { if (!ranchAdd(w, p, e, b!)) return; } else { if (e.core) eject(w, e); settle(w, e, p.pid, b!); }
  w.game.dirty(p, 'beasts'); magic(w, 'portal', e, e.height); w.game.bus.emit('station', { p, bld: e, inst: b! }); svc.toast(p, `${b!.nick || sp.name} ${t === 'ranch' ? '在牧场撒起了欢' : t === 'pillar' ? '驻入了灵枢柱' : '将灵纹注入了纹柱'}`, 'good');
}
/** 幻技对设施：火助炉温、雷充能、风转风车 */
onWorldHit('bld', (w, _src, e: BldEnt, fx) => {
  let ok = false; const d = e.data;
  if (fx.heat! > 0 && canHeat(e)) { d._hot = Math.min(180, (d._hot ?? 0) + 10 * Math.min(4, fx.heat!)); d.hot = Math.ceil(d._hot / 5) * 5; d.speed = speedOf(w, e); magic(w, 'warm', e, e.height * 0.6); ok = true; }
  if (fx.charge! > 0 && (e.def.power ?? 0) > 0) { d._charge = Math.min(300, (d._charge ?? 0) + 20 * Math.min(4, fx.charge!)); if (!d.on) { d.on = true; if (d.speed !== undefined) d.speed = speedOf(w, e); } ok = true; }
  if (fx.gust! > 0 && (e.def.power ?? 0) < 0 && e.def.id.includes('wind')) { d._gust = Math.min(180, Math.max(0, d._gust ?? 0) + 30 * Math.min(4, fx.gust!)); ok = true; }
  if (ok) w.touch(e); return ok;
});
/** 驻守标记以建筑一侧的名单为准：建筑已不存在，或里面并没有它（世界被清空、存档回滚、名单丢失）时复位，免得灵兽永远「驻守中」 */
function reclaim(w: World, p: PlayerEnt) {
  const g = w.game, st = g.save.worldState, held = new Map<string, string>();
  const note = (d: BldEnt['data'] | undefined) => { if (!d) return; if (d._core?.pid === p.pid) held.set(d._core.uid, d.uid); if (Array.isArray(d._beasts)) for (const s of d._beasts) if (s?.pid === p.pid) held.set(s.uid, d.uid); };
  for (const o of g.worlds.values()) for (const e of home(o).all) note(e.data);
  for (const k in st) if (k.endsWith(':build') && !g.worlds.has(k.slice(0, -6))) for (const s of st[k] as { data?: BldEnt['data'] }[]) note(s.data);   // 尚未载入的世界看存档
  let n = 0; for (const b of p.save.beasts) if (b.at.startsWith('bld:') && held.get(b.uid) !== b.at.slice(4)) { b.at = 'box'; n++; } if (n) g.dirty(p, 'beasts');
}
/** 驻守灵兽若已被放生、转赠或改派，立柱随之空出 */
function audit(w: World) { for (const t of ['pillar', 'runepillar'] as const) for (const e of ofType(w, t)) { const c = e.core; if (c && (c.inst.at !== 'bld:' + e.data.uid || instOf(w.game, c.owner, c.inst.uid) !== c.inst)) eject(w, e); } }
/** 离线/就寝推进：把灌溉、生长、收割、工坊、牧场交错成小步，结果与在线大体一致 */
export function advanceHome(w: World, sec: number) {
  if (!(sec > 0) || w.tier > 0) return; const h = home(w); if (!h.all.size && !h.plots.size) return; audit(w); const n = Math.min(72, Math.max(1, Math.ceil(sec / 40))), dt = sec / n;
  for (let i = 0; i < n; i++) {
    solvePower(w, dt, refreshFields(w)); advanceFarm(w, dt, 0.5);
    for (const e of ofType(w, 'pillar')) if (e.core) tickPillar(w, e, dt, true);
    for (const e of ofType(w, 'station')) tickStation(w, e, dt); for (const e of ofType(w, 'ranch')) tickRanch(w, e, dt); for (const e of ofType(w, 'nest')) tickNest(w, e, dt); for (const e of h.all) tickBoost(e, dt);
  }
  for (const e of h.plots) w.touch(e); for (const e of h.all) w.touch(e);
}
export const facilitySystem: System = {
  id: 'facility',
  register(g) { g.on('station', (p, c, w) => station(w, p, c.bld, c.uid)); g.bus.on('enterWorld', ({ p, w }) => reclaim(w, p)); },
  tick(w, dt) {
    if (w.tier > 0) return; const h = home(w); if (!h.all.size) return;
    const s = pulse(w, 'power', dt, 1); if (s) { audit(w); solvePower(w, s, refreshFields(w)); for (const e of h.all) if (e.data._boost) tickBoost(e, s); for (const e of ofType(w, 'station')) settleOwed(w, e); }
    const q = pulse(w, 'station', dt, 0.25); if (q) for (const e of ofType(w, 'station')) tickStation(w, e, q);
    for (const e of ofType(w, 'pillar')) if (e.core && e.id % SLICES === h.turn) tickPillar(w, e, dt * SLICES);
  },
  catchUp(w, sec) { advanceHome(w, sec); },
};
