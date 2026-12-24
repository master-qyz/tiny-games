/** 新得的工具、契符、头一种种子自动放进快捷栏空格；同类更好的工具顶替旧的。玩家自己挪走后不再塞回去。 */
import { effect, untracked } from '@preact/signals';
import type { App } from '../../app';
import { getItem } from '../../../shared/data';
import { saveId, toast } from '../local';

const KIND = /^(axe|pick|hoe|can|sickle|talisman)(\d)$/;
export function installAutoHot(app: App) {
  const s = app.store; let known: Set<string> | null = null, of = '';
  effect(() => {
    const bag = s.bag.value, id = saveId.value; if (!s.world.value || s.realm.value || !bag.length || !id) { if (!s.world.value) known = null; return; }
    const have = new Set(bag.flatMap(b => b ? [b.id] : [])); if (!known || of !== id) { known = have; of = id; return; }   // 进入世界时已有的东西不动
    const add = known; untracked(() => { for (const x of have) {
      if (add.has(x)) continue; add.add(x); const d = getItem(x), hot = s.hot.peek(); if (!d || hot.includes(x)) continue; const k = KIND.exec(x), seed = d.use === 'plant'; if (!d.tool && !d.talisman && !seed) continue;
      const slots = Array.from({ length: 8 }, (_, i) => hot[i] ?? null), old = k ? slots.findIndex(h => { const m = h ? KIND.exec(h) : null; return !!m && m[1] === k[1] && +m[2] < +k[2]; }) : -1;
      if (d.talisman && old < 0 && slots.some(h => h && getItem(h)?.talisman)) continue; if (seed && slots.some(h => h && getItem(h)?.use === 'plant')) continue;
      const i = old >= 0 && (d.tool || !have.has(slots[old]!)) ? old : slots.indexOf(null); if (i < 0) continue;
      app.send({ c: 'hot', i, item: x }); if (!seed) toast(app.settings.touch.value ? `${d.name}已放进快捷栏` : `${d.name}已放进快捷栏，按 ${i + 1} 取用`, 'info');
    } });
  });
}
