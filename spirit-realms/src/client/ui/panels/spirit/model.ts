/** 灵阵面板的共享状态：选中阵位、悬停预演、拖拽。面板关闭后保留选中与筛选 */
import { signal } from '@preact/signals';
import type { App } from '../../../app';
import type { BeastInst, Loadout, LoadoutSlot } from '../../../../shared/types';
import { getLocal, setLocal } from '../../../net/saves';
import { saveId, toast } from '../../local';
import { lockText, SLOT_INFO, unfit, type Sheet } from './calc';
import { blank } from './filter';

export const sel = signal<LoadoutSlot>('weapon');
export const filter = signal(blank('fit'));
export const view = signal<'ring' | 'wear'>('ring');
export const hover = signal<string | null>(null);        // 正在预演的灵兽
// 仅浮动头像逐次跟随指针。跨过阵位边界时才更新整阵和名册。
export const pointer = signal({ x:0, y:0 });
export const drag = signal<{ uid: string; from?: LoadoutSlot; over?: LoadoutSlot; out?: boolean } | null>(null);
export const page = signal<'skill' | 'list' | 'pick'>('skill');
// 浮层独立于选兽流程，查看面板后仍能回到同一条候选。
export const overlay = signal<'preview' | 'bond' | 'sheet' | null>(null);
export const pinned = signal<string | null>(null);
export const filtering = signal(false);
export function resetPreview() { hover.value = pinned.value = null; }
export function choose(slot: LoadoutSlot, pick = false, uid: string | null = null) {
  resetPreview(); overlay.value = null; filtering.value = false; focusSet.value = null; sel.value = slot; page.value = pick ? 'pick' : 'skill'; pinned.value = uid;
}
export const focusSet = signal<{ name: string; uids: string[] } | null>(null);   // 由共鸣提示点名的灵兽

export function focusBeasts(group: NonNullable<typeof focusSet.value>, pick = false) {
  choose(sel.value, pick);
  filter.value = blank(filter.value.sort);
  focusSet.value = group;
  if (!pick) page.value = 'list';
}

export interface Model {
  app: App; beasts: BeastInst[]; by: Map<string, BeastInst>; lo: Loadout; slots: LoadoutSlot[]; lv: number; used: Set<string>;
  now: Sheet; plan: { slot: LoadoutSlot; uid: string } | null; nlo: Loadout; next: Sheet;   // 无预演时 next === now
  equip: (slot: LoadoutSlot, uid: string | null) => void; realm: boolean; /** 换手里的兵器 */ rearm: () => void;
}
export function equip(app: App, m: { by: Map<string, BeastInst>; slots: LoadoutSlot[]; lo: Loadout; realm: boolean }, slot: LoadoutSlot, uid: string | null) {
  const no = (t: string) => { toast(t, 'bad'); app.audio.ui('error'); };
  if (!m.slots.includes(slot)) return no(`${SLOT_INFO[slot].name}位${lockText(slot).long}`);
  if (uid) { const b = m.by.get(uid); if (!b || m.lo[slot] === uid) return; const w = unfit(b); if (w) return no(w === '灵伤' ? '它正受灵伤，先去治疗' : '它正在驻守，先将它召回'); if (m.realm && !Object.values(m.lo).includes(uid)) return no('秘境中不能换入新的灵兽，只能调整阵位'); } else if (!m.lo[slot]) return;
  app.send({ c: 'loadout', slot, uid }); app.audio.ui(uid ? 'equip' : 'click'); return true;
}

// ───────── 阵谱命名（仅存本机） ─────────
const DEF = ['战斗', '农耕', '探索', '秘境', '营造', '自定'];
export const presetNames = signal<Record<string, string[]>>(getLocal('presetNames', {}));
export const presetName = (i: number) => presetNames.value[saveId.value]?.[i] || DEF[i] || `阵谱${i + 1}`;
export const renamePreset = (i: number, v: string) => { const id = saveId.value, l = [...(presetNames.value[id] ?? [])]; l[i] = [...v].slice(0, 4).join(''); presetNames.value = { ...presetNames.value, [id]: l }; setLocal('presetNames', presetNames.value); };
/** 阵谱用途：决定底部属性条优先展示哪些数值 */
export const presetUse = (name: string): 'war' | 'farm' | 'trip' => /农|耕|田|种|家|营|建|造|牧/.test(name) ? 'farm' : /探|索|行|采|旅|矿|寻/.test(name) ? 'trip' : 'war';

/** 鼠标拖拽：自列表或阵位拖起，松手时落在哪个阵位就装到哪里。触屏改用点选 */
export function grab(e: PointerEvent, uid: string, from: LoadoutSlot | undefined, drop: (slot: LoadoutSlot | null, out: boolean) => void) {
  if (e.pointerType !== 'mouse' || e.button !== 0) return; const x0 = e.clientX, y0 = e.clientY; let on = false;
  const mv = (q: PointerEvent) => {
    if (!on && Math.hypot(q.clientX - x0, q.clientY - y0) < 6) return;
    on = true; pointer.value = { x:q.clientX, y:q.clientY };
    const t = document.elementFromPoint(q.clientX,q.clientY), over = t?.closest<HTMLElement>('[data-slot]')?.dataset.slot as LoadoutSlot | undefined, out = !!t?.closest('.a-roster');
    const prev = drag.peek();
    if (!prev || prev.over !== over || prev.out !== out) drag.value = { uid, from, over, out };
    hover.value = null;
  };
  const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', off); const d = drag.value; drag.value = null; if (!on) return; const stop = (c: Event) => { c.stopPropagation(); c.preventDefault(); }; addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => removeEventListener('click', stop, { capture: true })); drop(d?.over ?? null, !!d?.out); };
  const off = () => { drag.value = null; on = false; up(); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', off);
}
