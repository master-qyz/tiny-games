/** 界面自身状态（不进存档）：路由、通知队列、路标、触屏判定、低频刻。 */
import { computed, signal } from '@preact/signals';
import type { App } from '../app';
import type { PanelId } from '../contract';
import type { FxEvent, RealmResult, RiftData, SMsg } from '../../shared/protocol';
import type { ItemStack } from '../../shared/types';
import { settings } from '../settings';
import { getLocal, setLocal } from '../net/saves';

export interface Route { id: PanelId; data?: any; eid?: number; at: number }
export const route = signal<Route | null>(null);
export type ToastKind = 'info' | 'good' | 'bad' | 'epic';
export interface Toast { id: number; text: string; kind: ToastKind; n: number; at: number }
export const toasts = signal<Toast[]>([]);
export interface Loot extends ItemStack { key: number; at: number }
export const loots = signal<Loot[]>([]);
export type Discover = Extract<SMsg, { m: 'discover' }>;
export const discoveries = signal<Discover[]>([]);
export const chatOpen = signal(false);
export const lobby = signal<(NonNullable<RiftData['lobby']> & { eid?: number; data: RiftData }) | null>(null);
export const result = signal<RealmResult | null>(null);
export type Mark = Extract<FxEvent, { f: 'mark' }> & { until: number; key: number };
export const marks = signal<Mark[]>([]);
/** 玩家在地图上钉下的路标（仅自己可见） */
export const waypoint = signal<{ key: string; x: number; z: number } | null>(null);
/** 联机房间信息；单机为 null */
export const net = signal<{ server: string; code: string; name: string } | null>(null);
export const saveId = signal('');
/** 世界切换时的落幕：盖住地形生成；busy=正在载入（等待首帧世界数据） */
export const veil = signal<{ name: string; title: string; k: number; busy: boolean } | null>(null);
/** 上次离开的原因（断线、房间不存在等），显示在标题上 */
export const notice = signal('');
/** 下次显示标题时直接落在哪一页（联机失败后回到大厅） */
export const titleView = signal<'home' | 'online'>('home');
/** 约 8Hz 的刻度：供读取控制器、位置等非 signal 数据的部件刷新 */
export const beat = signal(0);
export const vw = signal(innerWidth), vh = signal(innerHeight);
/** 紧凑布局：手机横竖屏 */
export const portrait = computed(() => vw.value < 720 && vh.value > vw.value);
export const compact = computed(() => vw.value < 960 || vh.value < 600);   // 矮于 600 时右侧任务栏会压到灵阵环
export const touch = computed(() => settings.touch.value);
/** 触屏：主界面只留要紧的，样式在 hud/phone.css；平板用同一套排法，整体放大 */
export const phone = touch;

let seq = 1; export const nextKey = () => seq++;
const prefs = getLocal('ui', { tracker: true, how: true, tracked: '', fold: '' });
/** tracker=任务卡展开；coach=卡里「怎么做」那一行；fold=手动收起的那一桩（存档:任务），换了任务自然又展开 */
export const ui = { tracker: signal(prefs.tracker), coach: signal(prefs.how), tracked: signal(prefs.tracked), fold: signal(prefs.fold) };
export const savePrefs = () => setLocal('ui', { tracker: ui.tracker.value, how: ui.coach.value, tracked: ui.tracked.value, fold: ui.fold.value });

export function toast(text: string, kind: ToastKind = 'info') {
  const l = toasts.value, last = l.find(t => t.text === text); const now = performance.now();
  toasts.value = last ? [...l.filter(t => t !== last), { ...last, n: last.n + 1, at: now }] : [...l.slice(-3), { id: nextKey(), text, kind, n: 1, at: now }];
}
export function loot(items: ItemStack[]) {
  const now = performance.now(); let l = loots.value.filter(x => now - x.at < 3000);
  for (const i of items) { const o = l.find(x => x.id === i.id && x.q === i.q); l = o ? [...l.filter(x => x !== o), { ...o, n: o.n + i.n, at: now }] : [...l, { ...i, key: nextKey(), at: now }]; }
  loots.value = l.slice(-7);
}
/** 复制文字。局域网 http 页面不是安全上下文，没有 navigator.clipboard，退回选区复制 */
export async function copyText(text: string, ok: string, fail = '复制失败，请手动抄写：' + text) {
  let done = false; try { if (navigator.clipboard) { await navigator.clipboard.writeText(text); done = true; } } catch { /* 权限被拒，走退路 */ }
  if (!done) { const t = document.createElement('textarea'), was = document.activeElement as HTMLElement | null; t.value = text; t.readOnly = true; t.style.cssText = 'position:fixed;left:0;top:0;opacity:0;font-size:16px'; document.body.append(t); t.select(); t.setSelectionRange(0, text.length); try { done = document.execCommand('copy'); } catch { /* 不支持 */ } t.remove(); was?.focus?.(); }
  toast(done ? ok : fail, done ? 'good' : 'bad'); return done;
}
/** 清理过期通知；由主刻调用 */
export function sweep() {
  const now = performance.now();
  if (toasts.value.length) { const l = toasts.value.filter(t => now - t.at < (t.kind === 'epic' ? 5200 : 3200)); if (l.length !== toasts.value.length) toasts.value = l; }
  if (loots.value.length) { const l = loots.value.filter(t => now - t.at < 3000); if (l.length !== loots.value.length) loots.value = l; }
  if (marks.value.length) { const l = marks.value.filter(t => now < t.until); if (l.length !== marks.value.length) marks.value = l; }
}
export const resetLocal = () => { route.value = null; toasts.value = []; loots.value = []; discoveries.value = []; chatOpen.value = false; lobby.value = null; result.value = null; marks.value = []; waypoint.value = null; };
export const useApp = () => (window as unknown as { __ui: App }).__ui;
export const mmss = (t: number) => { const s = Math.max(0, Math.ceil(t)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const TIER = ['', 'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ'];
export const num = (n: number) => n >= 1e6 ? (n / 1e4).toFixed(0) + '万' : n >= 1e5 ? (n / 1e4).toFixed(1) + '万' : String(Math.round(n));
