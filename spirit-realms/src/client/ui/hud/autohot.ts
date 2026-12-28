/** 新得的契符、头一种种子自动放进快捷栏空格；用完的契符由更好的顶替。玩家自己挪走后不再塞回去。工具随身，不占格子。 */
import { effect, untracked } from '@preact/signals';
import type { App } from '../../app';
import { getItem } from '../../../shared/data';
import { saveId, toast } from '../local';
import { quickOn } from './handy';

const KIND = /^(talisman)(\d)$/;
const seedOf = (id: string) => getItem(id)?.use === 'plant';
export function installAutoHot(app: App) {
  const s = app.store; let known: Set<string> | null = null, of = ''; const put = new Set<string>();
  effect(() => {
    const bag = s.bag.value, id = saveId.value; if (!s.world.value || s.realm.value || !bag.length || !id) { if (!s.world.value) known = null; return; }
    const have = new Set(bag.flatMap(b => b ? [b.id] : [])); if (!known || of !== id) { known = have; of = id; put.clear(); for (const x of have) if (seedOf(x)) put.add(x); return; }   // 进入世界时已有的东西不动
    const add = known; untracked(() => { const slots = Array.from({ length: 8 }, (_, i) => s.hot.peek()[i] ?? null); for (const x of have) {   // slots 边放边记：一次得到几样时各占一格
      if (add.has(x)) continue; add.add(x); const d = getItem(x); if (!d || slots.includes(x)) continue; const k = KIND.exec(x), seed = d.use === 'plant'; if (!d.talisman && !seed) continue;
      const old = k ? slots.findIndex(h => { const m = h ? KIND.exec(h) : null; return !!m && m[1] === k[1] && +m[2] < +k[2]; }) : -1;
      if (d.talisman && old < 0 && slots.some(h => h && getItem(h)?.talisman)) continue; if (seed && slots.some(h => h && getItem(h)?.use === 'plant')) continue;
      const i = old >= 0 && !have.has(slots[old]!) ? old : slots.indexOf(null); if (i < 0) continue; slots[i] = x;
      app.send({ c: 'hot', i, item: x }); if (!seed && !quickOn(app)) toast(app.settings.touch.value ? `${d.name}已放进快捷栏` : `${d.name}已放进快捷栏，按 ${i + 1} 取用`, 'info');
    }
    // 头一种种子常是割草捡来的一两颗；等哪样攒够一垄了，再替它占一格，免得开了地还得去翻行囊
    const sum = (x: string) => bag.reduce((n, b) => n + (b?.id === x ? b.n : 0), 0), kept = slots.filter(h => h && seedOf(h)) as string[], i = slots.indexOf(null);
    if (i >= 0 && kept.length === 1 && sum(kept[0]) < 4) { const x = [...have].filter(h => seedOf(h) && !slots.includes(h) && !put.has(h) && sum(h) >= 4).sort((p, q) => sum(q) - sum(p))[0]; if (x) { put.add(x); app.send({ c: 'hot', i, item: x }); } }
    });
  });
}
