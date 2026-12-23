/** 科技研究：全房间共享；属性由战斗引擎 recompile 时读取 save.tech 计入面板 */
import type { Game } from '../../game';
import type { PlayerEnt } from '../../ents';
import { getItem, getTech, getWorld } from '../../../shared/data';
import { SLOT_INFO } from '../../../shared/data/elements';
import { gameOf, svc } from '../../services';

/** 直接授予（研究成功与调试共用） */
export function grantTech(g: Game, id: string, by: PlayerEnt | null): boolean {
  const d = getTech(id); if (!d || g.save.tech.includes(id)) return false; g.save.tech.push(id);
  for (const p of g.players.values()) {
    svc.recompile(p); g.dirty(p, 'progress', 'loadout', 'profile'); svc.toast(p, `${by && by !== p ? by.name + ' 参悟了' : '参悟科技'}「${d.name}」`, 'epic');
    for (const s of d.unlock?.slot ?? []) svc.toast(p, `灵阵解锁新位置：${SLOT_INFO[s].full}`, 'epic'); g.bus.emit('tech', { p, id });
  }
  // 世界条件只含此科技时立即解锁；仍需献祭等其他条件的由世界系统判定
  const u = d.unlock?.world; if (u && !g.save.worlds.includes(u)) { const c = getWorld(u)?.unlock ?? []; if (!c.length || c.some(l => l.every(x => x.t === 'tech' && g.save.tech.includes(x.id)))) svc.unlockWorld(by, u); }
  return true;
}
export function research(p: PlayerEnt, id: string) {
  const g = gameOf(p), d = getTech(id), bad = (t: string) => svc.toast(p, t, 'bad'); if (!d || p.hp <= 0 || g.save.tech.includes(id)) return;
  const miss = d.req.filter(r => !g.save.tech.includes(r)); if (miss.length) return bad(`需要先参悟：${miss.map(r => getTech(r)?.name ?? r).join('、')}`);
  if (p.realm) return bad('秘境中无法静心参悟'); if (p.save.insight < d.insight) return bad(`悟性不足（${p.save.insight}/${d.insight}）`);
  if (!svc.takeNear(p, d.cost)) return bad('材料不足：' + d.cost.filter(c => svc.countNear(p, c.id) < c.n).map(c => `${getItem(c.id)?.name ?? c.id}×${c.n - svc.countNear(p, c.id)}`).join('、'));
  svc.addInsight(p, -d.insight); grantTech(g, id, p); svc.addXp(p, 20 + d.insight * 4);
  const w = g.worldOf(p); w.fx({ f: 'magic', s: 'upgrade', x: p.x, y: p.y + 1.2, z: p.z, el: 'light' });
}
