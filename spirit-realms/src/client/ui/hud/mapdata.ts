/** 地图数据：地形预渲染（先粗后细，分帧）、探索迷雾、地标、任务目标定位。小地图与大地图共用。 */
import { signal } from '@preact/signals';
import type { Store, WorldInfo } from '../../state';
import type { Poi, Terrain } from '../../../shared/terrain';
import type { QuestGoal } from '../../../shared/types';
import { getContainer, getNode, getNpc, getQuest, getSpecies, isRealm, MUTATORS } from '../../../shared/data';
import { getLocal, setLocal } from '../../net/saves';
import { saveId, ui } from '../local';
import { CELL, enc, fogBits } from './fog';

export interface MapImg { key: string; cv: HTMLCanvasElement; scale: number; size: number; half: number; done: boolean }
/** 预渲染进度变化时自增 */
export const mapRev = signal(0);
let img: MapImg | null = null, job = 0;
export const mapImg = (w: WorldInfo | null): MapImg | null => { if (!w) return null; if (img?.key === w.key) return img; return start(w); };
const hex = (s: string): [number, number, number] => { const n = parseInt(s.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mix = (a: number[], b: number[], k: number): [number, number, number] => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const INK = [16, 34, 36];

/** 先铺一层粗图（数毫秒内整张可看），再从玩家所在处向两侧逐条补成细图 */
function start(w: WorldInfo): MapImg {
  const id = ++job, T = w.terrain, realm = isRealm(w.def.id), scale = realm ? 2 : 1, n = Math.round(T.size * scale), cv = document.createElement('canvas'); cv.width = cv.height = n;
  const me: MapImg = img = { key: w.key, cv, scale, size: T.size, half: T.half, done: false }, ctx = cv.getContext('2d')!, th = w.def.theme, g = th.ground;
  // 青岚用明亮草绿，其余界域保留各自的辨识色。
  const green = w.def.id === 'verdant';
  const low = green ? hex('#a6e669') : mix(hex(g.low), [255, 255, 255], .2), mid = green ? hex('#82d259') : mix(hex(g.mid), [255, 255, 255], .2), high = hex(g.high), cliff = hex(g.cliff), path = hex('#fff0c4'), sh = hex('#62ccff'), dp = hex('#2fb6ff'), amp = Math.max(4, w.def.terrain.amp), wy = T.water ?? -1e9, vy = T.void ?? -1e9;
  /** 把第 j0 行起的 rows 行画进 d；k=每米像素数 */
  const paint = (d: Uint8ClampedArray, j0: number, rows: number, cols: number, k: number) => {
    const line = (row: Float32Array, z: number) => { for (let i = 0; i <= cols; i++) row[i] = T.height(i / k - T.half, z); }; let prev = new Float32Array(cols + 1), cur = new Float32Array(cols + 1); line(prev, j0 / k - T.half);
    for (let r = 0; r < rows; r++) {
      const j = j0 + r; line(cur, (j + 1) / k - T.half);
      for (let i = 0; i < cols; i++) {
        const h = prev[i], o = (r * cols + i) * 4; if (h <= vy) { d[o + 3] = 0; continue; }
        const dx = (prev[i + 1] - h) * k, dz = (cur[i] - h) * k, b = T.biome(i / k - T.half, j / k - T.half); let c: number[];
        if (h < wy - 0.05 && b !== 'crystal') { const q = Math.min(1, (wy - h) / 5); c = mix(sh, dp, 0.25 + q * 0.75); if (h > wy - 0.7) c = mix(c, [240, 250, 240], 0.32); else if (((j + Math.round(Math.sin(i * 0.12) * 2)) % 11) === 0 && (i * 7 + j * 3) % 29 < 11) c = mix(c, [255, 255, 255], 0.16); }
        else {
          const q = Math.max(0, Math.min(1, (h - Math.max(wy, -amp)) / (amp * 1.7)));
          c = b === 'path' ? path : b === 'lava' ? [255, 112, 48] : b === 'swamp' ? mix(mid, [150, 190, 60], 0.5) : b === 'forest' ? mix(mid, INK, 0.24) : b === 'sand' ? mix(low, high, q * 0.3) : b === 'rock' ? mix(cliff, high, 0.25) : b === 'snow' ? high : b === 'crystal' ? mix(mid, [150, 220, 255], 0.45) : b === 'metal' ? mix(mid, cliff, 0.35) : q < 0.5 ? mix(low, mid, q * 2) : mix(mid, high, q * 2 - 1);
          const s = Math.hypot(dx, dz); if (s > 0.7 && b !== 'lava') c = mix(c, cliff, Math.min(0.8, (s - 0.7) * 1.1));
          const lit = Math.max(0.93, Math.min(1.07, 1 - (dx * 0.75 + dz * 0.6) * -0.62)); c = b === 'lava' ? c : [c[0] * lit, c[1] * lit, c[2] * lit];
          if (Math.floor(h / 4) !== Math.floor(prev[i + 1] / 4) || Math.floor(h / 4) !== Math.floor(cur[i] / 4)) c = mix(c, INK, 0.05);
          if (h < wy + 0.5) c = mix(c, INK, 0.3);
        }
        d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
      }
      const q = prev; prev = cur; cur = q;
    }
  };
  const q = Math.round(T.size / 6), rough = document.createElement('canvas'); rough.width = rough.height = q; const rx = rough.getContext('2d')!, rd = rx.createImageData(q, q); paint(rd.data, 0, q, q, q / T.size); rx.putImageData(rd, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.drawImage(rough, 0, 0, n, n); shore(ctx, T, scale); solids(ctx, T, scale, realm); mapRev.value++;
  const H = 16, at = (zOf?.() ?? 0) + T.half, todo = Array.from({ length: Math.ceil(n / H) }, (_, i) => i * H).sort((a, b) => Math.abs((a + H / 2) / scale - at) - Math.abs((b + H / 2) / scale - at)); let last = performance.now();
  const step = () => {
    if (id !== job) return; const t0 = performance.now(), room = Math.max(6, Math.min(40, (t0 - last) * 0.2)); last = t0;   // 帧率低时每帧多画一些，总时长不被拖长
    do { const j = todo.shift()!, rows = Math.min(H, n - j), s = ctx.createImageData(n, rows); paint(s.data, j, rows, n, scale); ctx.putImageData(s, 0, j); shore(ctx, T, scale, j, rows); solids(ctx, T, scale, realm, j, rows); } while (todo.length && performance.now() - t0 < room);
    mapRev.value++; if (todo.length) requestAnimationFrame(step); else me.done = true;
  };
  requestAnimationFrame(step); return me;
}
/** 玩家纵向位置，决定先细画哪一段；由小地图提供 */
let zOf: (() => number) | null = null; export const mapFrom = (f: () => number) => { zOf = f; };
/** 岛的轮廓：岸线外一圈奶白、里头一道墨线；只重画落在这一条里的 */
function shore(ctx: CanvasRenderingContext2D, T: Terrain, s: number, j0?: number, rows = 0) {
  if (!T.shores) return; ctx.save(); if (j0 !== undefined) { ctx.beginPath(); ctx.rect(0, j0, T.size * s, rows); ctx.clip(); } ctx.scale(s, s); ctx.translate(T.half, T.half); ctx.lineJoin = 'round'; const z0 = j0 === undefined ? -1e9 : j0 / s - T.half - 4, z1 = j0 === undefined ? 1e9 : (j0 + rows) / s - T.half + 4;
  ctx.beginPath(); for (const { pts: p } of T.shores) { let on = false; const n = p.length / 3; for (let i = 0; i <= n; i++) { const a = (i % n) * 3, b = ((i + 1) % n) * 3; if ((p[a + 1] < z0 && p[b + 1] < z0) || (p[a + 1] > z1 && p[b + 1] > z1)) { on = false; continue; } if (!on) ctx.moveTo(p[a], p[a + 1]); on = true; ctx.lineTo(p[b], p[b + 1]); } }
  ctx.strokeStyle = '#fff8e2'; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = '#17153b'; ctx.lineWidth = 1.8; ctx.stroke(); ctx.restore();
}
/** 建筑构件：墙为墨线，桥与石台为浅色 */
function solids(ctx: CanvasRenderingContext2D, T: Terrain, s: number, realm: boolean, j0?: number, rows = 0) {
  ctx.save(); if (j0 !== undefined) { ctx.beginPath(); ctx.rect(0, j0, T.size * s, rows); ctx.clip(); } ctx.scale(s, s); ctx.translate(T.half, T.half);
  const z0 = j0 === undefined ? -1e9 : j0 / s - T.half, z1 = j0 === undefined ? 1e9 : (j0 + rows) / s - T.half;
  for (const o of T.solids) { if (o.decor || o.z + o.hz < z0 || o.z - o.hz > z1) continue; const walk = /bridge|step|slab|float|floor/.test(o.model); if (!realm && !walk && !/wall|block|tower|boss_pillar|boulder|spire|ship/.test(o.model)) continue; ctx.fillStyle = walk ? 'rgba(236,222,186,.75)' : 'rgba(14,28,31,.82)'; ctx.fillRect(o.x - o.hx, o.z - o.hz, Math.max(0.6, o.hx * 2), Math.max(0.6, o.hz * 2)); }
  ctx.restore();
}

// ───── 探索迷雾 ─────
export const FOG_CELL = CELL;
export interface Fog { key: string; n: number; half: number; bits: Uint8Array; persist: boolean }
let fog: Fog | null = null, fogDirty = false, fogAt = 0; export const fogRev = signal(0);
const storeKey = () => 'map.' + (saveId.value || 'x');
export function fogOf(w: WorldInfo): Fog {
  if (fog?.key === w.key) return fog; flushFog(); const n = Math.ceil(w.terrain.size / CELL), persist = !!saveId.value && !isRealm(w.def.id), all = persist ? getLocal<Record<string, string>>(storeKey(), {}) : {};
  fog = { key: w.key, n, half: w.terrain.half, persist, bits: fogBits(all[w.key], w.terrain) }; fogRev.value++; return fog;
}
/** 同一界在不同存档里地形不同，试玩也不能沿用上一局的探索记录。 */
export function leaveMap() { flushFog(); fog = img = null; fogDirty = false; landKey = ''; job++; }
export function flushFog() { if (!fogDirty || !fog?.persist) return; fogDirty = false; const all = getLocal<Record<string, string>>(storeKey(), {}); all[fog.key] = enc(fog.bits); setLocal(storeKey(), all); }
export const seen = (f: Fog, x: number, z: number) => { const i = Math.floor((x + f.half) / CELL), j = Math.floor((z + f.half) / CELL); return i >= 0 && j >= 0 && i < f.n && j < f.n && !!f.bits[j * f.n + i]; };
export function explore(w: WorldInfo, x: number, z: number, r = isRealm(w.def.id) ? 30 : 58) {
  const f = fogOf(w), c = Math.ceil(r / CELL), i0 = Math.floor((x + f.half) / CELL), j0 = Math.floor((z + f.half) / CELL); let ch = false;
  for (let j = j0 - c; j <= j0 + c; j++) for (let i = i0 - c; i <= i0 + c; i++) { if (i < 0 || j < 0 || i >= f.n || j >= f.n || f.bits[j * f.n + i]) continue; if (Math.hypot((i + 0.5) * CELL - f.half - x, (j + 0.5) * CELL - f.half - z) < r) { f.bits[j * f.n + i] = 1; ch = true; } }
  if (ch) { fogDirty = true; fogRev.value++; } const now = performance.now(); if (fogDirty && now - fogAt > 6000) { fogAt = now; flushFog(); }
}

// ───── 地标 ─────
export interface Place { kind: Poi['kind']; x: number; z: number; name: string; note?: string; id?: string; icon: string; color: string; /** 传送石：还没点亮 */ dark?: boolean }
const LOOK: Partial<Record<Poi['kind'], [name: string, icon: string, color: string]>> = {
  spawn: ['初临之地', 'home', '#f3ead3'], way: ['传送石', 'way', '#ffdc20'], gate: ['星门', 'gate', '#8fd3ff'], altar: ['共鸣祭坛', 'array', '#e6bd63'], rift: ['秘境裂门', 'eye', '#c79bff'], boss: ['界主巢穴', 'skull', '#ff7a5e'], npc: ['灵师', 'talk', '#ffe2a0'], chest: ['宝箱', 'chest', '#e6bd63'], lock: ['元素机关', 'lock', '#9fe0c4'], ruin: ['遗迹', 'flag', '#c9d3bf'], raider: ['夺宝者营地', 'sword', '#ff8f78'],
};
const REALM_HIDE = new Set(['spawn', 'container', 'guardian', 'ruin', 'raider', 'camp', 'extract']);
export function placesOf(w: WorldInfo): Place[] {
  const realm = isRealm(w.def.id), out: Place[] = [];
  for (const p of w.terrain.pois) {
    const l = LOOK[p.kind]; if (!l || (realm && REALM_HIDE.has(p.kind))) continue; let [name, icon, color] = l, note: string | undefined;
    if (p.kind === 'npc') { const d = getNpc(p.id ?? ''); if (!d) continue; name = d.name; note = d.title; if (d.shop) icon = 'shop'; }
    if (p.kind === 'boss') { const d = getSpecies(p.id ?? ''); if (d) { name = d.name; note = '界主巢穴'; } } if (p.kind === 'lock') { const d = getNode(p.id ?? ''); if (d) { name = d.name; note = '元素机关'; } } if (p.kind === 'chest') name = getContainer(p.id ?? '')?.name ?? name; if (p.kind === 'way') { name = String(p.data?.name ?? name); note = '传送石'; }
    out.push({ kind: p.kind, x: p.x, z: p.z, id: p.id, name, note, icon, color });
  }
  return out;
}
/** 按点亮与否给传送石换样子：没亮的是一枚暗着的问号 */
export const withWays = (l: Place[], w: WorldInfo, ways: { world: string; lit: string[] }): Place[] => l.map(p => p.kind !== 'way' || (ways.world === w.key && ways.lit.includes(p.id!)) ? p : { ...p, name: '没亮的传送石', note: '走到跟前就会亮', icon: 'ask', color: '#8f9fae', dark: true });
/** 是否已在地图上显现：初始点、星门、亮着的传送石常显；其余须到访附近 */
export const placeKnown = (f: Fog, p: Place) => p.kind === 'spawn' || p.kind === 'gate' || (p.kind === 'way' && !p.dark) || seen(f, p.x, p.z);
/** 探明几成：只算脚踩得到的格子，云海不算 */
let landKey = '', landBits: Uint8Array = new Uint8Array(0);
export function seenShare(w: WorldInfo, f: Fog): number {
  if (landKey !== w.key) { landKey = w.key; landBits = new Uint8Array(f.n * f.n); const T = w.terrain, v = T.void ?? -1e9; for (let j = 0; j < f.n; j++) for (let i = 0; i < f.n; i++) { let on = 0; for (let k = 0; k < 9 && !on; k++) if (T.height((i + (k % 3) * 0.4 + 0.1) * CELL - f.half, (j + Math.floor(k / 3) * 0.4 + 0.1) * CELL - f.half) > v) on = 1; landBits[j * f.n + i] = on; } }
  let n = 0, m = 0; for (let i = 0; i < landBits.length; i++) if (landBits[i]) { m++; n += f.bits[i]; } return m ? n / m : 0;
}

// ───── 任务目标定位 ─────
export interface Target { x: number; z: number; quest: string; label: string; main: boolean }
/** 当前追踪的任务：手动指定 > 主线 > 第一条 */
export function trackedQuest(s: Store) { const l = s.quests.value.active; return l.find(q => q.id === ui.tracked.value) ?? l.find(q => getQuest(q.id)?.chapter === 'main') ?? l[0]; }
export function questTargets(s: Store, w: WorldInfo): Target[] {
  if (isRealm(w.def.id)) return []; const out: Target[] = [], poi = (kind: Poi['kind'], id?: string) => w.terrain.pois.find(p => p.kind === kind && (!id || p.id === id));
  for (const q of s.quests.value.active) {
    const d = getQuest(q.id); if (!d) continue; const add = (p: Poi | undefined, label: string) => { if (p) out.push({ x: p.x, z: p.z, quest: q.id, label, main: d.chapter === 'main' }); };
    if (q.done && d.npc) { add(poi('npc', d.npc), '复命'); continue; }
    for (let i = 0; i < d.goals.length; i++) { const { g, text } = d.goals[i]; if ((q.prog[i] ?? 0) >= goalNeed(g)) continue; if (g.t === 'talk') add(poi('npc', g.npc), text); else if (g.t === 'boss') add(poi('boss', g.sp), text); else if (g.t === 'visit' && g.world !== w.def.id) add(poi('gate'), text); else if (g.t === 'extract') add(poi('rift'), text); }
  }
  return out;
}
export const mutName = (id: string) => MUTATORS.find(m => m.id === id);
/** 目标所需数量（与 sim/progress/goals.goalNeed 一致） */
export const goalNeed = (g: QuestGoal): number => g.t === 'level' ? g.lv : g.t !== 'equip' && 'n' in g ? g.n ?? 1 : 1;
