/** 背包、掉落、使用、储物箱、手工制作、商店 */
import type { System } from '../world';
import { getItem } from '../../shared/data';
import { HOT_SIZE } from '../../shared/constants';
import { alive, clock, priv } from './progress/priv';
import { invOp, normalizeBag, put } from './progress/bag';
import { tickDrops } from './progress/drops';
import { craft } from './progress/craft';
import { chestCmd, shop, tickStores } from './progress/trade';
import { swing, useItem } from './progress/use';

/** 初始行囊：即使跳过引导也能立刻结契、果腹；首把工具由主线与手工制作衔接 */
export const STARTER: [string, number][] = [['berry', 5], ['talisman1', 3]];
export const itemsSystem: System = {
  id: 'items',
  register(g) {
    g.on('inv', (p, c) => { if (alive(p)) invOp(p, c); });
    g.on('hot', (p, c) => {
      const h = p.save.hot; if (!Number.isInteger(c.i) || c.i < 0 || c.i >= HOT_SIZE) return; while (h.length < HOT_SIZE) h.push(null);
      if (c.item !== null && !getItem(c.item)) return; if (c.item) { const o = h.indexOf(c.item); if (o >= 0) h[o] = h[c.i]; } h[c.i] = c.item; g.dirty(p, 'hot');   // 已在别格则互换
    });
    g.on('useItem', (p, c, w) => { if (Number.isInteger(c.slot) && c.slot >= 0) useItem(w, p, c.slot, c.aim); });
    g.on('tool', (p, c, w) => { const d = getItem(c.item); if (d?.tool) swing(w, p, d, c.aim); });
    g.on('chest', (p, c, w) => chestCmd(w, p, c));
    g.on('craft', (p, c, w) => { craft(w, p, c); });
    g.on('shop', (p, c, w) => shop(w, p, c));
    g.bus.on('join', ({ p }) => {
      normalizeBag(p); const m = p.save.marks ??= {};
      if (!m.starter) { m.starter = 1; for (const [id, n] of STARTER) if (getItem(id)) put(p.save.bag, id, n); p.save.hot[0] ??= 'berry'; p.save.hot[1] ??= 'talisman1'; }
      g.dirty(p, 'bag', 'hot');
    });
  },
  tick(w, dt) {
    tickDrops(w, dt); tickStores(w);
    for (const p of w.players.values()) if (p.hold && clock(p) - (priv(p).at.tool ?? 0) > 6) { p.hold = undefined; w.touch(p); }   // 一段时间不挥动则收起工具
  },
};
