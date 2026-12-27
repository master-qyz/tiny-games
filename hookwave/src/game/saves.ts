// 存档位：三个槽，每槽 A/B 双写。localStorage 在沙盒 iframe 里可能不可用，退到内存并告诉玩家。
import { P, t as tr } from '../i18n';
import { REGIONS } from '../data/regions';
import { createSaveStore, type SaveStore } from '../sim/progress/index';
import type { Save } from '../sim/progress/api';
import type { SlotInfo } from '../ui/api';
const mem = new Map<string, string>();
let real = false; try { const k = '__nd'; localStorage.setItem(k, '1'); localStorage.removeItem(k); real = true; } catch { /* 用内存 */ }
export const storageOk = real;
export const raw = { get: (k: string) => (real ? localStorage.getItem(k) : mem.get(k) ?? null), set: (k: string, v: string) => { if (real) localStorage.setItem(k, v); else mem.set(k, v); }, remove: (k: string) => { if (real) localStorage.removeItem(k); else mem.delete(k); } };
export const SLOTS = [1, 2, 3];
const CUR = 'hookwave.slot';
const stores = new Map<number, SaveStore>();
export const store = (n: number): SaveStore => { let s = stores.get(n); if (!s) stores.set(n, (s = createSaveStore(raw, () => Date.now(), `hookwave.s${n}`))); return s; };
/** 本机存储里的这个键是哪一册的；不是存档就返回 0 */
export const slotOfKey = (k: string | null): number => +(/^hookwave\.s(\d)\.[ab]$/.exec(k ?? '')?.[1] ?? 0);
export const currentSlot = (): number | null => { const v = Number(raw.get(CUR)); return SLOTS.includes(v) ? v : null; };
export const setSlot = (n: number) => { try { raw.set(CUR, String(n)); } catch { /* 满了也不碍事 */ } };
const ago = (t: number) => { const s = (Date.now() - t) / 1000; return s < 90 ? tr('Just now') : s < 3600 ? P(Math.round(s / 60), '{0} minute ago', '{0} minutes ago') : s < 86400 ? P(Math.round(s / 3600), '{0} hour ago', '{0} hours ago') : P(Math.round(s / 86400), '{0} day ago', '{0} days ago'); };
export const slotInfo = (n: number): SlotInfo => { let r: ReturnType<SaveStore['load']> = null; try { r = store(n).load(); } catch { /* 当空槽 */ } if (!r) return { slot: n, empty: true, name: tr('Empty tape') }; const s: Save = r.save; return { slot: n, empty: false, name: REGIONS[s.region].name, lv: s.lv, region: s.region, day: s.day, playtime: s.playtime, dex: Object.values(s.dex).filter((d) => d.n > 0).length, when: ago(r.at) }; };
export const listSlots = () => SLOTS.map(slotInfo);
