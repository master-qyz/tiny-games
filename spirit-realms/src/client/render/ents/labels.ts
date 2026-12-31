/** 头顶信息：DOM 限量池（≤24），仅在内容变化时写样式；位置以 transform 更新 */
import * as THREE from 'three';
import type { Ctx } from '../../contract';
import type { CEnt } from '../../state';
import type { StatusId } from '../../../shared/types';
import { ELEMENT_INFO, RARITY_INFO } from '../../../shared/data/elements';
import { getItem, getNode, getNpc, getSpecies } from '../../../shared/data';
import { capturable, hostile } from '../../input/aim';
import { castTerrain } from '../../input/ray';
import { tierTag } from '../../input/act';

export const MAX_LABELS = 24;
const CSS = `
#tags{position:fixed;inset:0;overflow:hidden;pointer-events:none;contain:strict;font-size:14px;line-height:1.25;color:#fffaf0}
#tags>.l-t{position:absolute;left:0;top:0;width:0;will-change:transform,opacity;display:flex;flex-direction:column-reverse;align-items:center;gap:2px;white-space:nowrap}
#tags .l-n{display:flex;align-items:center;gap:5px;font-weight:700;letter-spacing:.02em}#tags .l-n small{font-size:13px;font-weight:600}
#tags .l-n,#tags .l-c{-webkit-text-stroke:3.5px #17153b;paint-order:stroke fill;font-family:var(--label)}
#tags .l-e{width:9px;height:9px;transform:rotate(45deg);border-radius:2px;background:var(--e);box-shadow:0 0 0 1.5px #17153b99,inset 0 0 0 1px #fff6}
#tags .l-b{position:relative;width:78px;height:6px;transform:skew(-12deg);border-radius:3px;background:#17153bc4;box-shadow:0 0 0 1px #17153baa;overflow:hidden}#tags .l-b i{position:absolute;inset:0;transform-origin:0 50%}
#tags .l-b .l-g{background:#fff2d6;transition:transform .45s .12s ease-out}#tags .l-b .l-h{background:var(--h)}#tags .l-b .l-s{background:linear-gradient(#e9f7ff,#8fd0ff);height:2px;bottom:auto}
#tags .l-tg .l-b{width:104px;height:8px;border-radius:4px;box-shadow:0 0 0 1.5px #ffdc20cc}
#tags .l-x{display:flex;gap:3px;align-items:center}#tags .l-x b{font-size:12px;font-weight:600;line-height:18px;min-width:18px;height:18px;text-align:center;border-radius:4px;background:#17153bd9;color:var(--c);box-shadow:inset 0 0 0 1px var(--c)}#tags .l-x u{text-decoration:none;font-size:11px;vertical-align:top;margin-left:1px;padding-right:2px}
#tags .l-x em{width:11px;height:11px;border-radius:50%;background:var(--e);box-shadow:0 0 0 1.5px #17153b99,0 0 0 2px white}
#tags .l-m{font-size:13px;font-weight:700;line-height:20px;min-width:20px;padding:0 6px;box-sizing:border-box;text-align:center;border-radius:10px 10px 10px 3px;background:#fffaf0;color:#17153b;box-shadow:0 0 0 1px white;animation:tagpop .22s ease-out}#tags .l-m.l-hot{background:#ff5a4d;color:#fff6e4}
#tags .l-c{font-size:13px;color:#ffe9a8;font-weight:700}#tags .l-c kbd{display:inline-block;min-width:18px;margin-right:4px;padding:0 4px;border-radius:4px;background:#f3ead3;color:#17302c;font:700 13px/18px system-ui,sans-serif;text-align:center;-webkit-text-stroke:0}#tags .l-c.hi{color:#b6f5a0}#tags .l-c.lo{color:#ffb8a2}#tags .l-c.off{color:#cbd3cc}#tags .l-tm{width:56px;height:3px;border-radius:2px;background:#17153bb0;overflow:hidden}#tags .l-tm i{display:block;height:100%;background:#ff9fb6;transform-origin:0 50%}
@keyframes tagpop{from{transform:scale(.3)}70%{transform:scale(1.15)}}`;
/** 状态 -> 单字与颜色；st 按此顺序取前 5 个 */
const ST: Partial<Record<StatusId, [string, string]>> = { ultmark: ['雷', '#ffdb62'], frozen: ['冻', '#8fe6ff'], stun: ['晕', '#ffe27a'], sleep: ['眠', '#c9b8ff'], float: ['浮', '#9fdcff'], timestop: ['滞', '#d8dcdc'], root: ['缚', '#9bdc6a'], fear: ['惧', '#c792ff'], charm: ['惑', '#ff9fc6'], burn: ['灼', '#ff9a5c'], poison: ['毒', '#a6e05a'], bleed: ['血', '#ff7a7a'], shock: ['电', '#cfaaff'], mark: ['破', '#ffcf6a'], armorBreak: ['裂', '#ffb46a'], weaken: ['弱', '#c0c8c4'], silence: ['默', '#b7a6e8'], slow: ['缓', '#8fc4ff'], blind: ['盲', '#a9a3c4'], invuln: ['佑', '#ffe9a8'], reflect: ['镜', '#bfeaff'], rebirth: ['涅', '#ffa36a'], might: ['力', '#ff9c84'], fortify: ['固', '#e6c07a'], haste: ['疾', '#9ff0cf'], regen: ['愈', '#a5eb9a'], stealth: ['隐', '#b8c4d8'], overclock: ['频', '#ffd18a'], focus: ['凝', '#9fd0ff'], lucky: ['运', '#ffe27a'], wounded: ['伤', '#e08a8a'] };
const ST_KEYS = Object.keys(ST) as StatusId[];
const MOOD: Record<string, [string, boolean]> = { alert: ['！', true], angry: ['怒', true], flee: ['慌', false], sleep: ['眠', false], happy: ['喜', false], work: ['忙', false] };

interface Want { e: CEnt; s: number; bar: boolean; tag: boolean }
class Tag {
  el = document.createElement('div'); id = 0; key = ''; hp = -1; sh = -1; op = -1; cls = ''; /** 屏幕位置、占位宽高与避让位移 */ sx = 0; sy = 0; w = 60; hh = 20; push = 0; off_ = 0; rank = 0; n = document.createElement('div'); b = document.createElement('div'); x = document.createElement('div'); top = document.createElement('div'); g = document.createElement('i'); h = document.createElement('i'); s = document.createElement('i'); vis = 1; los = 0;
  constructor(p: HTMLElement) { this.el.className = 'l-t'; this.n.className = 'l-n'; this.b.className = 'l-b'; this.x.className = 'l-x'; this.g.className = 'l-g'; this.h.className = 'l-h'; this.s.className = 'l-s'; this.b.append(this.g, this.h, this.s); this.el.append(this.b, this.x, this.n, this.top); p.append(this.el); this.el.style.display = 'none'; }
  off() { if (this.id) { this.id = 0; this.key = ''; this.push = this.off_ = 0; this.hp = this.sh = this.op = -1; this.el.style.display = 'none'; } }
}
const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
export class Labels {
  private root = document.createElement('div'); private style = document.createElement('style'); private pool: Tag[] = []; private by = new Map<number, Tag>(); private want: Want[] = []; private t = 0; private v = new THREE.Vector3(); /** 近期受伤/变化的实体 -> 截止时间 */ hot = new Map<number, number>();
  constructor(private c: Ctx, canvas: HTMLElement) { this.style.textContent = CSS; document.head.append(this.style); this.root.id = 'tags'; canvas.after(this.root); for (let i = 0; i < MAX_LABELS; i++) this.pool.push(new Tag(this.root)); }
  touch(id: number, sec = 5) { this.hot.set(id, this.c.store.now() + sec); }
  clear() { for (const t of this.pool) t.off(); this.by.clear(); this.hot.clear(); }
  /** 每 0.12 秒重新挑选需要显示的实体，其余帧只更新位置 */
  update(dt: number, headOf: (e: CEnt) => number, seen: (e: CEnt) => boolean) {
    const s = this.c.store; if (!s.info || !s.you) { if (this.by.size) this.clear(); return; } if ((this.t -= dt) <= 0) { this.t = 0.12; this.select(seen); }
    const cam = this.c.engine.camera, w = innerWidth, h = innerHeight; for (const [id, t] of this.by) {
      const e = s.ents.get(id); if (!e) { t.off(); this.by.delete(id); continue; } const v = this.v.set(e.x, e.y + headOf(e) + (e.v.k === 'beast' && s.vit.peek()?.ultOn ? 1.06 : .28), e.z), d = v.distanceTo(cam.position); v.project(cam); const on = v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.2 && t.los > 0, tg = t.cls.includes('l-tg');
      t.off_ += (t.push - t.off_) * Math.min(1, dt * 10); t.sx = (v.x * 0.5 + 0.5) * w; t.sy = (0.5 - v.y * 0.5) * h; t.vis += ((on && t.push >= 0 ? 1 : 0) - t.vis) * Math.min(1, dt * 12); const far = tg ? 1 : Math.min(1, Math.max(0.25, 1.3 - d / 55)), o = Math.round(t.vis * far * 20) / 20; if (o !== t.op) { t.op = o; t.el.style.opacity = String(o); t.el.style.visibility = o < 0.05 ? 'hidden' : 'visible'; }
      if (o >= 0.05) { const k = tg ? 1 : Math.min(1, Math.max(0.88, 1.1 - d / 90)); t.el.style.transform = `translate3d(${t.sx.toFixed(1)}px,${(t.sy - Math.max(0, t.off_)).toFixed(1)}px,0) scale(${k.toFixed(2)}) translateY(-100%)`; this.bar(t, e); }
    }
  }
  private bar(t: Tag, e: CEnt) { const v = e.v, r = Math.max(0, Math.min(1, e.hpr)); if (Math.abs(r - t.hp) > 0.002) { t.hp = r; t.h.style.transform = t.g.style.transform = `scaleX(${r.toFixed(3)})`; } const sh = v.shield && v.maxHp ? Math.min(1, v.shield / v.maxHp) : 0; if (sh !== t.sh) { t.sh = sh; t.s.style.transform = `scaleX(${sh.toFixed(3)})`; } }
  private select(seen: (e: CEnt) => boolean) {
    const c = this.c, s = c.store, me = s.me, now = s.now(), tgt = c.ctl.hud?.target.value ?? 0, thr = c.ctl.hud?.mode.value === 'throw', foc = c.ctl.focus.ent?.id ?? 0, sn = c.ctl.hud?.snare?.value?.id ?? 0, W = this.want; W.length = 0; for (const [id, t] of this.hot) if (t < now) this.hot.delete(id);
    for (const e of s.ents.values()) {
      if (e.v.parts && s.attaching.peek()) continue;
      if ((e.v.k === 'node' || e.v.k === 'drop') && s.tour.peek() && s.tour.peek() !== 'free') continue;
      const v = e.v; if (e.id === s.you || (v.boss && v.mood !== 'sleep')) continue; const d = Math.hypot(e.x - me.x, e.z - me.z), hot = this.hot.has(e.id), tag = e.id === tgt; let q = -1, bar = false;
      switch (v.k) {
        case 'player': if (d < 70) { q = 12 - d * 0.1; bar = true; } break;
        case 'raider': if ((v.hp ?? 1) > 0 && d < 42) { q = 9 - d * 0.15; bar = true; } break;
        case 'beast': { if ((v.hp ?? 1) <= 0) break; const own = v.data?.mode !== 'wild' && !v.boss, hurt = e.hpr < 0.999, mad = v.mood === 'angry' || v.mood === 'alert'; bar = hurt || hot || tag || (mad && v.mood === 'angry'); if (own) { if (d < 26 && (d < 9 || hurt || v.mood || e.id === foc)) q = 3 - d * 0.1 + (hurt ? 2 : 0); } else if (tag || hot || d < (mad || thr ? 32 : v.mut || v.shiny ? 30 : 17)) q = 5 - d * 0.14 + (mad ? 3 : 0) + (hot ? 4 : 0) + (v.shiny || v.mut ? 2 : 0); break; }
        case 'summon': if ((v.maxHp ?? 0) > 1 && d < 30 && (hot || hostile(c, e))) { q = 2 - d * 0.1; bar = true; } break;
        case 'npc': if (d < 6 || e.id === foc) q = 4 - d * 0.12; break;
        case 'node': if (hot && e.hpr > 0 && e.hpr < 0.999 && d < 18) { q = 3 - d * 0.1; bar = true; } else if (e.id === foc && e.hpr > 0 && tierTag(v.def ?? '', s.profile.value?.kit)) q = 5; break;   // 手里的工具阶位不够：走近就在名牌上说
        case 'bld': if (hot && e.hpr > 0 && e.hpr < 0.999 && d < 24) { q = 2 - d * 0.1; bar = true; } break;
        case 'drop': { const rr = getItem(v.item ?? '')?.rarity ?? 1; if (d < 9 && rr >= 2 && (rr >= 4 || !(this.hot.size || d > 5))) q = 0.8 - d * 0.1 + rr * 0.2; break; } // 走近自动拾取且 HUD 有拾取列表：战斗中只标稀有掉落
      }
      // 普通目标在 HUD 汇总。特殊个体、投掷瞄准、状态与驯化进度仍跟随模型。
      if (v.k === 'beast' && !thr && !v.shiny && !v.mut && !v.st?.length && !v.au?.length && !v.data?.tame && !v.boss && (v.owner === s.you || e.id !== foc) &&
          (e.id === sn || (!hot && e.hpr >= .999 && !v.mood && e.id !== c.ctl.hud?.lockId?.value))) continue;
      if (e.id === sn) { q = Math.max(q, 0) + 24; bar = false; } if (tag) q += 30; if (q > -1 && (tag || seen(e))) W.push({ e, s: q, bar, tag });
    }
    W.sort((a, b) => b.s - a.s); for (let i = 0; i < W.length; i++) { const it = W[i].e.v.k === 'drop' ? W[i].e.v.item : ''; if (it && W.findIndex(q => q.e.v.k === 'drop' && q.e.v.item === it) < i) W.splice(i--, 1); } if (W.length > MAX_LABELS) W.length = MAX_LABELS; const keep = new Set(W.map(q => q.e.id)); for (const [id, t] of this.by) if (!keep.has(id)) { t.off(); this.by.delete(id); }
    for (const q of W) { let t = this.by.get(q.e.id); if (!t) { t = this.pool.find(x => !x.id); if (!t) break; t.id = q.e.id; t.vis = 0; this.by.set(q.e.id, t); } t.rank = q.s; this.fill(t, q, thr); this.sight(t, q); } this.declutter();
  }
  private lay: Tag[] = [];
  /** 避让：优先级低的标签上移让位，让不开则暂时隐去 */
  private declutter() {
    const l = this.lay; l.length = 0; for (const t of this.by.values()) if (t.los > 0) l.push(t); l.sort((a, b) => b.rank - a.rank);
    for (let i = 0; i < l.length; i++) { const t = l[i]; let up = 0; for (let k = 0, j = 0; j < i && k < 40; k++) { const o = l[j]; if (o.push < 0) { j++; continue; } const oy = o.sy - o.push, y = t.sy - up; if (Math.abs(o.sx - t.sx) < (o.w + t.w) * 0.5 + 4 && y > oy - o.hh && y - t.hh < oy) { up = t.sy - (oy - o.hh) + 2; j = 0; if (up > 64) { up = -1; break; } } else j++; } t.push = up; }
  }
  /** 被地形遮挡时隐藏 */
  private sight(t: Tag, q: Want) { const cam = this.c.engine.camera.position, e = q.e, dx = e.x - cam.x, dy = e.y + 2 - cam.y, dz = e.z - cam.z, l = Math.hypot(dx, dy, dz); t.los = q.tag || l < 10 || castTerrain(this.c.store.info!.terrain, cam.x, cam.y, cam.z, dx / l, dy / l, dz / l, l - 1.5) < 0 ? 1 : 0; }
  private fill(t: Tag, q: Want, thr: boolean) {
    const e = q.e, v = e.v, c = this.c, foe = hostile(c, e), lv = c.store.profile.value?.lv ?? 1, sp = v.sp ? getSpecies(v.sp) : undefined, tame = Math.round(+(v.data?.tame ?? 0)), can = v.k === 'beast' && capturable(e);
    let name = v.name ?? '', col = '#fffaf0', extra = '', el = '', note = '', nc = '', mood = v.mood && MOOD[v.mood];
    if (v.k === 'npc') { const n = getNpc(v.def ?? ''); name = n?.name ?? ''; extra = n?.title ?? ''; col = '#ffe9b8'; } else if (v.k === 'drop') { const i = getItem(v.item!)!; name = i.name + ((v.n ?? 1) > 1 ? ` ×${v.n}` : ''); col = RARITY_INFO[i.rarity].color; } else if (v.k === 'node') { name = getNode(v.def ?? '')?.name ?? ''; if (e.id === c.ctl.focus.ent?.id || q.bar) { note = tierTag(v.def ?? '', c.store.profile.value?.kit) ?? ''; nc = note && 'lo'; } } else if (v.k === 'bld') name = '';
    else { name ||= sp?.name ?? ''; if (v.lv && v.k !== 'summon') extra = `${v.lv}级`; if (v.k === 'raider') col = foe ? '#ffb09a' : '#ffe9b8'; else if (v.k === 'player') col = foe ? '#ffb09a' : '#b8f0d2'; else if (v.k === 'beast' && v.data?.mode !== 'wild' && !v.boss) col = '#b8f0d2'; else if (v.shiny) col = '#ffe27a'; else if (v.mut) col = '#e0a8ff'; }
    if (sp) el = sp.element; else if (v.el && v.k === 'summon') el = v.el; const gap = foe && v.lv ? v.lv - lv : 0, lc = gap >= 6 ? '#ff7a5c' : gap >= 3 ? '#ffc46a' : '#d5e2d0';
    if (v.downed) note = '倒地 · 靠近救起'; else if (v.boss && v.mood === 'sleep') { note = '臣服 · 可结契'; mood = undefined; } else if (can && (thr || q.tag) && (v.mut || v.shiny || e.hpr < 0.45 || tame >= 40)) note = e.hpr < 0.45 ? '气力不支 · 宜结契' : ''; if (thr && can && q.tag && c.ctl.hud?.odds.value != null) note = `结契把握 ${Math.round(c.ctl.hud.odds.value * 100)}%`;
    const sn = c.ctl.hud?.snare?.value; if (sn?.id === e.id && !(thr && q.tag)) note = '';
    // 试玩近战常有三只重叠，普通野兽只留血条和状态，目标名字在顶部常显。
    if (v.k === 'beast' && !thr && !v.shiny && !v.mut && !v.boss && !v.owner && c.store.vit.peek()?.ultOn) {
      name = extra = el = ''; if (v.mood === 'angry') mood = undefined;
    }
    let st = ''; if (v.st?.length) { let n = 0; for (const k of ST_KEYS) { const s = v.st.find(x => x[0] === k); if (!s) continue; const [g, cc] = ST[k]!; st += `<b style="--c:${cc}">${g}${s[1] > 1 ? `<u>${s[1]}</u>` : ''}</b>`; if (++n >= 5) break; } } if (v.au) for (const a of v.au) st += `<em style="--e:${ELEMENT_INFO[a].color}"></em>`;
    const bar = q.bar, tm = tame > 0 && can ? Math.round(tame / 5) * 5 : 0, h = v.k === 'player' || (!foe && v.k !== 'node' && v.k !== 'bld') ? '#22dba0' : v.k === 'node' || v.k === 'bld' ? '#ffdc20' : '#ff5a4d', key = `${name}|${extra}|${el}|${st}|${mood?.[0]}|${note}|${nc}|${bar}|${tm}|${q.tag}|${lc}|${col}`; if (key === t.key) return; t.key = key; t.cls = 'l-t' + (q.tag ? ' l-tg' : ''); t.el.className = t.cls; t.el.style.display = '';
    t.n.style.color = col; t.n.innerHTML = (el ? `<span class="l-e" style="--e:${ELEMENT_INFO[el as keyof typeof ELEMENT_INFO].color}"></span>` : '') + (v.shiny ? '<small style="color:#ffe27a">异色</small>' : '') + (v.mut ? '<small style="color:#e0a8ff">异变</small>' : '') + (v.k === 'npc' && extra ? `<small>${esc(extra)}</small>` : '') + esc(name) + (v.k !== 'npc' && extra ? `<small style="color:${lc}">${extra}</small>` : ''); t.n.style.display = name ? '' : 'none';
    t.w = Math.max(bar ? (q.tag ? 108 : 82) : 0, name.length * 14 + (extra ? extra.length * 9 + 8 : 0) + (el ? 14 : 0) + (v.shiny || v.mut ? 32 : 0)); t.hh = (name ? 19 : 0) + (bar ? 9 : 0) + (st ? 20 : 0) + (note ? 17 : 0) + (mood ? 22 : 0) + (tm ? 7 : 0); t.b.style.display = bar ? '' : 'none'; t.b.style.setProperty('--h', h); t.x.innerHTML = st; t.x.style.display = st ? '' : 'none'; t.top.innerHTML = (note ? `<div class="l-c${nc && ' ' + nc}">${note}</div>` : '') + (mood ? `<div style="display:flex;justify-content:center;margin-bottom:2px"><span class="l-m${mood[1] ? ' l-hot' : ''}">${mood[0]}</span></div>` : '') + (tm ? `<div class="l-tm" style="margin:2px auto"><i style="transform:scaleX(${tm / 100})"></i></div>` : ''); t.top.style.display = note || mood || tm ? '' : 'none';
  }
  dispose() { this.root.remove(); this.style.remove(); }
}
