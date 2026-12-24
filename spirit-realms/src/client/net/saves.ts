/** 单机存档：IndexedDB，失败退回内存。另含设置与角色档案(localStorage)。 */
import type { GameSave } from '../../shared/types';
export interface SaveMeta { id: string; name: string; day: number; played: number; at: number; lv: number; worlds: number }
const mem = new Map<string, { meta: SaveMeta; save: GameSave }>();
let dbp: Promise<IDBDatabase | null> | undefined;
const db = () => dbp ??= new Promise(ok => { try { const r = indexedDB.open('spirit-realms', 1); r.onupgradeneeded = () => r.result.createObjectStore('saves'); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); r.onblocked = () => ok(null); } catch { ok(null); } });
const tx = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> => { const d = await db(); if (!d) return undefined; return new Promise(ok => { try { const r = fn(d.transaction('saves', mode).objectStore('saves')); r.onsuccess = () => ok(r.result); r.onerror = () => ok(undefined); } catch { ok(undefined); } }); };
export async function putSave(save: GameSave) { const p = Object.values(save.players)[0]; const rec = { meta: { id: save.id, name: save.name, day: save.day, played: save.played, at: Date.now(), lv: p?.lv ?? 1, worlds: save.worlds.length }, save }; mem.set(save.id, rec); await tx('readwrite', s => s.put(rec, save.id)); }
/** 存档能否留到下次打开页面（沙盒网页与部分隐私模式里不能） */
export const savesPersist = async () => !!await db();
export async function listSaves(): Promise<SaveMeta[]> { const l = (await tx('readonly', s => s.getAll())) as { meta: SaveMeta }[] | undefined; const m = new Map([...mem.values()].map(r => [r.meta.id, r.meta])); for (const r of l ?? []) if (r?.meta) m.set(r.meta.id, r.meta); return [...m.values()].sort((a, b) => b.at - a.at); }
export async function getSave(id: string): Promise<GameSave | undefined> { return ((await tx('readonly', s => s.get(id))) as { save: GameSave } | undefined)?.save ?? mem.get(id)?.save; }
export async function delSave(id: string) { mem.delete(id); await tx('readwrite', s => s.delete(id)); }
export function getLocal<T>(k: string, d: T): T { try { const v = localStorage.getItem('sr.' + k); if (!v) return d; const p = JSON.parse(v); return Array.isArray(d) ? (Array.isArray(p) ? p as T : d) : { ...d, ...p }; } catch { return d; } }
export function setLocal(k: string, v: unknown) { try { localStorage.setItem('sr.' + k, JSON.stringify(v)); } catch { /* 隐私模式 */ } }
