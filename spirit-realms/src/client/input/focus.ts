/** 交互焦点：挑选身前最值得交互的实体，并给出中文提示与动作（act 与模拟层 onInteract 对应） */
import { houseFocus, perch } from './attach';
import { ATTACH } from '../../shared/data/attach';
import type { Ctx } from '../contract';
import type { CEnt } from '../state';
import type { ItemStack, WorldFx } from '../../shared/types';
import { getBuilding, getContainer, getCrop, getItem, getNode, getNpc, getSpecies } from '../../shared/data';
import { ELEMENT_INFO } from '../../shared/data/elements';
import { nodeAct, WATER } from './act';

/** hold=需长按；repeat=按住 F 时重复发送的间隔；use=改为使用背包物品 */
export interface FAct { key: string; act?: string; label: string; hold?: boolean; repeat?: number; use?: string }
export interface Focus { label: string; note?: string; acts: FAct[] }
const F = 'F', L = '长按F';
const one = (label: string, main: string, o: Partial<FAct> = {}, note?: string): Focus => ({ label, note, acts: [{ key: F, label: main, ...o }] });
const TOOL: Partial<Record<keyof WorldFx, string>> = { chop: '斧或风木焰系', mine: '镐或岩雷冰系', reap: '镰或风影系', till: '锄或岩系', heat: '炽热（焰系）', chill: '寒意（冰系）', charge: '雷霆（雷系）', gust: '疾风（风系）', light: '光明（光系）', water: '甘霖（水系）', grow: '生机（木系）', reveal: '洞幽（光影系）', mend: '修复', lure: '引诱' };
const bagOf = (c: Ctx): (ItemStack | null)[] => c.store.realm.value?.bag ?? c.store.bag.value;
/** 背包里该灵兽爱吃的东西 */
export function feedFor(c: Ctx, sp: string): string | undefined { const d = getSpecies(sp); if (!d) return undefined; let any: string | undefined; for (const s of bagOf(c)) { if (!s) continue; if (d.ranch.likes.includes(s.id)) return s.id; const f = getItem(s.id)?.feed; if (f && !any && d.ranch.feed.includes(f.tag)) any = s.id; } return any; }
export const isNight = (t: number) => t < 0.25 || t >= 0.75;

export function actsOf(c: Ctx, e: CEnt): Focus | null {
  const v = e.v, s = c.store, d = (v.data ?? {}) as Record<string, any>;
  const a = s.vit.value?.attach; if (a) {
    if (d.gong) return one('铜锣', '再来一个对手');
    const h = houseFocus(v, a); if (h) return h;
    if (a.fighting) return null;
  }
  switch (v.k) {
    case 'player': return v.id !== s.you && v.downed ? one(v.name ?? '同伴', '救起', { act: 'revive' }, '靠近并保持站位') : null;
    case 'npc': { const n = getNpc(v.def ?? ''); return one(n ? `${n.title}·${n.name}`.replace(/^·/, '') : '路人', '交谈'); }
    case 'raider': return v.name?.startsWith('游方幻灵师') && v.mood !== 'angry' ? one(v.name, '切磋', {}, '点到为止，胜者有礼') : null;
    case 'beast': {
      if (!v.sp || (v.hp ?? 1) <= 0) return null; const sp = getSpecies(v.sp)!, name = v.name ?? sp.name;
      if (d.mode === 'follow' || d.mode === 'ranch') return d.mode === 'follow' && v.owner !== s.you ? null : one(name, '抚摸');
      if (v.boss) return v.mood === 'sleep' ? { label: name, note: c.settings.touch.value ? '已臣服：点「收服」结契' : '已臣服：轻点 T 投出契符', acts: [] } : null;
      if (d.mode !== 'wild' || v.mood === 'capture') return null; const tame = Math.round(d.tame ?? 0), food = feedFor(c, v.sp); if (!food && tame < 40) return null; if (v.mood === 'angry' && tame < 30) return null;
      const acts: FAct[] = []; if (food) acts.push({ key: F, label: `投喂${getItem(food)?.name ?? ''}`, repeat: 1.25 }); if (tame >= 40) acts.push({ key: food ? L : F, act: 'pet', label: '抚摸', hold: !!food }); return { label: name, note: tame ? `亲和 ${tame}%` : '投喂可提升亲和，满 100% 自愿结缘', acts };
    }
    case 'node': {
      const n = getNode(v.def ?? ''); if (!n || (v.hpp ?? 1) <= 0) return null;
      const a = nodeAct({ id: e.id, def: v.def, x: e.x, z: e.z }, s.profile.value?.kit), hit = c.settings.touch.value ? '按攻击' : '左键', need = '需要' + n.need.map(k => TOOL[k] ?? k).join(' 或 ');
      if (n.kind === 'lock') return a ? one(n.name, a.label, { repeat: a.tool!.tool!.swing }, need) : one(n.name, '端详', {}, need); if (!a) return { label: n.name, note: need, acts: [] };
      if (a.stuck) return { label: n.name, note: a.note, acts: [] };
      return one(n.name, a.label, { repeat: a.tool ? a.tool.tool!.swing + 0.03 : 0.52 }, a.note ?? (a.tool ? `${hit}自动用${a.tool.name}` : undefined));
    }
    case 'drop': { const i = getItem(v.item ?? ''); return i ? one(i.name + ((v.n ?? 1) > 1 ? ` ×${v.n}` : ''), '拾取') : null; }
    case 'chest': {
      if (d.open && !s.realm.value) return null; const n = getContainer(v.def ?? '')?.name ?? '宝箱', lock = v.el ? `封印：以${ELEMENT_INFO[v.el].name}系幻技击破可加快搜索` : undefined;
      return s.realm.value ? (d.open ? null : one(n, v.def === 'fallen_bag' ? '翻检' : '搜索', { act: 'search' }, lock)) : one(n, '开启', {}, v.el ? lock : undefined);
    }
    case 'plot': {
      const crop = getCrop(v.def ?? ''), g = +d.g || 0, w = +d.w || 0; if (!v.def) return { label: '空畦', note: `选中种子，${c.settings.touch.value ? '按攻击' : '左键'}播种`, acts: d.bed ? [] : [{ key: L, act: 'clear', label: '平整', hold: true }] };
      if (g >= 1) return one(crop?.name ?? '作物', '收割', { repeat: 0.3 }, '已成熟'); return { label: crop?.name ?? '作物', note: `长势 ${Math.floor(g * 100)}% · ${w <= 0 ? '已经干透' : w < 0.3 ? '有些缺水' : w < WATER.dry ? '可以浇水' : '水分充足'}`, acts: [{ key: L, act: 'clear', label: '铲除', hold: true }] };
    }
    case 'portal': return v.def === 'stray' ? one('流浪裂隙', '探入', {}, '免符钥，稍纵即逝') : null;
    case 'extract': {
      if (v.def === 'way') return d.state === 'open' && !s.vit.value?.way ? one(`传送石·${d.name}`, '打开地图', {}, '挑一块亮着的传过去') : null;   // 没亮的走近自己会亮
      const name = String(d.name ?? '撤离点'), note = String(d.note ?? ''); if (s.realm.value?.extracting) return one(name, '中止撤离', { act: 'cancel' }, '站定引导，不要走动');
      return d.state === 'open' ? one(name, '开始撤离', { act: 'extract' }, note + ' · 需站定八息') : v.def === 'tribute' ? one(name, '献上供奉', { act: 'tribute' }, note) : { label: name, note, acts: [] };
    }
    case 'bld': {
      const b = getBuilding(v.def ?? ''); if (!b) return null; const out = Array.isArray(d.out) ? d.out as ItemStack[] : [], sum = out.reduce((n, i) => n + i.n, 0), n = b.name, got = sum ? `领取成品 ×${sum}` : '';
      switch (b.func.t) {
        case 'door': return one(n, d.open ? '关门' : '开门');
        case 'chest': return one(n, '打开', {}, d.n !== undefined ? `${d.n}/${b.func.slots} 格` : undefined);
        case 'bed': return { label: n, note: isNight(s.time.value) ? '夜深了，正好安歇' : '入夜后可就寝', acts: [{ key: F, label: isNight(s.time.value) ? '就寝' : '设为归处' }] };
        case 'sign': return one(n, '题字', {}, d.text ? `「${d.text}」` : '尚无字迹');
        case 'station': { const q = Array.isArray(d.queue) ? d.queue.length : 0, off = b.power && b.power > 0 && !d.on ? '缺少供电' : undefined; return { label: n, note: off ?? (q ? `制作中 ${q} 项` : undefined), acts: got ? [{ key: F, act: 'collect', label: got }, { key: L, label: '打开', hold: true }] : [{ key: F, label: '使用' }] }; }
        case 'ranch': return { label: n, note: Array.isArray(d.beasts) ? `放养 ${d.beasts.length}/${d.slots ?? b.func.slots}` : undefined, acts: got ? [{ key: F, act: 'collect', label: got.replace('成品', '产物') }, { key: L, label: '打理', hold: true }] : [{ key: F, label: '打理' }] };
        case 'pillar': return one(n, d.sp ? '调度' : '驻入灵兽', {}, d.sp ? `${d.name ?? ''} 驻守中${d.note ? ' · ' + d.note : ''}` : '空置');
        case 'runepillar': return one(n, d.sp ? '调度' : '驻入灵兽', {}, d.sp ? `灵纹：${(d.runes ?? []).join('、')}` : '空置');
        case 'nest': { const g = d.egg as { left: number; total: number } | undefined; return g && g.left <= 0 ? one(n, '迎接破壳', {}, '灵蛋正在晃动') : one(n, g ? '查看灵蛋' : '繁育', {}, g ? `还需 ${Math.ceil(g.left)} 秒` : undefined); }
        case 'trough': return { label: n, note: Array.isArray(d.feed) ? `存料 ${d.feed.reduce((k: number, i: ItemStack) => k + i.n, 0)}` : undefined, acts: [{ key: F, label: '查看' }, { key: L, act: 'putAll', label: '倒入全部饲料', hold: true }] };
        case 'healer': return { label: n, acts: [{ key: F, act: 'heal', label: '疗伤' }] };
        case 'gate': return one(n, '踏入星门'); case 'altar': return one(n, '共鸣叩界'); case 'riftgate': return one(n, '窥探秘境'); case 'market': return one(n, '逛集市');
        default: return null;
      }
    }
    default: return null;
  }
}
/** 平面上到实体边缘的距离 */
export function edgeDist(e: CEnt, x: number, z: number): number {
  const v = e.v, dx = Math.abs(e.x - x), dz = Math.abs(e.z - z);
  if (v.k === 'bld') { const b = getBuilding(v.def ?? ''); if (b) { const q = Math.round(v.rot / (Math.PI / 2)) & 1, hx = b.size[q ? 2 : 0] / 2, hz = b.size[q ? 0 : 2] / 2; return Math.hypot(Math.max(0, dx - hx), Math.max(0, dz - hz)); } }
  const r = v.k === 'node' ? (getNode(v.def ?? '')?.radius ?? 0.5) * (v.scale ?? 1) : v.k === 'beast' ? Math.min(3, (getSpecies(v.sp ?? '')?.body.size ?? 1) * (v.scale ?? 1) * 0.45) : v.k === 'extract' ? v.def === 'way' ? 2.2 : (v.r ?? 3) - 1.4 : v.k === 'plot' || v.k === 'drop' ? 0.2 : 0.5;
  return Math.max(0, Math.hypot(dx, dz) - r);
}
const RANGE: Partial<Record<CEnt['v']['k'], number>> = { npc: 3.2, chest: 2.6, bld: 2.6, node: 2.3, plot: 2.2, beast: 3, drop: 2.4, portal: 3, extract: 1.4, player: 3, raider: 3.4 };
const BIAS: Partial<Record<CEnt['v']['k'], number>> = { player: -4, npc: -1.2, chest: -1, portal: -0.8, extract: -0.6, plot: 0.5, beast: 0.9, drop: -0.2, raider: 0.4 };
/** 选出焦点；(fx,fz)=镜头水平朝向 */
export function pickFocus(c: Ctx, x: number, y: number, z: number, fx: number, fz: number, face: number, cur: CEnt | null, item: string | null): CEnt | null {
  let best: CEnt | null = null, bs = 1e9; const now = c.store.now(), sx = Math.sin(face), sz = Math.cos(face), sow = !!item && !!getItem(item)?.seed;
  for (const e of c.store.ents.values()) {
    const v = e.v, lim = RANGE[v.k]; if (v.carried !== undefined || lim === undefined || e.id === c.store.you) continue; const dx = e.x - x, dz = e.z - z; if (dx > 9 || dx < -9 || dz > 9 || dz < -9 || Math.abs(e.y - y) > (v.k === 'bld' ? 5 : 3)) continue;
    const d = edgeDist(e, x, z); const host = c.store.vit.value?.attach && (perch(v) || v.data?.gong); if (host ? Math.hypot(dx, dz, e.y - y) > ATTACH.reach : d > lim) continue; const l = Math.hypot(dx, dz) || 1, cam = (dx * fx + dz * fz) / l, body = (dx * sx + dz * sz) / l; if (!host && d > 0.9 && Math.max(cam, body) < 0.1) continue;
    if (v.k === 'drop' && now - e.born < 1.3) continue; if (v.k === 'node' && sow) continue;
    let s = d + (1 - cam) * 1.1 + (1 - body) * 0.7 + (BIAS[v.k] ?? 0) - (e === cur ? 0.5 : 0);
    if (v.k === 'node') { const k = getNode(v.def ?? '')?.kind; if (k === 'tree' || k === 'rock' || k === 'ore') s += 0.8; } else if (v.k === 'beast' && v.owner !== undefined) s += 1.8; else if (v.k === 'bld' && v.def?.startsWith('door')) s -= 0.6;
    else if (v.k === 'plot') s += !v.def ? (sow ? 0 : 0.5) : +(v.data?.g ?? 0) >= 1 ? -0.7 : 0;   // 手边有熟了的，先收，不让更近的空地挡住收割
    // 竹灯能穿过，走过灯心几厘米朝向分就会反号，从灯里叫回灵兽时别跳到旁边的瓜。
    if (host) s = l < (e === cur ? .85 : .6) ? d - 5 : s - 4;
    if (s >= bs) continue; const f = actsOf(c, e); if (!f || (!f.acts.length && !f.note)) continue; if (!host && !f.acts.length) s += 0.6; if (s < bs) { bs = s; best = e; }
  }
  return best;
}
