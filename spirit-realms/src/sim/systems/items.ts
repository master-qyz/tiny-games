/** 背包、装备、掉落、使用、储物箱、手工制作、商店 */
import type { ItemStack } from '../../shared/types';
import type { PlayerEnt } from '../ents';
import type { System } from '../world';
import { getItem } from '../../shared/data';
import { toolOf, TOOLS } from '../../shared/kit';
import { HOT_SIZE } from '../../shared/constants';
import { gameOf, svc } from '../services';
import { alive, clock, priv } from './progress/priv';
import { invOp, normalizeBag, put } from './progress/bag';
import { tickDrops } from './progress/drops';
import { craft } from './progress/craft';
import { chestCmd, shop, tickStores } from './progress/trade';
import { swing, useItem } from './progress/use';
import { wearItem } from './progress/wear';
import { wearOf } from '../../shared/wear';

/** 停手多久收起工具（从最后一挥起算，含这一挥的动作） */
export const HOLSTER = 1.4;
/** 初始行囊：即使跳过引导也能立刻结契、果腹；首把工具由主线与手工制作衔接 */
export const STARTER: [string, number][] = [['berry', 5], ['talisman1', 3]];
/** 代收着的东西送进行囊，放不下的先留着，隔一会儿再送。秘境里的灵囊会丢，等出来再说 */
function handover(p: PlayerEnt) {
  const s = p.save, n = s.marks?.salvage; if (p.realm || (!s.owed && !n)) return;
  const left = (s.owed ?? []).flatMap(x => { if (toolOf(x.id) || x.id === 'jade') { svc.give(p, x.id, x.n, x.q, true); return []; } const k = getItem(x.id) ? put(s.bag, x.id, x.n, x.q) : 0; return k > 0 ? [{ ...x, n: k }] : []; });
  if (n) { delete s.marks!.salvage; svc.toast(p, `旧山坡化成了云海，你有 ${n} 件屋舍悬在了崖外：已替你拆下，材料与里头的东西全数退回${left.length ? '，行囊放不下的先替你收着，腾出格子就送到' : ''}`, 'epic'); }
  else if (!left.length) svc.toast(p, '替你收着的东西都送进行囊了', 'good');
  const sum = (l: ItemStack[]) => l.reduce((a, x) => a + x.n, 0); if (sum(left) < sum(s.owed ?? [])) gameOf(p).dirty(p, 'bag'); if (left.length) s.owed = left; else delete s.owed;
}
export const itemsSystem: System = {
  id: 'items',
  register(g) {
    g.on('inv', (p, c) => { if (alive(p)) invOp(p, c); });
    g.on('hot', (p, c) => {
      const h = p.save.hot; if (!Number.isInteger(c.i) || c.i < 0 || c.i >= HOT_SIZE) return; while (h.length < HOT_SIZE) h.push(null);
      if (c.item !== null && (!getItem(c.item) || toolOf(c.item))) return; if (c.item) { const o = h.indexOf(c.item); if (o >= 0) h[o] = h[c.i]; } h[c.i] = c.item; g.dirty(p, 'hot');   // 已在别格则互换
    });
    g.on('useItem', (p, c, w) => { if (Number.isInteger(c.slot) && c.slot >= 0) useItem(w, p, c.slot, c.aim); });
    g.on('tool', (p, c, w) => { const t = toolOf(c.item)?.t ?? TOOLS.find(k => k === c.item); if (t) swing(w, p, t, c.aim); });
    g.on('chest', (p, c, w) => chestCmd(w, p, c));
    g.on('craft', (p, c, w) => { craft(w, p, c); });
    g.on('shop', (p, c, w) => shop(w, p, c));
    g.on('wear', (p, c) => { wearItem(p, c.slot, c.from); });
    g.on('wearLook', (p, c, w) => { const x = p.save.wear ??= {}; if (!!x.plain === c.plain) return; if (c.plain) x.plain = true; else delete x.plain; g.dirty(p, 'profile'); w.touch(p); });
    g.bus.on('join', ({ p }) => {
      normalizeBag(p); const m = p.save.marks ??= {};
      if (!m.starter) { m.starter = 1; for (const [id, n] of STARTER) if (getItem(id)) put(p.save.bag, id, n); p.save.hot[0] ??= 'berry'; p.save.hot[1] ??= 'talisman1'; }
      if (m.kit) { delete m.kit; svc.toast(p, '你的工具都收到身上了，不再占格子：对着树、矿、田按攻击就会自动用', 'epic'); }
      if (m.wear) { delete m.wear; svc.toast(p, '你有了自己的装备：手里的兵器和身上的衣装都备好了，换灵兽不再换兵器', 'epic'); }
      handover(p); const n = p.save.owed?.length; if (n && !p.realm) svc.toast(p, `行囊满了：还有 ${n} ${p.save.owed!.every(x => wearOf(x.id)) ? '把兵器' : '样东西'}替你收着，腾出格子就送到${p.save.owed!.some(x => wearOf(x.id)?.weapon) ? '，换阵谱时照样能换上手' : ''}`, 'info');
      g.dirty(p, 'bag', 'hot');
    });
  },
  tick(w, dt) {
    tickDrops(w, dt); tickStores(w); if (w.game.tickN % 40 === 11) for (const p of w.players.values()) if (p.save.owed && p.conn) handover(p);
    for (const p of w.players.values()) if (p.hold && clock(p) - (priv(p).at.tool ?? 0) > HOLSTER) { p.hold = undefined; w.touch(p); }   // 停手片刻就把工具换回兵器
  },
};
