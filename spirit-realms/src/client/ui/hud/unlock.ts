/**
 * 灵阵新开的位置：升级、科技、离线期间开的都攒在这里，供横幅（tips.tsx）、灵阵按钮的红点与位数（index.tsx）、键群的解锁动画（skills.tsx）取用。
 * 打开过灵阵就算看过。看过与说过的按存档记在本机，丢了也只是多提醒一回，不影响存档。
 */
import { batch, computed, effect, signal, untracked } from '@preact/signals';
import type { App } from '../../app';
import type { Loadout, LoadoutSlot } from '../../../shared/types';
import { getLocal, setLocal } from '../../net/saves';
import { saveId } from '../local';
import { isFollow, isRune, SLOT_INFO, unfit } from '../panels/spirit/calc';

/** 某存档里：s 去灵阵看过的位置，t 横幅说过的位置 */
type Memo = { s: LoadoutSlot[]; t: LoadoutSlot[] };
const KEEP = 40;
const memo = (): Record<string, Memo> => getLocal('slots', {});
const note = (id: string, f: (m: Memo) => Memo) => { const all = memo(), m = f(all[id] ?? { s: [], t: [] }); delete all[id]; setLocal('slots', Object.fromEntries([...Object.entries(all).slice(1 - KEEP), [id, m]])); };

/** 开了还没去灵阵看过的位置：红点与位数 */
export const fresh = signal<LoadoutSlot[]>([]);
/** 等着亮横幅的；back=进门时一并交代的旧账，不是眼前刚开的 */
export const due = signal<{ l: LoadoutSlot[]; back: boolean }>({ l: [], back: false });
/** 刚开、还没当面放过解锁动画的位置 */
export const popped = signal<LoadoutSlot[]>([]);
/** 打开灵阵时带进去的新位置，供面板标「新」 */
export const shown = signal<LoadoutSlot[]>([]);

const lineup = (a: App): Loadout => a.store.presets.value[a.store.profile.value?.preset ?? 0] ?? {};
/** 手头闲着、随时能上阵的灵兽有几只 */
export const idle = (a: App) => { const used = new Set(Object.values(lineup(a))); return a.store.beasts.value.filter(b => !used.has(b.uid) && !unfit(b)).length; };
/** 位置的叫法：遁位、兵遁纹位、坐骑位、第二随行位 */
export const seatName = (s: LoadoutSlot) => s === 'core' ? '坐骑位' : isFollow(s) ? s === 'f1' ? '随行位' : '第二随行位' : isRune(s) ? SLOT_INFO[s].full.split(' · ')[1] + '纹位' : SLOT_INFO[s].name + '位';

/** 进门时哪些位置算新：头一回记账（老存档）只挑空着又有灵兽可放的；记过账的，凡没看过的都算 */
export function owed(open: readonly LoadoutSlot[], lo: Loadout, free: number, m?: Memo): LoadoutSlot[] {
  const empty = open.filter(k => !lo[k]); return m ? empty.filter(k => !m.s.includes(k)) : free ? empty : [];
}
export function installUnlock(app: App) {
  const s = app.store; let id = '', had: LoadoutSlot[] = [];
  effect(() => {
    const now = s.loadout.value?.slots, key = saveId.value, on = !!s.world.value && !!s.profile.value;
    if (!key || !now || !on) { if (!key) { id = ''; batch(() => { fresh.value = []; popped.value = []; due.value = { l: [], back: false }; }); } return; }
    untracked(() => batch(() => {
      if (id !== key) {
        id = key; had = now; const m = memo()[key], free = idle(app), l = owed(now, lineup(app), free, m); fresh.value = l; popped.value = [];
        note(key, x => ({ s: now.filter(k => !l.includes(k)), t: x.t })); due.value = { l: free ? l.filter(k => !m?.t.includes(k)) : [], back: true }; return;
      }
      const add = now.filter(k => !had.includes(k)); had = now; const still = (l: LoadoutSlot[]) => l.filter(k => now.includes(k)); if (!add.length) { if (fresh.value.some(k => !now.includes(k))) { fresh.value = still(fresh.value); due.value = { ...due.value, l: still(due.value.l) }; } return; }
      const mine = lineup(app), l = add.filter(k => !mine[k]); popped.value = [...still(popped.value), ...add]; fresh.value = [...still(fresh.value), ...l]; due.value = { l: [...(due.value.back ? [] : due.value.l), ...l], back: false };
    }));
  });
  // 从别处（灵兽详情里「放入遁位」之类）放上去了，也就不必再提
  effect(() => { const lo = lineup(app); untracked(() => { const l = fresh.value.filter(k => lo[k]); if (l.length) batch(() => { look(l); }); }); });
}
/** 看过了：不给名单便是全部 */
export function look(l: LoadoutSlot[] = fresh.peek()) {
  if (!l.length || !saveId.peek()) return; note(saveId.peek(), m => ({ ...m, s: [...new Set([...m.s, ...l])] })); const rest = (x: LoadoutSlot[]) => x.filter(k => !l.includes(k));
  batch(() => { fresh.value = rest(fresh.peek()); due.value = { ...due.peek(), l: rest(due.peek().l) }; });
}
/** 横幅亮过了：红点还在，但不再弹 */
export function told(l: LoadoutSlot[]) { note(saveId.peek(), m => ({ ...m, t: [...new Set([...m.t, ...l])] })); due.value = { l: due.peek().l.filter(k => !l.includes(k)), back: false }; }
export const badge = computed(() => fresh.value.length);
